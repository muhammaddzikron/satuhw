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
  cancelAtomicQrAttendance,
  canonicalKtaKey,
  fetchSatuHwDirectory,
  formatMembershipLabel,
  getQrAttendanceState,
  isEventActiveStatus,
  isMemberAccountActive,
  isValidKtaValue,
  markMemberNotificationRead,
  normalizeKtaValue,
  recordAtomicQrAttendance,
  registerActivityOwnerRecord,
  removeActivityOwnerRecord,
  saveQrAttendanceState,
  updateMemberQrStatusBySuperAdmin,
  upsertMemberQrRecord,
  withAtomicLock
} from './store.ts';
import type { MemberQrRecord, QrAttendanceStateFile, ScanValidationResponse } from './types.ts';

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

const KTA_FIELD_KEYS = [
  'noKta',
  'nomorKta',
  'ktaNumber',
  'kta',
  'no_kta',
  'nomor_kta',
  'nomorKtaHwJateng',
  'Nomor KTA HW Jateng',
  'noKtaHwJateng',
  'nbm'
];

function extractAllFieldValuesCI(obj: Record<string, unknown> | null | undefined, keys: string[]): string[] {
  if (!obj) return [];
  const results: string[] = [];
  const seen = new Set<string>();
  const pushVal = (raw: unknown) => {
    if (raw === undefined || raw === null) return;
    const s = String(raw).trim();
    if (!s || seen.has(s)) return;
    seen.add(s);
    results.push(s);
  };
  for (const k of keys) {
    pushVal(obj[k]);
  }
  const cleanTargets = new Set(keys.map((t) => t.toLowerCase().replace(/[^a-z0-9]/g, '')));
  for (const rk of Object.keys(obj)) {
    const cleanRk = rk.toLowerCase().replace(/[^a-z0-9]/g, '');
    if (cleanTargets.has(cleanRk)) {
      pushVal(obj[rk]);
    }
  }
  return results;
}

function extractValidKta(obj: Record<string, unknown> | null | undefined): string {
  const candidates = extractAllFieldValuesCI(obj, KTA_FIELD_KEYS);
  for (const c of candidates) {
    if (isValidKtaValue(c)) return normalizeKtaValue(c);
  }
  return '';
}

function extractAllCanonicalKtas(
  obj: Record<string, unknown> | null | undefined,
  extra?: Array<string | undefined>
): string[] {
  const keys = new Set<string>();
  for (const val of extractAllFieldValuesCI(obj, KTA_FIELD_KEYS)) {
    const k = canonicalKtaKey(val);
    if (k) keys.add(k);
  }
  if (extra) {
    for (const val of extra) {
      const k = canonicalKtaKey(val);
      if (k) keys.add(k);
    }
  }
  return Array.from(keys);
}

function isSyntheticGuestUserId(rawId: string): boolean {
  const s = String(rawId || '').trim().toLowerCase();
  return !s || s.startsWith('user-act-') || s.startsWith('actreg-') || s.startsWith('guest');
}

interface MemberDirectoryIndex {
  sheetById: Map<string, Record<string, unknown>>;
  sheetByEmail: Map<string, Record<string, unknown>>;
  sheetByKta: Map<string, Record<string, unknown>>;
  qrById: Map<string, MemberQrRecord>;
  qrByEmail: Map<string, MemberQrRecord>;
  qrByKta: Map<string, MemberQrRecord>;
}

function buildMemberDirectoryIndex(
  members: Array<Record<string, unknown>>,
  memberQrs: MemberQrRecord[]
): MemberDirectoryIndex {
  const sheetById = new Map<string, Record<string, unknown>>();
  const sheetByEmail = new Map<string, Record<string, unknown>>();
  const sheetByKta = new Map<string, Record<string, unknown>>();
  const qrById = new Map<string, MemberQrRecord>();
  const qrByEmail = new Map<string, MemberQrRecord>();
  const qrByKta = new Map<string, MemberQrRecord>();

  for (const m of members) {
    const mId = extractFieldCI(m, ['id', 'userId']);
    const mEmail = extractFieldCI(m, ['email', 'alamatEmail', 'E-mail']).toLowerCase();
    if (isSyntheticGuestUserId(mId) && !mEmail) continue;
    if (mId && !isSyntheticGuestUserId(mId)) sheetById.set(mId, m);
    if (mEmail) sheetByEmail.set(mEmail, m);
    for (const mKta of extractAllCanonicalKtas(m)) {
      if (!sheetByKta.has(mKta)) sheetByKta.set(mKta, m);
    }
  }

  for (const q of memberQrs) {
    const qId = String(q.memberId ?? '').trim();
    const qEmail = String(q.memberEmail || '').trim().toLowerCase();
    if (isSyntheticGuestUserId(qId) && !qEmail) continue;
    if (qId && !isSyntheticGuestUserId(qId)) qrById.set(qId, q);
    if (qEmail) qrByEmail.set(qEmail, q);
    const qKta = canonicalKtaKey(q.ktaNumber);
    if (qKta && !qrByKta.has(qKta)) qrByKta.set(qKta, q);
  }

  return { sheetById, sheetByEmail, sheetByKta, qrById, qrByEmail, qrByKta };
}

function resolveOfficialMember(
  candidate: { userId?: string; email?: string; ktaNumber?: string; ktaCandidates?: string[] },
  index: MemberDirectoryIndex
): {
  matchedSheet?: Record<string, unknown>;
  matchedQr?: MemberQrRecord;
  matchedVia: 'USER_ID' | 'EMAIL' | 'KTA' | 'NONE';
} {
  const rawId = String(candidate.userId || '').trim();
  const cleanEmail = String(candidate.email || '').trim().toLowerCase();
  const ktaKeys = new Set<string>();
  const primaryKtaKey = canonicalKtaKey(candidate.ktaNumber);
  if (primaryKtaKey) ktaKeys.add(primaryKtaKey);
  if (Array.isArray(candidate.ktaCandidates)) {
    for (const rawK of candidate.ktaCandidates) {
      const k = canonicalKtaKey(rawK);
      if (k) ktaKeys.add(k);
    }
  }

  // 1. Match by real member userId (skip synthetic guest IDs)
  if (rawId && !isSyntheticGuestUserId(rawId)) {
    const sheet = index.sheetById.get(rawId);
    const qr = index.qrById.get(rawId);
    if (sheet || qr) {
      return {
        matchedSheet: sheet,
        matchedQr: qr || (sheet ? index.qrByEmail.get(extractFieldCI(sheet, ['email', 'alamatEmail', 'E-mail']).toLowerCase()) : undefined),
        matchedVia: 'USER_ID'
      };
    }
  }

  // 2. Match by email
  if (cleanEmail) {
    const sheet = index.sheetByEmail.get(cleanEmail);
    const qr = index.qrByEmail.get(cleanEmail);
    if (sheet || qr) {
      const resolvedId = extractFieldCI(sheet, ['id', 'userId']) || String(qr?.memberId ?? '').trim();
      return {
        matchedSheet: sheet || (resolvedId ? index.sheetById.get(resolvedId) : undefined),
        matchedQr: qr || (resolvedId ? index.qrById.get(resolvedId) : undefined),
        matchedVia: 'EMAIL'
      };
    }
  }

  // 3. Match by Nomor KTA HW Jateng (automatically links guest registrations to existing member accounts)
  for (const ktaKey of ktaKeys) {
    const sheet = index.sheetByKta.get(ktaKey);
    const qr = index.qrByKta.get(ktaKey);
    if (sheet || qr) {
      const resolvedId = extractFieldCI(sheet, ['id', 'userId']) || String(qr?.memberId ?? '').trim();
      const resolvedEmail = extractFieldCI(sheet, ['email', 'alamatEmail', 'E-mail']).toLowerCase() || (qr?.memberEmail || '').toLowerCase();
      return {
        matchedSheet:
          sheet ||
          (resolvedId ? index.sheetById.get(resolvedId) : undefined) ||
          (resolvedEmail ? index.sheetByEmail.get(resolvedEmail) : undefined),
        matchedQr:
          qr ||
          (resolvedId ? index.qrById.get(resolvedId) : undefined) ||
          (resolvedEmail ? index.qrByEmail.get(resolvedEmail) : undefined),
        matchedVia: 'KTA'
      };
    }
  }

  return { matchedVia: 'NONE' };
}

