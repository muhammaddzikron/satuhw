import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  setDoc,
  where,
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
  ActiveTrainingTrainer,
  ParticipantEvaluationProgress,
  TRAINER_EVALUATION_INDICATORS,
  GRADE_WEIGHT_MAP,
  TrainerEvaluationAnswers,
  TrainerEvaluationRecord,
  isValidTrainerRatingGrade,
} from '../types/trainerEvaluation';
import {
  AssignedTrainingEntry,
  getActivityTrainerRoles,
  isJayaMatahari1Member,
} from '../utils/trainingUtils';
import { matchesAssignedTrainer } from '../utils/authRoles';
import { User } from '../types';
import { createSpreadsheetRealtimeChannel } from './trainingRealtimeService';
import {
  TRAINER_EVAL_SYNC_CHANNEL,
  fetchTrainerEvaluationsFromSheets,
  mergeNonDestructiveById,
  mirrorMissingRecordsToSheets,
  pushTrainerEvaluationToSheets,
} from './trainingSpreadsheetSync';

export const TRAINER_EVALUATIONS_COLLECTION = 'trainer_evaluations';
export const TRAINER_EVALUATIONS_EVENT = 'trainer_evaluations_updated';
const LOCAL_CACHE_KEY = 'hw_trainer_evaluations_cache_v1';
const MAX_SUGGESTION_LENGTH = 4000;

let memoryCache: TrainerEvaluationRecord[] = [];
const inFlightSubmissionKeys = new Set<string>();

/* ============================================================================
 * CANONICAL ID & NORMALIZATION HELPERS
 * ========================================================================== */

