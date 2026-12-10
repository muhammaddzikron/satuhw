import express from 'express';
import type { Request, Response } from 'express';
import {
  checkUserRateLimit,
  requireGptAdmin,
  requireGptAuth,
  resolveVerifiedUserFromLoginPayload,
  signSessionToken
} from '../gptHw/accessControl.ts';
import type { AuthenticatedRequest } from '../gptHw/accessControl.ts';
import {
  appendScanAuditLog,
  fetchSatuHwDirectory,
  formatMembershipLabel,
  getQrAttendanceState,
  isEventActiveStatus,
  isMemberAccountActive,
  isValidKtaValue,
  markMemberNotificationRead,
  normalizeKtaValue,
  recordAtomicQrAttendance,
  updateMemberQrStatusBySuperAdmin,
  upsertMemberQrRecord
} from './store.ts';
import type { ScanValidationResponse } from './types.ts';

const EMPTY_KTA_MESSAGE = 'Lengkapi Nomor KTA HW Jawa Tengah untuk mengaktifkan Kartu Anggota Digital Anda.';

function extractFieldCI(obj: Record<string, unknown> | null | undefined, keys: string[]): string {
  if (!obj) return '';
  for (const k of keys) {
    const val = obj[k];
    if (val !== undefined && val !== null && String(val).trim() !== '') {
      return String(val).trim();
    }
  }
  const lowerKeys = Object.keys(obj);
  for (const target of keys) {
    const cleanTarget = target.toLowerCase().replace(/[^a-z0-9]/g, '');
    const found = lowerKeys.find((rk) => rk.toLowerCase().replace(/[^a-z0-9]/g, '') === cleanTarget);
    if (found) {
      const val = obj[found];
      if (val !== undefined && val !== null && String(val).trim() !== '') {
        return String(val).trim();
      }
    }
  }
  return '';
}

function getScannerDeviceLabel(req: Request, bodyDevice?: unknown): string {
  const fromBody = String(bodyDevice || '').trim().slice(0, 140);
  if (fromBody) return fromBody;
  const ua = String(req.headers['user-agent'] || '').trim();
  if (!ua) return 'Browser Perangkat Admin';
  if (/android/i.test(ua)) return 'Android Browser Scanner';
  if (/iphone|ipad|ipod/i.test(ua)) return 'iOS Browser Scanner';
  if (/windows/i.test(ua)) return 'Windows Desktop Scanner';
  if (/macintosh|mac os/i.test(ua)) return 'macOS Desktop Scanner';
  return ua.slice(0, 100);
}

function extractOpaqueTokenFromScan(rawScan: unknown): string {
  const trimmed = String(rawScan ?? '').trim();
  if (!trimmed) return '';
  // Support raw opaque token OR URL/JSON containing token field if ever scanned from printed card
  if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
    try {
      const parsed = JSON.parse(trimmed);
      if (parsed && typeof parsed.token === 'string') return parsed.token.trim().slice(0, 120);
      if (parsed && typeof parsed.qrToken === 'string') return parsed.qrToken.trim().slice(0, 120);
    } catch {
      // treat as raw string
    }
  }
  try {
    if (/^https?:\/\//i.test(trimmed)) {
      const u = new URL(trimmed);
      const qToken = u.searchParams.get('token') || u.searchParams.get('qr') || '';
      if (qToken) return qToken.trim().slice(0, 120);
    }
  } catch {
    // raw token
  }
  return trimmed.slice(0, 120);
}

