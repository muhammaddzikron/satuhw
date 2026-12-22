import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { getValidatedAppsScriptUrl } from '../articleSeo.ts';
import type {
  ActivityOwnerRecord,
  AttendanceNotificationRecord,
  AttendanceScanLog,
  CancelledAttendanceTombstone,
  EventAttendanceRecord,
  MemberQrRecord,
  QrAttendanceStateFile,
  QrCardStatus
} from './types.ts';

const LOCAL_STATE_PATH = path.resolve(process.cwd(), 'server/qrAttendance/.qr-attendance-state.json');
const TMP_STATE_PATH = path.join(os.tmpdir(), 'satuhw-qr-attendance-state.json');

let memoryState: QrAttendanceStateFile | null = null;
let loadedFromDisk = false;
let sheetPullTimestamp = 0;

// Per-key atomic lock to guarantee zero duplicate check-ins even under concurrent requests
const activeLocks = new Map<string, Promise<unknown>>();

export async function withAtomicLock<T>(key: string, fn: () => Promise<T>): Promise<T> {
  const prev = activeLocks.get(key) || Promise.resolve();
  let release!: () => void;
  const current = new Promise<void>((resolve) => {
    release = resolve;
  });
  const tail = prev.then(() => current);
  activeLocks.set(key, tail);
  await prev;
  try {
    return await fn();
  } finally {
    release();
    if (activeLocks.get(key) === tail) {
      activeLocks.delete(key);
    }
  }
}

export function generateOpaqueQrToken(): string {
  // Cryptographically strong opaque token (no PII, non-sequential, non-predictable)
  const raw = crypto.randomBytes(16).toString('base64url').replace(/[-_]/g, '').toUpperCase().slice(0, 20);
  return `HWJTG-${raw.slice(0, 5)}-${raw.slice(5, 10)}-${raw.slice(10, 15)}-${raw.slice(15, 20)}`;
}

export function isValidKtaValue(raw: unknown): boolean {
  const val = String(raw ?? '').trim();
  if (!val) return false;
  const lower = val.toLowerCase();
  if (val === '-' || lower === 'null' || lower === 'undefined' || lower === 'belum ada' || lower === 'n/a') {
    return false;
  }
  return val.length >= 3;
}

export function normalizeKtaValue(raw: unknown): string {
  return String(raw ?? '').trim().slice(0, 80);
}

