import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  setDoc,
  type Unsubscribe,
} from 'firebase/firestore';
import {
  db,
  handleFirestoreError,
  isFirestoreQuotaError,
  isFirestoreQuotaPaused,
  markFirestoreQuotaExceeded,
  OperationType,
} from '../lib/firebase';
import {
  TravelApprovalStatus,
  TravelOfficerRole,
  TravelParticipantOption,
  TravelPermitAuditEntry,
  TravelPermitRecord,
  TravelPermitStatus,
  computeDurationMinutes,
  getCurrentWibIso,
  getTodayWibDate,
  isPermitActive,
  parseIsoTimestampMs,
} from '../types/travelBook';
import {
  resolveCanonicalParticipantId,
  resolveCanonicalTrainingId,
  slugifyEvaluationKey,
} from './trainerEvaluationService';
import {
  doesTrainingAppMatchActivity,
  getUnifiedParticipantIdentity,
  isLegacySoloTrainingParticipant,
} from '../utils/trainingUtils';
import { createSpreadsheetRealtimeChannel } from './trainingRealtimeService';
import {
  TRAVEL_BOOK_SYNC_CHANNEL,
  ensureAutoFlushListeners,
  fetchTravelPermitsFromSheets,
  flushPendingTrainingSpreadsheetWrites,
  pushTravelPermitToSheets,
  pushTravelPermitsBatchToSheets,
} from './trainingSpreadsheetSync';

export const TRAVEL_PERMITS_COLLECTION = 'training_travel_permits';
export const TRAVEL_PERMITS_EVENT = 'training_travel_permits_updated';
const LOCAL_CACHE_KEY = 'hw_training_travel_permits_cache_v1';

let memoryCache: TravelPermitRecord[] = [];
const inFlightKeys = new Set<string>();
const sessionMirroredIds = new Set<string>();

export interface TravelOfficerActor {
  id: string;
  name: string;
  role: TravelOfficerRole;
}

const ADMIN_ROLES: TravelOfficerRole[] = ['superadmin', 'admin', 'diklat', 'admin_pandu'];

export const isTravelAdminRole = (role?: string | null): boolean => {
  const r = String(role || '').toLowerCase().trim() as TravelOfficerRole;
  return ADMIN_ROLES.includes(r);
};

export const canActorApproveTravelPermit = (
  role: TravelOfficerRole,
  assistantCanApprove: boolean
): boolean => {
  if (isTravelAdminRole(role)) return true;
  if (role === 'pelatih') return true;
  if (role === 'asisten_pelatih') return Boolean(assistantCanApprove);
  return false;
};

export const canActorConfirmDepartureOrReturn = (role: TravelOfficerRole): boolean => {
  return (
    isTravelAdminRole(role) ||
    role === 'pelatih' ||
    role === 'asisten_pelatih'
  );
};

export const resolveTravelOfficerRole = (
  user: any,
  isPelatihOnly: boolean,
  assignedTrainingEntries?: Array<{
    activityId?: string;
    activityName?: string;
    isPelatih?: boolean;
    isAsistenPelatih?: boolean;
  }>,
  targetTrainingId?: string,
  targetTrainingName?: string
): TravelOfficerRole => {
  if (!isPelatihOnly) {
    const raw = String(user?.role || '').toLowerCase().trim();
    if (raw === 'superadmin' || raw === 'super_admin' || raw === 'super admin') return 'superadmin';
    if (raw === 'diklat' || raw === 'admin_diklat') return 'diklat';
    if (raw === 'admin_pandu' || raw === 'pandu') return 'admin_pandu';
    return 'admin';
  }

  const entries = Array.isArray(assignedTrainingEntries) ? assignedTrainingEntries : [];
  if (targetTrainingId || targetTrainingName) {
    const targetSlug = targetTrainingId ? slugifyEvaluationKey(targetTrainingId, 100) : '';
    const targetNameLow = String(targetTrainingName || '').toLowerCase().trim();
    const matched = entries.find((e) => {
      const eSlug = e.activityId ? slugifyEvaluationKey(e.activityId, 100) : '';
      const eName = String(e.activityName || '').toLowerCase().trim();
      return (targetSlug && eSlug && eSlug === targetSlug) || (targetNameLow && eName && eName === targetNameLow);
    });
    if (matched) {
      return matched.isPelatih ? 'pelatih' : 'asisten_pelatih';
    }
  }

  if (entries.some((e) => e.isPelatih)) return 'pelatih';
  return 'asisten_pelatih';
};

export const isApprovedParticipantForTravel = (app: any): boolean => {
  if (!app || isLegacySoloTrainingParticipant(app)) return false;
  const st = String(app.status || '').toLowerCase().trim();
  if (
    st === 'deleted' ||
    st === 'rejected' ||
    st === 'ditolak' ||
    st === 'mengundurkan_diri' ||
    st === 'nonaktif'
  ) {
    return false;
  }
  return st === 'approved' || st === 'aktif' || st === 'terverifikasi' || st === 'disetujui';
};

/**
 * Extracts registered active participants from existing training_applications (no duplicate DB).
 */