export const slugifyEvaluationKey = (raw: unknown, maxLen = 44): string => {
  const cleaned = String(raw || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  if (!cleaned) return 'unknown';
  return cleaned.slice(0, maxLen);
};

export const normalizeTrainerIdFromName = (trainerName: string): string => {
  return `trn_${slugifyEvaluationKey(trainerName, 64)}`;
};

export const resolveCanonicalTrainingId = (activity: any, userApp?: any): string => {
  const raw =
    activity?.id ||
    userApp?.activityId ||
    userApp?.activity_id ||
    activity?.namaKegiatan ||
    userApp?.pelatihanAkanDiikuti ||
    '';
  const cleaned = String(raw || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 100);
  return cleaned || 'training_default';
};

export const resolveCanonicalParticipantId = (userApp: any, user?: User | null): string => {
  const raw =
    userApp?.id ||
    userApp?.userId ||
    user?.id ||
    (user as any)?.uid ||
    userApp?.noKta ||
    userApp?.nomorKta ||
    userApp?.email ||
    user?.email ||
    '';
  const cleaned = String(raw || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 100);
  return cleaned;
};

/**
 * Deterministic Firestore Document ID for (trainingId, participantId, trainerId).
 * Mathematically guarantees at the database level that one participant can only
 * create ONE evaluation per trainer per training program.
 */
export const buildTrainerEvaluationDocId = (
  trainingId: string,
  participantId: string,
  trainerId: string
): string => {
  const t = slugifyEvaluationKey(trainingId, 36);
  const p = slugifyEvaluationKey(participantId, 36);
  const tr = slugifyEvaluationKey(trainerId, 44);
  return `ev_${t}__${p}__${tr}`.slice(0, 128);
};

/* ============================================================================
 * ACTIVE TRAINER EXTRACTION (RELATIONAL — NO DUPLICATE DATA)
 * ========================================================================== */

const isMemberExplicitlyInactive = (member: any): boolean => {
  if (!member) return false;
  const st = String(member.status || member.statusAktivasi || '').toLowerCase().trim();
  return (
    st === 'nonaktif' ||
    st === 'tidak aktif' ||
    st === 'tidak_aktif' ||
    st === 'inactive' ||
    st === 'suspended' ||
    st === 'deleted' ||
    st === 'rejected'
  );
};

const hasMemberRoleInfo = (member: any): boolean => {
  if (!member) return false;
  return Boolean(
    (Array.isArray(member.roles) && member.roles.length > 0) ||
    member.role ||
    member.primaryRole ||
    member.roleUtama ||
    member.hakAkses ||
    member.jabatanRole
  );
};

/**
 * Resolves the active Pelatih (strictly Pelatih Utama / role Jaya Matahari 1)
 * assigned to a specific training program from existing settings.trainingTrainerConfigs
 * and activity fields.
 * Asisten Pelatih (Jaya Melati 2) are explicitly excluded from Penilaian Pelatih.
 * Never fabricates fallback trainers when none are assigned.
 */
export const getActiveTrainersForActivity = (
  activity: any,
  settings?: any,
  members: any[] = []
): ActiveTrainingTrainer[] => {
  if (!activity) return [];
  const trainingId = resolveCanonicalTrainingId(activity);
  const trainingName = String(
    activity.namaKegiatan || activity.namaPelatihan || activity.jenisPelatihan || 'Pelatihan HW'
  ).trim();

  // Only take `pelatih` (Pelatih Utama / Jaya Matahari 1); exclude `asistenPelatih`
  const { pelatih } = getActivityTrainerRoles(activity, settings);
  const seenKeys = new Set<string>();
  const result: ActiveTrainingTrainer[] = [];

  const appendTrainer = (rawName: string) => {
    const cleanName = String(rawName || '').trim();
    if (!cleanName) return;
    const trainerId = normalizeTrainerIdFromName(cleanName);
    if (seenKeys.has(trainerId)) return;

    // Cross-reference existing members list if available (strictly relational, no duplication).
    // When multiple member rows match the same trainer name, prefer an active Jaya Matahari 1 record first
    // so a duplicate 'umum'-only row can never hide a legitimate assigned Pelatih.
    const matchedMembers =
      Array.isArray(members) && members.length > 0
        ? members.filter((m) => matchesAssignedTrainer(cleanName, m as User))
        : [];
    const activeMatchedMembers = matchedMembers.filter((m) => !isMemberExplicitlyInactive(m));
    const matchedMember =
      activeMatchedMembers.find((m) => isJayaMatahari1Member(m)) ||
      activeMatchedMembers[0] ||
      matchedMembers[0];

    if (matchedMember && activeMatchedMembers.length === 0 && isMemberExplicitlyInactive(matchedMember)) {
      return;
    }

    // Enforce Jaya Matahari 1 role when member role metadata is present
    if (matchedMember && hasMemberRoleInfo(matchedMember) && !isJayaMatahari1Member(matchedMember)) {
      return;
    }

    seenKeys.add(trainerId);
    result.push({
      trainerId,
      trainerName: cleanName,
      role: 'Pelatih',
      trainingId,
      trainingName,
      memberId: matchedMember?.id ? String(matchedMember.id) : undefined,
      email: matchedMember?.email ? String(matchedMember.email) : undefined,
      photo: matchedMember?.photo || matchedMember?.foto || undefined,
    });
  };

  pelatih.forEach((name) => appendTrainer(name));

  return result;
};

/* ============================================================================
 * PROGRESS & MATCHING HELPERS
 * ========================================================================== */

export const doesEvaluationMatchTrainer = (
  ev: TrainerEvaluationRecord,
  trainer: Pick<ActiveTrainingTrainer, 'trainerId' | 'trainerName'>
): boolean => {
  if (!ev || !trainer) return false;
  if (ev.trainerId && trainer.trainerId && ev.trainerId === trainer.trainerId) return true;
  return (
    normalizeTrainerIdFromName(ev.trainerName || '') ===
    normalizeTrainerIdFromName(trainer.trainerName || '')
  );
};

export const doesEvaluationMatchTraining = (
  ev: TrainerEvaluationRecord,
  trainingId: string,
  trainingName?: string
): boolean => {
  if (!ev) return false;
  if (trainingId && ev.trainingId && slugifyEvaluationKey(ev.trainingId, 100) === slugifyEvaluationKey(trainingId, 100)) {
    return true;
  }
  if (trainingName && ev.trainingName) {
    const a = ev.trainingName.toLowerCase().trim();
    const b = trainingName.toLowerCase().trim();
    if (a && b && a === b) return true;
  }
  return false;
};

export const doesEvaluationMatchParticipant = (
  ev: TrainerEvaluationRecord,
  participantId: string,
  userApp?: any,
  user?: User | null
): boolean => {
  if (!ev) return false;
  const evPid = String(ev.participantId || '').trim();
  if (participantId && evPid && evPid === participantId) return true;

  const candidateIds = new Set(
    [
      participantId,
      userApp?.id,
      userApp?.userId,
      user?.id,
      (user as any)?.uid,
    ]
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

/**
 * Computes exact completion percentage:
 * (Jumlah Pelatih Aktif yang Sudah Dinilai / Total Pelatih Aktif) * 100%
 */
export const computeParticipantEvaluationProgress = (
  activeTrainers: ActiveTrainingTrainer[],
  participantEvaluations: TrainerEvaluationRecord[]
): ParticipantEvaluationProgress => {
  const totalTrainers = activeTrainers.length;
  const evaluatedTrainerIds = new Set<string>();

  if (totalTrainers === 0) {
    return {
      totalTrainers: 0,
      evaluatedCount: 0,
      remainingCount: 0,
      percentage: 0,
      isComplete: false,
      evaluatedTrainerIds,
    };
  }

  for (const trainer of activeTrainers) {
    const matched = participantEvaluations.some(
      (ev) =>
        doesEvaluationMatchTraining(ev, trainer.trainingId, trainer.trainingName) &&
        doesEvaluationMatchTrainer(ev, trainer)
    );
    if (matched) {
      evaluatedTrainerIds.add(trainer.trainerId);
    }
  }

  const evaluatedCount = evaluatedTrainerIds.size;
  const remainingCount = Math.max(0, totalTrainers - evaluatedCount);
  const percentage = Math.round((evaluatedCount / totalTrainers) * 100);
  const isComplete = totalTrainers > 0 && evaluatedCount >= totalTrainers;

  return {
    totalTrainers,
    evaluatedCount,
    remainingCount,
    percentage,
    isComplete,
    evaluatedTrainerIds,
  };
};

/**
 * Strictly isolates evaluations visible to a logged-in Pelatih (Jaya Matahari 1).
 * A trainer can ONLY view evaluations addressed to themselves within trainings
 * where they are assigned as Pelatih (not Asisten Pelatih) — never another trainer's evaluations.
 */
export const filterEvaluationsForTrainerUser = (
  allEvaluations: TrainerEvaluationRecord[],
  user: User | null | undefined,
  assignedTrainingEntries: AssignedTrainingEntry[]
): TrainerEvaluationRecord[] => {
  if (!user || !Array.isArray(assignedTrainingEntries) || assignedTrainingEntries.length === 0) {
    return [];
  }

  // Only trainings where the user is assigned as Pelatih Utama (exclude Asisten Pelatih)
  const pelatihEntries = assignedTrainingEntries.filter((entry) => Boolean(entry?.isPelatih));
  if (pelatihEntries.length === 0) {
    return [];
  }

  const assignedTrainingIds = new Set(
    pelatihEntries.map((entry) =>
      slugifyEvaluationKey(resolveCanonicalTrainingId(entry.activity), 100)
    )
  );
  const assignedTrainingNames = new Set(
    pelatihEntries
      .map((entry) =>
        String(entry.activity?.namaKegiatan || entry.activity?.jenisPelatihan || '')
          .toLowerCase()
          .trim()
      )
      .filter(Boolean)
  );

  return allEvaluations.filter((ev) => {
    if (ev.trainerRole === 'Asisten Pelatih') return false;
    const matchesTrainerSelf = matchesAssignedTrainer(ev.trainerName, user);
    if (!matchesTrainerSelf) return false;

    const evTid = slugifyEvaluationKey(ev.trainingId, 100);
    const evTName = String(ev.trainingName || '').toLowerCase().trim();
    return assignedTrainingIds.has(evTid) || (Boolean(evTName) && assignedTrainingNames.has(evTName));
  });
};

/* ============================================================================
 * LOCAL CACHE & SANITIZATION
 * ========================================================================== */

const readLocalCache = (): TrainerEvaluationRecord[] => {
  if (memoryCache.length > 0) return memoryCache;
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(LOCAL_CACHE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      memoryCache = parsed.filter(isValidEvaluationRecordShape);
      return memoryCache;
    }
  } catch {
    // Ignore storage read errors
  }
  return [];
};

const writeLocalCache = (items: TrainerEvaluationRecord[]): void => {
  memoryCache = items;
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(LOCAL_CACHE_KEY, JSON.stringify(items));
  } catch {
    // Ignore quota errors on localStorage
  }
};

const upsertCacheRecord = (record: TrainerEvaluationRecord): TrainerEvaluationRecord[] => {
  const existing = readLocalCache();
  const idx = existing.findIndex((item) => item.id === record.id);
  const next =
    idx >= 0
      ? existing.map((item, i) => (i === idx ? record : item))
      : [record, ...existing];
  writeLocalCache(next);
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(TRAINER_EVALUATIONS_EVENT, { detail: { record } }));
  }
  return next;
};