export function canonicalKtaKey(raw: unknown): string {
  if (!isValidKtaValue(raw)) return '';
  const stripped = String(raw ?? '')
    .trim()
    .replace(/^'+/, '')
    .replace(/^(?:no\.?\s*)?(?:kta\s*(?:hw\s*(?:jateng|jawa\s*tengah)?\s*)?)[:#.\-\s]*/i, '');
  const clean = stripped.toUpperCase().replace(/[^A-Z0-9]/g, '');
  return clean.length >= 4 ? clean : '';
}

export function formatMembershipLabel(userLike: Record<string, unknown>): string {
  const roleMap: Record<string, string> = {
    superadmin: 'Super Admin',
    admin: 'Admin Kwarwil',
    diklat: 'Admin Diklat',
    umum: 'Anggota HW',
    umum_pandu: 'Anggota Pandu HW',
    jati1: 'Pelatih Jaya Melati 1',
    jayamelati1: 'Pelatih Jaya Melati 1',
    jati2: 'Pelatih Jaya Melati 2',
    jayamelati2: 'Pelatih Jaya Melati 2',
    jari1: 'Pelatih Jaya Matahari 1',
    jayamatahari1: 'Pelatih Jaya Matahari 1',
    jari2: 'Pelatih Jaya Matahari 2',
    jayamatahari2: 'Pelatih Jaya Matahari 2',
    jawi: 'Pelatih Jaya Pertiwi',
    jayapertiwi: 'Pelatih Jaya Pertiwi',
    sugli: 'Dewan Sugli',
    kwarda: 'Pengurus Kwarda',
    ptma: 'Qabilah PTMA',
    pelatih: 'Pelatih HW'
  };

  const golongan = String(userLike.golongan || '').trim();
  const activeRole = String(userLike.activeRole || userLike.role || '').trim().toLowerCase();
  const roleLabel = roleMap[activeRole] || (activeRole ? activeRole.toUpperCase() : 'Anggota Pandu HW');
  if (golongan && golongan.toLowerCase() !== 'dewasa' && golongan.toLowerCase() !== 'umum') {
    return `${roleLabel} · ${golongan}`;
  }
  return roleLabel;
}

export function isMemberAccountActive(memberRecord: Record<string, unknown> | null | undefined): boolean {
  if (!memberRecord) return false;
  const statusFields = [
    memberRecord.status,
    memberRecord.statusAktivasi,
    memberRecord.accountStatus
  ]
    .map((v) => String(v ?? '').trim().toLowerCase())
    .filter(Boolean);

  const blockedTokens = [
    'nonaktif',
    'non-aktif',
    'non aktif',
    'inactive',
    'suspended',
    'dibekukan',
    'blokir',
    'blocked',
    'ditolak',
    'rejected',
    'revoked',
    'deleted',
    'dihapus'
  ];

  for (const s of statusFields) {
    if (blockedTokens.some((b) => s === b || s.includes(b))) {
      return false;
    }
  }

  if (memberRecord.isActive === false) return false;
  return true;
}

export function isEventActiveStatus(eventRecord: Record<string, unknown> | null | undefined): boolean {
  if (!eventRecord) return false;
  const raw = String(eventRecord.status || 'Buka').trim().toLowerCase();
  const inactiveTokens = [
    'tutup',
    'closed',
    'selesai',
    'finished',
    'nonaktif',
    'non-aktif',
    'inactive',
    'draft',
    'belum aktif',
    'dibatalkan',
    'cancelled'
  ];
  return !inactiveTokens.some((t) => raw === t || raw.includes(t));
}

function emptyState(): QrAttendanceStateFile {
  return {
    memberQrs: [],
    attendances: [],
    notifications: [],
    logs: [],
    cancelledAttendances: [],
    activityOwners: []
  };
}

function isAttendanceSuppressedByTombstone(
  att: EventAttendanceRecord,
  tombstones: CancelledAttendanceTombstone[] | undefined
): boolean {
  if (!Array.isArray(tombstones) || tombstones.length === 0) return false;
  const attId = String(att.attendanceId || '').trim();
  const attEventId = String(att.eventId || '').trim();
  const attMemberId = String(att.memberId || '').trim();
  const attEmail = String(att.memberEmail || '').trim().toLowerCase();
  const attKtaKey = canonicalKtaKey(att.ktaNumber);
  const attTs = Date.parse(att.createdAt || att.checkInTime || '') || 0;

  return tombstones.some((t) => {
    if (!t) return false;
    if (attId && t.attendanceId && attId === String(t.attendanceId).trim()) {
      return true;
    }
    if (!attEventId || String(t.eventId || '').trim() !== attEventId) return false;
    const cancelTs = Date.parse(t.cancelledAt || '') || 0;
    if (attTs > 0 && cancelTs > 0 && attTs > cancelTs) return false;
    const tMemberId = String(t.memberId || '').trim();
    const tEmail = String(t.memberEmail || '').trim().toLowerCase();
    const tKtaKey = String(t.ktaKey || '').trim();
    if (attMemberId && tMemberId && attMemberId === tMemberId) return true;
    if (attEmail && tEmail && attEmail === tEmail) return true;
    if (attKtaKey && tKtaKey && attKtaKey === tKtaKey) return true;
    return false;
  });
}

async function readDiskState(): Promise<QrAttendanceStateFile> {
  for (const filePath of [LOCAL_STATE_PATH, TMP_STATE_PATH]) {
    try {
      const raw = await fs.readFile(filePath, 'utf8');
      const parsed = JSON.parse(raw) as Partial<QrAttendanceStateFile>;
      return {
        memberQrs: Array.isArray(parsed.memberQrs) ? parsed.memberQrs : [],
        attendances: Array.isArray(parsed.attendances) ? parsed.attendances : [],
        notifications: Array.isArray(parsed.notifications) ? parsed.notifications : [],
        logs: Array.isArray(parsed.logs) ? parsed.logs : [],
        cancelledAttendances: Array.isArray(parsed.cancelledAttendances) ? parsed.cancelledAttendances : [],
        activityOwners: Array.isArray(parsed.activityOwners) ? parsed.activityOwners : []
      };
    } catch {
      // try next path
    }
  }
  return emptyState();
}

async function writeDiskState(state: QrAttendanceStateFile): Promise<void> {
  const payload = JSON.stringify(state, null, 2);
  try {
    await fs.mkdir(path.dirname(LOCAL_STATE_PATH), { recursive: true });
    await fs.writeFile(LOCAL_STATE_PATH, payload, 'utf8');
    return;
  } catch {
    // Fallback to /tmp in read-only serverless runtimes
  }
  try {
    await fs.writeFile(TMP_STATE_PATH, payload, 'utf8');
  } catch {
    // In-memory state still remains authoritative for this runtime
  }
}

async function callAppsScriptGet(
  action: string,
  params: Record<string, string> = {},
  timeoutMs = 6000
): Promise<any | null> {
  const baseUrl = getValidatedAppsScriptUrl();
  if (!baseUrl) return null;
  try {
    const reqUrl = new URL(baseUrl);
    reqUrl.searchParams.set('action', action);
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== '') {
        reqUrl.searchParams.set(k, v);
      }
    });
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(reqUrl.toString(), {
        method: 'GET',
        redirect: 'follow',
        signal: controller.signal,
        headers: { Accept: 'application/json' }
      });
      if (!res.ok) return null;
      const data = await res.json();
      if (data && typeof data === 'object' && typeof (data as any).error === 'string') {
        // Apps Script hasn't been redeployed with new action yet — graceful fallback
        return null;
      }
      return data;
    } finally {
      clearTimeout(timer);
    }
  } catch {
    return null;
  }
}