export const buildRegisteredTravelParticipants = (options: {
  trainingApps: any[];
  trainingActivities: any[];
  memberLookupMap?: Map<string, any>;
}): TravelParticipantOption[] => {
  const { trainingApps, trainingActivities, memberLookupMap } = options;
  const result: TravelParticipantOption[] = [];
  const seen = new Set<string>();

  for (const app of trainingApps || []) {
    if (!isApprovedParticipantForTravel(app)) continue;

    const matchedActivity = (trainingActivities || []).find((a) =>
      doesTrainingAppMatchActivity(app, a)
    );
    const trainingProgramId = resolveCanonicalTrainingId(matchedActivity, app);
    const trainingProgramName = String(
      matchedActivity?.namaKegiatan ||
        app.pelatihanAkanDiikuti ||
        app.jenisPelatihan ||
        'Pelatihan HW'
    ).trim();
    const trainingJenjang = String(
      matchedActivity?.jenisPelatihan || app.jenisPelatihan || app.tingkatan || '-'
    ).trim();

    const idn = getUnifiedParticipantIdentity(app, memberLookupMap);
    const participantId = resolveCanonicalParticipantId(app, undefined);
    if (!participantId) continue;

    const dedupeKey = `${slugifyEvaluationKey(trainingProgramId, 80)}::${slugifyEvaluationKey(participantId, 80)}`;
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);

    const originParts = [idn.asalDaerah, idn.qabilah].filter(
      (v) => v && v !== '-' && String(v).trim().length > 0
    );
    const origin = originParts.length > 0 ? originParts.join(' · ') : '-';

    const phone = String(
      app.noWa ||
        app.noHp ||
        app.phone ||
        memberLookupMap?.get(String(app.userId || ''))?.noWa ||
        memberLookupMap?.get(String(app.email || '').toLowerCase().trim())?.noWa ||
        ''
    ).trim();

    result.push({
      participantId,
      appId: String(app.id || participantId),
      nama: idn.nama,
      registrationNo: idn.noKta || String(app.noKta || app.nomorKta || app.id || '-'),
      origin,
      trainingProgramId,
      trainingProgramName,
      trainingJenjang,
      phone,
      photo: idn.photo || undefined,
      rawApp: app,
    });
  }

  return result.sort((a, b) => a.nama.localeCompare(b.nama, 'id'));
};

const buildPermitId = (trainingProgramId: string, participantId: string): string => {
  const t = slugifyEvaluationKey(trainingProgramId, 28);
  const p = slugifyEvaluationKey(participantId, 28);
  const stamp = Date.now().toString(36);
  const rand = Math.random().toString(36).slice(2, 6);
  return `trv_${t}_${p}_${stamp}_${rand}`.replace(/[^a-zA-Z0-9_\-]/g, '_').slice(0, 140);
};

const safeParseJson = <T,>(val: unknown, fallback: T): T => {
  if (val === null || val === undefined) return fallback;
  if (typeof val === 'object') return val as T;
  if (typeof val === 'string') {
    const trimmed = val.trim();
    if (!trimmed) return fallback;
    try {
      return JSON.parse(trimmed) as T;
    } catch {
      return fallback;
    }
  }
  return fallback;
};

const normalizeStatus = (raw: unknown): TravelPermitStatus => {
  const s = String(raw || '').toLowerCase().trim();
  if (
    s === 'pending' ||
    s === 'approved' ||
    s === 'out' ||
    s === 'returned' ||
    s === 'rejected' ||
    s === 'cancelled'
  ) {
    return s;
  }
  return 'pending';
};

const normalizeApprovalStatus = (
  raw: unknown,
  status: TravelPermitStatus
): TravelApprovalStatus => {
  const s = String(raw || '').toLowerCase().trim();
  if (s === 'pending' || s === 'approved' || s === 'rejected') return s;
  if (status === 'approved' || status === 'out' || status === 'returned') return 'approved';
  if (status === 'rejected') return 'rejected';
  return 'pending';
};

const normalizeNullableStr = (val: unknown): string | null => {
  if (val === null || val === undefined) return null;
  const s = String(val).trim();
  return s.length > 0 ? s : null;
};

const normalizeNullableNum = (val: unknown): number | null => {
  if (val === null || val === undefined || val === '') return null;
  const n = Number(val);
  return Number.isFinite(n) && n >= 0 ? Math.round(n) : null;
};

export const normalizeTravelPermitRecord = (raw: any): TravelPermitRecord | null => {
  if (!raw || typeof raw !== 'object') return null;
  const id = String(raw.id || '').trim();
  const participantId = String(raw.participant_id || raw.participantId || '').trim();
  const trainingProgramId = String(raw.training_program_id || raw.trainingProgramId || '').trim();
  if (!id || !participantId || !trainingProgramId) return null;

  const status = normalizeStatus(raw.status);
  const approvalStatus = normalizeApprovalStatus(
    raw.approval_status || raw.approvalStatus,
    status
  );

  const actualDeparture = normalizeNullableStr(
    raw.actual_departure_time ?? raw.actualDepartureTime
  );
  const actualReturn = normalizeNullableStr(
    raw.actual_return_time ?? raw.actualReturnTime
  );
  let totalDuration = normalizeNullableNum(
    raw.total_duration_minutes ?? raw.totalDurationMinutes
  );
  if (totalDuration === null && actualDeparture && actualReturn) {
    totalDuration = computeDurationMinutes(actualDeparture, actualReturn);
  }

  const auditRaw = safeParseJson<any[]>(raw.audit_log ?? raw.auditLog, []);
  const audit_log: TravelPermitAuditEntry[] = Array.isArray(auditRaw)
    ? auditRaw
        .filter((e) => e && typeof e === 'object' && e.action && e.timestamp)
        .slice(-50)
        .map((e) => ({
          action: e.action,
          actor_id: String(e.actor_id || e.actorId || 'system'),
          actor_name: String(e.actor_name || e.actorName || 'Petugas'),
          actor_role: (e.actor_role || e.actorRole || 'admin') as TravelOfficerRole,
          timestamp: String(e.timestamp),
          ...(e.reason ? { reason: String(e.reason) } : {}),
          ...(e.summary ? { summary: String(e.summary) } : {}),
        }))
    : [];

  const createdAt =
    String(raw.created_at || raw.createdAt || '').trim() || getCurrentWibIso();
  const updatedAt =
    String(raw.updated_at || raw.updatedAt || '').trim() || createdAt;

  return {
    id,
    training_program_id: trainingProgramId,
    training_program_name: String(
      raw.training_program_name || raw.trainingProgramName || 'Pelatihan HW'
    ).trim(),
    training_jenjang: String(raw.training_jenjang || raw.trainingJenjang || '').trim(),
    participant_id: participantId,
    participant_app_id: String(raw.participant_app_id || raw.participantAppId || '').trim(),
    participant_name_snapshot: String(
      raw.participant_name_snapshot || raw.participantNameSnapshot || 'Peserta'
    ).trim(),
    participant_registration_no: String(
      raw.participant_registration_no || raw.participantRegistrationNo || '-'
    ).trim(),
    participant_origin: String(raw.participant_origin || raw.participantOrigin || '-').trim(),
    participant_phone: String(raw.participant_phone || raw.participantPhone || '').trim(),
    travel_date: String(raw.travel_date || raw.travelDate || getTodayWibDate()).trim(),
    destination: String(raw.destination || '').trim(),
    reason: String(raw.reason || '').trim(),
    departure_time: String(raw.departure_time || raw.departureTime || createdAt).trim(),
    estimated_return_time: String(
      raw.estimated_return_time || raw.estimatedReturnTime || createdAt
    ).trim(),
    actual_departure_time: actualDeparture,
    actual_return_time: actualReturn,
    total_duration_minutes: totalDuration,
    status,
    approval_status: approvalStatus,
    approved_by: normalizeNullableStr(raw.approved_by ?? raw.approvedBy),
    approved_by_name: normalizeNullableStr(raw.approved_by_name ?? raw.approvedByName),
    approved_at: normalizeNullableStr(raw.approved_at ?? raw.approvedAt),
    departure_confirmed_by: normalizeNullableStr(
      raw.departure_confirmed_by ?? raw.departureConfirmedBy
    ),
    departure_confirmed_by_name: normalizeNullableStr(
      raw.departure_confirmed_by_name ?? raw.departureConfirmedByName
    ),
    return_confirmed_by: normalizeNullableStr(
      raw.return_confirmed_by ?? raw.returnConfirmedBy
    ),
    return_confirmed_by_name: normalizeNullableStr(
      raw.return_confirmed_by_name ?? raw.returnConfirmedByName
    ),
    return_confirmed_at: normalizeNullableStr(
      raw.return_confirmed_at ?? raw.returnConfirmedAt
    ),
    notes: String(raw.notes || '').trim(),
    follow_up_note: String(raw.follow_up_note || raw.followUpNote || '').trim(),
    rejection_or_cancel_reason: String(
      raw.rejection_or_cancel_reason || raw.rejectionOrCancelReason || ''
    ).trim(),
    created_by: String(raw.created_by || raw.createdBy || 'system').trim(),
    created_by_name: String(raw.created_by_name || raw.createdByName || 'Petugas').trim(),
    created_by_role: (raw.created_by_role || raw.createdByRole || 'admin') as TravelOfficerRole,
    created_at: createdAt,
    updated_at: updatedAt,
    audit_log,
  };
};