function matchesVerifiedEventOwner(
  sessionUser: NonNullable<AuthenticatedRequest['gptUser']>,
  eventId: string,
  state: QrAttendanceStateFile,
  directoryActivities: Array<Record<string, unknown>>
): boolean {
  const cleanEventId = String(eventId || '').trim();
  if (!cleanEventId || cleanEventId === 'semua') return false;

  const uId = String(sessionUser.userId || '').trim().toLowerCase();
  const uEmail = String(sessionUser.email || '').trim().toLowerCase();
  if (!uId && !uEmail) return false;

  // 1. Check authoritative server-side activity owner registry
  const ownerRec = (state.activityOwners || []).find(
    (o) => String(o.eventId || '').trim() === cleanEventId
  );
  if (ownerRec) {
    const oId = String(ownerRec.ownerId || '').trim().toLowerCase();
    const oEmail = String(ownerRec.ownerEmail || '').trim().toLowerCase();
    if ((uId && oId && uId === oId) || (uEmail && oEmail && uEmail === oEmail)) {
      return true;
    }
    return false;
  }

  // 2. Check authoritative Google Sheets activity creator metadata
  const sheetEvent = directoryActivities.find(
    (a) => extractFieldCI(a, ['id']) === cleanEventId
  );
  if (!sheetEvent) return false;

  const creatorId = extractFieldCI(sheetEvent, ['createdById', 'createdbyid', 'ownerId']).toLowerCase();
  const creatorEmail = extractFieldCI(sheetEvent, ['createdByEmail', 'createdbyemail', 'createdBy', 'createdby', 'ownerEmail']).toLowerCase();

  if (!creatorId && !creatorEmail) return false;
  if (uId && ((creatorId && uId === creatorId) || (creatorEmail && uId === creatorEmail))) return true;
  if (uEmail && uEmail.includes('@') && creatorEmail && uEmail === creatorEmail) return true;
  return false;
}