async function callAppsScriptPost(action: string, payload: Record<string, unknown>): Promise<any | null> {
  const baseUrl = getValidatedAppsScriptUrl();
  if (!baseUrl) return null;
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 6500);
    try {
      const res = await fetch(baseUrl, {
        method: 'POST',
        redirect: 'follow',
        signal: controller.signal,
        headers: { 'Content-Type': 'text/plain;charset=utf-8', Accept: 'application/json' },
        body: JSON.stringify({ action, ...payload })
      });
      if (!res.ok) return null;
      const text = await res.text();
      try {
        const parsed = JSON.parse(text);
        if (parsed && typeof parsed.error === 'string' && parsed.error.includes('Action not found')) {
          return null;
        }
        return parsed;
      } catch {
        return null;
      }
    } finally {
      clearTimeout(timer);
    }
  } catch {
    return null;
  }
}

function mergeByKey<T>(base: T[], incoming: T[], getKey: (item: T) => string, preferIncoming = false): T[] {
  const map = new Map<string, T>();
  for (const item of base) {
    const k = getKey(item);
    if (k) map.set(k, item);
  }
  for (const item of incoming) {
    const k = getKey(item);
    if (!k) continue;
    if (preferIncoming || !map.has(k)) {
      map.set(k, item);
    }
  }
  return Array.from(map.values());
}

export async function getQrAttendanceState(forceRemoteRefresh = false): Promise<QrAttendanceStateFile> {
  if (!loadedFromDisk || !memoryState) {
    memoryState = await readDiskState();
    loadedFromDisk = true;
  }

  const now = Date.now();
  const shouldPull = forceRemoteRefresh || now - sheetPullTimestamp > 20_000;
  if (shouldPull) {
    sheetPullTimestamp = now;
    const [remoteQrs, remoteAtt, remoteNotifs, remoteLogs, remoteOwners] = await Promise.all([
      callAppsScriptGet('getAllMemberQrs'),
      callAppsScriptGet('getEventAttendance'),
      callAppsScriptGet('getAttendanceNotifications'),
      callAppsScriptGet('getAttendanceLogs'),
      callAppsScriptGet('getActivityOwners')
    ]);

    let changed = false;
    if (Array.isArray(remoteQrs) && remoteQrs.length > 0) {
      memoryState.memberQrs = mergeByKey(memoryState.memberQrs, remoteQrs as MemberQrRecord[], (q) => q.memberId, true);
      changed = true;
    }
    if (Array.isArray(remoteAtt) && remoteAtt.length > 0) {
      const activeRemoteAtt = (remoteAtt as EventAttendanceRecord[]).filter(
        (att) => !isAttendanceSuppressedByTombstone(att, memoryState?.cancelledAttendances)
      );
      memoryState.attendances = mergeByKey(
        memoryState.attendances,
        activeRemoteAtt,
        (a) => `${a.eventId}::${a.memberId}`,
        true
      );
      changed = true;
    }
    if (Array.isArray(remoteNotifs) && remoteNotifs.length > 0) {
      memoryState.notifications = mergeByKey(
        memoryState.notifications,
        remoteNotifs as AttendanceNotificationRecord[],
        (n) => n.notificationId,
        true
      );
      changed = true;
    }
    if (Array.isArray(remoteLogs) && remoteLogs.length > 0) {
      memoryState.logs = mergeByKey(memoryState.logs, remoteLogs as AttendanceScanLog[], (l) => l.logId, true);
      changed = true;
    }
    if (Array.isArray(remoteOwners) && remoteOwners.length > 0) {
      const normalizedOwners: ActivityOwnerRecord[] = (remoteOwners as any[])
        .map((o) => ({
          eventId: String(o?.eventId || '').trim(),
          ownerId: String(o?.ownerId || '').trim(),
          ownerEmail: String(o?.ownerEmail || '').trim().toLowerCase(),
          ownerName: String(o?.ownerName || 'Panitia HW').trim(),
          ownerOrgCode: o?.ownerOrgCode ? String(o.ownerOrgCode).trim() : undefined,
          ownerOrgName: o?.ownerOrgName ? String(o.ownerOrgName).trim() : undefined,
          createdAt: String(o?.createdAt || new Date().toISOString()).trim()
        }))
        .filter((o) => Boolean(o.eventId && (o.ownerId || o.ownerEmail)));
      if (normalizedOwners.length > 0) {
        memoryState.activityOwners = mergeByKey(
          memoryState.activityOwners || [],
          normalizedOwners,
          (o) => o.eventId,
          true
        );
        changed = true;
      }
    }
    if (changed) {
      await writeDiskState(memoryState);
    }
  }

  return memoryState;
}

export async function saveQrAttendanceState(state: QrAttendanceStateFile): Promise<void> {
  memoryState = state;
  loadedFromDisk = true;
  await writeDiskState(state);
}

// Authoritative directory fetches from existing SATU HW Google Spreadsheet
let directoryCache: {
  fetchedAt: number;
  members: Array<Record<string, unknown>>;
  activities: Array<Record<string, unknown>>;
  activityApps: Array<Record<string, unknown>>;
} | null = null;