const readLocalCache = (): TravelPermitRecord[] => {
  try {
    const raw = localStorage.getItem(LOCAL_CACHE_KEY);
    if (!raw) return memoryCache;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return memoryCache;
    const normalized = parsed
      .map(normalizeTravelPermitRecord)
      .filter((x): x is TravelPermitRecord => Boolean(x));
    memoryCache = normalized;
    return normalized;
  } catch {
    return memoryCache;
  }
};

const writeLocalCache = (items: TravelPermitRecord[]) => {
  memoryCache = items;
  try {
    localStorage.setItem(LOCAL_CACHE_KEY, JSON.stringify(items));
  } catch {
    // ignore storage quota errors
  }
};

const dispatchTravelUpdated = () => {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(TRAVEL_PERMITS_EVENT));
  }
};

const STATUS_WEIGHT: Record<TravelPermitStatus, number> = {
  pending: 1,
  approved: 2,
  out: 3,
  returned: 5,
  rejected: 4,
  cancelled: 4,
};

const mergePermitsNonDestructive = (
  sources: TravelPermitRecord[][]
): TravelPermitRecord[] => {
  const map = new Map<string, TravelPermitRecord>();

  for (const list of sources) {
    if (!Array.isArray(list)) continue;
    for (const item of list) {
      if (!item || !item.id) continue;
      const existing = map.get(item.id);
      if (!existing) {
        map.set(item.id, item);
        continue;
      }
      const exMs = parseIsoTimestampMs(existing.updated_at) ?? 0;
      const inMs = parseIsoTimestampMs(item.updated_at) ?? 0;
      if (inMs > exMs) {
        map.set(item.id, item);
      } else if (inMs === exMs && STATUS_WEIGHT[item.status] > STATUS_WEIGHT[existing.status]) {
        map.set(item.id, item);
      }
    }
  }

  return Array.from(map.values()).sort((a, b) => {
    const tA = parseIsoTimestampMs(a.actual_departure_time || a.departure_time || a.created_at) ?? 0;
    const tB = parseIsoTimestampMs(b.actual_departure_time || b.departure_time || b.created_at) ?? 0;
    return tB - tA;
  });
};

const upsertCacheRecord = (record: TravelPermitRecord) => {
  const current = readLocalCache();
  const merged = mergePermitsNonDestructive([current, [record]]);
  writeLocalCache(merged);
  dispatchTravelUpdated();
};

const sanitizeForFirestore = (record: TravelPermitRecord): Record<string, any> => {
  // Exact whitelist matching firestore.rules `validTravelPermit`
  return {
    id: record.id,
    training_program_id: record.training_program_id,
    training_program_name: record.training_program_name,
    training_jenjang: record.training_jenjang || '',
    participant_id: record.participant_id,
    participant_app_id: record.participant_app_id || '',
    participant_name_snapshot: record.participant_name_snapshot,
    participant_registration_no: record.participant_registration_no || '-',
    participant_origin: record.participant_origin || '-',
    participant_phone: record.participant_phone || '',
    travel_date: record.travel_date,
    destination: record.destination,
    reason: record.reason,
    departure_time: record.departure_time,
    estimated_return_time: record.estimated_return_time,
    actual_departure_time: record.actual_departure_time ?? null,
    actual_return_time: record.actual_return_time ?? null,
    total_duration_minutes: record.total_duration_minutes ?? null,
    status: record.status,
    approval_status: record.approval_status,
    approved_by: record.approved_by ?? null,
    approved_by_name: record.approved_by_name ?? null,
    approved_at: record.approved_at ?? null,
    departure_confirmed_by: record.departure_confirmed_by ?? null,
    departure_confirmed_by_name: record.departure_confirmed_by_name ?? null,
    return_confirmed_by: record.return_confirmed_by ?? null,
    return_confirmed_by_name: record.return_confirmed_by_name ?? null,
    return_confirmed_at: record.return_confirmed_at ?? null,
    notes: record.notes || '',
    follow_up_note: record.follow_up_note || '',
    rejection_or_cancel_reason: record.rejection_or_cancel_reason || '',
    created_by: record.created_by,
    created_by_name: record.created_by_name || 'Petugas',
    created_by_role: record.created_by_role || 'admin',
    created_at: record.created_at,
    updated_at: record.updated_at,
    audit_log: Array.isArray(record.audit_log) ? record.audit_log.slice(-50) : [],
  };
};

