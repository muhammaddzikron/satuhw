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
  PEER_EVALUATION_INDICATORS,
  PeerEvaluationAnswers,
  PeerEvaluationAuditEntry,
  PeerEvaluationRecord,
  PeerParticipantTarget,
  TOTAL_PEER_INDICATORS,
  computePeerAggregatedStats,
  computeSinglePeerEvaluationAverage,
  countAnsweredPeerIndicators,
  createEmptyPeerEvaluationAnswers,
  getMissingPeerIndicators,
  getPeerAnswer,
} from '../types/peerEvaluation';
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
  PEER_EVAL_SYNC_CHANNEL,
  fetchPeerEvaluationsFromSheets,
  mergeNonDestructiveById,
  mirrorMissingRecordsToSheets,
  pushPeerEvaluationToSheets,
} from './trainingSpreadsheetSync';

export const PEER_EVALUATIONS_COLLECTION = 'participant_peer_evaluations';
export const PEER_EVALUATIONS_EVENT = 'participant_peer_evaluations_updated';
const LOCAL_CACHE_KEY = 'hw_participant_peer_evaluations_cache_v1';

let memoryCache: PeerEvaluationRecord[] = [];
const inFlightKeys = new Set<string>();

/**
 * Deterministic Firestore Document ID for (trainingId, evaluatorId, evaluatedParticipantId).
 * Guarantees uniqueness per evaluator-target pair within a training program.
 */
export const buildPeerEvaluationDocId = (
  trainingId: string,
  evaluatorId: string,
  evaluatedParticipantId: string
): string => {
  const t = slugifyEvaluationKey(trainingId, 40);
  const e = slugifyEvaluationKey(evaluatorId, 44);
  const p = slugifyEvaluationKey(evaluatedParticipantId, 44);
  return `ppe_${t}__${e}__${p}`.slice(0, 160);
};

export const doesPeerEvaluationMatchTraining = (
  ev: PeerEvaluationRecord,
  trainingId: string,
  trainingName?: string
): boolean => {
  if (!ev) return false;
  if (
    trainingId &&
    ev.trainingId &&
    slugifyEvaluationKey(ev.trainingId, 100) === slugifyEvaluationKey(trainingId, 100)
  ) {
    return true;
  }
  if (trainingName && ev.trainingName) {
    const a = ev.trainingName.toLowerCase().trim();
    const b = trainingName.toLowerCase().trim();
    if (a && b && a === b) return true;
  }
  return false;
};

export const isApprovedActivePeerApp = (app: any): boolean => {
  if (!app || isLegacySoloTrainingParticipant(app)) return false;
  const st = String(app.status || '').toLowerCase().trim();
  if (st === 'deleted' || st === 'rejected' || st === 'ditolak' || st === 'mengundurkan_diri' || st === 'nonaktif') {
    return false;
  }
  return st === 'approved' || st === 'aktif' || st === 'terverifikasi' || st === 'disetujui';
};

/**
 * Extracts active peer participants enrolled in the same training program,
 * deduplicated by canonical participant ID and strictly excluding the current evaluator.
 */
