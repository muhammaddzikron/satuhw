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
  TOTAL_TRAINING_INDICATORS,
  TRAINING_EVALUATION_INDICATORS,
  TrainingEvaluationAnswers,
  TrainingEvaluationRecord,
  TrainingEvaluationStatus,
  computeTrainingEvaluationProgress,
  createEmptyTrainingEvaluationAnswers,
  getAnswerForIndicator,
  isValidTrainingRatingGrade,
} from '../types/trainingEvaluation';
import {
  resolveCanonicalParticipantId,
  resolveCanonicalTrainingId,
  slugifyEvaluationKey,
} from './trainerEvaluationService';
import { User } from '../types';
import { createSpreadsheetRealtimeChannel } from './trainingRealtimeService';
import {
  TRAINING_EVAL_SYNC_CHANNEL,
  fetchTrainingEvaluationsFromSheets,
  mergeNonDestructiveById,
  mirrorMissingRecordsToSheets,
  pushTrainingEvaluationToSheets,
} from './trainingSpreadsheetSync';

export const TRAINING_EVALUATIONS_COLLECTION = 'training_evaluations';
export const TRAINING_EVALUATIONS_EVENT = 'training_evaluations_updated';
const LOCAL_CACHE_KEY = 'hw_training_evaluations_cache_v1';
const MAX_SUGGESTION_LENGTH = 4000;
const MAX_REMARK_LENGTH = 500;

let memoryCache: TrainingEvaluationRecord[] = [];
const inFlightKeys = new Set<string>();

/**
 * Deterministic Firestore Document ID for (trainingId, participantId).
 * Mathematically guarantees ONE Penilaian Pelatihan form per participant per training program.
 */
export const buildTrainingEvaluationDocId = (
  trainingId: string,
  participantId: string
): string => {
  const t = slugifyEvaluationKey(trainingId, 52);
  const p = slugifyEvaluationKey(participantId, 52);
  return `te_${t}__${p}`.slice(0, 128);
};