export function invalidateSatuHwDirectoryCache(): void {
  directoryCache = null;
}

export async function fetchSatuHwDirectory(forceRefresh = false): Promise<{
  members: Array<Record<string, unknown>>;
  activities: Array<Record<string, unknown>>;
  activityApps: Array<Record<string, unknown>>;
}> {
  const now = Date.now();
  if (!forceRefresh && directoryCache && now - directoryCache.fetchedAt < 30_000) {
    return {
      members: directoryCache.members,
      activities: directoryCache.activities,
      activityApps: directoryCache.activityApps
    };
  }

  const [rawMembers, rawActivities, rawApps] = await Promise.all([
    callAppsScriptGet('getMembers', {}, 15_000),
    callAppsScriptGet('getActivities', {}, 15_000),
    callAppsScriptGet('getActivityApplications', {}, 15_000)
  ]);

  const toArray = (v: any): Array<Record<string, unknown>> => {
    if (Array.isArray(v)) return v;
    if (v && Array.isArray(v.data)) return v.data;
    if (v && Array.isArray(v.members)) return v.members;
    if (v && Array.isArray(v.activities)) return v.activities;
    return [];
  };

  const members = toArray(rawMembers);
  const activities = toArray(rawActivities);
  const activityApps = toArray(rawApps);

  directoryCache = {
    fetchedAt: now,
    members: members.length > 0 ? members : directoryCache?.members || [],
    activities: activities.length > 0 ? activities : directoryCache?.activities || [],
    activityApps: activityApps.length > 0 ? activityApps : directoryCache?.activityApps || []
  };

  return {
    members: directoryCache.members,
    activities: directoryCache.activities,
    activityApps: directoryCache.activityApps
  };
}