export const resolvePeersForTrainingProgram = (options: {
  allTrainingApps: any[];
  activity?: any;
  trainingId: string;
  trainingName?: string;
  excludeParticipantId?: string;
  memberLookupMap?: Map<string, any>;
}): PeerParticipantTarget[] => {
  const {
    allTrainingApps,
    activity,
    trainingId,
    trainingName,
    excludeParticipantId,
    memberLookupMap,
  } = options;

  const byId = new Map<string, PeerParticipantTarget>();
  const excludeSlug = excludeParticipantId ? slugifyEvaluationKey(excludeParticipantId, 100) : '';
  const targetTrainingSlug = slugifyEvaluationKey(trainingId, 100);
  const targetTrainingNameNorm = String(trainingName || activity?.namaKegiatan || '')
    .toLowerCase()
    .trim();

  for (const app of allTrainingApps || []) {
    if (!isApprovedActivePeerApp(app)) continue;

    // Match training program
    let matchesProgram = false;
    if (activity) {
      matchesProgram = doesTrainingAppMatchActivity(app, activity);
    }
    if (!matchesProgram) {
      const appCanonicalTrainingId = resolveCanonicalTrainingId(undefined, app);
      if (
        targetTrainingSlug &&
        appCanonicalTrainingId &&
        slugifyEvaluationKey(appCanonicalTrainingId, 100) === targetTrainingSlug
      ) {
        matchesProgram = true;
      } else if (targetTrainingNameNorm) {
        const appProgName = String(app.pelatihanAkanDiikuti || app.jenisPelatihan || '')
          .toLowerCase()
          .trim();
        if (appProgName && appProgName === targetTrainingNameNorm) {
          matchesProgram = true;
        }
      }
    }

    if (!matchesProgram) continue;

    const canonicalPid = resolveCanonicalParticipantId(app);
    if (!canonicalPid) continue;
    const pidSlug = slugifyEvaluationKey(canonicalPid, 100);
    if (excludeParticipantId && (canonicalPid === excludeParticipantId || pidSlug === excludeSlug)) {
      continue;
    }

    const identity = getUnifiedParticipantIdentity(app, memberLookupMap);
    const name = String(identity.nama || app.nama || app.namaLengkap || 'Peserta').trim();

    if (!byId.has(canonicalPid)) {
      byId.set(canonicalPid, {
        participantId: canonicalPid,
        appId: app.id ? String(app.id) : undefined,
        name,
        email: identity.email !== '-' ? identity.email : app.email || undefined,
        noKta: identity.noKta !== '-' ? identity.noKta : app.noKta || app.nomorKta || undefined,
        asalDaerah: identity.asalDaerah !== '-' ? identity.asalDaerah : app.asalDaerah || undefined,
        qabilah: identity.qabilah !== '-' ? identity.qabilah : app.qabilah || undefined,
        photo: identity.photo || app.photo || undefined,
        isActive: true,
      });
    }
  }

  return Array.from(byId.values()).sort((a, b) => a.name.localeCompare(b.name, 'id-ID'));
};

/* ============================================================================
 * SANITIZATION & LOCAL CACHE HELPERS
 * ========================================================================== */

export const sanitizePeerAnswers = (raw: any): PeerEvaluationAnswers => {
  const clean = createEmptyPeerEvaluationAnswers();
  if (!raw || typeof raw !== 'object') return clean;

  for (const ind of PEER_EVALUATION_INDICATORS) {
    const val = getPeerAnswer(raw as PeerEvaluationAnswers, ind);
    if (val) {
      ((clean as any)[ind.groupKey] as Record<string, string>)[ind.key] = val;
    }
  }
  return clean;
};

const sanitizeAuditLog = (raw: any): PeerEvaluationAuditEntry[] => {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((entry) => entry && typeof entry === 'object' && entry.action && entry.timestamp)
    .slice(-30)
    .map((entry) => ({
      action:
        entry.action === 'created' ||
        entry.action === 'draft_saved' ||
        entry.action === 'completed' ||
        entry.action === 'admin_corrected'
          ? entry.action
          : 'draft_saved',
      actorId: String(entry.actorId || '').slice(0, 128),
      actorName: String(entry.actorName || '').slice(0, 160),
      actorRole: String(entry.actorRole || 'peserta').slice(0, 64),
      ...(entry.reason ? { reason: String(entry.reason).slice(0, 500) } : {}),
      timestamp: String(entry.timestamp).slice(0, 64),
    }));
};