const persistRecordDual = async (record: TravelPermitRecord): Promise<TravelPermitRecord> => {
  const payload = sanitizeForFirestore(record);

  // 1. Update local cache immediately for instant UI responsiveness
  upsertCacheRecord(record);

  // 2. Write to Google Spreadsheet AND Firestore in parallel for true realtime persistence
  const firestorePromise = (async () => {
    if (isFirestoreQuotaPaused()) return;
    try {
      const ref = doc(db, TRAVEL_PERMITS_COLLECTION, record.id);
      await setDoc(ref, payload);
    } catch (err) {
      if (isFirestoreQuotaError(err)) {
        markFirestoreQuotaExceeded();
      } else {
        handleFirestoreError(err, OperationType.WRITE, `${TRAVEL_PERMITS_COLLECTION}/${record.id}`);
      }
    }
  })();

  const spreadsheetPromise = (async () => {
    try {
      const res = await pushTravelPermitToSheets(payload);
      if (res?.synced) {
        sessionMirroredIds.add(`${record.id}::${record.updated_at}`);
        travelBookSheetChannel.triggerImmediateRefresh();
      }
      return res;
    } catch {
      return { synced: false, queued: true };
    }
  })();

  await Promise.allSettled([firestorePromise, spreadsheetPromise]);

  return record;
};

const mirrorMissingToSheets = async (
  sourceRecords: TravelPermitRecord[],
  sheetRecords: TravelPermitRecord[] | null,
  forceAll = false
): Promise<{ synced: number; queued: number }> => {
  if (sheetRecords === null) return { synced: 0, queued: 0 };
  const sheetMap = new Map<string, TravelPermitRecord>();
  for (const s of sheetRecords) {
    sheetMap.set(s.id, s);
  }

  const toMirror: TravelPermitRecord[] = [];
  for (const rec of sourceRecords) {
    const guardKey = `${rec.id}::${rec.updated_at}`;
    if (!forceAll && sessionMirroredIds.has(guardKey)) continue;
    const existing = sheetMap.get(rec.id);
    const srcMs = parseIsoTimestampMs(rec.updated_at) ?? 0;
    const shMs = existing ? (parseIsoTimestampMs(existing.updated_at) ?? 0) : -1;
    if (!existing || srcMs > shMs + 1000) {
      sessionMirroredIds.add(guardKey);
      toMirror.push(rec);
    }
  }

  if (toMirror.length === 0) return { synced: 0, queued: 0 };

  const payloads = toMirror.map(sanitizeForFirestore);
  const res = await pushTravelPermitsBatchToSheets(payloads);
  if (res.synced > 0) {
    travelBookSheetChannel.triggerImmediateRefresh();
  }
  return res;
};

const fetchSheetPermits = async (): Promise<TravelPermitRecord[] | null> => {
  const raw = await fetchTravelPermitsFromSheets();
  if (!raw) return null;
  return raw
    .map(normalizeTravelPermitRecord)
    .filter((x): x is TravelPermitRecord => Boolean(x));
};

const fetchFirestorePermits = async (): Promise<TravelPermitRecord[]> => {
  if (isFirestoreQuotaPaused()) return [];
  try {
    const q = query(collection(db, TRAVEL_PERMITS_COLLECTION), limit(1000));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => normalizeTravelPermitRecord({ id: d.id, ...d.data() }))
      .filter((x): x is TravelPermitRecord => Boolean(x));
  } catch (err) {
    if (isFirestoreQuotaError(err)) {
      markFirestoreQuotaExceeded();
    }
    return [];
  }
};

const getLatestPermitById = async (permitId: string): Promise<TravelPermitRecord | null> => {
  const localHit = readLocalCache().find((p) => p.id === permitId) || null;
  if (!isFirestoreQuotaPaused()) {
    try {
      const snap = await getDoc(doc(db, TRAVEL_PERMITS_COLLECTION, permitId));
      if (snap.exists()) {
        const fsRec = normalizeTravelPermitRecord({ id: snap.id, ...snap.data() });
        if (fsRec) {
          if (!localHit) return fsRec;
          const fsMs = parseIsoTimestampMs(fsRec.updated_at) ?? 0;
          const lcMs = parseIsoTimestampMs(localHit.updated_at) ?? 0;
          return fsMs >= lcMs ? fsRec : localHit;
        }
      }
    } catch (err) {
      if (isFirestoreQuotaError(err)) {
        markFirestoreQuotaExceeded();
      }
    }
  }
  return localHit;
};

export interface CreateTravelPermitInput {
  participant: TravelParticipantOption;
  travel_date: string;
  departure_time: string;
  estimated_return_time: string;
  destination: string;
  reason: string;
  notes?: string;
  actor: TravelOfficerActor;
  approveAndDepartImmediately?: boolean;
  assistantCanApprove?: boolean;
}

const travelBookSheetChannel = createSpreadsheetRealtimeChannel<TravelPermitRecord[]>({
  channelName: TRAVEL_BOOK_SYNC_CHANNEL,
  intervalMs: 12000,
  windowEventNames: [TRAVEL_PERMITS_EVENT],
  storageKeys: [LOCAL_CACHE_KEY],
  readLocal: () => readLocalCache(),
  fetchRemote: async () => {
    const rows = await fetchSheetPermits();
    if (rows === null) return null;
    const merged = mergePermitsNonDestructive([readLocalCache(), rows]);
    writeLocalCache(merged);
    return merged;
  },
});