export async function upsertMemberQrRecord(input: {
  memberId: string;
  memberEmail: string;
  memberName: string;
  ktaNumber: string;
  membershipType: string;
  kwarda: string;
  qabilah: string;
  isAccountActive?: boolean;
}): Promise<{ record: MemberQrRecord | null; status: QrCardStatus; isNewlyGenerated: boolean }> {
  return withAtomicLock(`qr:${input.memberId}`, async () => {
    const state = await getQrAttendanceState(false);
    const nowIso = new Date().toISOString();
    const cleanEmail = input.memberEmail.trim().toLowerCase();
    const existingIdx = state.memberQrs.findIndex(
      (q) => q.memberId === input.memberId || (cleanEmail && q.memberEmail.toLowerCase() === cleanEmail)
    );
    const existing = existingIdx >= 0 ? state.memberQrs[existingIdx] : null;

    if (input.isAccountActive === false) {
      if (existing) {
        const updated: MemberQrRecord = {
          ...existing,
          memberName: input.memberName || existing.memberName,
          membershipType: input.membershipType || existing.membershipType,
          kwarda: input.kwarda || existing.kwarda,
          qabilah: input.qabilah || existing.qabilah,
          qrStatus: 'NONAKTIF',
          updatedAt: nowIso
        };
        state.memberQrs[existingIdx] = updated;
        await saveQrAttendanceState(state);
        void callAppsScriptPost('upsertMemberQr', updated as unknown as Record<string, unknown>);
        return { record: updated, status: 'NONAKTIF', isNewlyGenerated: false };
      }
      return { record: null, status: 'NONAKTIF', isNewlyGenerated: false };
    }

    if (!isValidKtaValue(input.ktaNumber)) {
      if (existing) {
        return { record: existing, status: 'BELUM_AKTIF', isNewlyGenerated: false };
      }
      return { record: null, status: 'BELUM_AKTIF', isNewlyGenerated: false };
    }

    const cleanKta = normalizeKtaValue(input.ktaNumber);

    if (existing) {
      // Preserve existing persistent QR token across profile edits!
      const effectiveStatus: QrCardStatus = existing.qrStatus === 'NONAKTIF' ? 'NONAKTIF' : 'AKTIF';
      const updated: MemberQrRecord = {
        ...existing,
        memberId: input.memberId || existing.memberId,
        memberEmail: cleanEmail || existing.memberEmail,
        memberName: input.memberName || existing.memberName,
        ktaNumber: cleanKta,
        membershipType: input.membershipType || existing.membershipType,
        kwarda: input.kwarda || existing.kwarda,
        qabilah: input.qabilah || existing.qabilah,
        qrStatus: effectiveStatus,
        updatedAt: nowIso
      };
      state.memberQrs[existingIdx] = updated;
      await saveQrAttendanceState(state);
      void callAppsScriptPost('upsertMemberQr', updated as unknown as Record<string, unknown>);
      return { record: updated, status: effectiveStatus, isNewlyGenerated: false };
    }

    // Generate brand-new unique opaque token (ensure uniqueness across all members)
    let token = generateOpaqueQrToken();
    const existingTokens = new Set(state.memberQrs.map((q) => q.qrToken));
    while (existingTokens.has(token)) {
      token = generateOpaqueQrToken();
    }

    const created: MemberQrRecord = {
      memberId: input.memberId,
      memberEmail: cleanEmail,
      memberName: input.memberName,
      ktaNumber: cleanKta,
      qrToken: token,
      qrStatus: 'AKTIF',
      membershipType: input.membershipType,
      kwarda: input.kwarda,
      qabilah: input.qabilah,
      createdAt: nowIso,
      updatedAt: nowIso
    };

    state.memberQrs.push(created);
    const logItem: AttendanceScanLog = {
      logId: `LOG-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
      eventId: '',
      eventName: '',
      memberId: created.memberId,
      memberName: created.memberName,
      ktaNumber: created.ktaNumber,
      qrToken: created.qrToken,
      action: 'QR_GENERATED',
      result: 'SUCCESS',
      reason: 'Kartu Anggota Digital aktif otomatis setelah Nomor KTA HW Jateng valid.',
      scannerAdminId: created.memberId,
      scannerAdminName: created.memberName,
      scannerDevice: 'SATU HW Portal',
      createdAt: nowIso
    };
    state.logs.unshift(logItem);
    state.logs = state.logs.slice(0, 1000);

    await saveQrAttendanceState(state);
    void callAppsScriptPost('upsertMemberQr', created as unknown as Record<string, unknown>);
    void callAppsScriptPost('logQrScanAttempt', logItem as unknown as Record<string, unknown>);
    return { record: created, status: 'AKTIF', isNewlyGenerated: true };
  });
}

export async function updateMemberQrStatusBySuperAdmin(input: {
  memberId: string;
  qrStatus?: 'AKTIF' | 'NONAKTIF';
  regenerateToken?: boolean;
  adminId: string;
  adminName: string;
  device: string;
}): Promise<MemberQrRecord | null> {
  return withAtomicLock(`qr:${input.memberId}`, async () => {
    const state = await getQrAttendanceState(false);
    const idx = state.memberQrs.findIndex((q) => q.memberId === input.memberId);
    if (idx === -1) return null;

    const nowIso = new Date().toISOString();
    const prev = state.memberQrs[idx];
    let nextToken = prev.qrToken;
    if (input.regenerateToken) {
      const existingTokens = new Set(state.memberQrs.map((q) => q.qrToken));
      nextToken = generateOpaqueQrToken();
      while (existingTokens.has(nextToken)) {
        nextToken = generateOpaqueQrToken();
      }
    }

    const nextStatus: QrCardStatus = input.qrStatus || prev.qrStatus;
    const updated: MemberQrRecord = {
      ...prev,
      qrToken: nextToken,
      qrStatus: nextStatus,
      updatedAt: nowIso
    };
    state.memberQrs[idx] = updated;

    const action = input.regenerateToken
      ? 'QR_REGENERATED'
      : nextStatus === 'NONAKTIF'
        ? 'QR_DEACTIVATED'
        : 'QR_ACTIVATED';

    const logItem: AttendanceScanLog = {
      logId: `LOG-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
      eventId: '',
      eventName: '',
      memberId: updated.memberId,
      memberName: updated.memberName,
      ktaNumber: updated.ktaNumber,
      qrToken: updated.qrToken,
      action,
      result: 'SUCCESS',
      reason:
        action === 'QR_REGENERATED'
          ? 'Token QR diperbarui oleh Super Admin.'
          : nextStatus === 'NONAKTIF'
            ? 'QR Anggota dinonaktifkan oleh Super Admin.'
            : 'QR Anggota diaktifkan kembali oleh Super Admin.',
      scannerAdminId: input.adminId,
      scannerAdminName: input.adminName,
      scannerDevice: input.device,
      createdAt: nowIso
    };
    state.logs.unshift(logItem);
    state.logs = state.logs.slice(0, 1000);

    await saveQrAttendanceState(state);
    void callAppsScriptPost('setMemberQrStatus', {
      memberId: updated.memberId,
      qrToken: updated.qrToken,
      qrStatus: updated.qrStatus,
      updatedAt: updated.updatedAt
    });
    void callAppsScriptPost('logQrScanAttempt', logItem as unknown as Record<string, unknown>);
    return updated;
  });
}