const normalizeRecord = (id: string, raw: any): PeerEvaluationRecord | null => {
  if (!raw || typeof raw !== 'object') return null;
  const trainingId = String(raw.trainingId || '').trim();
  const evaluatorId = String(raw.evaluatorId || '').trim();
  const evaluatedParticipantId = String(raw.evaluatedParticipantId || '').trim();
  if (!trainingId || !evaluatorId || !evaluatedParticipantId) return null;
  // Strictly forbid self-evaluation records
  if (
    evaluatorId === evaluatedParticipantId ||
    slugifyEvaluationKey(evaluatorId, 100) === slugifyEvaluationKey(evaluatedParticipantId, 100)
  ) {
    return null;
  }

  const answers = sanitizePeerAnswers(raw.answers);
  const answeredCount = countAnsweredPeerIndicators(answers);
  const rawStatus = String(raw.completionStatus || '').trim();
  const completionStatus: 'in_progress' | 'completed' =
    rawStatus === 'completed' && answeredCount >= TOTAL_PEER_INDICATORS
      ? 'completed'
      : 'in_progress';

  const nowIso = new Date().toISOString();
  const docId = String(raw.id || id || buildPeerEvaluationDocId(trainingId, evaluatorId, evaluatedParticipantId)).slice(0, 160);
  const auditLog = sanitizeAuditLog(raw.auditLog);

  return {
    id: docId,
    trainingId: trainingId.slice(0, 120),
    trainingName: String(raw.trainingName || '').slice(0, 240),
    evaluatorId: evaluatorId.slice(0, 128),
    evaluatorName: String(raw.evaluatorName || '').slice(0, 160),
    ...(raw.evaluatorEmail ? { evaluatorEmail: String(raw.evaluatorEmail).slice(0, 160) } : {}),
    ...(raw.evaluatorNoKta ? { evaluatorNoKta: String(raw.evaluatorNoKta).slice(0, 80) } : {}),
    evaluatedParticipantId: evaluatedParticipantId.slice(0, 128),
    evaluatedParticipantName: String(raw.evaluatedParticipantName || '').slice(0, 160),
    ...(raw.evaluatedParticipantNoKta
      ? { evaluatedParticipantNoKta: String(raw.evaluatedParticipantNoKta).slice(0, 80) }
      : {}),
    ...(raw.evaluatedParticipantAsalDaerah
      ? { evaluatedParticipantAsalDaerah: String(raw.evaluatedParticipantAsalDaerah).slice(0, 160) }
      : {}),
    answers,
    completionStatus,
    ...(completionStatus === 'completed'
      ? { completedAt: String(raw.completedAt || raw.updatedAt || nowIso).slice(0, 64) }
      : {}),
    createdAt: String(raw.createdAt || nowIso).slice(0, 64),
    updatedAt: String(raw.updatedAt || raw.createdAt || nowIso).slice(0, 64),
    ...(auditLog.length > 0 ? { auditLog } : {}),
  };
};

const readLocalCache = (): PeerEvaluationRecord[] => {
  if (memoryCache.length > 0) return memoryCache;
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(LOCAL_CACHE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      memoryCache = parsed
        .map((item) => normalizeRecord(item?.id || '', item))
        .filter((x): x is PeerEvaluationRecord => Boolean(x));
      return memoryCache;
    }
  } catch {
    // Ignore storage read errors
  }
  return [];
};

const writeLocalCache = (items: PeerEvaluationRecord[]): void => {
  memoryCache = items;
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(LOCAL_CACHE_KEY, JSON.stringify(items));
  } catch {
    // Ignore storage quota errors
  }
};

const preferCompletedPeerEvaluation = (
  current: PeerEvaluationRecord,
  incoming: PeerEvaluationRecord
): PeerEvaluationRecord | null => {
  if (current.completionStatus === 'completed' && incoming.completionStatus !== 'completed') {
    return current;
  }
  if (incoming.completionStatus === 'completed' && current.completionStatus !== 'completed') {
    return incoming;
  }
  return null;
};

const mergePeerRecords = (
  primary: PeerEvaluationRecord[],
  secondary: PeerEvaluationRecord[]
): PeerEvaluationRecord[] => {
  return mergeNonDestructiveById([secondary, primary], {
    preferWinner: preferCompletedPeerEvaluation,
  });
};

const buildSheetPeerPayload = (
  record: PeerEvaluationRecord,
  extra?: { isAdminCorrection?: boolean; actorRole?: string }
): Record<string, any> => {
  const answeredCount = countAnsweredPeerIndicators(record.answers);
  const avg = computeSinglePeerEvaluationAverage(record.answers);
  return {
    ...record,
    answeredCount,
    averageScore: avg.averageScore,
    ...(extra?.isAdminCorrection ? { isAdminCorrection: true } : {}),
    ...(extra?.actorRole ? { actorRole: extra.actorRole } : {}),
  };
};

const broadcastPeerUpdate = (record?: PeerEvaluationRecord): void => {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(PEER_EVALUATIONS_EVENT, { detail: { record } }));
  try {
    if (typeof BroadcastChannel !== 'undefined') {
      const channel = new BroadcastChannel(PEER_EVAL_SYNC_CHANNEL);
      channel.postMessage({ type: 'peer_evaluation_updated', id: record?.id || null, ts: Date.now() });
      channel.close();
    }
  } catch {
    // Ignore broadcast errors
  }
};

const upsertCacheRecord = (record: PeerEvaluationRecord): PeerEvaluationRecord[] => {
  const existing = readLocalCache();
  const next = mergePeerRecords([record], existing);
  writeLocalCache(next);
  broadcastPeerUpdate(record);
  return next;
};