export const doesTrainingEvaluationMatchTraining = (
  ev: TrainingEvaluationRecord,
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

export const doesTrainingEvaluationMatchParticipant = (
  ev: TrainingEvaluationRecord,
  participantId: string,
  userApp?: any,
  user?: User | null
): boolean => {
  if (!ev) return false;
  const evPid = String(ev.participantId || '').trim();
  if (participantId && evPid && evPid === participantId) return true;

  const candidateIds = new Set(
    [participantId, userApp?.id, userApp?.userId, user?.id, (user as any)?.uid]
      .map((v) => String(v || '').trim())
      .filter(Boolean)
  );
  if (evPid && candidateIds.has(evPid)) return true;

  const evEmail = String(ev.participantEmail || '').toLowerCase().trim();
  const userEmails = [userApp?.email, user?.email]
    .map((v) => String(v || '').toLowerCase().trim())
    .filter((v) => v.includes('@'));
  if (evEmail && userEmails.includes(evEmail)) return true;

  return false;
};

/* ============================================================================
 * SANITIZATION & LOCAL CACHE HELPERS
 * ========================================================================== */

export const sanitizeTrainingAnswers = (raw: any): TrainingEvaluationAnswers => {
  const clean = createEmptyTrainingEvaluationAnswers();
  if (!raw || typeof raw !== 'object') return clean;

  for (const ind of TRAINING_EVALUATION_INDICATORS) {
    const val = getAnswerForIndicator(raw as TrainingEvaluationAnswers, ind);
    if (val) {
      ((clean as any)[ind.mainGroupKey][ind.subGroupKey] as Record<string, string>)[ind.key] = val;
    }
  }
  return clean;
};

export const sanitizeTrainingRemarks = (raw: any): Record<string, string> => {
  const clean: Record<string, string> = {};
  if (!raw || typeof raw !== 'object') return clean;

  const allowedKeys = new Set(TRAINING_EVALUATION_INDICATORS.map((i) => i.key));
  for (const [k, v] of Object.entries(raw)) {
    if (!allowedKeys.has(k)) continue;
    const text = String(v || '').trim().slice(0, MAX_REMARK_LENGTH);
    if (text) {
      clean[k] = text;
    }
  }
  return clean;
};

const normalizeRecord = (id: string, raw: any): TrainingEvaluationRecord | null => {
  if (!raw || typeof raw !== 'object') return null;
  if (!raw.trainingId || !raw.participantId) return null;

  const answers = sanitizeTrainingAnswers(raw.answers);
  const remarks = sanitizeTrainingRemarks(raw.remarks);
  const rawStatus = String(raw.completionStatus || '').trim();
  const progress = computeTrainingEvaluationProgress(
    answers,
    rawStatus === 'completed'
      ? 'completed'
      : rawStatus === 'in_progress'
        ? 'in_progress'
        : 'not_started'
  );

  const completionStatus: TrainingEvaluationStatus =
    rawStatus === 'completed' && progress.answeredCount >= TOTAL_TRAINING_INDICATORS
      ? 'completed'
      : progress.answeredCount > 0 || rawStatus === 'in_progress'
        ? 'in_progress'
        : 'not_started';

  const nowIso = new Date().toISOString();

  return {
    id: String(raw.id || id),
    trainingId: String(raw.trainingId).slice(0, 120),
    trainingName: String(raw.trainingName || '').slice(0, 240),
    ...(raw.trainingDate ? { trainingDate: String(raw.trainingDate).slice(0, 120) } : {}),
    ...(raw.trainingLocation ? { trainingLocation: String(raw.trainingLocation).slice(0, 200) } : {}),
    participantId: String(raw.participantId).slice(0, 128),
    participantName: String(raw.participantName || '').slice(0, 160),
    ...(raw.participantEmail ? { participantEmail: String(raw.participantEmail).slice(0, 160) } : {}),
    ...(raw.participantNoKta ? { participantNoKta: String(raw.participantNoKta).slice(0, 80) } : {}),
    ...(raw.participantAsalDaerah
      ? { participantAsalDaerah: String(raw.participantAsalDaerah).slice(0, 160) }
      : {}),
    evaluationDate: String(raw.evaluationDate || raw.updatedAt || nowIso).slice(0, 64),
    answers,
    remarks,
    suggestions: String(raw.suggestions || '').slice(0, MAX_SUGGESTION_LENGTH),
    completionStatus,
    ...(completionStatus === 'completed' && raw.completedAt
      ? { completedAt: String(raw.completedAt).slice(0, 64) }
      : {}),
    createdAt: String(raw.createdAt || nowIso).slice(0, 64),
    updatedAt: String(raw.updatedAt || raw.createdAt || nowIso).slice(0, 64),
  };
};

const readLocalCache = (): TrainingEvaluationRecord[] => {
  if (memoryCache.length > 0) return memoryCache;
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(LOCAL_CACHE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      memoryCache = parsed
        .map((item) => normalizeRecord(item?.id || '', item))
        .filter((x): x is TrainingEvaluationRecord => Boolean(x));
      return memoryCache;
    }
  } catch {
    // Ignore storage read errors
  }
  return [];
};

const writeLocalCache = (items: TrainingEvaluationRecord[]): void => {
  memoryCache = items;
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(LOCAL_CACHE_KEY, JSON.stringify(items));
  } catch {
    // Ignore storage quota errors
  }
};

const upsertCacheRecord = (record: TrainingEvaluationRecord): TrainingEvaluationRecord[] => {
  const existing = readLocalCache();
  const idx = existing.findIndex((item) => item.id === record.id);
  const next =
    idx >= 0 ? existing.map((item, i) => (i === idx ? record : item)) : [record, ...existing];
  writeLocalCache(next);
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(TRAINING_EVALUATIONS_EVENT, { detail: { record } }));
  }
  return next;
};

/* ============================================================================
 * DRAFT & FINAL SUBMISSION API
 * ========================================================================== */

export interface SaveTrainingEvaluationInput {
  trainingId: string;
  trainingName: string;
  trainingDate?: string;
  trainingLocation?: string;
  participantId: string;
  participantName: string;
  participantEmail?: string;
  participantNoKta?: string;
  participantAsalDaerah?: string;
  answers: TrainingEvaluationAnswers;
  remarks: Record<string, string>;
  suggestions?: string;
  existingRecord?: TrainingEvaluationRecord | null;
}