export const travelBookService = {
  async getAllPermits(): Promise<TravelPermitRecord[]> {
    ensureAutoFlushListeners();
    void flushPendingTrainingSpreadsheetWrites().catch(() => {});

    const cached = readLocalCache();
    const [fsList, sheetList] = await Promise.all([
      fetchFirestorePermits(),
      fetchSheetPermits().catch(() => null),
    ]);
    const merged = mergePermitsNonDestructive([cached, fsList, sheetList || []]);
    writeLocalCache(merged);
    if (merged.length > 0 && sheetList !== null) {
      void mirrorMissingToSheets(merged, sheetList);
    }
    return merged;
  },

  async syncAllToSpreadsheet(): Promise<{
    records: TravelPermitRecord[];
    syncedToSheet: number;
    pendingRemaining: number;
    sheetReachable: boolean;
  }> {
    ensureAutoFlushListeners();
    const flushRes = await flushPendingTrainingSpreadsheetWrites().catch(() => ({
      flushed: 0,
      remaining: 0,
    }));

    const cached = readLocalCache();
    const [fsList, sheetList] = await Promise.all([
      fetchFirestorePermits(),
      fetchSheetPermits().catch(() => null),
    ]);

    const merged = mergePermitsNonDestructive([cached, fsList, sheetList || []]);
    writeLocalCache(merged);

    let syncedToSheet = flushRes.flushed;
    let pendingRemaining = flushRes.remaining;
    const sheetReachable = sheetList !== null;

    if (merged.length > 0) {
      const mirrorRes = await mirrorMissingToSheets(
        merged,
        sheetList !== null ? sheetList : [],
        true
      );
      syncedToSheet += mirrorRes.synced;
      pendingRemaining += mirrorRes.queued;
    }

    return {
      records: merged,
      syncedToSheet,
      pendingRemaining,
      sheetReachable,
    };
  },

  subscribeAllPermits(
    callback: (records: TravelPermitRecord[]) => void
  ): () => void {
    let active = true;
    let fsRecords: TravelPermitRecord[] = [];
    let sheetRecords: TravelPermitRecord[] | null = null;

    ensureAutoFlushListeners();
    void flushPendingTrainingSpreadsheetWrites().catch(() => {});

    const emitMerged = () => {
      if (!active) return;
      const merged = mergePermitsNonDestructive([
        readLocalCache(),
        fsRecords,
        sheetRecords || [],
      ]);
      writeLocalCache(merged);
      callback(merged);
      if (sheetRecords !== null && merged.length > 0) {
        void mirrorMissingToSheets(merged, sheetRecords);
      }
    };

    // Emit local cache immediately
    callback(readLocalCache());

    // 1. Firestore realtime listener
    let unsubFs: Unsubscribe | null = null;
    if (!isFirestoreQuotaPaused()) {
      try {
        const q = query(collection(db, TRAVEL_PERMITS_COLLECTION), limit(1000));
        unsubFs = onSnapshot(
          q,
          (snap) => {
            fsRecords = snap.docs
              .map((d) => normalizeTravelPermitRecord({ id: d.id, ...d.data() }))
              .filter((x): x is TravelPermitRecord => Boolean(x));
            emitMerged();
          },
          (err) => {
            if (isFirestoreQuotaError(err)) {
              markFirestoreQuotaExceeded();
            }
          }
        );
      } catch {
        // fallback to cache + sheets
      }
    }

    // 2. Google Spreadsheet realtime channel (12s interval + BroadcastChannel)
    const unsubSheet = travelBookSheetChannel.subscribe((rows) => {
      sheetRecords = rows;
      emitMerged();
    });

    // 3. Same-tab mutation event
    const onLocalEvent = () => emitMerged();
    if (typeof window !== 'undefined') {
      window.addEventListener(TRAVEL_PERMITS_EVENT, onLocalEvent);
    }

    return () => {
      active = false;
      if (unsubFs) unsubFs();
      unsubSheet();
      if (typeof window !== 'undefined') {
        window.removeEventListener(TRAVEL_PERMITS_EVENT, onLocalEvent);
      }
    };
  },

  async createPermit(input: CreateTravelPermitInput): Promise<TravelPermitRecord> {
    const {
      participant,
      travel_date,
      departure_time,
      estimated_return_time,
      destination,
      reason,
      notes,
      actor,
      approveAndDepartImmediately,
      assistantCanApprove = false,
    } = input;

    if (!participant || !participant.participantId || !participant.trainingProgramId) {
      throw new Error('Pilih peserta pelatihan yang terdaftar terlebih dahulu.');
    }
    const cleanDest = String(destination || '').trim();
    const cleanReason = String(reason || '').trim();
    if (!cleanDest) {
      throw new Error('Tujuan bepergian wajib diisi.');
    }
    if (!cleanReason) {
      throw new Error('Keperluan / alasan bepergian wajib diisi.');
    }

    const depMs = parseIsoTimestampMs(departure_time);
    const estMs = parseIsoTimestampMs(estimated_return_time);
    if (depMs === null || estMs === null) {
      throw new Error('Format jam keluar dan estimasi kembali tidak valid.');
    }
    if (estMs <= depMs) {
      throw new Error('Estimasi waktu kembali harus lebih lambat daripada jam keluar.');
    }

    if (approveAndDepartImmediately) {
      if (!canActorApproveTravelPermit(actor.role, assistantCanApprove)) {
        throw new Error(
          'Anda tidak memiliki kewenangan menyetujui perizinan keluar secara langsung. Gunakan Simpan Pengajuan untuk menunggu persetujuan Pelatih/Admin.'
        );
      }
    }

    const lockKey = `create::${slugifyEvaluationKey(participant.participantId, 80)}`;
    if (inFlightKeys.has(lockKey)) {
      throw new Error('Pengajuan sedang diproses. Mohon tunggu sebentar.');
    }
    inFlightKeys.add(lockKey);

    try {
      // Check duplicate active permit for this participant (local + latest Firestore)
      const allKnown = await this.getAllPermits();
      const targetPidSlug = slugifyEvaluationKey(participant.participantId, 100);
      const existingActive = allKnown.find(
        (p) =>
          slugifyEvaluationKey(p.participant_id, 100) === targetPidSlug &&
          isPermitActive(p)
      );
      if (existingActive) {
        throw new Error(
          `Peserta ${participant.nama} masih memiliki izin bepergian aktif (${existingActive.destination}). Selesaikan pengembalian atau batalkan izin sebelumnya terlebih dahulu.`
        );
      }

      const nowIso = getCurrentWibIso();
      const id = buildPermitId(participant.trainingProgramId, participant.participantId);
      const audit_log: TravelPermitAuditEntry[] = [
        {
          action: 'created',
          actor_id: actor.id,
          actor_name: actor.name,
          actor_role: actor.role,
          timestamp: nowIso,
          summary: `Pengajuan izin ke ${cleanDest} (${cleanReason})`,
        },
      ];

      let status: TravelPermitStatus = 'pending';
      let approval_status: TravelApprovalStatus = 'pending';
      let approved_by: string | null = null;
      let approved_by_name: string | null = null;
      let approved_at: string | null = null;
      let actual_departure_time: string | null = null;
      let departure_confirmed_by: string | null = null;
      let departure_confirmed_by_name: string | null = null;

      if (approveAndDepartImmediately) {
        status = 'out';
        approval_status = 'approved';
        approved_by = actor.id;
        approved_by_name = actor.name;
        approved_at = nowIso;
        actual_departure_time = nowIso;
        departure_confirmed_by = actor.id;
        departure_confirmed_by_name = actor.name;
        audit_log.push(
          {
            action: 'approved',
            actor_id: actor.id,
            actor_name: actor.name,
            actor_role: actor.role,
            timestamp: nowIso,
            summary: 'Disetujui langsung oleh petugas berwenang',
          },
          {
            action: 'departure_confirmed',
            actor_id: actor.id,
            actor_name: actor.name,
            actor_role: actor.role,
            timestamp: nowIso,
            summary: 'Peserta dikonfirmasi keluar zona pelatihan',
          }
        );
      }

      const record: TravelPermitRecord = {
        id,
        training_program_id: participant.trainingProgramId,
        training_program_name: participant.trainingProgramName,
        training_jenjang: participant.trainingJenjang,
        participant_id: participant.participantId,
        participant_app_id: participant.appId,
        participant_name_snapshot: participant.nama,
        participant_registration_no: participant.registrationNo || '-',
        participant_origin: participant.origin || '-',
        participant_phone: participant.phone || '',
        travel_date: travel_date || getTodayWibDate(),
        destination: cleanDest,
        reason: cleanReason,
        departure_time,
        estimated_return_time,
        actual_departure_time,
        actual_return_time: null,
        total_duration_minutes: null,
        status,
        approval_status,
        approved_by,
        approved_by_name,
        approved_at,
        departure_confirmed_by,
        departure_confirmed_by_name,
        return_confirmed_by: null,
        return_confirmed_by_name: null,
        return_confirmed_at: null,
        notes: String(notes || '').trim(),
        follow_up_note: '',
        rejection_or_cancel_reason: '',
        created_by: actor.id,
        created_by_name: actor.name,
        created_by_role: actor.role,
        created_at: nowIso,
        updated_at: nowIso,
        audit_log,
      };

      return await persistRecordDual(record);
    } finally {
      inFlightKeys.delete(lockKey);
    }
  },

  async approvePermit(
    permitId: string,
    actor: TravelOfficerActor,
    options?: {
      assistantCanApprove?: boolean;
      alsoConfirmDeparture?: boolean;
      note?: string;
    }
  ): Promise<TravelPermitRecord> {
    if (!canActorApproveTravelPermit(actor.role, Boolean(options?.assistantCanApprove))) {
      throw new Error(
        'Hanya Admin Pelatihan, Pelatih, atau Asisten Pelatih yang diizinkan Admin yang dapat menyetujui perizinan.'
      );
    }
    const existing = await getLatestPermitById(permitId);
    if (!existing) throw new Error('Data perizinan tidak ditemukan.');
    if (existing.status !== 'pending') {
      throw new Error('Hanya pengajuan berstatus Menunggu Persetujuan yang dapat disetujui.');
    }

    const nowIso = getCurrentWibIso();
    const nextAudit: TravelPermitAuditEntry[] = [
      ...existing.audit_log,
      {
        action: 'approved',
        actor_id: actor.id,
        actor_name: actor.name,
        actor_role: actor.role,
        timestamp: nowIso,
        summary: options?.note
          ? `Disetujui (${options.note})`
          : 'Perizinan disetujui petugas',
      },
    ];

    let nextStatus: TravelPermitStatus = 'approved';
    let actualDeparture: string | null = existing.actual_departure_time;
    let depConfirmedBy: string | null = existing.departure_confirmed_by;
    let depConfirmedByName: string | null = existing.departure_confirmed_by_name || null;

    if (options?.alsoConfirmDeparture) {
      nextStatus = 'out';
      actualDeparture = nowIso;
      depConfirmedBy = actor.id;
      depConfirmedByName = actor.name;
      nextAudit.push({
        action: 'departure_confirmed',
        actor_id: actor.id,
        actor_name: actor.name,
        actor_role: actor.role,
        timestamp: nowIso,
        summary: 'Peserta dikonfirmasi keluar zona pelatihan',
      });
    }

    const updated: TravelPermitRecord = {
      ...existing,
      status: nextStatus,
      approval_status: 'approved',
      approved_by: actor.id,
      approved_by_name: actor.name,
      approved_at: nowIso,
      actual_departure_time: actualDeparture,
      departure_confirmed_by: depConfirmedBy,
      departure_confirmed_by_name: depConfirmedByName,
      notes: options?.note
        ? [existing.notes, options.note].filter(Boolean).join(' · ')
        : existing.notes,
      updated_at: nowIso,
      audit_log: nextAudit,
    };

    return await persistRecordDual(updated);
  },

  async rejectPermit(
    permitId: string,
    actor: TravelOfficerActor,
    reason: string,
    assistantCanApprove = false
  ): Promise<TravelPermitRecord> {
    if (!canActorApproveTravelPermit(actor.role, assistantCanApprove)) {
      throw new Error('Anda tidak memiliki kewenangan menolak perizinan ini.');
    }
    const cleanReason = String(reason || '').trim();
    if (cleanReason.length < 3) {
      throw new Error('Alasan penolakan wajib diisi minimal 3 karakter.');
    }

    const existing = await getLatestPermitById(permitId);
    if (!existing) throw new Error('Data perizinan tidak ditemukan.');
    if (existing.status !== 'pending') {
      throw new Error('Hanya pengajuan berstatus Menunggu Persetujuan yang dapat ditolak.');
    }

    const nowIso = getCurrentWibIso();
    const updated: TravelPermitRecord = {
      ...existing,
      status: 'rejected',
      approval_status: 'rejected',
      approved_by: actor.id,
      approved_by_name: actor.name,
      approved_at: nowIso,
      rejection_or_cancel_reason: cleanReason,
      updated_at: nowIso,
      audit_log: [
        ...existing.audit_log,
        {
          action: 'rejected',
          actor_id: actor.id,
          actor_name: actor.name,
          actor_role: actor.role,
          timestamp: nowIso,
          reason: cleanReason,
          summary: `Pengajuan ditolak: ${cleanReason}`,
        },
      ],
    };

    return await persistRecordDual(updated);
  },

  async cancelPermit(
    permitId: string,
    actor: TravelOfficerActor,
    reason: string
  ): Promise<TravelPermitRecord> {
    if (!canActorConfirmDepartureOrReturn(actor.role)) {
      throw new Error('Anda tidak memiliki kewenangan membatalkan perizinan.');
    }
    const cleanReason = String(reason || '').trim();
    if (cleanReason.length < 3) {
      throw new Error('Alasan pembatalan wajib diisi minimal 3 karakter.');
    }

    const existing = await getLatestPermitById(permitId);
    if (!existing) throw new Error('Data perizinan tidak ditemukan.');
    if (existing.status === 'returned') {
      throw new Error('Transaksi perizinan yang sudah selesai kembali tidak dapat dibatalkan atau dihapus.');
    }
    if (existing.status === 'cancelled' || existing.status === 'rejected') {
      throw new Error('Transaksi perizinan ini sudah ditutup sebelumnya.');
    }
    if (existing.status === 'out' && !isTravelAdminRole(actor.role)) {
      throw new Error(
        'Peserta sudah berstatus Sedang Bepergian. Pembatalan hanya dapat dilakukan oleh Admin Pelatihan.'
      );
    }

    const nowIso = getCurrentWibIso();
    const updated: TravelPermitRecord = {
      ...existing,
      status: 'cancelled',
      rejection_or_cancel_reason: cleanReason,
      updated_at: nowIso,
      audit_log: [
        ...existing.audit_log,
        {
          action: 'cancelled',
          actor_id: actor.id,
          actor_name: actor.name,
          actor_role: actor.role,
          timestamp: nowIso,
          reason: cleanReason,
          summary: `Perizinan dibatalkan: ${cleanReason}`,
        },
      ],
    };

    return await persistRecordDual(updated);
  },

  async confirmDeparture(
    permitId: string,
    actor: TravelOfficerActor,
    note?: string
  ): Promise<TravelPermitRecord> {
    if (!canActorConfirmDepartureOrReturn(actor.role)) {
      throw new Error('Anda tidak memiliki kewenangan mengonfirmasi keluar peserta.');
    }
    const lockKey = `dep::${permitId}`;
    if (inFlightKeys.has(lockKey)) {
      throw new Error('Konfirmasi keluar sedang diproses.');
    }
    inFlightKeys.add(lockKey);

    try {
      const existing = await getLatestPermitById(permitId);
      if (!existing) throw new Error('Data perizinan tidak ditemukan.');
      if (existing.status !== 'approved') {
        throw new Error(
          existing.status === 'out'
            ? 'Peserta sudah tercatat keluar zona pelatihan.'
            : 'Perizinan harus berstatus Disetujui terlebih dahulu sebelum konfirmasi keluar.'
        );
      }

      const nowIso = getCurrentWibIso();
      const nowMs = parseIsoTimestampMs(nowIso) ?? Date.now();
      const approvedMs = parseIsoTimestampMs(existing.approved_at);
      // Enforce actual departure time >= approved_at
      const effectiveDepIso =
        approvedMs !== null && nowMs < approvedMs ? existing.approved_at! : nowIso;

      const updated: TravelPermitRecord = {
        ...existing,
        status: 'out',
        actual_departure_time: effectiveDepIso,
        departure_confirmed_by: actor.id,
        departure_confirmed_by_name: actor.name,
        notes: note
          ? [existing.notes, note.trim()].filter(Boolean).join(' · ')
          : existing.notes,
        updated_at: nowIso,
        audit_log: [
          ...existing.audit_log,
          {
            action: 'departure_confirmed',
            actor_id: actor.id,
            actor_name: actor.name,
            actor_role: actor.role,
            timestamp: nowIso,
            summary: note?.trim()
              ? `Konfirmasi keluar zona (${note.trim()})`
              : 'Konfirmasi keluar zona pelatihan',
          },
        ],
      };

      return await persistRecordDual(updated);
    } finally {
      inFlightKeys.delete(lockKey);
    }
  },

  async confirmReturn(
    permitId: string,
    actor: TravelOfficerActor,
    note?: string
  ): Promise<TravelPermitRecord> {
    if (!canActorConfirmDepartureOrReturn(actor.role)) {
      throw new Error('Anda tidak memiliki kewenangan mengonfirmasi kepulangan peserta.');
    }
    const lockKey = `ret::${permitId}`;
    if (inFlightKeys.has(lockKey)) {
      throw new Error('Konfirmasi kepulangan sedang diproses.');
    }
    inFlightKeys.add(lockKey);

    try {
      const existing = await getLatestPermitById(permitId);
      if (!existing) throw new Error('Data perizinan tidak ditemukan.');
      if (existing.status === 'returned') {
        throw new Error('Peserta ini sudah dikonfirmasi kembali sebelumnya.');
      }
      if (existing.status !== 'out') {
        throw new Error(
          'Hanya peserta yang sedang berada di luar zona pelatihan yang dapat dikonfirmasi kembali.'
        );
      }

      const nowIso = getCurrentWibIso();
      const depIso = existing.actual_departure_time || existing.departure_time;
      const depMs = parseIsoTimestampMs(depIso);
      const nowMs = parseIsoTimestampMs(nowIso) ?? Date.now();
      // Enforce actual_return_time >= actual_departure_time
      const effectiveRetIso = depMs !== null && nowMs < depMs ? depIso : nowIso;
      const durationMinutes = computeDurationMinutes(depIso, effectiveRetIso) ?? 0;

      const updated: TravelPermitRecord = {
        ...existing,
        status: 'returned',
        actual_departure_time: depIso,
        actual_return_time: effectiveRetIso,
        total_duration_minutes: durationMinutes,
        return_confirmed_by: actor.id,
        return_confirmed_by_name: actor.name,
        return_confirmed_at: nowIso,
        notes: note?.trim()
          ? [existing.notes, `Catatan kembali: ${note.trim()}`].filter(Boolean).join(' · ')
          : existing.notes,
        updated_at: nowIso,
        audit_log: [
          ...existing.audit_log,
          {
            action: 'return_confirmed',
            actor_id: actor.id,
            actor_name: actor.name,
            actor_role: actor.role,
            timestamp: nowIso,
            summary: `Konfirmasi sudah kembali · Durasi ${durationMinutes} menit${note?.trim() ? ` · ${note.trim()}` : ''}`,
          },
        ],
      };

      return await persistRecordDual(updated);
    } finally {
      inFlightKeys.delete(lockKey);
    }
  },

  async updateFollowUpNote(
    permitId: string,
    actor: TravelOfficerActor,
    followUpNote: string
  ): Promise<TravelPermitRecord> {
    if (!canActorConfirmDepartureOrReturn(actor.role)) {
      throw new Error('Anda tidak memiliki kewenangan menyimpan catatan tindak lanjut.');
    }
    const clean = String(followUpNote || '').trim();
    if (clean.length < 3) {
      throw new Error('Catatan tindak lanjut minimal 3 karakter.');
    }
    const existing = await getLatestPermitById(permitId);
    if (!existing) throw new Error('Data perizinan tidak ditemukan.');

    const nowIso = getCurrentWibIso();
    const updated: TravelPermitRecord = {
      ...existing,
      follow_up_note: clean,
      updated_at: nowIso,
      audit_log: [
        ...existing.audit_log,
        {
          action: 'follow_up_noted',
          actor_id: actor.id,
          actor_name: actor.name,
          actor_role: actor.role,
          timestamp: nowIso,
          summary: `Tindak lanjut: ${clean}`,
        },
      ],
    };

    return await persistRecordDual(updated);
  },

  async correctPermit(
    permitId: string,
    actor: TravelOfficerActor,
    patch: {
      destination?: string;
      reason?: string;
      departure_time?: string;
      estimated_return_time?: string;
      actual_departure_time?: string | null;
      actual_return_time?: string | null;
      notes?: string;
      correctionReason: string;
    }
  ): Promise<TravelPermitRecord> {
    if (!isTravelAdminRole(actor.role)) {
      throw new Error('Koreksi waktu dan data transaksi hanya dapat dilakukan oleh Admin Pelatihan.');
    }
    const cleanReason = String(patch.correctionReason || '').trim();
    if (cleanReason.length < 5) {
      throw new Error('Alasan koreksi wajib diisi minimal 5 karakter untuk audit log.');
    }

    const existing = await getLatestPermitById(permitId);
    if (!existing) throw new Error('Data perizinan tidak ditemukan.');

    const nextDepPlan = patch.departure_time || existing.departure_time;
    const nextEstRet = patch.estimated_return_time || existing.estimated_return_time;
    const nextActualDep =
      patch.actual_departure_time !== undefined
        ? patch.actual_departure_time
        : existing.actual_departure_time;
    const nextActualRet =
      patch.actual_return_time !== undefined
        ? patch.actual_return_time
        : existing.actual_return_time;

    const depPlanMs = parseIsoTimestampMs(nextDepPlan);
    const estRetMs = parseIsoTimestampMs(nextEstRet);
    if (depPlanMs !== null && estRetMs !== null && estRetMs <= depPlanMs) {
      throw new Error('Estimasi kembali harus lebih lambat dari rencana jam keluar.');
    }
    if (nextActualDep && nextActualRet) {
      const aDepMs = parseIsoTimestampMs(nextActualDep);
      const aRetMs = parseIsoTimestampMs(nextActualRet);
      if (aDepMs !== null && aRetMs !== null && aRetMs < aDepMs) {
        throw new Error('Jam kembali aktual tidak boleh lebih awal dari jam keluar aktual.');
      }
    }

    const recomputedDuration =
      nextActualDep && nextActualRet
        ? computeDurationMinutes(nextActualDep, nextActualRet)
        : existing.total_duration_minutes;

    const nowIso = getCurrentWibIso();
    const updated: TravelPermitRecord = {
      ...existing,
      destination:
        patch.destination !== undefined ? patch.destination.trim() || existing.destination : existing.destination,
      reason: patch.reason !== undefined ? patch.reason.trim() || existing.reason : existing.reason,
      departure_time: nextDepPlan,
      estimated_return_time: nextEstRet,
      actual_departure_time: nextActualDep,
      actual_return_time: nextActualRet,
      total_duration_minutes: recomputedDuration,
      notes: patch.notes !== undefined ? patch.notes.trim() : existing.notes,
      updated_at: nowIso,
      audit_log: [
        ...existing.audit_log,
        {
          action: 'admin_corrected',
          actor_id: actor.id,
          actor_name: actor.name,
          actor_role: actor.role,
          timestamp: nowIso,
          reason: cleanReason,
          summary: `Koreksi Admin: ${cleanReason}`,
        },
      ],
    };

    return await persistRecordDual(updated);
  },
};