const isValidEvaluationRecordShape = (raw: any): raw is TrainerEvaluationRecord => {
  if (!raw || typeof raw !== 'object') return false;
  if (!raw.id || !raw.trainingId || !raw.participantId || !raw.trainerId || !raw.trainerName) {
    return false;
  }
  if (!raw.answers || typeof raw.answers !== 'object') return false;
  return TRAINER_EVALUATION_INDICATORS.every((ind) => isValidTrainerRatingGrade(raw.answers[ind.key]));
};

const normalizeFirestoreRecord = (id: string, data: any): TrainerEvaluationRecord | null => {
  if (!data || typeof data !== 'object') return null;
  const candidate = { ...data, id: String(data.id || id) };
  if (!isValidEvaluationRecordShape(candidate)) return null;
  return {
    id: String(candidate.id),
    trainingId: String(candidate.trainingId),
    trainingName: String(candidate.trainingName || ''),
    participantId: String(candidate.participantId),
    participantName: String(candidate.participantName || ''),
    ...(candidate.participantEmail ? { participantEmail: String(candidate.participantEmail) } : {}),
    ...(candidate.participantNoKta ? { participantNoKta: String(candidate.participantNoKta) } : {}),
    ...(candidate.participantAsalDaerah ? { participantAsalDaerah: String(candidate.participantAsalDaerah) } : {}),
    trainerId: String(candidate.trainerId),
    trainerName: String(candidate.trainerName),
    ...(candidate.trainerRole === 'Pelatih' || candidate.trainerRole === 'Asisten Pelatih'
      ? { trainerRole: candidate.trainerRole }
      : {}),
    answers: {
      attitudeAppearance: candidate.answers.attitudeAppearance,
      materialMastery: candidate.answers.materialMastery,
      presentationSystematics: candidate.answers.presentationSystematics,
      teachingMethods: candidate.answers.teachingMethods,
      teachingAids: candidate.answers.teachingAids,
      voiceIntonation: candidate.answers.voiceIntonation,
      languageUsage: candidate.answers.languageUsage,
      timeManagement: candidate.answers.timeManagement,
      classManagement: candidate.answers.classManagement,
      learningObjectiveAchievement: candidate.answers.learningObjectiveAchievement,
    },
    suggestions: String(candidate.suggestions || ''),
    completionStatus: 'completed',
    createdAt: String(candidate.createdAt || new Date().toISOString()),
    updatedAt: String(candidate.updatedAt || candidate.createdAt || new Date().toISOString()),
  };
};