const buildValidatedPayload = (
  input: SaveTrainingEvaluationInput,
  mode: 'draft' | 'final'
): { docId: string; payload: TrainingEvaluationRecord } => {
  const trainingId = String(input.trainingId || '').trim().slice(0, 120);
  const trainingName = String(input.trainingName || '').trim().slice(0, 240);
  const participantId = String(input.participantId || '').trim().slice(0, 128);
  const participantName = String(input.participantName || '').trim().slice(0, 160);

  if (!trainingId || !trainingName) {
    throw new Error('Identitas program pelatihan tidak valid.');
  }
  if (!participantId || !participantName) {
    throw new Error('Identitas peserta tidak valid. Silakan muat ulang halaman.');
  }

  // Validate every answered indicator uses A, B, C, or D
  const sanitizedAnswers = sanitizeTrainingAnswers(input.answers);
  const progress = computeTrainingEvaluationProgress(sanitizedAnswers);

  if (mode === 'final') {
    if (progress.answeredCount < TOTAL_TRAINING_INDICATORS) {
      const firstMissing = progress.missingIndicators[0];
      throw new Error(
        `Masih ada ${progress.remainingCount} dari ${TOTAL_TRAINING_INDICATORS} indikator yang belum dijawab (pertama: "${firstMissing?.globalNum}. ${firstMissing?.label}"). Seluruh 38 indikator wajib diisi sebelum menyelesaikan penilaian.`
      );
    }
    // Double check every single indicator strictly
    for (const ind of TRAINING_EVALUATION_INDICATORS) {
      const grade = getAnswerForIndicator(sanitizedAnswers, ind);
      if (!isValidTrainingRatingGrade(grade)) {
        throw new Error(`Indikator "${ind.globalNum}. ${ind.label}" wajib dipilih (A, B, C, atau D).`);
      }
    }
  }

  const docId = buildTrainingEvaluationDocId(trainingId, participantId);
  const nowIso = new Date().toISOString();
  const sanitizedRemarks = sanitizeTrainingRemarks(input.remarks);
  const sanitizedSuggestions = String(input.suggestions || '').trim().slice(0, MAX_SUGGESTION_LENGTH);

  const payload: TrainingEvaluationRecord = {
    id: docId,
    trainingId,
    trainingName,
    ...(input.trainingDate ? { trainingDate: String(input.trainingDate).trim().slice(0, 120) } : {}),
    ...(input.trainingLocation
      ? { trainingLocation: String(input.trainingLocation).trim().slice(0, 200) }
      : {}),
    participantId,
    participantName,
    ...(input.participantEmail
      ? { participantEmail: String(input.participantEmail).trim().slice(0, 160) }
      : {}),
    ...(input.participantNoKta
      ? { participantNoKta: String(input.participantNoKta).trim().slice(0, 80) }
      : {}),
    ...(input.participantAsalDaerah
      ? { participantAsalDaerah: String(input.participantAsalDaerah).trim().slice(0, 160) }
      : {}),
    evaluationDate: nowIso,
    answers: sanitizedAnswers,
    remarks: sanitizedRemarks,
    suggestions: sanitizedSuggestions,
    completionStatus: mode === 'final' ? 'completed' : 'in_progress',
    ...(mode === 'final' ? { completedAt: nowIso } : {}),
    createdAt: input.existingRecord?.createdAt || nowIso,
    updatedAt: nowIso,
  };

  return { docId, payload };
};

const preferCompletedEvaluation = (
  current: TrainingEvaluationRecord,
  incoming: TrainingEvaluationRecord
): TrainingEvaluationRecord | null => {
  if (current.completionStatus === 'completed' && incoming.completionStatus !== 'completed') {
    return current;
  }
  if (incoming.completionStatus === 'completed' && current.completionStatus !== 'completed') {
    return incoming;
  }
  return null;
};