function canManageQrEvent(
  sessionUser: NonNullable<AuthenticatedRequest['gptUser']>,
  eventId: string,
  state: QrAttendanceStateFile,
  directoryActivities: Array<Record<string, unknown>>
): boolean {
  if (sessionUser.isAdmin) return true;
  if (!sessionUser.isKwardaPtma) return false;
  return matchesVerifiedEventOwner(sessionUser, eventId, state, directoryActivities);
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
          isKwardaPtma: Boolean(verifiedUser.isKwardaPtma),
          hasKta: verifiedUser.hasKta
        }
      });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Gagal menginisialisasi sesi QR.' });
    }
  });

  // 1b. Authenticated Activity Ownership Registry (enables strict Kwarda/PTMA owner-only management across devices)
  router.get('/activity-owners', requireGptAuth, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const state = await getQrAttendanceState(req.query.refresh === '1');
      res.json({ items: Array.isArray(state.activityOwners) ? state.activityOwners : [] });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Gagal memuat daftar pemilik kegiatan.' });
    }
  });

  router.post('/activity-owner', requireGptAuth, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const sessionUser = req.gptUser!;
      if (!sessionUser.isAdmin && !sessionUser.isKwardaPtma) {
        res.status(403).json({ error: 'Hanya Admin atau anggota Kwarda/PTMA yang dapat mendaftarkan kegiatan.' });
        return;
      }

      const eventId = String(req.body?.eventId || '').trim().slice(0, 128);
      if (!eventId || eventId === 'semua') {
        res.status(400).json({ error: 'ID kegiatan tidak valid.' });
        return;
      }

      const [state, directory] = await Promise.all([
        getQrAttendanceState(true),
        fetchSatuHwDirectory(true)
      ]);

      // Prevent non-admin users from claiming pre-existing activities created by other members/admins
      if (!sessionUser.isAdmin) {
        const existingOwner = (state.activityOwners || []).find(
          (o) => String(o.eventId || '').trim() === eventId
        );
        if (existingOwner) {
          const sameId = Boolean(sessionUser.userId && existingOwner.ownerId) &&
            existingOwner.ownerId.trim().toLowerCase() === sessionUser.userId.trim().toLowerCase();
          const sameEmail = Boolean(sessionUser.email && existingOwner.ownerEmail) &&
            existingOwner.ownerEmail.trim().toLowerCase() === sessionUser.email.trim().toLowerCase();
          if (!sameId && !sameEmail) {
            res.status(403).json({ error: 'Kegiatan ini sudah dimiliki oleh anggota lain.' });
            return;
          }
        } else {
          const existingSheetAct = directory.activities.find(
            (a) => extractFieldCI(a, ['id']) === eventId
          );
          if (existingSheetAct && !matchesVerifiedEventOwner(sessionUser, eventId, state, directory.activities)) {
            res.status(403).json({ error: 'Anda tidak dapat mengklaim kepemilikan kegiatan yang sudah dibuat pihak lain.' });
            return;
          }
        }
      }

      const ownerOrgCode = String(req.body?.ownerOrgCode || '').trim().slice(0, 32);
      const ownerOrgName = String(req.body?.ownerOrgName || '').trim().slice(0, 160);
      const outcome = await registerActivityOwnerRecord(
        {
          eventId,
          ownerId: sessionUser.userId,
          ownerEmail: sessionUser.email,
          ownerName: sessionUser.displayName,
          ownerOrgCode: ownerOrgCode || undefined,
          ownerOrgName: ownerOrgName || undefined
        },
        false
      );

      if (!outcome.ok) {
        res.status(403).json({ error: 'Kegiatan ini sudah terdaftar milik anggota lain.' });
        return;
      }
      res.json({ ok: true, record: outcome.record, sheetSynced: Boolean(outcome.sheetSynced) });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Gagal mencatat kepemilikan kegiatan.' });
    }
  });

  router.delete('/activity-owner/:eventId', requireGptAuth, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const sessionUser = req.gptUser!;
      const eventId = String(req.params.eventId || '').trim().slice(0, 128);
      if (!eventId) {
        res.status(400).json({ error: 'ID kegiatan tidak valid.' });
        return;
      }
      const [state, directory] = await Promise.all([
        getQrAttendanceState(true),
        fetchSatuHwDirectory(true)
      ]);
      if (!canManageQrEvent(sessionUser, eventId, state, directory.activities)) {
        res.status(403).json({ error: 'Anda tidak berwenang menghapus data kegiatan ini.' });
        return;
      }
      const result = await removeActivityOwnerRecord(eventId);
      res.json({ ok: true, removed: result.removed, sheetSynced: result.sheetSynced });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Gagal menghapus data kepemilikan kegiatan.' });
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
        fetchSatuHwDirectory(req.query.refresh === '1')
      ]);

      const isTrainingOnlyRecord = (act: Record<string, unknown>): boolean => {
        const cat = extractFieldCI(act, ['kategori', 'category']).toLowerCase();
        return cat === 'pelatihan' || cat === 'kegiatan pelatihan' || cat === 'diklat';
      };

      const normTitle = (s: string): string =>
        s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

      // Index ONLY existing non-training activities currently present in the database
      const activityById = new Map<string, Record<string, unknown>>();
      const activityByTitle = new Map<string, Record<string, unknown>>();
      for (const act of directory.activities) {
        if (!act || isTrainingOnlyRecord(act)) continue;
        const id = extractFieldCI(act, ['id']);
        const title = extractFieldCI(act, ['namaKegiatan', 'title']);
        if (id) activityById.set(id, act);
        if (title) activityByTitle.set(normTitle(title), act);
      }

      // Resolve member KTA and phone from directory / QR table for accurate participant matching
      const matchedSheetMember = directory.members.find((m) => {
        const mId = extractFieldCI(m, ['id', 'userId']);
        const mEmail = extractFieldCI(m, ['email', 'alamatEmail', 'E-mail']).toLowerCase();
        return (mId && mId === sessionUser.userId) || (cleanEmail && mEmail === cleanEmail);
      });
      const memberQr = state.memberQrs.find(
        (q) => String(q.memberId) === String(sessionUser.userId) || (cleanEmail && q.memberEmail.toLowerCase() === cleanEmail)
      );
      const memberKtaRaw =
        (memberQr && isValidKtaValue(memberQr.ktaNumber) ? memberQr.ktaNumber : '') ||
        extractValidKta(matchedSheetMember) ||
        '';
      const memberKta = memberKtaRaw.trim().toLowerCase();
      const memberCanonicalKta = canonicalKtaKey(memberKtaRaw);
      const memberCanonicalKtaSet = new Set(extractAllCanonicalKtas(matchedSheetMember, [memberQr?.ktaNumber]));
      const normPhone = (raw: string) => {
        let digits = String(raw || '').replace(/\D/g, '');
        if (digits.startsWith('0')) digits = digits.slice(1);
        else if (digits.startsWith('62')) digits = digits.slice(2);
        return digits;
      };
      const memberPhone = normPhone(extractFieldCI(matchedSheetMember, ['noHp', 'noWa', 'whatsapp']));

      const myAttendances = state.attendances.filter(
        (a) =>
          String(a.memberId) === String(sessionUser.userId) ||
          (cleanEmail && a.memberEmail && a.memberEmail.toLowerCase() === cleanEmail) ||
          memberCanonicalKtaSet.has(canonicalKtaKey(a.ktaNumber))
      );

      const historyMap = new Map<string, {
        eventId: string;
        eventName: string;
        eventDate: string;
        eventLocation: string;
        attendanceStatus: 'HADIR' | 'BELUM_HADIR' | 'IZIN';
        checkInTime: string;
        attendanceId?: string;
        ktaNumber?: string;
        nomorSuratPiagam?: string;
        piagamTemplateUrl?: string;
      }>();

      const getActPiagamMeta = (act: Record<string, unknown> | undefined) => ({
        nomorSuratPiagam: extractFieldCI(act, ['nomorSuratPiagam', 'nomorPiagam', 'noSuratPiagam']) || '',
        piagamTemplateUrl: extractFieldCI(act, ['piagamTemplateUrl', 'templatePiagamUrl', 'linkTemplatePiagam']) || ''
      });

      const pickFirstValidKta = (...vals: Array<string | undefined>): string => {
        for (const v of vals) {
          if (isValidKtaValue(v)) return normalizeKtaValue(v);
        }
        return '';
      };

      // 1. Always keep genuine direct attendance records (HADIR / IZIN)
      for (const att of myAttendances) {
        const matchedAct =
          activityById.get(att.eventId) ||
          (att.eventName ? activityByTitle.get(normTitle(att.eventName)) : undefined);
        const resolvedId = extractFieldCI(matchedAct, ['id']) || att.eventId;
        historyMap.set(resolvedId, {
          eventId: resolvedId,
          eventName: extractFieldCI(matchedAct, ['namaKegiatan', 'title']) || att.eventName,
          eventDate: extractFieldCI(matchedAct, ['tanggal']) || att.eventDate,
          eventLocation: extractFieldCI(matchedAct, ['lokasi']) || att.eventLocation || '-',
          attendanceStatus: att.attendanceStatus,
          checkInTime: att.checkInTime,
          attendanceId: att.attendanceId,
          ktaNumber: pickFirstValidKta(memberKtaRaw, att.ktaNumber),
          ...getActPiagamMeta(matchedAct)
        });
      }

      // 2. Include registered activities and cross-match their HADIR/IZIN attendance record
      let attendanceAutoLinked = false;
      for (const app of directory.activityApps) {
        const appRegId = extractFieldCI(app, ['id']);
        const appUserId = extractFieldCI(app, ['userId', 'memberId']);
        const appEmail = extractFieldCI(app, ['email']).toLowerCase();
        const appKtaRaw = extractValidKta(app);
        const appKta = appKtaRaw.toLowerCase();
        const appCanonicalKtas = extractAllCanonicalKtas(app);
        const appCanonicalKtaSet = new Set(appCanonicalKtas);
        const appPhone = normPhone(extractFieldCI(app, ['noHp', 'noWa']));

        const matchesKta =
          appCanonicalKtas.some((k) => memberCanonicalKtaSet.has(k)) ||
          (memberCanonicalKta && appCanonicalKtaSet.has(memberCanonicalKta)) ||
          (memberKta && memberKta.length >= 3 && appKta && appKta === memberKta);

        const isMine =
          (appUserId && String(appUserId) === String(sessionUser.userId)) ||
          (cleanEmail && appEmail && appEmail === cleanEmail) ||
          matchesKta ||
          (memberPhone && memberPhone.length >= 8 && appPhone && appPhone === memberPhone);
        if (!isMine) continue;

        const rawEventId = extractFieldCI(app, ['activityId', 'eventId']);
        const rawEventTitle = extractFieldCI(app, ['namaKegiatan', 'activityTitle']);
        const act =
          (rawEventId ? activityById.get(rawEventId) : undefined) ||
          (rawEventTitle ? activityByTitle.get(normTitle(rawEventTitle)) : undefined);

        const resolvedEventId = extractFieldCI(act, ['id']) || rawEventId;
        if (!resolvedEventId) continue;

        const normEventTitle = normTitle(extractFieldCI(act, ['namaKegiatan', 'title']) || rawEventTitle);

        // Find matching attendance record for this exact registration (handles manual registration linked by KTA or phone)
        const matchedAppAtt = state.attendances.find((att) => {
          const sameEvent =
            att.eventId === resolvedEventId ||
            (rawEventId && att.eventId === rawEventId) ||
            (normEventTitle && att.eventName && normTitle(att.eventName) === normEventTitle);
          if (!sameEvent) return false;
          const attMemberId = String(att.memberId ?? '').trim();
          const attEmail = String(att.memberEmail || '').trim().toLowerCase();
          const attKtaKey = canonicalKtaKey(att.ktaNumber);
          return (
            attMemberId === String(sessionUser.userId) ||
            (appUserId && attMemberId === String(appUserId)) ||
            (appRegId && attMemberId === String(appRegId)) ||
            (cleanEmail && attEmail === cleanEmail) ||
            (appEmail && attEmail === appEmail) ||
            (attKtaKey && (memberCanonicalKtaSet.has(attKtaKey) || appCanonicalKtaSet.has(attKtaKey)))
          );
        });

        const existingEntry = historyMap.get(resolvedEventId);
        if (matchedAppAtt) {
          // Persist auto-link when attendance still holds a synthetic guest ID
          const attMemberId = String(matchedAppAtt.memberId ?? '').trim();
          const isStrongAccountMatch =
            Boolean(appUserId && String(appUserId) === String(sessionUser.userId)) ||
            Boolean(cleanEmail && appEmail && appEmail === cleanEmail) ||
            matchesKta;
          if (
            isStrongAccountMatch &&
            !isSyntheticGuestUserId(String(sessionUser.userId)) &&
            (isSyntheticGuestUserId(attMemberId) || (!matchedAppAtt.memberEmail && cleanEmail))
          ) {
            matchedAppAtt.memberId = String(sessionUser.userId);
            if (cleanEmail) matchedAppAtt.memberEmail = cleanEmail;
            const resolvedKta = pickFirstValidKta(memberKtaRaw, matchedAppAtt.ktaNumber, appKtaRaw);
            if (resolvedKta) matchedAppAtt.ktaNumber = resolvedKta;
            attendanceAutoLinked = true;
          }

          if (!existingEntry || existingEntry.attendanceStatus !== 'HADIR') {
            historyMap.set(resolvedEventId, {
              eventId: resolvedEventId,
              eventName: extractFieldCI(act, ['namaKegiatan', 'title']) || rawEventTitle || matchedAppAtt.eventName,
              eventDate: extractFieldCI(act, ['tanggal']) || matchedAppAtt.eventDate || '-',
              eventLocation: extractFieldCI(act, ['lokasi']) || matchedAppAtt.eventLocation || '-',
              attendanceStatus: matchedAppAtt.attendanceStatus,
              checkInTime: matchedAppAtt.checkInTime,
              attendanceId: matchedAppAtt.attendanceId,
              ktaNumber: pickFirstValidKta(memberKtaRaw, matchedAppAtt.ktaNumber, appKtaRaw),
              ...getActPiagamMeta(act)
            });
          }
          continue;
        }

        // Skip orphaned/deleted activities that no longer exist in the current Activities list for BELUM_HADIR rows
        if (!act || existingEntry) continue;

        historyMap.set(resolvedEventId, {
          eventId: resolvedEventId,
          eventName: extractFieldCI(act, ['namaKegiatan', 'title']) || rawEventTitle,
          eventDate: extractFieldCI(act, ['tanggal']) || '-',
          eventLocation: extractFieldCI(act, ['lokasi']) || '-',
          attendanceStatus: 'BELUM_HADIR',
          checkInTime: '',
          ktaNumber: pickFirstValidKta(memberKtaRaw, appKtaRaw),
          ...getActPiagamMeta(act)
        });
      }

      if (attendanceAutoLinked) {
        try {
          await saveQrAttendanceState(state);
        } catch {
          // Non-fatal
        }
      }

      const items = Array.from(historyMap.values()).sort((a, b) => {
        if (a.attendanceStatus === 'HADIR' && b.attendanceStatus !== 'HADIR') return -1;
        if (b.attendanceStatus === 'HADIR' && a.attendanceStatus !== 'HADIR') return 1;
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

  // 5. ADMIN OR KWARDA/PTMA OWNER: Scan QR Code for Event Attendance (Server-side ownership + 6-point validation + rate limiting)
  router.post('/scan', requireGptAuth, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const adminUser = req.gptUser!;
      if (!adminUser.isAdmin && !adminUser.isKwardaPtma) {
        res.status(403).json({
          ok: false,
          code: 'FORBIDDEN',
          title: 'AKSES DITOLAK',
          message: 'Fitur Scan Presensi QR hanya dapat digunakan oleh Admin atau pembuat kegiatan Kwarda/PTMA.'
        });
        return;
      }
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

      if (!canManageQrEvent(adminUser, eventId, state, directory.activities)) {
        res.status(403).json({
          ok: false,
          code: 'FORBIDDEN',
          title: 'AKSES DITOLAK',
          message: 'Anda hanya dapat memindai presensi pada kegiatan yang Anda buat sendiri.'
        });
        return;
      }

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

  // 5b. ADMIN ONLY: Direct Check-In without QR Scan from Registered Participants (auto-matches KTA HW Jateng to HW Member account)
  const processSingleDirectCheckIn = async (params: {
    adminUser: NonNullable<AuthenticatedRequest['gptUser']>;
    scannerDevice: string;
    eventId: string;
    eventPayload: Record<string, unknown>;
    registrationId: string;
    ktaOverride: string;
    participantPayload: Record<string, unknown>;
    state: Awaited<ReturnType<typeof getQrAttendanceState>>;
    directory: Awaited<ReturnType<typeof fetchSatuHwDirectory>>;
    memberIndex: MemberDirectoryIndex;
  }): Promise<{ statusCode: number; payload: ScanValidationResponse }> => {
    const {
      adminUser,
      scannerDevice,
      eventId,
      eventPayload,
      registrationId,
      ktaOverride,
      participantPayload,
      directory,
      memberIndex
    } = params;

    const sheetEvent = directory.activities.find((a) => extractFieldCI(a, ['id']) === eventId);
    const effectiveEvent: Record<string, unknown> = sheetEvent || eventPayload;
    const eventName =
      extractFieldCI(effectiveEvent, ['namaKegiatan', 'title']) ||
      extractFieldCI(eventPayload, ['namaKegiatan', 'title']) ||
      'Kegiatan HW Jateng';
    const eventDate = extractFieldCI(effectiveEvent, ['tanggal']) || extractFieldCI(eventPayload, ['tanggal']);
    const eventLocation = extractFieldCI(effectiveEvent, ['lokasi']) || extractFieldCI(eventPayload, ['lokasi']);

    if (!effectiveEvent || Object.keys(effectiveEvent).length === 0 || !isEventActiveStatus(effectiveEvent)) {
      await appendScanAuditLog({
        eventId,
        eventName,
        memberId: '',
        memberName: extractFieldCI(participantPayload, ['namaLengkap', 'nama']),
        ktaNumber: ktaOverride || extractFieldCI(participantPayload, KTA_FIELD_KEYS),
        qrToken: 'DIRECT_ADMIN_CHECKIN',
        action: 'DIRECT_CHECKIN',
        result: 'REJECTED',
        reason: 'KEGIATAN SUDAH DITUTUP ATAU BELUM AKTIF',
        scannerAdminId: adminUser.userId,
        scannerAdminName: adminUser.displayName,
        scannerDevice
      });
      return {
        statusCode: 400,
        payload: {
          ok: false,
          code: 'EVENT_INACTIVE',
          title: 'KEGIATAN SUDAH DITUTUP ATAU BELUM AKTIF',
          message: `Presensi langsung untuk "${eventName}" tidak dapat diproses karena status kegiatan sudah ditutup / tidak aktif.`,
          event: { eventId, eventName, eventDate, eventLocation }
        }
      };
    }

    // Locate authoritative registration row from directory.activityApps when available
    const matchedReg = registrationId
      ? directory.activityApps.find(
          (app) =>
            extractFieldCI(app, ['id']) === registrationId &&
            (!eventId || extractFieldCI(app, ['activityId', 'eventId']) === eventId || !extractFieldCI(app, ['activityId', 'eventId']))
        )
      : undefined;

    const effectiveReg: Record<string, unknown> = {
      ...participantPayload,
      ...(matchedReg || {})
    };

    const regId = extractFieldCI(effectiveReg, ['id', 'registrationId']) || registrationId;
    const regUserId = extractFieldCI(effectiveReg, ['userId', 'memberId']);
    const regEmail = extractFieldCI(effectiveReg, ['email', 'alamatEmail']).toLowerCase();
    const regName = extractFieldCI(effectiveReg, ['namaLengkap', 'nama', 'memberName']);
    const regKta = normalizeKtaValue((isValidKtaValue(ktaOverride) ? ktaOverride : '') || extractValidKta(effectiveReg));

    if (!regName && !regId && !regKta) {
      return {
        statusCode: 400,
        payload: {
          ok: false,
          code: 'INVALID_INPUT',
          title: 'DATA PESERTA TIDAK LENGKAP',
          message: 'Data peserta terdaftar wajib dipilih terlebih dahulu.'
        }
      };
    }

    // Resolve official HW Member account (supports guest registration matched automatically via KTA HW Jateng)
    const resolved = resolveOfficialMember(
      {
        userId: regUserId,
        email: regEmail,
        ktaNumber: regKta,
        ktaCandidates: extractAllCanonicalKtas(effectiveReg, [ktaOverride])
      },
      memberIndex
    );

    const matchedSheet = resolved.matchedSheet;
    const matchedQr = resolved.matchedQr;
    const accountMatched = Boolean(matchedSheet || matchedQr);

    if (matchedSheet && !isMemberAccountActive(matchedSheet)) {
      const mName = extractFieldCI(matchedSheet, ['namaLengkap', 'nama']) || regName;
      const mKta = normalizeKtaValue(extractFieldCI(matchedSheet, KTA_FIELD_KEYS) || regKta);
      await appendScanAuditLog({
        eventId,
        eventName,
        memberId: extractFieldCI(matchedSheet, ['id', 'userId']) || regUserId,
        memberName: mName,
        ktaNumber: mKta,
        qrToken: 'DIRECT_ADMIN_CHECKIN',
        action: 'DIRECT_CHECKIN',
        result: 'REJECTED',
        reason: 'STATUS KEANGGOTAAN TIDAK AKTIF',
        scannerAdminId: adminUser.userId,
        scannerAdminName: adminUser.displayName,
        scannerDevice
      });
      return {
        statusCode: 403,
        payload: {
          ok: false,
          code: 'MEMBER_INACTIVE',
          title: 'STATUS KEANGGOTAAN TIDAK AKTIF',
          message: `Akun anggota ${mName} sedang nonaktif di database keanggotaan HW Jawa Tengah.`,
          accountMatched: true,
          matchedVia: resolved.matchedVia
        }
      };
    }

    const officialMemberId =
      extractFieldCI(matchedSheet, ['id', 'userId']) ||
      matchedQr?.memberId ||
      regUserId ||
      regId ||
      `reg-${Date.now()}`;
    const officialEmail =
      extractFieldCI(matchedSheet, ['email', 'alamatEmail', 'E-mail']).toLowerCase() ||
      (matchedQr?.memberEmail || '').toLowerCase() ||
      regEmail;
    const officialName =
      (accountMatched ? extractFieldCI(matchedSheet, ['namaLengkap', 'nama']) || matchedQr?.memberName : '') ||
      regName ||
      'Peserta Kegiatan';
    const officialKta = normalizeKtaValue(
      (accountMatched ? extractValidKta(matchedSheet) || (matchedQr && isValidKtaValue(matchedQr.ktaNumber) ? matchedQr.ktaNumber : '') : '') ||
      regKta
    );
    const officialMembershipType = matchedSheet
      ? formatMembershipLabel(matchedSheet)
      : matchedQr?.membershipType || extractFieldCI(effectiveReg, ['unsur', 'membershipType']) || 'Peserta Kegiatan';
    const officialKwarda =
      extractFieldCI(matchedSheet, ['asalKwarda', 'kwarda']) ||
      matchedQr?.kwarda ||
      extractFieldCI(effectiveReg, ['utusan', 'asalKwarda', 'kwarda', 'unsur']) ||
      '-';
    const officialQabilah =
      extractFieldCI(matchedSheet, ['qabilah', 'qabilahPtma', 'asalQabilah']) ||
      matchedQr?.qabilah ||
      extractFieldCI(effectiveReg, ['qabilahPtma', 'qabilah']) ||
      '-';

    const nowIso = new Date().toISOString();
    const syntheticQrRecord: MemberQrRecord = {
      memberId: officialMemberId,
      memberEmail: officialEmail,
      memberName: officialName,
      ktaNumber: officialKta || '-',
      qrToken: matchedQr?.qrToken || 'DIRECT_ADMIN_CHECKIN',
      qrStatus: matchedQr?.qrStatus || 'AKTIF',
      membershipType: officialMembershipType,
      kwarda: officialKwarda,
      qabilah: officialQabilah,
      createdAt: matchedQr?.createdAt || nowIso,
      updatedAt: nowIso
    };

    const deviceLabel = accountMatched
      ? resolved.matchedVia === 'KTA'
        ? 'Presensi Langsung Admin (KTA Cocok Akun HW)'
        : 'Presensi Langsung Admin (Akun HW Terhubung)'
      : 'Presensi Langsung Admin (Peserta Terdaftar)';

    const logReason = accountMatched
      ? resolved.matchedVia === 'KTA'
        ? `Presensi langsung dari Peserta Terdaftar — Nomor KTA (${officialKta}) cocok dan otomatis terekam valid di akun Anggota HW.`
        : 'Presensi langsung dari Peserta Terdaftar — terekam valid di akun Anggota HW.'
      : 'Presensi langsung dari Peserta Terdaftar (daftar tanpa login / KTA belum terhubung akun HW).';

    const result = await recordAtomicQrAttendance({
      eventId,
      eventName,
      eventDate,
      eventLocation,
      qrRecord: syntheticQrRecord,
      scannerAdminId: adminUser.userId,
      scannerAdminName: adminUser.displayName,
      scannerDevice: deviceLabel,
      action: 'DIRECT_CHECKIN',
      logReason,
      skipNotification: !accountMatched,
      alternateMemberIds: [regId, regUserId].filter(Boolean)
    });

    if ('existing' in result) {
      return {
        statusCode: 409,
        payload: {
          ok: false,
          code: 'ALREADY_CHECKED_IN',
          title: 'PESERTA SUDAH MELAKUKAN PRESENSI',
          message: `${officialName} sudah tercatat HADIR pada kegiatan ini sebelumnya.`,
          previousCheckInTime: result.existing.checkInTime,
          attendance: result.existing,
          accountMatched,
          matchedVia: resolved.matchedVia,
          member: {
            memberId: officialMemberId,
            memberName: officialName,
            ktaNumber: officialKta || '-',
            membershipType: officialMembershipType,
            kwarda: officialKwarda,
            qabilah: officialQabilah
          },
          event: { eventId, eventName, eventDate, eventLocation }
        }
      };
    }

    const successMessage = accountMatched
      ? resolved.matchedVia === 'KTA'
        ? `Presensi ${officialName} berhasil! Nomor KTA (${officialKta}) cocok dan kehadiran otomatis terekam valid pada akun Anggota HW.`
        : `Presensi ${officialName} berhasil dan otomatis terekam valid pada akun Anggota HW.`
      : `Presensi ${officialName} berhasil dicatat sebagai HADIR pada rekap kegiatan.`;

    return {
      statusCode: 200,
      payload: {
        ok: true,
        code: 'SUCCESS',
        title: 'PRESENSI LANGSUNG BERHASIL',
        message: successMessage,
        attendance: result.attendance,
        accountMatched,
        matchedVia: resolved.matchedVia,
        member: {
          memberId: result.attendance.memberId,
          memberName: result.attendance.memberName,
          ktaNumber: result.attendance.ktaNumber,
          membershipType: result.attendance.membershipType,
          kwarda: result.attendance.kwarda,
          qabilah: result.attendance.qabilah
        },
        event: { eventId, eventName, eventDate, eventLocation }
      }
    };
  };

  router.post('/admin/direct-checkin', requireGptAuth, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const adminUser = req.gptUser!;
      if (!adminUser.isAdmin && !adminUser.isKwardaPtma) {
        res.status(403).json({
          ok: false,
          code: 'FORBIDDEN',
          title: 'AKSES DITOLAK',
          message: 'Fitur Presensi Langsung hanya tersedia untuk Admin atau pembuat kegiatan Kwarda/PTMA.'
        });
        return;
      }
      const rateLimitKey = `direct-checkin:${adminUser.userId}:${req.ip || 'local'}`;
      const rl = checkUserRateLimit(rateLimitKey, 60, 60);
      if (!rl.allowed) {
        res.status(429).json({
          ok: false,
          code: 'RATE_LIMITED',
          title: 'TERLALU BANYAK PERMINTAAN',
          message: `Batas permintaan presensi tercapai. Coba lagi dalam ${rl.retryAfterSeconds} detik.`
        });
        return;
      }

      const eventId = String(req.body?.eventId || '').trim().slice(0, 128);
      const registrationId = String(req.body?.registrationId || '').trim().slice(0, 128);
      const ktaOverride = normalizeKtaValue(req.body?.ktaNumber);
      const eventPayload = (req.body?.event && typeof req.body.event === 'object' ? req.body.event : {}) as Record<string, unknown>;
      const participantPayload = (req.body?.participant && typeof req.body.participant === 'object' ? req.body.participant : {}) as Record<string, unknown>;
      const scannerDevice = getScannerDeviceLabel(req, req.body?.scannerDevice || 'Presensi Langsung Dasbor Admin');

      if (!eventId) {
        res.status(400).json({
          ok: false,
          code: 'INVALID_INPUT',
          title: 'KEGIATAN TIDAK VALID',
          message: 'Kegiatan tujuan wajib dipilih terlebih dahulu.'
        });
        return;
      }

      let [state, directory] = await Promise.all([
        getQrAttendanceState(false),
        fetchSatuHwDirectory(false)
      ]);
      if (!canManageQrEvent(adminUser, eventId, state, directory.activities)) {
        res.status(403).json({
          ok: false,
          code: 'FORBIDDEN',
          title: 'AKSES DITOLAK',
          message: 'Anda hanya dapat mencatat presensi pada kegiatan yang Anda buat sendiri.'
        });
        return;
      }
      let memberIndex = buildMemberDirectoryIndex(directory.members, state.memberQrs);

      // If KTA is supplied and not found in cached directory, pull fresh directory once
      const candidateKta = canonicalKtaKey(ktaOverride || extractFieldCI(participantPayload, KTA_FIELD_KEYS));
      if (candidateKta && !memberIndex.sheetByKta.has(candidateKta) && !memberIndex.qrByKta.has(candidateKta)) {
        [state, directory] = await Promise.all([
          getQrAttendanceState(true),
          fetchSatuHwDirectory(true)
        ]);
        memberIndex = buildMemberDirectoryIndex(directory.members, state.memberQrs);
      }

      const outcome = await processSingleDirectCheckIn({
        adminUser,
        scannerDevice,
        eventId,
        eventPayload,
        registrationId,
        ktaOverride,
        participantPayload,
        state,
        directory,
        memberIndex
      });

      res.status(outcome.statusCode).json(outcome.payload);
    } catch (err: any) {
      res.status(500).json({
        ok: false,
        code: 'INVALID_INPUT',
        title: 'GAGAL MEMPROSES PRESENSI LANGSUNG',
        message: err?.message || 'Terjadi kesalahan server saat mencatat presensi langsung.'
      });
    }
  });

  router.post('/admin/direct-checkin-bulk', requireGptAuth, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const adminUser = req.gptUser!;
      if (!adminUser.isAdmin && !adminUser.isKwardaPtma) {
        res.status(403).json({
          ok: false,
          error: 'Fitur Presensi Langsung Massal hanya tersedia untuk Admin atau pembuat kegiatan Kwarda/PTMA.'
        });
        return;
      }
      const rateLimitKey = `direct-checkin-bulk:${adminUser.userId}:${req.ip || 'local'}`;
      const rl = checkUserRateLimit(rateLimitKey, 15, 60);
      if (!rl.allowed) {
        res.status(429).json({
          ok: false,
          error: `Batas presensi massal tercapai. Coba lagi dalam ${rl.retryAfterSeconds} detik.`
        });
        return;
      }

      const rawItems = Array.isArray(req.body?.items) ? req.body.items : [];
      if (rawItems.length === 0 || rawItems.length > 100) {
        res.status(400).json({
          ok: false,
          error: 'Jumlah peserta presensi massal harus antara 1 hingga 100 peserta per proses.'
        });
        return;
      }

      const scannerDevice = getScannerDeviceLabel(req, 'Presensi Langsung Massal Admin');
      const [state, directory] = await Promise.all([
        getQrAttendanceState(false),
        fetchSatuHwDirectory(false)
      ]);

      // Verify ownership for every item in bulk request when caller is non-admin Kwarda/PTMA
      if (!adminUser.isAdmin) {
        for (const rawItem of rawItems) {
          const itemEvId = String((rawItem as any)?.eventId || req.body?.eventId || '').trim().slice(0, 128);
          if (!canManageQrEvent(adminUser, itemEvId, state, directory.activities)) {
            res.status(403).json({
              ok: false,
              error: 'Anda hanya dapat melakukan presensi massal pada kegiatan yang Anda buat sendiri.'
            });
            return;
          }
        }
      }

      const memberIndex = buildMemberDirectoryIndex(directory.members, state.memberQrs);

      let succeeded = 0;
      let alreadyCheckedIn = 0;
      let matchedAccounts = 0;
      let failed = 0;
      const results: Array<{ registrationId: string; memberName: string; ok: boolean; code: string; accountMatched?: boolean; message: string }> = [];

      for (const rawItem of rawItems) {
        if (!rawItem || typeof rawItem !== 'object') {
          failed += 1;
          continue;
        }
        const item = rawItem as Record<string, unknown>;
        const eventId = String(item.eventId || req.body?.eventId || '').trim().slice(0, 128);
        const registrationId = String(item.registrationId || '').trim().slice(0, 128);
        const ktaOverride = normalizeKtaValue(item.ktaNumber);
        const eventPayload = (item.event && typeof item.event === 'object' ? item.event : req.body?.event && typeof req.body.event === 'object' ? req.body.event : {}) as Record<string, unknown>;
        const participantPayload = (item.participant && typeof item.participant === 'object' ? item.participant : {}) as Record<string, unknown>;

        if (!eventId) {
          failed += 1;
          continue;
        }

        const outcome = await processSingleDirectCheckIn({
          adminUser,
          scannerDevice,
          eventId,
          eventPayload,
          registrationId,
          ktaOverride,
          participantPayload,
          state,
          directory,
          memberIndex
        });

        if (outcome.payload.ok) {
          succeeded += 1;
          if (outcome.payload.accountMatched) matchedAccounts += 1;
        } else if (outcome.payload.code === 'ALREADY_CHECKED_IN') {
          alreadyCheckedIn += 1;
        } else {
          failed += 1;
        }

        results.push({
          registrationId,
          memberName: outcome.payload.member?.memberName || extractFieldCI(participantPayload, ['namaLengkap', 'nama']) || '-',
          ok: outcome.payload.ok,
          code: outcome.payload.code,
          accountMatched: outcome.payload.accountMatched,
          message: outcome.payload.message
        });
      }

      res.json({
        ok: true,
        succeeded,
        alreadyCheckedIn,
        matchedAccounts,
        failed,
        results
      });
    } catch (err: any) {
      res.status(500).json({ ok: false, error: err?.message || 'Gagal memproses presensi langsung massal.' });
    }
  });

  // 5c. ADMIN OR KWARDA/PTMA OWNER: Cancel / Undo Check-In (reverts status back to BELUM_HADIR and logs audit trail)
  router.post('/admin/cancel-checkin', requireGptAuth, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const adminUser = req.gptUser!;
      if (!adminUser.isAdmin && !adminUser.isKwardaPtma) {
        res.status(403).json({
          ok: false,
          error: 'Anda tidak memiliki hak akses untuk membatalkan presensi peserta.'
        });
        return;
      }
      const rateLimitKey = `cancel-checkin:${adminUser.userId}:${req.ip || 'local'}`;
      const rl = checkUserRateLimit(rateLimitKey, 60, 60);
      if (!rl.allowed) {
        res.status(429).json({
          ok: false,
          error: `Terlalu banyak permintaan pembatalan presensi. Coba lagi dalam ${rl.retryAfterSeconds} detik.`
        });
        return;
      }

      const eventId = String(req.body?.eventId || '').trim().slice(0, 128);
      const attendanceId = String(req.body?.attendanceId || '').trim().slice(0, 128);
      const memberId = String(req.body?.memberId || '').trim().slice(0, 128);
      const registrationId = String(req.body?.registrationId || '').trim().slice(0, 128);
      const memberEmail = String(req.body?.memberEmail || '').trim().toLowerCase().slice(0, 160);
      const memberName = String(req.body?.memberName || '').trim().slice(0, 160);
      const ktaNumber = normalizeKtaValue(req.body?.ktaNumber);
      const reason = String(req.body?.reason || '').trim().slice(0, 240);
      const scannerDevice = getScannerDeviceLabel(req, req.body?.scannerDevice || 'Pembatalan Presensi Dasbor Admin');

      if (!eventId && !attendanceId) {
        res.status(400).json({
          ok: false,
          error: 'Data presensi yang akan dibatalkan tidak lengkap.'
        });
        return;
      }

      if (!adminUser.isAdmin) {
        const [state, directory] = await Promise.all([
          getQrAttendanceState(false),
          fetchSatuHwDirectory(false)
        ]);
        const targetAtt = attendanceId
          ? state.attendances.find((a) => String(a.attendanceId || '').trim() === attendanceId)
          : undefined;
        const resolvedEventId = String(targetAtt?.eventId || eventId || '').trim();
        if (!canManageQrEvent(adminUser, resolvedEventId, state, directory.activities)) {
          res.status(403).json({
            ok: false,
            error: 'Anda hanya dapat membatalkan presensi pada kegiatan yang Anda buat sendiri.'
          });
          return;
        }
      }

      const outcome = await cancelAtomicQrAttendance({
        eventId,
        attendanceId,
        memberId,
        memberEmail,
        memberName,
        ktaNumber,
        alternateMemberIds: [registrationId].filter(Boolean),
        reason,
        scannerAdminId: adminUser.userId,
        scannerAdminName: adminUser.displayName,
        scannerDevice
      });

      if (outcome.cancelled === false) {
        res.status(404).json({
          ok: false,
          error: outcome.message
        });
        return;
      }

      res.json({
        ok: true,
        removedCount: outcome.removedCount,
        cancelledRecord: outcome.cancelledRecord,
        message: `Presensi ${outcome.cancelledRecord.memberName || memberName || 'peserta'} berhasil dibatalkan. Status kembali menjadi BELUM HADIR.`
      });
    } catch (err: any) {
      res.status(500).json({
        ok: false,
        error: err?.message || 'Gagal membatalkan presensi peserta.'
      });
    }
  });

  // 6. ADMIN OR KWARDA/PTMA OWNER: Attendance Recap with registered participants + realtime stats + KTA account match status
  router.get('/admin/recap', requireGptAuth, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const sessionUser = req.gptUser!;
      if (!sessionUser.isAdmin && !sessionUser.isKwardaPtma) {
        res.status(403).json({ error: 'Akses ditolak. Rekap presensi hanya untuk Admin atau pembuat kegiatan Kwarda/PTMA.' });
        return;
      }
      const eventId = String(req.query.eventId || '').trim();
      const forceRefresh = req.query.refresh === '1';
      const [state, directory] = await Promise.all([
        getQrAttendanceState(forceRefresh),
        fetchSatuHwDirectory(forceRefresh)
      ]);
      if (!canManageQrEvent(sessionUser, eventId, state, directory.activities)) {
        res.status(403).json({ error: 'Anda hanya dapat melihat rekap presensi pada kegiatan yang Anda buat sendiri.' });
        return;
      }

      const filteredAttendances = eventId && eventId !== 'semua'
        ? state.attendances.filter((a) => a.eventId === eventId)
        : state.attendances;

      const memberIndex = buildMemberDirectoryIndex(directory.members, state.memberQrs);

      const registeredForEvent = eventId && eventId !== 'semua'
        ? directory.activityApps.filter((app) => extractFieldCI(app, ['activityId', 'eventId']) === eventId)
        : directory.activityApps;

      // Combine attendance records + registered participants who haven't checked in yet
      const rowMap = new Map<string, {
        attendanceId: string;
        registrationId?: string;
        eventId: string;
        eventName: string;
        memberId: string;
        memberEmail: string;
        memberName: string;
        ktaNumber: string;
        membershipType: string;
        kwarda: string;
        qabilah: string;
        noHp?: string;
        checkInTime: string;
        attendanceStatus: 'HADIR' | 'BELUM_HADIR' | 'IZIN';
        scannerAdminName: string;
        scannerDevice: string;
        isRegistered: boolean;
        accountMatched?: boolean;
        matchedVia?: 'USER_ID' | 'EMAIL' | 'KTA' | 'NONE';
      }>();

      const aliasToRowKey = new Map<string, string>();
      const registerAliases = (rowKey: string, evId: string, aliases: Array<string | undefined>) => {
        for (const a of aliases) {
          const clean = String(a || '').trim();
          if (clean) aliasToRowKey.set(`${evId}::${clean}`, rowKey);
        }
      };

      const registeredKeySet = new Set<string>();
      for (const app of registeredForEvent) {
        const appEventId = extractFieldCI(app, ['activityId', 'eventId']);
        const appRegId = extractFieldCI(app, ['id']);
        const appUserId = extractFieldCI(app, ['userId', 'memberId']);
        const appEmail = extractFieldCI(app, ['email']).toLowerCase();
        const appKtaRaw = extractValidKta(app);
        const appKtaCandidates = extractAllCanonicalKtas(app);
        const appKtaKey = canonicalKtaKey(appKtaRaw) || appKtaCandidates[0] || '';

        const resolved = resolveOfficialMember(
          { userId: appUserId, email: appEmail, ktaNumber: appKtaRaw, ktaCandidates: appKtaCandidates },
          memberIndex
        );
        const matchedMember = resolved.matchedSheet;
        const matchedQr = resolved.matchedQr;
        const accountMatched = Boolean(matchedMember || matchedQr);

        const resolvedMemberId =
          extractFieldCI(matchedMember, ['id', 'userId']) ||
          String(matchedQr?.memberId ?? '').trim() ||
          appUserId ||
          appRegId ||
          appEmail;
        if (!resolvedMemberId) continue;

        const resolvedEmail =
          extractFieldCI(matchedMember, ['email', 'alamatEmail', 'E-mail']).toLowerCase() ||
          (matchedQr?.memberEmail || '').toLowerCase() ||
          appEmail;
        const resolvedKta =
          normalizeKtaValue(
            extractValidKta(matchedMember) ||
            (matchedQr && isValidKtaValue(matchedQr.ktaNumber) ? matchedQr.ktaNumber : '') ||
            appKtaRaw
          ) || '-';
        const resolvedKtaKey = canonicalKtaKey(resolvedKta);

        const composite = `${appEventId}::${resolvedMemberId}`;
        registeredKeySet.add(composite);
        if (resolvedEmail) registeredKeySet.add(`${appEventId}::email:${resolvedEmail}`);
        if (resolvedKtaKey) registeredKeySet.add(`${appEventId}::kta:${resolvedKtaKey}`);
        for (const ck of appKtaCandidates) {
          registeredKeySet.add(`${appEventId}::kta:${ck}`);
        }
        if (appRegId) registeredKeySet.add(`${appEventId}::reg:${appRegId}`);

        rowMap.set(composite, {
          attendanceId: '',
          registrationId: appRegId,
          eventId: appEventId,
          eventName: extractFieldCI(app, ['namaKegiatan', 'activityTitle']),
          memberId: resolvedMemberId,
          memberEmail: resolvedEmail,
          memberName: extractFieldCI(app, ['namaLengkap', 'nama']) || extractFieldCI(matchedMember, ['namaLengkap', 'nama']) || matchedQr?.memberName || '-',
          ktaNumber: resolvedKta,
          membershipType: matchedMember
            ? formatMembershipLabel(matchedMember)
            : matchedQr?.membershipType || extractFieldCI(app, ['unsur']) || 'Peserta Kegiatan',
          kwarda: extractFieldCI(app, ['utusan', 'asalKwarda', 'unsur']) || extractFieldCI(matchedMember, ['asalKwarda']) || matchedQr?.kwarda || '-',
          qabilah: extractFieldCI(app, ['qabilahPtma', 'qabilah']) || extractFieldCI(matchedMember, ['qabilah']) || matchedQr?.qabilah || '-',
          noHp: extractFieldCI(app, ['noHp', 'noWa']),
          checkInTime: '',
          attendanceStatus: 'BELUM_HADIR',
          scannerAdminName: '',
          scannerDevice: '',
          isRegistered: true,
          accountMatched,
          matchedVia: resolved.matchedVia
        });

        registerAliases(composite, appEventId, [
          `id:${resolvedMemberId}`,
          appUserId ? `id:${appUserId}` : '',
          appRegId ? `id:${appRegId}` : '',
          appRegId ? `reg:${appRegId}` : '',
          resolvedEmail ? `email:${resolvedEmail}` : '',
          appEmail ? `email:${appEmail}` : '',
          resolvedKtaKey ? `kta:${resolvedKtaKey}` : '',
          appKtaKey ? `kta:${appKtaKey}` : '',
          ...appKtaCandidates.map((ck) => `kta:${ck}`)
        ]);
      }

      let attendanceAutoLinked = false;
      for (const att of filteredAttendances) {
        const attMemberId = String(att.memberId ?? '').trim();
        const attEmail = String(att.memberEmail || '').trim().toLowerCase();
        const attKtaKey = canonicalKtaKey(att.ktaNumber);
        const existingKey =
          aliasToRowKey.get(`${att.eventId}::id:${attMemberId}`) ||
          (attEmail ? aliasToRowKey.get(`${att.eventId}::email:${attEmail}`) : undefined) ||
          (attKtaKey ? aliasToRowKey.get(`${att.eventId}::kta:${attKtaKey}`) : undefined) ||
          `${att.eventId}::${attMemberId}`;

        const prevRow = rowMap.get(existingKey);
        const resolvedAttMember = resolveOfficialMember(
          {
            userId: attMemberId,
            email: attEmail || prevRow?.memberEmail,
            ktaNumber: isValidKtaValue(att.ktaNumber) ? att.ktaNumber : prevRow?.ktaNumber
          },
          memberIndex
        );
        const attMatchedSheet = resolvedAttMember.matchedSheet;
        const attMatchedQr = resolvedAttMember.matchedQr;
        const isAttLinked = Boolean(attMatchedSheet || attMatchedQr || prevRow?.accountMatched);
        const linkedMemberId =
          extractFieldCI(attMatchedSheet, ['id', 'userId']) ||
          String(attMatchedQr?.memberId ?? '').trim() ||
          (prevRow?.accountMatched ? prevRow.memberId : '') ||
          attMemberId;
        const linkedEmail =
          extractFieldCI(attMatchedSheet, ['email', 'alamatEmail', 'E-mail']).toLowerCase() ||
          (attMatchedQr?.memberEmail || '').toLowerCase() ||
          attEmail ||
          prevRow?.memberEmail ||
          '';
        const linkedKta =
          normalizeKtaValue(
            extractValidKta(attMatchedSheet) ||
            (attMatchedQr && isValidKtaValue(attMatchedQr.ktaNumber) ? attMatchedQr.ktaNumber : '') ||
            (isValidKtaValue(att.ktaNumber) ? att.ktaNumber : '') ||
            prevRow?.ktaNumber ||
            ''
          ) || '-';
        const linkedMembershipType = attMatchedSheet
          ? formatMembershipLabel(attMatchedSheet)
          : attMatchedQr?.membershipType || att.membershipType || prevRow?.membershipType || '-';

        // Automatically persist link when a previously unlinked attendance record now matches an official member
        if (
          (attMatchedSheet || attMatchedQr) &&
          linkedMemberId &&
          !isSyntheticGuestUserId(linkedMemberId) &&
          (isSyntheticGuestUserId(attMemberId) || (!attEmail && linkedEmail))
        ) {
          att.memberId = linkedMemberId;
          if (linkedEmail) att.memberEmail = linkedEmail;
          if (linkedKta && linkedKta !== '-') att.ktaNumber = linkedKta;
          if (linkedMembershipType && linkedMembershipType !== '-') att.membershipType = linkedMembershipType;
          attendanceAutoLinked = true;
        }

        const isReg =
          Boolean(prevRow?.isRegistered) ||
          registeredKeySet.has(`${att.eventId}::${attMemberId}`) ||
          registeredKeySet.has(`${att.eventId}::${linkedMemberId}`) ||
          (attEmail ? registeredKeySet.has(`${att.eventId}::email:${attEmail}`) : false) ||
          (attKtaKey ? registeredKeySet.has(`${att.eventId}::kta:${attKtaKey}`) : false);

        rowMap.set(existingKey, {
          attendanceId: att.attendanceId,
          registrationId: prevRow?.registrationId,
          eventId: att.eventId,
          eventName: att.eventName || prevRow?.eventName || '',
          memberId: linkedMemberId,
          memberEmail: linkedEmail,
          memberName: att.memberName || prevRow?.memberName || '-',
          ktaNumber: linkedKta,
          membershipType: linkedMembershipType,
          kwarda: att.kwarda || prevRow?.kwarda || '-',
          qabilah: att.qabilah || prevRow?.qabilah || '-',
          noHp: prevRow?.noHp,
          checkInTime: att.checkInTime,
          attendanceStatus: att.attendanceStatus,
          scannerAdminName: att.scannerAdminName,
          scannerDevice: att.scannerDevice,
          isRegistered: isReg,
          accountMatched: isAttLinked,
          matchedVia:
            resolvedAttMember.matchedVia !== 'NONE'
              ? resolvedAttMember.matchedVia
              : prevRow?.matchedVia || 'NONE'
        });
      }

      if (attendanceAutoLinked) {
        try {
          await saveQrAttendanceState(state);
        } catch {
          // Non-fatal: response already carries the auto-linked member data
        }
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

  // 9. ADMIN OR KWARDA/PTMA OWNER: Scan activity audit logs
  router.get('/admin/logs', requireGptAuth, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const sessionUser = req.gptUser!;
      if (!sessionUser.isAdmin && !sessionUser.isKwardaPtma) {
        res.status(403).json({ error: 'Akses ditolak.' });
        return;
      }
      const eventId = String(req.query.eventId || '').trim();
      const [state, directory] = await Promise.all([
        getQrAttendanceState(req.query.refresh === '1'),
        sessionUser.isAdmin ? Promise.resolve({ members: [], activities: [], activityApps: [] }) : fetchSatuHwDirectory(false)
      ]);
      if (!canManageQrEvent(sessionUser, eventId, state, directory.activities)) {
        res.status(403).json({ error: 'Anda hanya dapat melihat log presensi pada kegiatan yang Anda buat sendiri.' });
        return;
      }
      const items = eventId && eventId !== 'semua'
        ? state.logs.filter((l) => l.eventId === eventId)
        : state.logs;
      res.json({ items: items.slice(0, 200) });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Gagal memuat log presensi.' });
    }
  });

  // 10. SUPER ADMIN ONLY: Export complete QR Attendance state for JSON backup
  router.get('/admin/backup', requireGptAuth, requireGptAdmin, async (req: AuthenticatedRequest, res: Response) => {
    try {
      if (!req.gptUser?.isSuperAdmin) {
        res.status(403).json({ error: 'Hanya Super Admin yang dapat membackup data QR Presensi.' });
        return;
      }
      const state = await getQrAttendanceState(true);
      res.json({
        success: true,
        state: {
          memberQrs: Array.isArray(state.memberQrs) ? state.memberQrs : [],
          attendances: Array.isArray(state.attendances) ? state.attendances : [],
          notifications: Array.isArray(state.notifications) ? state.notifications : [],
          logs: Array.isArray(state.logs) ? state.logs : [],
          activityOwners: Array.isArray(state.activityOwners) ? state.activityOwners : []
        }
      });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Gagal mengambil backup data QR Presensi.' });
    }
  });

  // 11. SUPER ADMIN ONLY: Restore complete QR Attendance state from JSON backup
  router.post('/admin/restore', requireGptAuth, requireGptAdmin, async (req: AuthenticatedRequest, res: Response) => {
    try {
      if (!req.gptUser?.isSuperAdmin) {
        res.status(403).json({ error: 'Hanya Super Admin yang dapat merestore data QR Presensi.' });
        return;
      }
      const raw = req.body?.state ?? req.body;
      if (!raw || typeof raw !== 'object') {
        res.status(400).json({ error: 'Payload state QR Presensi tidak valid.' });
        return;
      }

      const currentState = await getQrAttendanceState(true);
      const nextState: QrAttendanceStateFile = {
        memberQrs: Array.isArray(raw.memberQrs) ? raw.memberQrs : [],
        attendances: Array.isArray(raw.attendances) ? raw.attendances : [],
        notifications: Array.isArray(raw.notifications) ? raw.notifications : [],
        logs: Array.isArray(raw.logs) ? raw.logs : [],
        activityOwners: Array.isArray(raw.activityOwners)
          ? raw.activityOwners
          : (Array.isArray(currentState.activityOwners) ? currentState.activityOwners : [])
      };

      await withAtomicLock('qr_attendance_full_restore', async () => {
        await saveQrAttendanceState(nextState);
      });

      res.json({
        success: true,
        counts: {
          memberQrs: nextState.memberQrs.length,
          attendances: nextState.attendances.length,
          notifications: nextState.notifications.length,
          logs: nextState.logs.length,
          activityOwners: (nextState.activityOwners || []).length
        }
      });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Gagal merestore data QR Presensi.' });
    }
  });

  return router;
}