export async function appendScanAuditLog(log: Omit<AttendanceScanLog, 'logId' | 'createdAt'>): Promise<AttendanceScanLog> {
  const state = await getQrAttendanceState(false);
  const entry: AttendanceScanLog = {
    ...log,
    logId: `LOG-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
    createdAt: new Date().toISOString()
  };
  state.logs.unshift(entry);
  state.logs = state.logs.slice(0, 1000);
  await saveQrAttendanceState(state);
  void callAppsScriptPost('logQrScanAttempt', entry as unknown as Record<string, unknown>);
  return entry;
}

export async function recordAtomicQrAttendance(input: {
  eventId: string;
  eventName: string;
  eventDate: string;
  eventLocation: string;
  qrRecord: MemberQrRecord;
  scannerAdminId: string;
  scannerAdminName: string;
  scannerDevice: string;
  action?: 'SCAN_CHECKIN' | 'DIRECT_CHECKIN';
  logReason?: string;
  skipNotification?: boolean;
  alternateMemberIds?: string[];
}): Promise<
  | { duplicate: true; existing: EventAttendanceRecord }
  | { duplicate: false; attendance: EventAttendanceRecord; notification: AttendanceNotificationRecord | null }
> {
  const canonicalKta = canonicalKtaKey(input.qrRecord.ktaNumber);
  const lockIdentity = input.qrRecord.memberId || canonicalKta || input.qrRecord.memberEmail;
  const lockKey = `checkin:${input.eventId}::${lockIdentity}`;
  return withAtomicLock(lockKey, async () => {
    const state = await getQrAttendanceState(false);
    const cleanEmail = String(input.qrRecord.memberEmail || '').trim().toLowerCase();
    const idCandidates = new Set<string>(
      [input.qrRecord.memberId, ...(input.alternateMemberIds || [])]
        .map((v) => String(v || '').trim())
        .filter(Boolean)
    );

    const existing = state.attendances.find((a) => {
      if (a.eventId !== input.eventId || a.attendanceStatus !== 'HADIR') return false;
      if (a.memberId && idCandidates.has(a.memberId)) return true;
      if (cleanEmail && a.memberEmail && a.memberEmail.trim().toLowerCase() === cleanEmail) return true;
      if (canonicalKta && canonicalKtaKey(a.ktaNumber) === canonicalKta) return true;
      return false;
    });
    if (existing) {
      return { duplicate: true, existing };
    }

    const nowIso = new Date().toISOString();
    const attendance: EventAttendanceRecord = {
      attendanceId: `ATT-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
      eventId: input.eventId,
      eventName: input.eventName,
      eventDate: input.eventDate,
      eventLocation: input.eventLocation,
      memberId: input.qrRecord.memberId,
      memberEmail: cleanEmail,
      memberName: input.qrRecord.memberName,
      ktaNumber: input.qrRecord.ktaNumber,
      membershipType: input.qrRecord.membershipType,
      kwarda: input.qrRecord.kwarda,
      qabilah: input.qrRecord.qabilah,
      attendanceStatus: 'HADIR',
      checkInTime: nowIso,
      scannerAdminId: input.scannerAdminId,
      scannerAdminName: input.scannerAdminName,
      scannerDevice: input.scannerDevice,
      createdAt: nowIso
    };

    const formattedWib = new Intl.DateTimeFormat('id-ID', {
      day: '2-digit',
      month: 'long',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      timeZone: 'Asia/Jakarta'
    }).format(new Date(nowIso));

    const notification: AttendanceNotificationRecord | null = input.skipNotification
      ? null
      : {
          notificationId: `NOTIF-ATT-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
          memberId: input.qrRecord.memberId,
          memberEmail: cleanEmail,
          eventId: input.eventId,
          eventName: input.eventName,
          eventDate: input.eventDate,
          checkInTime: nowIso,
          title: 'Alhamdulillah, presensi Anda berhasil!',
          message: `Kehadiran Anda pada kegiatan "${input.eventName}"${input.eventDate ? ` (${input.eventDate})` : ''} telah tercatat pada ${formattedWib} WIB.`,
          notificationStatus: 'unread',
          createdAt: nowIso
        };

    // Attempt atomic write on Google Spreadsheet first when Apps Script is deployed
    const remoteRes = await callAppsScriptPost('recordQrAttendance', {
      attendance,
      ...(notification ? { notification } : {})
    });

    if (remoteRes && remoteRes.code === 'ALREADY_CHECKED_IN' && remoteRes.existing) {
      const remoteExisting = remoteRes.existing as EventAttendanceRecord;
      if (!isAttendanceSuppressedByTombstone(remoteExisting, state.cancelledAttendances)) {
        state.attendances.push(remoteExisting);
        await saveQrAttendanceState(state);
        return { duplicate: true, existing: remoteExisting };
      }
    }

    state.attendances.unshift(attendance);
    if (notification) {
      state.notifications.unshift(notification);
    }
    state.logs.unshift({
      logId: `LOG-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
      eventId: input.eventId,
      eventName: input.eventName,
      memberId: input.qrRecord.memberId,
      memberName: input.qrRecord.memberName,
      ktaNumber: input.qrRecord.ktaNumber,
      qrToken: input.qrRecord.qrToken,
      action: input.action || 'SCAN_CHECKIN',
      result: 'SUCCESS',
      reason: input.logReason || 'Presensi berhasil dicatat.',
      scannerAdminId: input.scannerAdminId,
      scannerAdminName: input.scannerAdminName,
      scannerDevice: input.scannerDevice,
      createdAt: nowIso
    });
    state.logs = state.logs.slice(0, 1000);

    await saveQrAttendanceState(state);
    return { duplicate: false, attendance, notification };
  });
}