/* ============================================================================
 * SUBMISSION & ADMIN CORRECTION API
 * ========================================================================== */

export interface SavePeerEvaluationInput {
  trainingId: string;
  trainingName: string;
  evaluatorId: string;
  evaluatorName: string;
  evaluatorEmail?: string;
  evaluatorNoKta?: string;
  evaluatedParticipantId: string;
  evaluatedParticipantName: string;
  evaluatedParticipantNoKta?: string;
  evaluatedParticipantAsalDaerah?: string;
  answers: PeerEvaluationAnswers;
  submitFinal: boolean;
}

export interface AdminCorrectPeerEvaluationInput {
  existingRecord: PeerEvaluationRecord;
  answers: PeerEvaluationAnswers;
  reason: string;
  actorId: string;
  actorName: string;
  actorRole: string;
}

export const peerEvaluationService = {
  /**
   * Saves a draft ('in_progress') or final ('completed') peer assessment.
   * Enforces:
   * - No self-evaluation (evaluatorId !== evaluatedParticipantId)
   * - All 23 indicators mandatory before completion
   * - Prevents duplicate final submissions (deterministic doc ID + lock check)
   */
  async saveEvaluation(input: SavePeerEvaluationInput): Promise<PeerEvaluationRecord> {
    const trainingId = String(input.trainingId || '').trim().slice(0, 120);
    const trainingName = String(input.trainingName || '').trim().slice(0, 240);
    const evaluatorId = String(input.evaluatorId || '').trim().slice(0, 128);
    const evaluatorName = String(input.evaluatorName || '').trim().slice(0, 160);
    const evaluatedParticipantId = String(input.evaluatedParticipantId || '').trim().slice(0, 128);
    const evaluatedParticipantName = String(input.evaluatedParticipantName || '').trim().slice(0, 160);

    if (!trainingId || !trainingName) {
      throw new Error('Identitas program pelatihan tidak valid.');
    }
    if (!evaluatorId || !evaluatorName) {
      throw new Error('Identitas penilai tidak valid.');
    }
    if (!evaluatedParticipantId || !evaluatedParticipantName) {
      throw new Error('Identitas peserta yang dinilai tidak valid.');
    }
    if (
      evaluatorId === evaluatedParticipantId ||
      slugifyEvaluationKey(evaluatorId, 100) === slugifyEvaluationKey(evaluatedParticipantId, 100)
    ) {
      throw new Error('Peserta tidak diperbolehkan menilai dirinya sendiri.');
    }

    const cleanAnswers = sanitizePeerAnswers(input.answers);
    const missing = getMissingPeerIndicators(cleanAnswers);
    if (input.submitFinal && missing.length > 0) {
      throw new Error(
        `Masih terdapat ${missing.length} indikator yang belum dijawab (${missing[0].groupCode}.${missing[0].sectionNum} ${missing[0].label}). Lengkapi seluruh 23 indikator sebelum konfirmasi.`
      );
    }

    const docId = buildPeerEvaluationDocId(trainingId, evaluatorId, evaluatedParticipantId);
    if (inFlightKeys.has(docId)) {
      throw new Error('Penilaian untuk peserta ini sedang diproses. Mohon tunggu sebentar.');
    }
    inFlightKeys.add(docId);

    try {
      const cached = readLocalCache().find((r) => r.id === docId);
      if (cached?.completionStatus === 'completed') {
        throw new Error(
          `Penilaian untuk ${evaluatedParticipantName} sudah pernah dikirim dan tersimpan permanen.`
        );
      }

      let remoteExisting: PeerEvaluationRecord | null = null;
      if (!isFirestoreQuotaPaused()) {
        try {
          const ref = doc(db, PEER_EVALUATIONS_COLLECTION, docId);
          const snap = await getDoc(ref);
          if (snap.exists()) {
            remoteExisting = normalizeRecord(snap.id, snap.data());
            if (remoteExisting?.completionStatus === 'completed') {
              upsertCacheRecord(remoteExisting);
              throw new Error(
                `Penilaian untuk ${evaluatedParticipantName} sudah tersimpan permanen dan tidak dapat dikirim ulang.`
              );
            }
          }
        } catch (err: any) {
          if (err?.message?.includes('sudah tersimpan permanen')) throw err;
          if (isFirestoreQuotaError(err)) {
            markFirestoreQuotaExceeded();
          }
        }
      }

      const nowIso = new Date().toISOString();
      const baseExisting = remoteExisting || cached || null;
      const createdAt = baseExisting?.createdAt || nowIso;
      const prevAudit = baseExisting?.auditLog || [];
      const nextAudit: PeerEvaluationAuditEntry[] = [
        ...prevAudit.slice(-29),
        {
          action: input.submitFinal
            ? 'completed'
            : baseExisting
              ? 'draft_saved'
              : 'created',
          actorId: evaluatorId,
          actorName: evaluatorName,
          actorRole: 'peserta',
          timestamp: nowIso,
        },
      ];

      const record: PeerEvaluationRecord = {
        id: docId,
        trainingId,
        trainingName,
        evaluatorId,
        evaluatorName,
        ...(input.evaluatorEmail
          ? { evaluatorEmail: String(input.evaluatorEmail).trim().slice(0, 160) }
          : {}),
        ...(input.evaluatorNoKta
          ? { evaluatorNoKta: String(input.evaluatorNoKta).trim().slice(0, 80) }
          : {}),
        evaluatedParticipantId,
        evaluatedParticipantName,
        ...(input.evaluatedParticipantNoKta
          ? { evaluatedParticipantNoKta: String(input.evaluatedParticipantNoKta).trim().slice(0, 80) }
          : {}),
        ...(input.evaluatedParticipantAsalDaerah
          ? {
              evaluatedParticipantAsalDaerah: String(input.evaluatedParticipantAsalDaerah)
                .trim()
                .slice(0, 160),
            }
          : {}),
        answers: cleanAnswers,
        completionStatus: input.submitFinal ? 'completed' : 'in_progress',
        ...(input.submitFinal ? { completedAt: nowIso } : {}),
        createdAt,
        updatedAt: nowIso,
        auditLog: nextAudit,
      };

      // Persist in real time to BOTH Firestore and Google Spreadsheet (Penilaian_Peserta)
      let firestoreSaved = false;
      let firestoreErr: any = null;
      if (!isFirestoreQuotaPaused()) {
        try {
          const ref = doc(db, PEER_EVALUATIONS_COLLECTION, docId);
          await setDoc(ref, record);
          firestoreSaved = true;
        } catch (err: any) {
          if (isFirestoreQuotaError(err)) {
            markFirestoreQuotaExceeded();
          } else {
            firestoreErr = err;
            console.warn(
              '[peerEvaluationService] Firestore save warning, continuing to Spreadsheet:',
              err?.message || err
            );
          }
        }
      }

      const sheetSync = await pushPeerEvaluationToSheets(buildSheetPeerPayload(record));

      if (!firestoreSaved && !sheetSync.synced && !sheetSync.queued && firestoreErr) {
        try {
          handleFirestoreError(
            firestoreErr,
            baseExisting ? OperationType.UPDATE : OperationType.CREATE,
            `${PEER_EVALUATIONS_COLLECTION}/${docId}`
          );
        } catch {
          // surface readable error
        }
        throw new Error(
          firestoreErr?.message || 'Gagal menyimpan penilaian peserta ke server. Silakan coba lagi.'
        );
      }

      upsertCacheRecord(record);
      return record;
    } finally {
      inFlightKeys.delete(docId);
    }
  },

  /**
   * Admin-only policy-controlled correction of a submitted peer evaluation,
   * recording an immutable audit trail entry and syncing realtime to Firestore + Spreadsheet.
   */
  async adminCorrectEvaluation(input: AdminCorrectPeerEvaluationInput): Promise<PeerEvaluationRecord> {
    const allowedRoles = new Set(['superadmin', 'admin', 'diklat', 'admin_diklat', 'admin_pandu']);
    const normalizedRole = String(input.actorRole || '').toLowerCase().trim();
    if (!allowedRoles.has(normalizedRole)) {
      throw new Error('Hanya Admin yang berwenang melakukan koreksi penilaian peserta.');
    }

    const reason = String(input.reason || '').trim().slice(0, 500);
    if (reason.length < 5) {
      throw new Error('Alasan koreksi wajib diisi minimal 5 karakter untuk catatan audit log.');
    }

    const cleanAnswers = sanitizePeerAnswers(input.answers);
    const missing = getMissingPeerIndicators(cleanAnswers);
    if (missing.length > 0) {
      throw new Error(`Seluruh 23 indikator harus terisi lengkap (kurang ${missing.length} indikator).`);
    }

    const nowIso = new Date().toISOString();
    const existing = input.existingRecord;
    const nextAudit: PeerEvaluationAuditEntry[] = [
      ...(existing.auditLog || []).slice(-29),
      {
        action: 'admin_corrected',
        actorId: String(input.actorId || 'admin').slice(0, 128),
        actorName: String(input.actorName || 'Admin').slice(0, 160),
        actorRole: normalizedRole,
        reason,
        timestamp: nowIso,
      },
    ];

    const updated: PeerEvaluationRecord = {
      ...existing,
      answers: cleanAnswers,
      completionStatus: 'completed',
      completedAt: existing.completedAt || nowIso,
      updatedAt: nowIso,
      auditLog: nextAudit,
    };

    let firestoreSaved = false;
    let firestoreErr: any = null;
    if (!isFirestoreQuotaPaused()) {
      try {
        const ref = doc(db, PEER_EVALUATIONS_COLLECTION, existing.id);
        await setDoc(ref, updated);
        firestoreSaved = true;
      } catch (err: any) {
        if (isFirestoreQuotaError(err)) {
          markFirestoreQuotaExceeded();
        } else {
          firestoreErr = err;
          console.warn(
            '[peerEvaluationService] Firestore correction warning, continuing to Spreadsheet:',
            err?.message || err
          );
        }
      }
    }

    const sheetSync = await pushPeerEvaluationToSheets(
      buildSheetPeerPayload(updated, { isAdminCorrection: true, actorRole: normalizedRole })
    );

    if (!firestoreSaved && !sheetSync.synced && !sheetSync.queued && firestoreErr) {
      try {
        handleFirestoreError(
          firestoreErr,
          OperationType.UPDATE,
          `${PEER_EVALUATIONS_COLLECTION}/${existing.id}`
        );
      } catch {
        // surface readable error
      }
      throw new Error(
        firestoreErr?.message || 'Gagal menyimpan koreksi penilaian ke server. Silakan coba lagi.'
      );
    }

    upsertCacheRecord(updated);
    return updated;
  },

  /**
   * One-time fetch of all peer evaluations from BOTH Firestore and Google Spreadsheet (Penilaian_Peserta).
   * Merges non-destructively and auto-mirrors missing Firestore records to Google Spreadsheet.
   */
  async getAllEvaluations(): Promise<PeerEvaluationRecord[]> {
    const local = readLocalCache();
    const [firestoreRecords, sheetRaw] = await Promise.all([
      (async (): Promise<PeerEvaluationRecord[]> => {
        if (isFirestoreQuotaPaused()) return [];
        try {
          const q = query(collection(db, PEER_EVALUATIONS_COLLECTION), limit(2000));
          const snap = await getDocs(q);
          return snap.docs
            .map((d) => normalizeRecord(d.id, d.data()))
            .filter((x): x is PeerEvaluationRecord => Boolean(x));
        } catch (err) {
          if (isFirestoreQuotaError(err)) {
            markFirestoreQuotaExceeded();
          }
          return [];
        }
      })(),
      fetchPeerEvaluationsFromSheets().catch(() => null),
    ]);

    const sheetRecords = Array.isArray(sheetRaw)
      ? sheetRaw
          .map((item) => normalizeRecord(String(item?.id || ''), item))
          .filter((x): x is PeerEvaluationRecord => Boolean(x))
      : [];

    const merged = mergeNonDestructiveById([local, sheetRecords, firestoreRecords], {
      preferWinner: preferCompletedPeerEvaluation,
    });
    writeLocalCache(merged);

    if (firestoreRecords.length > 0 && sheetRaw !== null) {
      mirrorMissingRecordsToSheets(
        'peer_eval',
        firestoreRecords,
        sheetRecords,
        (rec) => pushPeerEvaluationToSheets(buildSheetPeerPayload(rec))
      ).catch(() => {});
    }

    return merged;
  },

  /**
   * Realtime subscription to all peer evaluations across BOTH Firestore and Google Spreadsheet
   * (Penilaian_Peserta) with cross-tab BroadcastChannel + visibility-aware live polling.
   */
  subscribeAllEvaluations(
    onUpdate: (records: PeerEvaluationRecord[]) => void
  ): () => void {
    let active = true;
    const emitLocal = () => {
      if (active) onUpdate(readLocalCache());
    };
    emitLocal();

    let latestFirestore: PeerEvaluationRecord[] = [];
    let firestoreUnsub: Unsubscribe | null = null;
    if (!isFirestoreQuotaPaused()) {
      const q = query(collection(db, PEER_EVALUATIONS_COLLECTION), limit(2000));
      firestoreUnsub = onSnapshot(
        q,
        (snap) => {
          if (!active) return;
          const remote = snap.docs
            .map((d) => normalizeRecord(d.id, d.data()))
            .filter((x): x is PeerEvaluationRecord => Boolean(x));
          latestFirestore = remote;
          const merged = mergePeerRecords(remote, readLocalCache());
          writeLocalCache(merged);
          onUpdate(merged);
        },
        (err) => {
          if (isFirestoreQuotaError(err)) {
            markFirestoreQuotaExceeded();
          }
          emitLocal();
        }
      );
    }

    const onLocalEvent = () => emitLocal();
    if (typeof window !== 'undefined') {
      window.addEventListener(PEER_EVALUATIONS_EVENT, onLocalEvent);
    }

    const sheetChannel = createSpreadsheetRealtimeChannel<PeerEvaluationRecord[]>({
      channelName: PEER_EVAL_SYNC_CHANNEL,
      intervalMs: 12000,
      storageKeys: [LOCAL_CACHE_KEY],
      readLocal: () => readLocalCache(),
      fetchRemote: async () => {
        const sheetRaw = await fetchPeerEvaluationsFromSheets();
        if (!Array.isArray(sheetRaw)) return readLocalCache();
        const sheetRecords = sheetRaw
          .map((item) => normalizeRecord(String(item?.id || ''), item))
          .filter((x): x is PeerEvaluationRecord => Boolean(x));

        const merged = mergeNonDestructiveById([readLocalCache(), sheetRecords, latestFirestore], {
          preferWinner: preferCompletedPeerEvaluation,
        });
        writeLocalCache(merged);

        if (latestFirestore.length > 0) {
          mirrorMissingRecordsToSheets(
            'peer_eval',
            latestFirestore,
            sheetRecords,
            (rec) => pushPeerEvaluationToSheets(buildSheetPeerPayload(rec))
          ).catch(() => {});
        }
        return merged;
      },
    });

    const unsubSheet = sheetChannel.subscribe((records) => {
      if (active) onUpdate(records);
    });

    return () => {
      active = false;
      firestoreUnsub?.();
      unsubSheet();
      if (typeof window !== 'undefined') {
        window.removeEventListener(PEER_EVALUATIONS_EVENT, onLocalEvent);
      }
    };
  },

  /**
   * Realtime subscription scoped strictly to a single participant's view:
   * - `givenByMe`: full records created by this participant (to track progress & drafts)
   * - `receivedSummary`: strictly ANONYMIZED aggregate statistics received by this participant
   *   (ZERO evaluator identities exposed!)
   */
  subscribeParticipantView(options: {
    trainingId: string;
    trainingName?: string;
    participantId: string;
    expectedPeersCount: number;
    onUpdate: (payload: {
      givenByMe: PeerEvaluationRecord[];
      receivedSummary: ReturnType<typeof computePeerAggregatedStats>;
    }) => void;
  }): () => void {
    const { trainingId, trainingName, participantId, expectedPeersCount, onUpdate } = options;
    const pidSlug = slugifyEvaluationKey(participantId, 100);

    const project = (allRecords: PeerEvaluationRecord[]) => {
      const inTraining = allRecords.filter((ev) =>
        doesPeerEvaluationMatchTraining(ev, trainingId, trainingName)
      );
      const givenByMe = inTraining.filter(
        (ev) =>
          ev.evaluatorId === participantId ||
          slugifyEvaluationKey(ev.evaluatorId, 100) === pidSlug
      );
      const receivedRaw = inTraining.filter(
        (ev) =>
          (ev.evaluatedParticipantId === participantId ||
            slugifyEvaluationKey(ev.evaluatedParticipantId, 100) === pidSlug) &&
          ev.evaluatorId !== ev.evaluatedParticipantId
      );
      // Privacy guard: only pass anonymized aggregate metrics to the participant UI
      const receivedSummary = computePeerAggregatedStats(receivedRaw, expectedPeersCount);
      onUpdate({ givenByMe, receivedSummary });
    };

    return this.subscribeAllEvaluations(project);
  },
};