export function createQrAttendanceRouter() {
  const router = express.Router();
  router.use(express.json({ limit: '2mb' }));

  // 1. Exchange logged-in SATU HW user context for verified signed session token
  router.post('/session', async (req: Request, res: Response) => {
    try {
      const verifiedUser = await resolveVerifiedUserFromLoginPayload(req.body || {});
      if (!verifiedUser) {
        res.status(401).json({ error: 'Autentikasi anggota diperlukan untuk mengakses layanan Kartu Digital & Presensi QR.' });
        return;
      }
      const sessionToken = signSessionToken(verifiedUser);
      res.json({
        sessionToken,
        user: {
          userId: verifiedUser.userId,
          email: verifiedUser.email,
          displayName: verifiedUser.displayName,
          isAdmin: verifiedUser.isAdmin,
          isSuperAdmin: verifiedUser.isSuperAdmin,
          hasKta: verifiedUser.hasKta
        }
      });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Gagal menginisialisasi sesi QR.' });
    }
  });

  // 2. Member Digital Card status & opaque QR Code generator/fetcher (member-scoped)
  router.post('/my-card', requireGptAuth, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const sessionUser = req.gptUser!;
      const profile = (req.body?.profile && typeof req.body.profile === 'object' ? req.body.profile : {}) as Record<string, unknown>;

      // Cross-check authoritative directory from Spreadsheet when available
      const { members } = await fetchSatuHwDirectory(false);
      const matchedSheet = members.find((m) => {
        const mId = extractFieldCI(m, ['id', 'userId']);
        const mEmail = extractFieldCI(m, ['email', 'alamatEmail', 'E-mail']).toLowerCase();
        return (mId && mId === sessionUser.userId) || (sessionUser.email && mEmail === sessionUser.email.toLowerCase());
      });

      const mergedMember: Record<string, unknown> = {
        ...profile,
        ...(matchedSheet || {})
      };

      // Allow fresh KTA just saved by member on profile before Sheets cache refreshes
      const profileKta = extractFieldCI(profile, ['noKta', 'nomorKta', 'nbm']);
      const sheetKta = extractFieldCI(matchedSheet, ['noKta', 'nomorKta', 'nomorKtaHwJateng', 'Nomor KTA HW Jateng', 'nbm']);
      const effectiveKta = normalizeKtaValue(profileKta || sheetKta);

      const memberName =
        extractFieldCI(profile, ['namaLengkap', 'nama']) ||
        extractFieldCI(matchedSheet, ['namaLengkap', 'nama']) ||
        sessionUser.displayName;
      const kwarda =
        extractFieldCI(profile, ['asalKwarda', 'kwarda']) ||
        extractFieldCI(matchedSheet, ['asalKwarda', 'kwarda']);
      const qabilah =
        extractFieldCI(profile, ['qabilah', 'qabilahPtma', 'asalQabilah']) ||
        extractFieldCI(matchedSheet, ['qabilah', 'qabilahPtma', 'asalQabilah']);
      const membershipType = formatMembershipLabel({
        ...mergedMember,
        role: profile.role || mergedMember.role,
        activeRole: profile.activeRole || mergedMember.activeRole,
        golongan: profile.golongan || mergedMember.golongan
      });

      const accountActive = matchedSheet ? isMemberAccountActive(matchedSheet) : isMemberAccountActive(profile);

      if (!accountActive) {
        await upsertMemberQrRecord({
          memberId: sessionUser.userId,
          memberEmail: sessionUser.email,
          memberName,
          ktaNumber: effectiveKta,
          membershipType,
          kwarda,
          qabilah,
          isAccountActive: false
        });
        res.json({
          status: 'NONAKTIF',
          message: 'Status keanggotaan Anda saat ini nonaktif. Hubungi Admin Kwarwil HW Jawa Tengah.',
          record: null
        });
        return;
      }

      if (!isValidKtaValue(effectiveKta)) {
        res.json({
          status: 'BELUM_AKTIF',
          message: EMPTY_KTA_MESSAGE,
          record: null
        });
        return;
      }

      const result = await upsertMemberQrRecord({
        memberId: sessionUser.userId,
        memberEmail: sessionUser.email,
        memberName,
        ktaNumber: effectiveKta,
        membershipType,
        kwarda,
        qabilah,
        isAccountActive: true
      });

      res.json({
        status: result.status,
        isNewlyGenerated: result.isNewlyGenerated,
        message:
          result.status === 'AKTIF'
            ? 'Kartu Anggota Digital HW Jawa Tengah aktif dan siap digunakan untuk presensi kegiatan.'
            : result.status === 'NONAKTIF'
              ? 'QR Code keanggotaan Anda sedang dinonaktifkan oleh Admin. Hubungi Admin Kwarwil HW Jawa Tengah.'
              : EMPTY_KTA_MESSAGE,
        record: result.record
      });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Gagal memuat Kartu Anggota Digital.' });
    }
  });

  // 3. Member's own Attendance History (strictly scoped to authenticated member)
  router.get('/my-history', requireGptAuth, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const sessionUser = req.gptUser!;
      const cleanEmail = sessionUser.email.trim().toLowerCase();
      const [state, directory] = await Promise.all([
        getQrAttendanceState(req.query.refresh === '1'),
        fetchSatuHwDirectory(false)
      ]);

      const myAttendances = state.attendances.filter(
        (a) => a.memberId === sessionUser.userId || (cleanEmail && a.memberEmail.toLowerCase() === cleanEmail)
      );

      const historyMap = new Map<string, {
        eventId: string;
        eventName: string;
        eventDate: string;
        eventLocation: string;
        attendanceStatus: 'HADIR' | 'BELUM_HADIR' | 'IZIN';
        checkInTime: string;
        attendanceId?: string;
      }>();

      for (const att of myAttendances) {
        historyMap.set(att.eventId, {
          eventId: att.eventId,
          eventName: att.eventName,
          eventDate: att.eventDate,
          eventLocation: att.eventLocation,
          attendanceStatus: att.attendanceStatus,
          checkInTime: att.checkInTime,
          attendanceId: att.attendanceId
        });
      }

      // Include registered activities where member hasn't checked in yet as BELUM_HADIR
      const activityById = new Map<string, Record<string, unknown>>();
      for (const act of directory.activities) {
        const id = extractFieldCI(act, ['id']);
        if (id) activityById.set(id, act);
      }

      for (const app of directory.activityApps) {
        const appUserId = extractFieldCI(app, ['userId', 'memberId']);
        const appEmail = extractFieldCI(app, ['email']).toLowerCase();
        const isMine =
          (appUserId && appUserId === sessionUser.userId) ||
          (cleanEmail && appEmail && appEmail === cleanEmail);
        if (!isMine) continue;

        const eventId = extractFieldCI(app, ['activityId', 'eventId']);
        if (!eventId || historyMap.has(eventId)) continue;
        const act = activityById.get(eventId);
        historyMap.set(eventId, {
          eventId,
          eventName: extractFieldCI(act, ['namaKegiatan', 'title']) || extractFieldCI(app, ['namaKegiatan', 'activityTitle']) || 'Kegiatan HW Jateng',
          eventDate: extractFieldCI(act, ['tanggal']) || extractFieldCI(app, ['tanggalDaftar']),
          eventLocation: extractFieldCI(act, ['lokasi']) || '-',
          attendanceStatus: 'BELUM_HADIR',
          checkInTime: ''
        });
      }

      const items = Array.from(historyMap.values()).sort((a, b) => {
        const ta = a.checkInTime ? new Date(a.checkInTime).getTime() : 0;
        const tb = b.checkInTime ? new Date(b.checkInTime).getTime() : 0;
        return tb - ta;
      });

      res.json({ items });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Gagal memuat riwayat presensi.' });
    }
  });

  // 4. Member's own Attendance Notifications (strictly targeted to attended member only)
  router.get('/my-notifications', requireGptAuth, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const sessionUser = req.gptUser!;
      const cleanEmail = sessionUser.email.trim().toLowerCase();
      const state = await getQrAttendanceState(req.query.refresh === '1');
      const items = state.notifications
        .filter((n) => n.memberId === sessionUser.userId || (cleanEmail && n.memberEmail.toLowerCase() === cleanEmail))
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
      res.json({ items });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Gagal memuat notifikasi presensi.' });
    }
  });

  router.post('/my-notifications/:id/read', requireGptAuth, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const sessionUser = req.gptUser!;
      const notifId = String(req.params.id || '').trim();
      if (!notifId) {
        res.status(400).json({ error: 'ID notifikasi tidak valid.' });
        return;
      }
      const updated = await markMemberNotificationRead(notifId, sessionUser.userId, sessionUser.email);
      res.json({ success: updated });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Gagal memperbarui status notifikasi.' });
    }
  });

  // 5. ADMIN ONLY: Scan QR Code for Event Attendance (Server-side 6-point validation + rate limiting)
  router.post('/scan', requireGptAuth, requireGptAdmin, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const adminUser = req.gptUser!;
      const rateLimitKey = `qr-scan:${adminUser.userId}:${req.ip || 'local'}`;
      const rl = checkUserRateLimit(rateLimitKey, 45, 60);
      if (!rl.allowed) {
        const payload: ScanValidationResponse = {
          ok: false,
          code: 'RATE_LIMITED',
          title: 'TERLALU BANYAK PEMINDAIAN',
          message: `Batas pemindaian tercapai. Silakan coba kembali dalam ${rl.retryAfterSeconds} detik.`
        };
        res.status(429).json(payload);
        return;
      }

      const rawToken = extractOpaqueTokenFromScan(req.body?.qrToken);
      const eventId = String(req.body?.eventId || '').trim().slice(0, 128);
      const eventPayload = (req.body?.event && typeof req.body.event === 'object' ? req.body.event : {}) as Record<string, unknown>;
      const scannerDevice = getScannerDeviceLabel(req, req.body?.scannerDevice);

      if (!rawToken || !eventId) {
        const payload: ScanValidationResponse = {
          ok: false,
          code: 'INVALID_INPUT',
          title: 'DATA SCAN TIDAK LENGKAP',
          message: 'QR Code atau kegiatan tujuan tidak valid.'
        };
        res.status(400).json(payload);
        return;
      }

      const [state, directory] = await Promise.all([
        getQrAttendanceState(false),
        fetchSatuHwDirectory(false)
      ]);

      // Resolve authoritative event record (fallback to payload if created offline/recently)
      const sheetEvent = directory.activities.find((a) => extractFieldCI(a, ['id']) === eventId);
      const effectiveEvent: Record<string, unknown> = sheetEvent || eventPayload;
      const eventName =
        extractFieldCI(effectiveEvent, ['namaKegiatan', 'title']) ||
        extractFieldCI(eventPayload, ['namaKegiatan', 'title']) ||
        'Kegiatan HW Jateng';
      const eventDate = extractFieldCI(effectiveEvent, ['tanggal']) || extractFieldCI(eventPayload, ['tanggal']);
      const eventLocation = extractFieldCI(effectiveEvent, ['lokasi']) || extractFieldCI(eventPayload, ['lokasi']);

      // Validation 1: Event must be ACTIVE
      if (!effectiveEvent || Object.keys(effectiveEvent).length === 0 || !isEventActiveStatus(effectiveEvent)) {
        await appendScanAuditLog({
          eventId,
          eventName,
          memberId: '',
          memberName: '',
          ktaNumber: '',
          qrToken: rawToken,
          action: 'SCAN_CHECKIN',
          result: 'REJECTED',
          reason: 'KEGIATAN SUDAH DITUTUP ATAU BELUM AKTIF',
          scannerAdminId: adminUser.userId,
          scannerAdminName: adminUser.displayName,
          scannerDevice
        });
        const payload: ScanValidationResponse = {
          ok: false,
          code: 'EVENT_INACTIVE',
          title: 'KEGIATAN SUDAH DITUTUP ATAU BELUM AKTIF',
          message: `Presensi untuk "${eventName}" tidak dapat diproses karena status kegiatan tidak aktif / sudah ditutup.`,
          event: { eventId, eventName, eventDate, eventLocation }
        };
        res.status(400).json(payload);
        return;
      }

      // Validation 2: QR Token must exist in database
      const qrRecord = state.memberQrs.find((q) => q.qrToken === rawToken);
      if (!qrRecord) {
        await appendScanAuditLog({
          eventId,
          eventName,
          memberId: '',
          memberName: '',
          ktaNumber: '',
          qrToken: rawToken,
          action: 'SCAN_CHECKIN',
          result: 'REJECTED',
          reason: 'QR CODE TIDAK TERDAFTAR',
          scannerAdminId: adminUser.userId,
          scannerAdminName: adminUser.displayName,
          scannerDevice
        });
        const payload: ScanValidationResponse = {
          ok: false,
          code: 'QR_NOT_FOUND',
          title: 'QR CODE TIDAK TERDAFTAR',
          message: 'QR Code yang dipindai tidak dikenali dalam database Kartu Anggota Digital HW Jawa Tengah.'
        };
        res.status(404).json(payload);
        return;
      }

      // Validation 3: QR Token must be AKTIF (not revoked/deactivated by admin)
      if (qrRecord.qrStatus !== 'AKTIF') {
        await appendScanAuditLog({
          eventId,
          eventName,
          memberId: qrRecord.memberId,
          memberName: qrRecord.memberName,
          ktaNumber: qrRecord.ktaNumber,
          qrToken: rawToken,
          action: 'SCAN_CHECKIN',
          result: 'REJECTED',
          reason: 'STATUS KEANGGOTAAN TIDAK AKTIF (QR NONAKTIF)',
          scannerAdminId: adminUser.userId,
          scannerAdminName: adminUser.displayName,
          scannerDevice
        });
        const payload: ScanValidationResponse = {
          ok: false,
          code: 'QR_REVOKED',
          title: 'STATUS KEANGGOTAAN TIDAK AKTIF',
          message: `Kartu Anggota Digital milik ${qrRecord.memberName} saat ini berstatus NONAKTIF.`,
          member: {
            memberId: qrRecord.memberId,
            memberName: qrRecord.memberName,
            ktaNumber: qrRecord.ktaNumber,
            membershipType: qrRecord.membershipType,
            kwarda: qrRecord.kwarda,
            qabilah: qrRecord.qabilah
          }
        };
        res.status(403).json(payload);
        return;
      }

      // Validation 4: Member record must have valid KTA and active account status
      const sheetMember = directory.members.find((m) => {
        const mId = extractFieldCI(m, ['id', 'userId']);
        const mEmail = extractFieldCI(m, ['email', 'alamatEmail', 'E-mail']).toLowerCase();
        return (mId && mId === qrRecord.memberId) || (qrRecord.memberEmail && mEmail === qrRecord.memberEmail.toLowerCase());
      });

      if (sheetMember && !isMemberAccountActive(sheetMember)) {
        await appendScanAuditLog({
          eventId,
          eventName,
          memberId: qrRecord.memberId,
          memberName: qrRecord.memberName,
          ktaNumber: qrRecord.ktaNumber,
          qrToken: rawToken,
          action: 'SCAN_CHECKIN',
          result: 'REJECTED',
          reason: 'STATUS KEANGGOTAAN TIDAK AKTIF',
          scannerAdminId: adminUser.userId,
          scannerAdminName: adminUser.displayName,
          scannerDevice
        });
        const payload: ScanValidationResponse = {
          ok: false,
          code: 'MEMBER_INACTIVE',
          title: 'STATUS KEANGGOTAAN TIDAK AKTIF',
          message: `Akun anggota ${qrRecord.memberName} sedang nonaktif di database keanggotaan.`,
          member: {
            memberId: qrRecord.memberId,
            memberName: qrRecord.memberName,
            ktaNumber: qrRecord.ktaNumber,
            membershipType: qrRecord.membershipType,
            kwarda: qrRecord.kwarda,
            qabilah: qrRecord.qabilah
          }
        };
        res.status(403).json(payload);
        return;
      }

      if (!isValidKtaValue(qrRecord.ktaNumber)) {
        await appendScanAuditLog({
          eventId,
          eventName,
          memberId: qrRecord.memberId,
          memberName: qrRecord.memberName,
          ktaNumber: qrRecord.ktaNumber,
          qrToken: rawToken,
          action: 'SCAN_CHECKIN',
          result: 'REJECTED',
          reason: 'NOMOR KTA TIDAK VALID',
          scannerAdminId: adminUser.userId,
          scannerAdminName: adminUser.displayName,
          scannerDevice
        });
        const payload: ScanValidationResponse = {
          ok: false,
          code: 'INVALID_KTA',
          title: 'NOMOR KTA TIDAK VALID',
          message: 'Nomor KTA HW Jawa Tengah anggota belum valid.'
        };
        res.status(400).json(payload);
        return;
      }

      // Refresh member metadata from latest directory record if present
      const enrichedQr = sheetMember
        ? {
            ...qrRecord,
            memberName: extractFieldCI(sheetMember, ['namaLengkap', 'nama']) || qrRecord.memberName,
            ktaNumber: normalizeKtaValue(extractFieldCI(sheetMember, ['noKta', 'nomorKta', 'nbm']) || qrRecord.ktaNumber),
            kwarda: extractFieldCI(sheetMember, ['asalKwarda', 'kwarda']) || qrRecord.kwarda,
            qabilah: extractFieldCI(sheetMember, ['qabilah', 'qabilahPtma']) || qrRecord.qabilah,
            membershipType: formatMembershipLabel(sheetMember) || qrRecord.membershipType
          }
        : qrRecord;

      // Validation 5 & 6: Atomic duplicate prevention & attendance + targeted notification creation
      const result = await recordAtomicQrAttendance({
        eventId,
        eventName,
        eventDate,
        eventLocation,
        qrRecord: enrichedQr,
        scannerAdminId: adminUser.userId,
        scannerAdminName: adminUser.displayName,
        scannerDevice
      });

      if ('existing' in result) {
        await appendScanAuditLog({
          eventId,
          eventName,
          memberId: enrichedQr.memberId,
          memberName: enrichedQr.memberName,
          ktaNumber: enrichedQr.ktaNumber,
          qrToken: rawToken,
          action: 'SCAN_CHECKIN',
          result: 'REJECTED',
          reason: `ANGGOTA SUDAH MELAKUKAN PRESENSI (${result.existing.checkInTime})`,
          scannerAdminId: adminUser.userId,
          scannerAdminName: adminUser.displayName,
          scannerDevice
        });
        const payload: ScanValidationResponse = {
          ok: false,
          code: 'ALREADY_CHECKED_IN',
          title: 'ANGGOTA SUDAH MELAKUKAN PRESENSI',
          message: `${enrichedQr.memberName} telah melakukan presensi pada kegiatan ini sebelumnya.`,
          previousCheckInTime: result.existing.checkInTime,
          attendance: result.existing,
          member: {
            memberId: enrichedQr.memberId,
            memberName: enrichedQr.memberName,
            ktaNumber: enrichedQr.ktaNumber,
            membershipType: enrichedQr.membershipType,
            kwarda: enrichedQr.kwarda,
            qabilah: enrichedQr.qabilah
          },
          event: { eventId, eventName, eventDate, eventLocation }
        };
        res.status(409).json(payload);
        return;
      }

      const payload: ScanValidationResponse = {
        ok: true,
        code: 'SUCCESS',
        title: 'PRESENSI BERHASIL',
        message: `Kehadiran ${result.attendance.memberName} berhasil dicatat dengan status HADIR.`,
        attendance: result.attendance,
        member: {
          memberId: result.attendance.memberId,
          memberName: result.attendance.memberName,
          ktaNumber: result.attendance.ktaNumber,
          membershipType: result.attendance.membershipType,
          kwarda: result.attendance.kwarda,
          qabilah: result.attendance.qabilah
        },
        event: { eventId, eventName, eventDate, eventLocation }
      };
      res.status(200).json(payload);
    } catch (err: any) {
      res.status(500).json({
        ok: false,
        code: 'INVALID_INPUT',
        title: 'GAGAL MEMPROSES PRESENSI',
        message: err?.message || 'Terjadi kesalahan server saat memproses pemindaian QR.'
      });
    }
  });

  // 6. ADMIN ONLY: Attendance Recap with registered participants + realtime stats
  router.get('/admin/recap', requireGptAuth, requireGptAdmin, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const eventId = String(req.query.eventId || '').trim();
      const forceRefresh = req.query.refresh === '1';
      const [state, directory] = await Promise.all([
        getQrAttendanceState(forceRefresh),
        fetchSatuHwDirectory(forceRefresh)
      ]);

      const filteredAttendances = eventId && eventId !== 'semua'
        ? state.attendances.filter((a) => a.eventId === eventId)
        : state.attendances;

      const memberLookup = new Map<string, Record<string, unknown>>();
      for (const m of directory.members) {
        const mId = extractFieldCI(m, ['id', 'userId']);
        const mEmail = extractFieldCI(m, ['email', 'alamatEmail']).toLowerCase();
        if (mId) memberLookup.set(`id:${mId}`, m);
        if (mEmail) memberLookup.set(`email:${mEmail}`, m);
      }

      const registeredForEvent = eventId && eventId !== 'semua'
        ? directory.activityApps.filter((app) => extractFieldCI(app, ['activityId', 'eventId']) === eventId)
        : directory.activityApps;

      // Combine attendance records + registered participants who haven't checked in yet
      const rowMap = new Map<string, {
        attendanceId: string;
        eventId: string;
        eventName: string;
        memberId: string;
        memberEmail: string;
        memberName: string;
        ktaNumber: string;
        membershipType: string;
        kwarda: string;
        qabilah: string;
        checkInTime: string;
        attendanceStatus: 'HADIR' | 'BELUM_HADIR' | 'IZIN';
        scannerAdminName: string;
        scannerDevice: string;
        isRegistered: boolean;
      }>();

      const registeredKeySet = new Set<string>();
      for (const app of registeredForEvent) {
        const appEventId = extractFieldCI(app, ['activityId', 'eventId']);
        const appUserId = extractFieldCI(app, ['userId', 'memberId']);
        const appEmail = extractFieldCI(app, ['email']).toLowerCase();
        const memberKey = appUserId || appEmail || extractFieldCI(app, ['id']);
        if (!memberKey) continue;
        const composite = `${appEventId}::${memberKey}`;
        registeredKeySet.add(composite);
        if (appEmail) registeredKeySet.add(`${appEventId}::${appEmail}`);

        const matchedMember =
          (appUserId ? memberLookup.get(`id:${appUserId}`) : undefined) ||
          (appEmail ? memberLookup.get(`email:${appEmail}`) : undefined);

        rowMap.set(composite, {
          attendanceId: '',
          eventId: appEventId,
          eventName: extractFieldCI(app, ['namaKegiatan', 'activityTitle']),
          memberId: appUserId || extractFieldCI(matchedMember, ['id']) || memberKey,
          memberEmail: appEmail,
          memberName: extractFieldCI(app, ['namaLengkap', 'nama']) || extractFieldCI(matchedMember, ['namaLengkap', 'nama']) || '-',
          ktaNumber: extractFieldCI(matchedMember, ['noKta', 'nomorKta', 'nbm']) || '-',
          membershipType: matchedMember ? formatMembershipLabel(matchedMember) : (extractFieldCI(app, ['unsur']) || 'Peserta Kegiatan'),
          kwarda: extractFieldCI(app, ['asalKwarda', 'utusan']) || extractFieldCI(matchedMember, ['asalKwarda']) || '-',
          qabilah: extractFieldCI(app, ['qabilah', 'qabilahPtma']) || extractFieldCI(matchedMember, ['qabilah']) || '-',
          checkInTime: '',
          attendanceStatus: 'BELUM_HADIR',
          scannerAdminName: '',
          scannerDevice: '',
          isRegistered: true
        });
      }

      for (const att of filteredAttendances) {
        const keyById = `${att.eventId}::${att.memberId}`;
        const keyByEmail = att.memberEmail ? `${att.eventId}::${att.memberEmail.toLowerCase()}` : '';
        const existingKey = rowMap.has(keyById) ? keyById : (keyByEmail && rowMap.has(keyByEmail) ? keyByEmail : keyById);
        const isReg = registeredKeySet.has(keyById) || (keyByEmail ? registeredKeySet.has(keyByEmail) : false);

        rowMap.set(existingKey, {
          attendanceId: att.attendanceId,
          eventId: att.eventId,
          eventName: att.eventName,
          memberId: att.memberId,
          memberEmail: att.memberEmail,
          memberName: att.memberName,
          ktaNumber: att.ktaNumber,
          membershipType: att.membershipType,
          kwarda: att.kwarda || '-',
          qabilah: att.qabilah || '-',
          checkInTime: att.checkInTime,
          attendanceStatus: att.attendanceStatus,
          scannerAdminName: att.scannerAdminName,
          scannerDevice: att.scannerDevice,
          isRegistered: isReg
        });
      }

      const rows = Array.from(rowMap.values());
      const totalPresent = rows.filter((r) => r.attendanceStatus === 'HADIR').length;
      const totalAbsent = rows.filter((r) => r.attendanceStatus !== 'HADIR').length;
      const totalParticipants = rows.length;
      const attendancePercentage = totalParticipants > 0 ? Number(((totalPresent / totalParticipants) * 100).toFixed(1)) : 0;

      res.json({
        eventId: eventId || 'semua',
        stats: {
          totalRegistered: registeredForEvent.length,
          totalParticipants,
          totalPresent,
          totalAbsent,
          attendancePercentage
        },
        rows,
        attendances: filteredAttendances
      });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Gagal memuat rekap presensi.' });
    }
  });

  // 7. ADMIN ONLY: List Member QR tokens
  router.get('/admin/qr-list', requireGptAuth, requireGptAdmin, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const state = await getQrAttendanceState(req.query.refresh === '1');
      res.json({
        items: state.memberQrs,
        canManageStatus: Boolean(req.gptUser?.isSuperAdmin)
      });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Gagal memuat daftar QR anggota.' });
    }
  });

  // 8. SUPER ADMIN ONLY: Activate / Deactivate / Regenerate Member QR Token
  router.post('/admin/qr-status', requireGptAuth, requireGptAdmin, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const adminUser = req.gptUser!;
      if (!adminUser.isSuperAdmin) {
        res.status(403).json({ error: 'Hanya Super Admin yang berwenang mengubah status atau mencabut QR Anggota.' });
        return;
      }
      const memberId = String(req.body?.memberId || '').trim();
      const rawStatus = String(req.body?.qrStatus || '').trim().toUpperCase();
      const regenerateToken = Boolean(req.body?.regenerateToken);

      if (!memberId) {
        res.status(400).json({ error: 'memberId wajib diisi.' });
        return;
      }
      const qrStatus = rawStatus === 'AKTIF' || rawStatus === 'NONAKTIF' ? rawStatus : undefined;
      const updated = await updateMemberQrStatusBySuperAdmin({
        memberId,
        qrStatus,
        regenerateToken,
        adminId: adminUser.userId,
        adminName: adminUser.displayName,
        device: getScannerDeviceLabel(req)
      });

      if (!updated) {
        res.status(404).json({ error: 'Data QR Anggota tidak ditemukan.' });
        return;
      }
      res.json({ success: true, record: updated });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Gagal memperbarui status QR Anggota.' });
    }
  });

  // 9. ADMIN ONLY: Scan activity audit logs
  router.get('/admin/logs', requireGptAuth, requireGptAdmin, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const state = await getQrAttendanceState(req.query.refresh === '1');
      const eventId = String(req.query.eventId || '').trim();
      const items = eventId && eventId !== 'semua'
        ? state.logs.filter((l) => l.eventId === eventId)
        : state.logs;
      res.json({ items: items.slice(0, 200) });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Gagal memuat log presensi.' });
    }
  });

  return router;
}