export async function cancelAtomicQrAttendance(input: {
  eventId: string;
  attendanceId?: string;
  memberId?: string;
  memberEmail?: string;
  memberName?: string;
  ktaNumber?: string;
  alternateMemberIds?: string[];
  reason?: string;
  scannerAdminId: string;
  scannerAdminName: string;
  scannerDevice: string;
}): Promise<
  | { cancelled: false; message: string }
  | { cancelled: true; removedCount: number; cancelledRecord: EventAttendanceRecord }
> {
  const cleanEventId = String(input.eventId || '').trim();
  const cleanAttendanceId = String(input.attendanceId || '').trim();
  const cleanEmail = String(input.memberEmail || '').trim().toLowerCase();
  const cleanKtaKey = canonicalKtaKey(input.ktaNumber);
  const idCandidates = new Set<string>(
    [input.memberId, ...(input.alternateMemberIds || [])]
      .map((v) => String(v || '').trim())
      .filter(Boolean)
  );
  const lockIdentity = cleanAttendanceId || String(input.memberId || '').trim() || cleanKtaKey || cleanEmail || 'unknown';
  const lockKey = `checkin:${cleanEventId}::${lockIdentity}`;

  return withAtomicLock(lockKey, async () => {
    const state = await getQrAttendanceState(false);

    const matchesTarget = (a: EventAttendanceRecord): boolean => {
      if (cleanAttendanceId && String(a.attendanceId || '').trim() === cleanAttendanceId) return true;
      if (cleanEventId && String(a.eventId || '').trim() !== cleanEventId) return false;
      const aMemberId = String(a.memberId || '').trim();
      const aEmail = String(a.memberEmail || '').trim().toLowerCase();
      const aKtaKey = canonicalKtaKey(a.ktaNumber);
      if (aMemberId && idCandidates.has(aMemberId)) return true;
      if (cleanEmail && aEmail && aEmail === cleanEmail) return true;
      if (cleanKtaKey && aKtaKey && aKtaKey === cleanKtaKey) return true;
      return false;
    };

    const matchedRecords = state.attendances.filter(matchesTarget);
    if (matchedRecords.length === 0) {
      return {
        cancelled: false,
        message: 'Data presensi tidak ditemukan atau sudah dibatalkan sebelumnya.'
      };
    }

    const primary = matchedRecords[0];
    const nowIso = new Date().toISOString();

    state.attendances = state.attendances.filter((a) => !matchesTarget(a));

    // Remove corresponding attendance notifications for this event & member
    const allMemberIds = new Set<string>(Array.from(idCandidates));
    const allEmails = new Set<string>();
    if (cleanEmail) allEmails.add(cleanEmail);
    matchedRecords.forEach((rec) => {
      if (rec.memberId) allMemberIds.add(String(rec.memberId).trim());
      if (rec.memberEmail) allEmails.add(String(rec.memberEmail).trim().toLowerCase());
    });
    const effectiveEventId = cleanEventId || primary.eventId;

    state.notifications = state.notifications.filter((n) => {
      if (effectiveEventId && String(n.eventId || '').trim() !== effectiveEventId) return true;
      const nMemberId = String(n.memberId || '').trim();
      const nEmail = String(n.memberEmail || '').trim().toLowerCase();
      if (nMemberId && allMemberIds.has(nMemberId)) return false;
      if (nEmail && allEmails.has(nEmail)) return false;
      return true;
    });

    // Record tombstones so stale Apps Script reads cannot resurrect cancelled attendance
    const existingTombstones = Array.isArray(state.cancelledAttendances) ? state.cancelledAttendances : [];
    const newTombstones: CancelledAttendanceTombstone[] = matchedRecords.map((rec) => ({
      attendanceId: rec.attendanceId,
      eventId: rec.eventId || effectiveEventId,
      memberId: rec.memberId,
      memberEmail: String(rec.memberEmail || cleanEmail || '').trim().toLowerCase(),
      ktaKey: canonicalKtaKey(rec.ktaNumber || input.ktaNumber),
      cancelledAt: nowIso
    }));
    state.cancelledAttendances = [...newTombstones, ...existingTombstones].slice(0, 1000);

    const cancelReason =
      String(input.reason || '').trim().slice(0, 240) ||
      'Presensi dibatalkan oleh Admin (status dikembalikan ke BELUM HADIR).';

    const logItem: AttendanceScanLog = {
      logId: `LOG-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
      eventId: primary.eventId || effectiveEventId,
      eventName: primary.eventName || '',
      memberId: primary.memberId || String(input.memberId || ''),
      memberName: primary.memberName || String(input.memberName || ''),
      ktaNumber: primary.ktaNumber || String(input.ktaNumber || '-'),
      qrToken: 'ADMIN_CANCEL_CHECKIN',
      action: 'CANCEL_CHECKIN',
      result: 'SUCCESS',
      reason: cancelReason,
      scannerAdminId: input.scannerAdminId,
      scannerAdminName: input.scannerAdminName,
      scannerDevice: input.scannerDevice,
      createdAt: nowIso
    };
    state.logs.unshift(logItem);
    state.logs = state.logs.slice(0, 1000);

    await saveQrAttendanceState(state);

    // Sync cancellation & audit log to Google Spreadsheet (best-effort when Apps Script is deployed)
    await callAppsScriptPost('cancelQrAttendance', {
      attendanceId: primary.attendanceId || cleanAttendanceId,
      eventId: primary.eventId || effectiveEventId,
      memberId: primary.memberId || String(input.memberId || ''),
      memberEmail: primary.memberEmail || cleanEmail,
      ktaNumber: primary.ktaNumber || String(input.ktaNumber || ''),
      alternateMemberIds: Array.from(allMemberIds)
    });
    void callAppsScriptPost('logQrScanAttempt', logItem as unknown as Record<string, unknown>);

    return {
      cancelled: true,
      removedCount: matchedRecords.length,
      cancelledRecord: primary
    };
  });
}

export async function markMemberNotificationRead(
  notificationId: string,
  memberId: string,
  memberEmail: string
): Promise<boolean> {
  const state = await getQrAttendanceState(false);
  const cleanEmail = memberEmail.trim().toLowerCase();
  const target = state.notifications.find(
    (n) =>
      n.notificationId === notificationId &&
      (n.memberId === memberId || (cleanEmail && n.memberEmail.toLowerCase() === cleanEmail))
  );
  if (!target) return false;
  target.notificationStatus = 'read';
  await saveQrAttendanceState(state);
  void callAppsScriptPost('markAttendanceNotificationRead', { notificationId });
  return true;
}

export async function registerActivityOwnerRecord(
  input: Omit<ActivityOwnerRecord, 'createdAt'> & { createdAt?: string },
  allowOverwrite = false
): Promise<{ ok: boolean; record?: ActivityOwnerRecord; existing?: ActivityOwnerRecord; sheetSynced?: boolean }> {
  const cleanEventId = String(input.eventId || '').trim();
  if (!cleanEventId) return { ok: false };
  return withAtomicLock(`activity_owner:${cleanEventId}`, async () => {
    const state = await getQrAttendanceState(false);
    const list = Array.isArray(state.activityOwners) ? state.activityOwners : [];
    const idx = list.findIndex((r) => String(r.eventId || '').trim() === cleanEventId);
    const existing = idx >= 0 ? list[idx] : undefined;
    if (existing && !allowOverwrite) {
      const sameId =
        Boolean(input.ownerId && existing.ownerId) &&
        String(existing.ownerId).trim().toLowerCase() === String(input.ownerId).trim().toLowerCase();
      const sameEmail =
        Boolean(input.ownerEmail && existing.ownerEmail) &&
        String(existing.ownerEmail).trim().toLowerCase() === String(input.ownerEmail).trim().toLowerCase();
      if (!sameId && !sameEmail) {
        return { ok: false, existing };
      }
    }
    const record: ActivityOwnerRecord = {
      eventId: cleanEventId,
      ownerId: String(input.ownerId || '').trim().slice(0, 128),
      ownerEmail: String(input.ownerEmail || '').trim().toLowerCase().slice(0, 160),
      ownerName: String(input.ownerName || 'Panitia HW').trim().slice(0, 140),
      ownerOrgCode: input.ownerOrgCode ? String(input.ownerOrgCode).trim().slice(0, 32) : undefined,
      ownerOrgName: input.ownerOrgName ? String(input.ownerOrgName).trim().slice(0, 160) : undefined,
      createdAt: existing?.createdAt || input.createdAt || new Date().toISOString()
    };
    if (idx >= 0) {
      list[idx] = record;
    } else {
      list.unshift(record);
    }
    state.activityOwners = list;
    await saveQrAttendanceState(state);
    invalidateSatuHwDirectoryCache();

    const remoteRes = await callAppsScriptPost('upsertActivityOwner', {
      ...record,
      allowOverwrite
    });
    const sheetSynced = Boolean(remoteRes && (remoteRes.success === true || remoteRes.ok === true));
    return { ok: true, record, sheetSynced };
  });
}

export async function removeActivityOwnerRecord(eventId: string): Promise<{ removed: boolean; sheetSynced: boolean }> {
  const cleanEventId = String(eventId || '').trim();
  if (!cleanEventId) return { removed: false, sheetSynced: false };
  return withAtomicLock(`activity_owner:${cleanEventId}`, async () => {
    const state = await getQrAttendanceState(false);
    const list = Array.isArray(state.activityOwners) ? state.activityOwners : [];
    const next = list.filter((r) => String(r.eventId || '').trim() !== cleanEventId);
    const removed = next.length !== list.length;
    if (removed) {
      state.activityOwners = next;
      await saveQrAttendanceState(state);
    }
    invalidateSatuHwDirectoryCache();

    const remoteRes = await callAppsScriptPost('deleteActivityOwner', { eventId: cleanEventId });
    const sheetSynced = Boolean(remoteRes && (remoteRes.success === true || remoteRes.ok === true));
    return { removed, sheetSynced };
  });
}

// Helper for automated tests / verification isolation
export function resetQrAttendanceMemoryStateForTesting(): void {
  memoryState = emptyState();
  loadedFromDisk = true;
  sheetPullTimestamp = Date.now();
}