/* ============================================================================
 * VALIDATED SUBMISSION & FIRESTORE REALTIME QUERIES
 * ========================================================================== */

export interface SubmitTrainerEvaluationInput {
  trainingId: string;
  trainingName: string;
  participantId: string;
  participantName: string;
  participantEmail?: string;
  participantNoKta?: string;
  participantAsalDaerah?: string;
  trainer: ActiveTrainingTrainer;
  allowedActiveTrainers: ActiveTrainingTrainer[];
  answers: Partial<TrainerEvaluationAnswers>;
  suggestions?: string;
}

export const trainerEvaluationService = {
  /**
   * Validates and creates a single trainer evaluation in Firestore.
   * Enforces:
   * 1. All 10 indicators answered with A/B/C/D.
   * 2. Trainer belongs strictly to the participant's active training program.
   * 3. Deterministic doc ID + existence check + in-flight mutex prevents duplicates.
   */
  async submitEvaluation(input: SubmitTrainerEvaluationInput): Promise<TrainerEvaluationRecord> {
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

    // Validate trainer strictly belongs to this program's active trainers list
    const allowedTrainer = input.allowedActiveTrainers.find(
      (t) =>
        t.trainerId === input.trainer.trainerId &&
        slugifyEvaluationKey(t.trainingId, 100) === slugifyEvaluationKey(trainingId, 100)
    );
    if (!allowedTrainer) {
      throw new Error('Pelatih tidak terdaftar sebagai pelatih aktif pada program pelatihan Anda.');
    }

    // Validate all 10 indicators strictly
    const validatedAnswers = {} as TrainerEvaluationAnswers;
    for (const ind of TRAINER_EVALUATION_INDICATORS) {
      const val = input.answers?.[ind.key];
      if (!isValidTrainerRatingGrade(val)) {
        throw new Error(`Indikator "${ind.num}. ${ind.label}" wajib dipilih (A, B, C, atau D).`);
      }
      validatedAnswers[ind.key] = val;
    }

    const docId = buildTrainerEvaluationDocId(trainingId, participantId, allowedTrainer.trainerId);

    // Double-click / concurrent submission guard
    if (inFlightSubmissionKeys.has(docId)) {
      throw new Error('Penilaian untuk pelatih ini sedang disimpan. Mohon tunggu sebentar.');
    }

    inFlightSubmissionKeys.add(docId);
    try {
      // Check local cache for immediate duplicate detection
      const cached = readLocalCache();
      if (cached.some((item) => item.id === docId)) {
        throw new Error(`Penilaian untuk ${allowedTrainer.trainerName} sudah tersimpan sebelumnya.`);
      }

      const nowIso = new Date().toISOString();
      const sanitizedSuggestions = String(input.suggestions || '').trim().slice(0, MAX_SUGGESTION_LENGTH);

      const payload: TrainerEvaluationRecord = {
        id: docId,
        trainingId,
        trainingName,
        participantId,
        participantName,
        ...(input.participantEmail ? { participantEmail: String(input.participantEmail).trim().slice(0, 160) } : {}),
        ...(input.participantNoKta ? { participantNoKta: String(input.participantNoKta).trim().slice(0, 80) } : {}),
        ...(input.participantAsalDaerah
          ? { participantAsalDaerah: String(input.participantAsalDaerah).trim().slice(0, 160) }
          : {}),
        trainerId: allowedTrainer.trainerId.slice(0, 128),
        trainerName: allowedTrainer.trainerName.slice(0, 160),
        trainerRole: allowedTrainer.role,
        answers: validatedAnswers,
        suggestions: sanitizedSuggestions,
        completionStatus: 'completed',
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      let firestoreSaved = false;
      if (!isFirestoreQuotaPaused()) {
        const docRef = doc(db, TRAINER_EVALUATIONS_COLLECTION, docId);
        try {
          const existingSnap = await getDoc(docRef);
          if (existingSnap.exists()) {
            const existingNormalized = normalizeFirestoreRecord(existingSnap.id, existingSnap.data());
            if (existingNormalized) {
              upsertCacheRecord(existingNormalized);
            }
            throw new Error(`Penilaian untuk ${allowedTrainer.trainerName} sudah pernah dikirim dan tersimpan.`);
          }
          await setDoc(docRef, payload);
          firestoreSaved = true;
        } catch (err: any) {
          if (err instanceof Error && err.message.includes('sudah pernah dikirim')) {
            throw err;
          }
          if (isFirestoreQuotaError(err)) {
            markFirestoreQuotaExceeded();
          } else {
            console.warn('[trainerEvaluationService] Firestore write warning, continuing to Spreadsheet:', err?.message || err);
          }
        }
      }

      const avgScore = Number(
        (
          TRAINER_EVALUATION_INDICATORS.reduce(
            (sum, ind) => sum + (GRADE_WEIGHT_MAP[validatedAnswers[ind.key]] || 0),
            0
          ) / TRAINER_EVALUATION_INDICATORS.length
        ).toFixed(2)
      );

      // Realtime non-destructive push to Google Spreadsheet (Penilaian_Pelatih) with automatic retry queue
      const sheetSync = await pushTrainerEvaluationToSheets({
        ...payload,
        averageScore: avgScore,
      });

      if (!firestoreSaved && !sheetSync.synced && !sheetSync.queued) {
        throw new Error('Gagal menyimpan penilaian pelatih. Periksa koneksi internet Anda lalu coba lagi.');
      }

      upsertCacheRecord(payload);
      return payload;
    } finally {
      inFlightSubmissionKeys.delete(docId);
    }
  },

  /**
   * Fetches evaluations for a specific participant & training program (one-time).
   * Non-destructively merges Firestore + Google Spreadsheet + local cache.
   */
  async getParticipantEvaluations(
    trainingId: string,
    participantId: string
  ): Promise<TrainerEvaluationRecord[]> {
    const localAll = readLocalCache();
    const localFiltered = localAll.filter(
      (ev) =>
        doesEvaluationMatchTraining(ev, trainingId) &&
        ev.participantId === participantId
    );
    if (!trainingId || !participantId) {
      return localFiltered;
    }

    const [firestoreList, sheetRaw] = await Promise.all([
      (async (): Promise<TrainerEvaluationRecord[]> => {
        if (isFirestoreQuotaPaused()) return [];
        try {
          const q = query(
            collection(db, TRAINER_EVALUATIONS_COLLECTION),
            where('participantId', '==', participantId),
            limit(100)
          );
          const snap = await getDocs(q);
          const remote: TrainerEvaluationRecord[] = [];
          snap.forEach((docSnap) => {
            const norm = normalizeFirestoreRecord(docSnap.id, docSnap.data());
            if (norm) remote.push(norm);
          });
          return remote;
        } catch (err) {
          if (isFirestoreQuotaError(err)) markFirestoreQuotaExceeded();
          else console.warn('Gagal memuat penilaian pelatih peserta dari Firestore:', err);
          return [];
        }
      })(),
      fetchTrainerEvaluationsFromSheets({ trainingId, participantId }).catch(() => null),
    ]);

    const sheetList: TrainerEvaluationRecord[] = Array.isArray(sheetRaw)
      ? sheetRaw
          .map((item) => normalizeFirestoreRecord(String(item?.id || ''), item))
          .filter((x): x is TrainerEvaluationRecord => Boolean(x))
      : [];

    const mergedAll = mergeNonDestructiveById([localAll, sheetList, firestoreList]);
    writeLocalCache(mergedAll);

    if (firestoreList.length > 0 && sheetRaw !== null) {
      mirrorMissingRecordsToSheets(
        'trainer_eval',
        firestoreList,
        sheetList,
        (rec) => {
          const avg = Number(
            (
              TRAINER_EVALUATION_INDICATORS.reduce(
                (sum, ind) => sum + (GRADE_WEIGHT_MAP[rec.answers[ind.key]] || 0),
                0
              ) / TRAINER_EVALUATION_INDICATORS.length
            ).toFixed(2)
          );
          return pushTrainerEvaluationToSheets({ ...rec, averageScore: avg });
        }
      ).catch(() => {});
    }

    return mergedAll.filter(
      (ev) =>
        doesEvaluationMatchTraining(ev, trainingId) &&
        ev.participantId === participantId
    );
  },

  /**
   * Subscribes to realtime updates for a participant's own evaluations (Firestore + Spreadsheet).
   */
  subscribeParticipantEvaluations(
    trainingId: string,
    participantId: string,
    onData: (records: TrainerEvaluationRecord[]) => void
  ): Unsubscribe {
    const emitFromCache = () => {
      const filtered = readLocalCache().filter(
        (ev) =>
          doesEvaluationMatchTraining(ev, trainingId) &&
          ev.participantId === participantId
      );
      onData(filtered);
    };

    emitFromCache();

    const handleLocalEvent = () => emitFromCache();
    if (typeof window !== 'undefined') {
      window.addEventListener(TRAINER_EVALUATIONS_EVENT, handleLocalEvent);
    }

    let unsubFirestore: Unsubscribe = () => {};
    if (!isFirestoreQuotaPaused() && participantId) {
      const q = query(
        collection(db, TRAINER_EVALUATIONS_COLLECTION),
        where('participantId', '==', participantId),
        limit(100)
      );

      unsubFirestore = onSnapshot(
        q,
        (snap) => {
          const remote: TrainerEvaluationRecord[] = [];
          snap.forEach((docSnap) => {
            const norm = normalizeFirestoreRecord(docSnap.id, docSnap.data());
            if (norm) remote.push(norm);
          });
          const mergedAll = mergeNonDestructiveById([readLocalCache(), remote]);
          writeLocalCache(mergedAll);
          emitFromCache();
        },
        (error) => {
          if (isFirestoreQuotaError(error)) {
            markFirestoreQuotaExceeded();
            emitFromCache();
            return;
          }
          try {
            handleFirestoreError(error, OperationType.LIST, TRAINER_EVALUATIONS_COLLECTION);
          } catch {
            emitFromCache();
          }
        }
      );
    }

    // Realtime Google Spreadsheet polling + BroadcastChannel sync
    const sheetChannel = createSpreadsheetRealtimeChannel<TrainerEvaluationRecord[]>({
      channelName: TRAINER_EVAL_SYNC_CHANNEL,
      intervalMs: 12000,
      storageKeys: [LOCAL_CACHE_KEY],
      readLocal: () => readLocalCache(),
      fetchRemote: async () => {
        if (!participantId) return readLocalCache();
        const sheetRaw = await fetchTrainerEvaluationsFromSheets({ trainingId, participantId });
        if (!Array.isArray(sheetRaw)) return readLocalCache();
        const sheetList = sheetRaw
          .map((item) => normalizeFirestoreRecord(String(item?.id || ''), item))
          .filter((x): x is TrainerEvaluationRecord => Boolean(x));
        const merged = mergeNonDestructiveById([readLocalCache(), sheetList]);
        writeLocalCache(merged);
        return merged;
      },
    });

    const unsubSheet = sheetChannel.subscribe(() => {
      emitFromCache();
    });

    return () => {
      unsubFirestore();
      unsubSheet();
      if (typeof window !== 'undefined') {
        window.removeEventListener(TRAINER_EVALUATIONS_EVENT, handleLocalEvent);
      }
    };
  },

  /**
   * Fetches all evaluations (Admin / Trainer dashboard — role scoping applied by caller & helper).
   * Non-destructively merges Firestore + Google Spreadsheet + local cache.
   */
  async getAllEvaluations(): Promise<TrainerEvaluationRecord[]> {
    const cached = readLocalCache();
    const [firestoreList, sheetRaw] = await Promise.all([
      (async (): Promise<TrainerEvaluationRecord[]> => {
        if (isFirestoreQuotaPaused()) return [];
        try {
          const q = query(collection(db, TRAINER_EVALUATIONS_COLLECTION), limit(1000));
          const snap = await getDocs(q);
          const remote: TrainerEvaluationRecord[] = [];
          snap.forEach((docSnap) => {
            const norm = normalizeFirestoreRecord(docSnap.id, docSnap.data());
            if (norm) remote.push(norm);
          });
          return remote;
        } catch (err) {
          if (isFirestoreQuotaError(err)) markFirestoreQuotaExceeded();
          else console.warn('Gagal memuat seluruh penilaian pelatih dari Firestore:', err);
          return [];
        }
      })(),
      fetchTrainerEvaluationsFromSheets().catch(() => null),
    ]);

    const sheetList: TrainerEvaluationRecord[] = Array.isArray(sheetRaw)
      ? sheetRaw
          .map((item) => normalizeFirestoreRecord(String(item?.id || ''), item))
          .filter((x): x is TrainerEvaluationRecord => Boolean(x))
      : [];

    const merged = mergeNonDestructiveById([cached, sheetList, firestoreList]).sort(
      (a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)
    );
    writeLocalCache(merged);

    if (firestoreList.length > 0 && sheetRaw !== null) {
      mirrorMissingRecordsToSheets(
        'trainer_eval',
        firestoreList,
        sheetList,
        (rec) => {
          const avg = Number(
            (
              TRAINER_EVALUATION_INDICATORS.reduce(
                (sum, ind) => sum + (GRADE_WEIGHT_MAP[rec.answers[ind.key]] || 0),
                0
              ) / TRAINER_EVALUATION_INDICATORS.length
            ).toFixed(2)
          );
          return pushTrainerEvaluationToSheets({ ...rec, averageScore: avg });
        }
      ).catch(() => {});
    }

    return merged;
  },

  /**
   * Realtime subscription for Admin & Trainer dashboards (Firestore + Google Spreadsheet).
   */
  subscribeAllEvaluations(
    onData: (records: TrainerEvaluationRecord[]) => void
  ): Unsubscribe {
    const emitFromCache = () => {
      const cached = [...readLocalCache()].sort(
        (a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)
      );
      onData(cached);
    };

    emitFromCache();

    const handleLocalEvent = () => emitFromCache();
    if (typeof window !== 'undefined') {
      window.addEventListener(TRAINER_EVALUATIONS_EVENT, handleLocalEvent);
    }

    let latestFirestore: TrainerEvaluationRecord[] = [];
    let unsubFirestore: Unsubscribe = () => {};

    if (!isFirestoreQuotaPaused()) {
      const q = query(collection(db, TRAINER_EVALUATIONS_COLLECTION), limit(1000));
      unsubFirestore = onSnapshot(
        q,
        (snap) => {
          const remote: TrainerEvaluationRecord[] = [];
          snap.forEach((docSnap) => {
            const norm = normalizeFirestoreRecord(docSnap.id, docSnap.data());
            if (norm) remote.push(norm);
          });
          latestFirestore = remote;
          const merged = mergeNonDestructiveById([readLocalCache(), remote]).sort(
            (a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)
          );
          writeLocalCache(merged);
          onData(merged);
        },
        (error) => {
          if (isFirestoreQuotaError(error)) {
            markFirestoreQuotaExceeded();
            emitFromCache();
            return;
          }
          try {
            handleFirestoreError(error, OperationType.LIST, TRAINER_EVALUATIONS_COLLECTION);
          } catch {
            emitFromCache();
          }
        }
      );
    }

    // Realtime Google Spreadsheet polling + non-destructive backfill of any Firestore-only rows
    const sheetChannel = createSpreadsheetRealtimeChannel<TrainerEvaluationRecord[]>({
      channelName: TRAINER_EVAL_SYNC_CHANNEL,
      intervalMs: 12000,
      storageKeys: [LOCAL_CACHE_KEY],
      readLocal: () => readLocalCache(),
      fetchRemote: async () => {
        const sheetRaw = await fetchTrainerEvaluationsFromSheets();
        if (!Array.isArray(sheetRaw)) return readLocalCache();
        const sheetList = sheetRaw
          .map((item) => normalizeFirestoreRecord(String(item?.id || ''), item))
          .filter((x): x is TrainerEvaluationRecord => Boolean(x));

        const merged = mergeNonDestructiveById([readLocalCache(), sheetList, latestFirestore]).sort(
          (a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)
        );
        writeLocalCache(merged);

        if (latestFirestore.length > 0) {
          mirrorMissingRecordsToSheets(
            'trainer_eval',
            latestFirestore,
            sheetList,
            (rec) => {
              const avg = Number(
                (
                  TRAINER_EVALUATION_INDICATORS.reduce(
                    (sum, ind) => sum + (GRADE_WEIGHT_MAP[rec.answers[ind.key]] || 0),
                    0
                  ) / TRAINER_EVALUATION_INDICATORS.length
                ).toFixed(2)
              );
              return pushTrainerEvaluationToSheets({ ...rec, averageScore: avg });
            }
          ).catch(() => {});
        }
        return merged;
      },
    });

    const unsubSheet = sheetChannel.subscribe((records) => {
      onData(records);
    });

    return () => {
      unsubFirestore();
      unsubSheet();
      if (typeof window !== 'undefined') {
        window.removeEventListener(TRAINER_EVALUATIONS_EVENT, handleLocalEvent);
      }
    };
  },

  /**
   * Restores validated trainer evaluation records from a backup file.
   * Honors Firestore create-only rules (skips existing Firestore docs) and syncs non-destructively to Sheets.
   */
  async restoreFromBackup(
    rawRecords: any[],
    options: { syncToCloud?: boolean } = {}
  ): Promise<{ restoredCount: number; firestoreSynced: number; sheetsSynced: number }> {
    const { syncToCloud = true } = options;
    if (!Array.isArray(rawRecords) || rawRecords.length === 0) {
      return { restoredCount: 0, firestoreSynced: 0, sheetsSynced: 0 };
    }

    const normalized: TrainerEvaluationRecord[] = [];
    for (const raw of rawRecords) {
      if (!raw || typeof raw !== 'object') continue;
      const rawId =
        String(raw.id || '').trim() ||
        buildTrainerEvaluationDocId(
          String(raw.trainingId || ''),
          String(raw.participantId || ''),
          String(raw.trainerId || normalizeTrainerIdFromName(String(raw.trainerName || '')))
        );
      const safeId = rawId.replace(/[^a-zA-Z0-9_-]+/g, '_').slice(0, 160);
      const rec = normalizeFirestoreRecord(safeId, {
        ...raw,
        id: safeId,
        trainingName: String(raw.trainingName || raw.trainingId || 'Pelatihan HW').slice(0, 240),
        participantName: String(raw.participantName || raw.participantId || 'Peserta').slice(0, 160),
        trainerName: String(raw.trainerName || raw.trainerId || 'Pelatih').slice(0, 160),
        suggestions: String(raw.suggestions || '').slice(0, MAX_SUGGESTION_LENGTH),
      });
      if (rec && /^[a-zA-Z0-9_-]+$/.test(rec.id)) {
        normalized.push(rec);
      }
    }

    if (normalized.length === 0) {
      return { restoredCount: 0, firestoreSynced: 0, sheetsSynced: 0 };
    }

    const merged = mergeNonDestructiveById([readLocalCache(), normalized]).sort(
      (a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)
    );
    writeLocalCache(merged);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent(TRAINER_EVALUATIONS_EVENT, { detail: { restoredCount: normalized.length } }));
    }

    let firestoreSynced = 0;
    let sheetsSynced = 0;

    if (syncToCloud) {
      for (const rec of normalized) {
        if (!isFirestoreQuotaPaused()) {
          try {
            const docRef = doc(db, TRAINER_EVALUATIONS_COLLECTION, rec.id);
            const snap = await getDoc(docRef);
            if (!snap.exists()) {
              await setDoc(docRef, rec);
              firestoreSynced += 1;
            }
          } catch (err: any) {
            if (isFirestoreQuotaError(err)) {
              markFirestoreQuotaExceeded();
            } else {
              console.warn('[trainerEvaluationService] restore Firestore skip:', rec.id, err?.message || err);
            }
          }
        }

        try {
          const avgScore = Number(
            (
              TRAINER_EVALUATION_INDICATORS.reduce(
                (sum, ind) => sum + (GRADE_WEIGHT_MAP[rec.answers[ind.key]] || 0),
                0
              ) / TRAINER_EVALUATION_INDICATORS.length
            ).toFixed(2)
          );
          const res = await pushTrainerEvaluationToSheets({ ...rec, averageScore: avgScore });
          if (res.synced || res.queued) sheetsSynced += 1;
        } catch {
          // Non-blocking sheet sync
        }
      }
    }

    return { restoredCount: normalized.length, firestoreSynced, sheetsSynced };
  },
};