export const trainingEvaluationService = {
  /**
   * Saves participant's Penilaian Pelatihan progress as a resumable draft (`in_progress`).
   * Rejects edits if the evaluation has already been finalized (`completed`).
   * Syncs in real time to BOTH Firestore and Google Spreadsheet (Penilaian_Pelatihan).
   */
  async saveDraft(input: SaveTrainingEvaluationInput): Promise<TrainingEvaluationRecord> {
    const { docId, payload } = buildValidatedPayload(input, 'draft');

    if (inFlightKeys.has(docId)) {
      throw new Error('Penilaian pelatihan sedang disimpan. Mohon tunggu sebentar.');
    }
    inFlightKeys.add(docId);

    try {
      const cached = readLocalCache().find((r) => r.id === docId);
      if (cached?.completionStatus === 'completed') {
        throw new Error('Penilaian pelatihan ini sudah diselesaikan dan terkunci.');
      }

      let firestoreSaved = false;
      let firestoreErr: any = null;
      if (!isFirestoreQuotaPaused()) {
        try {
          const docRef = doc(db, TRAINING_EVALUATIONS_COLLECTION, docId);
          const existingSnap = await getDoc(docRef);
          if (existingSnap.exists()) {
            const existingNormalized = normalizeRecord(existingSnap.id, existingSnap.data());
            if (existingNormalized?.completionStatus === 'completed') {
              upsertCacheRecord(existingNormalized);
              throw new Error('Penilaian pelatihan ini sudah diselesaikan dan terkunci.');
            }
            if (existingNormalized?.createdAt) {
              payload.createdAt = existingNormalized.createdAt;
            }
          }
          await setDoc(docRef, payload);
          firestoreSaved = true;
        } catch (err: any) {
          if (err?.message?.includes('terkunci')) {
            throw err;
          }
          if (isFirestoreQuotaError(err)) {
            markFirestoreQuotaExceeded();
          } else {
            firestoreErr = err;
            console.warn('[trainingEvaluationService] Firestore draft warning, continuing to Spreadsheet:', err?.message || err);
          }
        }
      }

      const answeredCount = computeTrainingEvaluationProgress(payload.answers).answeredCount;
      const sheetSync = await pushTrainingEvaluationToSheets({
        ...payload,
        answeredCount,
      });

      if (!firestoreSaved && !sheetSync.synced && !sheetSync.queued && firestoreErr) {
        try {
          handleFirestoreError(
            firestoreErr,
            OperationType.WRITE,
            `${TRAINING_EVALUATIONS_COLLECTION}/${docId}`
          );
        } catch {
          // surface readable error
        }
        throw new Error(
          firestoreErr?.message || 'Gagal menyimpan draf penilaian pelatihan ke server. Silakan coba lagi.'
        );
      }

      upsertCacheRecord(payload);
      return payload;
    } finally {
      inFlightKeys.delete(docId);
    }
  },

  /**
   * Finalizes and locks participant's Penilaian Pelatihan (`completed`).
   * Strictly validates all 38 indicators, prevents duplicates, and syncs realtime to Firestore + Spreadsheet.
   */
  async submitFinal(input: SaveTrainingEvaluationInput): Promise<TrainingEvaluationRecord> {
    const { docId, payload } = buildValidatedPayload(input, 'final');

    if (inFlightKeys.has(docId)) {
      throw new Error('Penilaian pelatihan sedang disimpan. Mohon tunggu sebentar.');
    }
    inFlightKeys.add(docId);

    try {
      const cached = readLocalCache().find((r) => r.id === docId);
      if (cached?.completionStatus === 'completed') {
        throw new Error('Penilaian pelatihan Anda sudah tersimpan dan diselesaikan sebelumnya.');
      }

      let firestoreSaved = false;
      let firestoreErr: any = null;
      if (!isFirestoreQuotaPaused()) {
        try {
          const docRef = doc(db, TRAINING_EVALUATIONS_COLLECTION, docId);
          const existingSnap = await getDoc(docRef);
          if (existingSnap.exists()) {
            const existingNormalized = normalizeRecord(existingSnap.id, existingSnap.data());
            if (existingNormalized?.completionStatus === 'completed') {
              upsertCacheRecord(existingNormalized);
              throw new Error('Penilaian pelatihan Anda sudah tersimpan dan diselesaikan sebelumnya.');
            }
            if (existingNormalized?.createdAt) {
              payload.createdAt = existingNormalized.createdAt;
            }
          }
          await setDoc(docRef, payload);
          firestoreSaved = true;
        } catch (err: any) {
          if (err?.message?.includes('tersimpan dan diselesaikan')) {
            throw err;
          }
          if (isFirestoreQuotaError(err)) {
            markFirestoreQuotaExceeded();
          } else {
            firestoreErr = err;
            console.warn('[trainingEvaluationService] Firestore submit warning, continuing to Spreadsheet:', err?.message || err);
          }
        }
      }

      const answeredCount = computeTrainingEvaluationProgress(payload.answers).answeredCount;
      const sheetSync = await pushTrainingEvaluationToSheets({
        ...payload,
        answeredCount,
      });

      if (!firestoreSaved && !sheetSync.synced && !sheetSync.queued && firestoreErr) {
        try {
          handleFirestoreError(
            firestoreErr,
            OperationType.WRITE,
            `${TRAINING_EVALUATIONS_COLLECTION}/${docId}`
          );
        } catch {
          // surface readable error
        }
        throw new Error(
          firestoreErr?.message || 'Gagal menyelesaikan penilaian pelatihan ke server. Silakan coba lagi.'
        );
      }

      upsertCacheRecord(payload);
      return payload;
    } finally {
      inFlightKeys.delete(docId);
    }
  },

  /**
   * Realtime subscription strictly scoped to ONE participant's own evaluation document
   * for their active training program (Firestore + Google Spreadsheet).
   */
  subscribeParticipantEvaluation(
    trainingId: string,
    participantId: string,
    onData: (record: TrainingEvaluationRecord | null) => void
  ): Unsubscribe {
    if (!trainingId || !participantId) {
      onData(null);
      return () => {};
    }

    const docId = buildTrainingEvaluationDocId(trainingId, participantId);

    const emitFromCache = () => {
      const found = readLocalCache().find((item) => item.id === docId) || null;
      onData(found);
    };

    emitFromCache();

    const onLocalEvent = () => emitFromCache();
    if (typeof window !== 'undefined') {
      window.addEventListener(TRAINING_EVALUATIONS_EVENT, onLocalEvent);
    }

    let firestoreUnsub: Unsubscribe | null = null;
    if (!isFirestoreQuotaPaused()) {
      try {
        const docRef = doc(db, TRAINING_EVALUATIONS_COLLECTION, docId);
        firestoreUnsub = onSnapshot(
          docRef,
          (snap) => {
            if (snap.exists()) {
              const rec = normalizeRecord(snap.id, snap.data());
              if (rec) {
                const merged = mergeNonDestructiveById([readLocalCache(), [rec]], {
                  preferWinner: preferCompletedEvaluation,
                });
                writeLocalCache(merged);
                emitFromCache();
                return;
              }
            }
            emitFromCache();
          },
          (err) => {
            if (isFirestoreQuotaError(err)) {
              markFirestoreQuotaExceeded();
            } else {
              console.warn('[trainingEvaluationService] participant listener error:', err?.message);
            }
            emitFromCache();
          }
        );
      } catch {
        emitFromCache();
      }
    }

    const sheetChannel = createSpreadsheetRealtimeChannel<TrainingEvaluationRecord[]>({
      channelName: TRAINING_EVAL_SYNC_CHANNEL,
      intervalMs: 12000,
      storageKeys: [LOCAL_CACHE_KEY],
      readLocal: () => readLocalCache(),
      fetchRemote: async () => {
        const sheetRaw = await fetchTrainingEvaluationsFromSheets({ trainingId, participantId });
        if (!Array.isArray(sheetRaw)) return readLocalCache();
        const sheetList = sheetRaw
          .map((item) => normalizeRecord(String(item?.id || ''), item))
          .filter((x): x is TrainingEvaluationRecord => Boolean(x));
        const merged = mergeNonDestructiveById([readLocalCache(), sheetList], {
          preferWinner: preferCompletedEvaluation,
        });
        writeLocalCache(merged);
        return merged;
      },
    });

    const unsubSheet = sheetChannel.subscribe(() => {
      emitFromCache();
    });

    return () => {
      if (firestoreUnsub) firestoreUnsub();
      unsubSheet();
      if (typeof window !== 'undefined') {
        window.removeEventListener(TRAINING_EVALUATIONS_EVENT, onLocalEvent);
      }
    };
  },

  /**
   * Fetches all Penilaian Pelatihan records (Firestore + Spreadsheet) for Admin Dashboard.
   */
  async getAllEvaluations(): Promise<TrainingEvaluationRecord[]> {
    const cached = readLocalCache();
    const [firestoreRecords, sheetRaw] = await Promise.all([
      (async (): Promise<TrainingEvaluationRecord[]> => {
        if (isFirestoreQuotaPaused()) return [];
        try {
          const q = query(collection(db, TRAINING_EVALUATIONS_COLLECTION), limit(1000));
          const snap = await getDocs(q);
          const records: TrainingEvaluationRecord[] = [];
          snap.forEach((docSnap) => {
            const rec = normalizeRecord(docSnap.id, docSnap.data());
            if (rec) records.push(rec);
          });
          return records;
        } catch (err) {
          if (isFirestoreQuotaError(err)) markFirestoreQuotaExceeded();
          else console.warn('[trainingEvaluationService] getAllEvaluations error:', err);
          return [];
        }
      })(),
      fetchTrainingEvaluationsFromSheets().catch(() => null),
    ]);

    const sheetRecords = Array.isArray(sheetRaw)
      ? sheetRaw
          .map((item) => normalizeRecord(String(item?.id || ''), item))
          .filter((x): x is TrainingEvaluationRecord => Boolean(x))
      : [];

    const merged = mergeNonDestructiveById([cached, sheetRecords, firestoreRecords], {
      preferWinner: preferCompletedEvaluation,
    });
    writeLocalCache(merged);

    if (firestoreRecords.length > 0 && sheetRaw !== null) {
      mirrorMissingRecordsToSheets(
        'training_eval',
        firestoreRecords,
        sheetRecords,
        (rec) =>
          pushTrainingEvaluationToSheets({
            ...rec,
            answeredCount: computeTrainingEvaluationProgress(rec.answers).answeredCount,
          })
      ).catch(() => {});
    }

    return merged;
  },

  /**
   * Realtime subscription to all Penilaian Pelatihan records (Firestore + Google Spreadsheet)
   * for Admin Dashboard.
   */
  subscribeAllEvaluations(
    onData: (records: TrainingEvaluationRecord[]) => void
  ): Unsubscribe {
    const emitFromCache = () => {
      const sorted = [...readLocalCache()].sort(
        (a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt)
      );
      onData(sorted);
    };

    emitFromCache();

    const onLocalEvent = () => emitFromCache();
    if (typeof window !== 'undefined') {
      window.addEventListener(TRAINING_EVALUATIONS_EVENT, onLocalEvent);
    }

    let latestFirestore: TrainingEvaluationRecord[] = [];
    let firestoreUnsub: Unsubscribe | null = null;
    if (!isFirestoreQuotaPaused()) {
      try {
        const q = query(collection(db, TRAINING_EVALUATIONS_COLLECTION), limit(1000));
        firestoreUnsub = onSnapshot(
          q,
          (snap) => {
            const remoteRecords: TrainingEvaluationRecord[] = [];
            snap.forEach((docSnap) => {
              const rec = normalizeRecord(docSnap.id, docSnap.data());
              if (rec) remoteRecords.push(rec);
            });
            latestFirestore = remoteRecords;
            const merged = mergeNonDestructiveById([readLocalCache(), remoteRecords], {
              preferWinner: preferCompletedEvaluation,
            });
            writeLocalCache(merged);
            onData(merged);
          },
          (err) => {
            if (isFirestoreQuotaError(err)) {
              markFirestoreQuotaExceeded();
            } else {
              console.warn('[trainingEvaluationService] admin listener error:', err?.message);
            }
            emitFromCache();
          }
        );
      } catch {
        emitFromCache();
      }
    }

    const sheetChannel = createSpreadsheetRealtimeChannel<TrainingEvaluationRecord[]>({
      channelName: TRAINING_EVAL_SYNC_CHANNEL,
      intervalMs: 12000,
      storageKeys: [LOCAL_CACHE_KEY],
      readLocal: () => readLocalCache(),
      fetchRemote: async () => {
        const sheetRaw = await fetchTrainingEvaluationsFromSheets();
        if (!Array.isArray(sheetRaw)) return readLocalCache();
        const sheetRecords = sheetRaw
          .map((item) => normalizeRecord(String(item?.id || ''), item))
          .filter((x): x is TrainingEvaluationRecord => Boolean(x));

        const merged = mergeNonDestructiveById([readLocalCache(), sheetRecords, latestFirestore], {
          preferWinner: preferCompletedEvaluation,
        });
        writeLocalCache(merged);

        if (latestFirestore.length > 0) {
          mirrorMissingRecordsToSheets(
            'training_eval',
            latestFirestore,
            sheetRecords,
            (rec) =>
              pushTrainingEvaluationToSheets({
                ...rec,
                answeredCount: computeTrainingEvaluationProgress(rec.answers).answeredCount,
              })
          ).catch(() => {});
        }
        return merged;
      },
    });

    const unsubSheet = sheetChannel.subscribe((records) => {
      onData(records);
    });

    return () => {
      if (firestoreUnsub) firestoreUnsub();
      unsubSheet();
      if (typeof window !== 'undefined') {
        window.removeEventListener(TRAINING_EVALUATIONS_EVENT, onLocalEvent);
      }
    };
  },

  /**
   * Restores validated training evaluation records from a backup file.
   * Respects Firestore immutability for already-completed records and syncs non-destructively to Sheets.
   */
  async restoreFromBackup(
    rawRecords: any[],
    options: { syncToCloud?: boolean } = {}
  ): Promise<{ restoredCount: number; firestoreSynced: number; sheetsSynced: number }> {
    const { syncToCloud = true } = options;
    if (!Array.isArray(rawRecords) || rawRecords.length === 0) {
      return { restoredCount: 0, firestoreSynced: 0, sheetsSynced: 0 };
    }

    const normalized: TrainingEvaluationRecord[] = [];
    for (const raw of rawRecords) {
      if (!raw || typeof raw !== 'object') continue;
      const rawId =
        String(raw.id || '').trim() ||
        buildTrainingEvaluationDocId(String(raw.trainingId || ''), String(raw.participantId || ''));
      const safeId = rawId.replace(/[^a-zA-Z0-9_-]+/g, '_').slice(0, 160);
      const rec = normalizeRecord(safeId, {
        ...raw,
        id: safeId,
        trainingName: String(raw.trainingName || raw.trainingId || 'Pelatihan HW').slice(0, 240),
        participantName: String(raw.participantName || raw.participantId || 'Peserta').slice(0, 160),
      });
      if (!rec || !/^[a-zA-Z0-9_-]+$/.test(rec.id)) continue;
      if (rec.completionStatus === 'not_started') continue;
      if (rec.completionStatus === 'completed' && !rec.completedAt) {
        rec.completedAt = rec.updatedAt || rec.createdAt || new Date().toISOString();
      }
      normalized.push(rec);
    }

    if (normalized.length === 0) {
      return { restoredCount: 0, firestoreSynced: 0, sheetsSynced: 0 };
    }

    const merged = mergeNonDestructiveById([readLocalCache(), normalized], {
      preferWinner: preferCompletedEvaluation,
    }).sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));
    writeLocalCache(merged);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent(TRAINING_EVALUATIONS_EVENT, { detail: { restoredCount: normalized.length } }));
    }

    let firestoreSynced = 0;
    let sheetsSynced = 0;

    if (syncToCloud) {
      for (const rec of normalized) {
        if (!isFirestoreQuotaPaused()) {
          try {
            const docRef = doc(db, TRAINING_EVALUATIONS_COLLECTION, rec.id);
            const snap = await getDoc(docRef);
            if (!snap.exists()) {
              await setDoc(docRef, rec);
              firestoreSynced += 1;
            } else {
              const existing = normalizeRecord(snap.id, snap.data());
              if (existing && existing.completionStatus !== 'completed') {
                await setDoc(docRef, {
                  ...rec,
                  id: existing.id,
                  trainingId: existing.trainingId,
                  participantId: existing.participantId,
                  createdAt: existing.createdAt,
                });
                firestoreSynced += 1;
              }
            }
          } catch (err: any) {
            if (isFirestoreQuotaError(err)) {
              markFirestoreQuotaExceeded();
            } else {
              console.warn('[trainingEvaluationService] restore Firestore skip:', rec.id, err?.message || err);
            }
          }
        }

        try {
          const answeredCount = computeTrainingEvaluationProgress(rec.answers).answeredCount;
          const res = await pushTrainingEvaluationToSheets({ ...rec, answeredCount });
          if (res.synced || res.queued) sheetsSynced += 1;
        } catch {
          // Non-blocking sheet sync
        }
      }
    }

    return { restoredCount: normalized.length, firestoreSynced, sheetsSynced };
  },
};

export { resolveCanonicalTrainingId, resolveCanonicalParticipantId };
