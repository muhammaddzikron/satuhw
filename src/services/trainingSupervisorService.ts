import {
  collection,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  setDoc,
  Unsubscribe,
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
  SUPERVISOR_DOCUMENT_CHECKLIST_ITEMS,
  SupervisorAccessContext,
  SupervisorActorRole,
  SupervisorApprovalBlock,
  SupervisorAutoDataSnapshot,
  SupervisorChangeHistoryEntry,
  SupervisorChecklistKey,
  SupervisorChecklistStatus,
  SupervisorDocumentChecklist,
  SupervisorFormStatus,
  SupervisorSuccessSummary,
  TrainingSupervisorFormRecord,
  evaluateSupervisorFormCompleteness,
  normalizeDocumentChecklist,
  normalizeNonNegativeInt,
} from '../types/trainingSupervisorForm';
import { createSpreadsheetRealtimeChannel } from './trainingRealtimeService';
import {
  SUPERVISOR_FORM_SYNC_CHANNEL,
  fetchSupervisorFormsFromSheets,
  mergeNonDestructiveById,
  mirrorMissingRecordsToSheets,
  pushSupervisorFormToSheets,
} from './trainingSpreadsheetSync';

/* ============================================================================
 * FORM SUPERVISOR PELATIHAN — FIRESTORE SERVICE (ISOLATED ADD-ON)
 * Collection: training_supervisor_forms
 * Deterministic ID: sup_<trainingSlug>__v<version> (prevents accidental duplicates)
 * ========================================================================== */

const COLLECTION_NAME = 'training_supervisor_forms';
const LOCAL_CACHE_KEY = 'hw_training_supervisor_forms_cache_v1';
const MAX_HISTORY_ENTRIES = 50;

const sanitizeIdSegment = (raw: string, maxLen = 96): string => {
  const cleaned = String(raw || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return (cleaned || 'program').slice(0, maxLen);
};

export const buildSupervisorFormDocId = (
  trainingId: string,
  version: number = 1
): string => {
  const safeVer = Math.max(1, Math.floor(Number(version) || 1));
  const seg = sanitizeIdSegment(trainingId, 110);
  return `sup_${seg}__v${safeVer}`;
};

export const assertSupervisorAccessForTraining = (
  access: SupervisorAccessContext,
  trainingId: string
): void => {
  if (!access || !access.allowed || !access.actorRole) {
    throw new Error(
      'Akses ditolak: Form Supervisor Pelatihan hanya dapat diakses oleh Admin, Pelatih, atau Asisten Pelatih.'
    );
  }
  const cleanTrainingId = String(trainingId || '').trim();
  if (!cleanTrainingId) {
    throw new Error('Program pelatihan tidak valid.');
  }
  if (!access.isAdmin && !access.assignedTrainingIds.has(cleanTrainingId)) {
    throw new Error(
      'Akses ditolak: Anda hanya berwenang mengelola Form Supervisor pada pelatihan yang ditugaskan kepada Anda.'
    );
  }
};

export const filterSupervisorFormsByAccess = (
  forms: TrainingSupervisorFormRecord[],
  access: SupervisorAccessContext
): TrainingSupervisorFormRecord[] => {
  if (!access || !access.allowed) return [];
  if (access.isAdmin) return forms;
  return forms.filter((f) => access.assignedTrainingIds.has(String(f.trainingId || '').trim()));
};

export const updateChecklistItem = (
  checklist: SupervisorDocumentChecklist,
  key: SupervisorChecklistKey,
  status: SupervisorChecklistStatus,
  note?: string
): SupervisorDocumentChecklist => {
  const normalized = normalizeDocumentChecklist(checklist);
  const current = normalized[key] || { status: '', note: '' };
  return {
    ...normalized,
    [key]: {
      status,
      note: note !== undefined ? String(note).slice(0, 500) : current.note,
    },
  };
};

const readLocalCache = (): TrainingSupervisorFormRecord[] => {
  try {
    if (typeof localStorage === 'undefined') return [];
    const raw = localStorage.getItem(LOCAL_CACHE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

const writeLocalCache = (items: TrainingSupervisorFormRecord[]): void => {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(LOCAL_CACHE_KEY, JSON.stringify(items));
  } catch {
    // ignore storage quota errors
  }
};

const upsertLocalCacheItem = (record: TrainingSupervisorFormRecord): void => {
  const existing = readLocalCache().filter((item) => item.id !== record.id);
  existing.unshift(record);
  writeLocalCache(existing);
};

const normalizeApprovalBlock = (
  raw: any,
  defaultRoleTitle: string
): SupervisorApprovalBlock => {
  const obj = raw && typeof raw === 'object' ? raw : {};
  const block: SupervisorApprovalBlock = {
    roleTitle: String(obj.roleTitle || defaultRoleTitle).trim().slice(0, 120),
    signerName: String(obj.signerName || '').trim().slice(0, 160),
    signerDate: String(obj.signerDate || '').trim().slice(0, 64),
    confirmed: Boolean(obj.confirmed),
  };
  if (obj.confirmedAt && String(obj.confirmedAt).trim()) {
    block.confirmedAt = String(obj.confirmedAt).trim().slice(0, 64);
  }
  return block;
};

const normalizeStoredRecord = (
  raw: any,
  fallbackId: string
): TrainingSupervisorFormRecord => {
  const pSum = raw?.participantSummary || {};
  const gol = pSum?.golongan || {};
  const tSum = raw?.trainerSummary || {};
  const sSum = raw?.successSummary || {};
  const historyRaw = Array.isArray(raw?.changeHistory) ? raw.changeHistory : [];

  const statusRaw = String(raw?.status || 'draft').trim();
  const status: SupervisorFormStatus =
    statusRaw === 'dalam_pemeriksaan' ||
    statusRaw === 'lengkap' ||
    statusRaw === 'disahkan'
      ? (statusRaw as SupervisorFormStatus)
      : 'draft';

  const record: TrainingSupervisorFormRecord = {
    id: String(raw?.id || fallbackId),
    trainingId: String(raw?.trainingId || ''),
    version: Math.max(1, normalizeNonNegativeInt(raw?.version || 1)),
    periodLabel: String(raw?.periodLabel || 'Periode Utama').slice(0, 100),
    trainingName: String(raw?.trainingName || '').slice(0, 240),
    trainingLocation: String(raw?.trainingLocation || '').slice(0, 240),
    trainingStartDate: String(raw?.trainingStartDate || '').slice(0, 64),
    trainingEndDate: String(raw?.trainingEndDate || '').slice(0, 64),
    trainingDateLabel: String(raw?.trainingDateLabel || '').slice(0, 160),
    organizer: String(raw?.organizer || '').slice(0, 240),
    organizerIsManual: Boolean(raw?.organizerIsManual),
    participantSummary: {
      male: normalizeNonNegativeInt(pSum.male),
      female: normalizeNonNegativeInt(pSum.female),
      unknownGender: normalizeNonNegativeInt(pSum.unknownGender),
      total: normalizeNonNegativeInt(pSum.total),
      golongan: {
        athfal: normalizeNonNegativeInt(gol.athfal),
        pengenal: normalizeNonNegativeInt(gol.pengenal),
        penghela: normalizeNonNegativeInt(gol.penghela),
        penuntun: normalizeNonNegativeInt(gol.penuntun),
        unclassified: normalizeNonNegativeInt(gol.unclassified),
      },
    },
    trainerSummary: {
      male: normalizeNonNegativeInt(tSum.male),
      female: normalizeNonNegativeInt(tSum.female),
      unknownGender: normalizeNonNegativeInt(tSum.unknownGender),
      total: normalizeNonNegativeInt(tSum.total),
      pelatihCount: normalizeNonNegativeInt(tSum.pelatihCount),
      asistenCount: normalizeNonNegativeInt(tSum.asistenCount),
    },
    documentChecklist: normalizeDocumentChecklist(raw?.documentChecklist),
    successSummary: {
      passedUnconditional: normalizeNonNegativeInt(sSum.passedUnconditional),
      passedConditional: normalizeNonNegativeInt(sSum.passedConditional),
      failed: normalizeNonNegativeInt(sSum.failed),
    },
    problemsFound: String(raw?.problemsFound || '').slice(0, 6000),
    conclusion: String(raw?.conclusion || '').slice(0, 6000),
    recommendations: String(raw?.recommendations || '').slice(0, 6000),
    organizerApproval: normalizeApprovalBlock(raw?.organizerApproval, 'PANITIA PELAKSANA'),
    supervisorApproval: normalizeApprovalBlock(raw?.supervisorApproval, 'SUPERVISOR'),
    status,
    supervisorUserId: String(raw?.supervisorUserId || '').slice(0, 128),
    supervisorName: String(raw?.supervisorName || '').slice(0, 160),
    supervisorRole: (raw?.supervisorRole || 'admin') as SupervisorActorRole,
    lastSyncedAt: String(raw?.lastSyncedAt || raw?.updatedAt || new Date().toISOString()),
    createdAt: String(raw?.createdAt || new Date().toISOString()),
    updatedAt: String(raw?.updatedAt || new Date().toISOString()),
    createdById: String(raw?.createdById || raw?.supervisorUserId || ''),
    createdByName: String(raw?.createdByName || raw?.supervisorName || ''),
    updatedById: String(raw?.updatedById || raw?.supervisorUserId || ''),
    updatedByName: String(raw?.updatedByName || raw?.supervisorName || ''),
    changeHistory: historyRaw.slice(-MAX_HISTORY_ENTRIES),
  };

  if (raw?.approvedAt) record.approvedAt = String(raw.approvedAt);
  if (raw?.approvedById) record.approvedById = String(raw.approvedById);
  if (raw?.approvedByName) record.approvedByName = String(raw.approvedByName);

  return record;
};

const stripUndefinedDeep = <T>(obj: T): T => {
  return JSON.parse(JSON.stringify(obj));
};

export interface SaveSupervisorFormPayload {
  access: SupervisorAccessContext;
  actorId: string;
  actorName: string;
  snapshot: SupervisorAutoDataSnapshot;
  version?: number;
  periodLabel?: string;
  organizer: string;
  organizerIsManual: boolean;
  documentChecklist: SupervisorDocumentChecklist;
  successSummary: SupervisorSuccessSummary;
  problemsFound: string;
  conclusion: string;
  recommendations: string;
  organizerApproval: SupervisorApprovalBlock;
  supervisorApproval: SupervisorApprovalBlock;
  requestedStatus: SupervisorFormStatus;
  explicitApprovalConfirmed?: boolean;
  existingRecord?: TrainingSupervisorFormRecord | null;
  isNewVersionCreation?: boolean;
  changeNote?: string;
}

export const trainingSupervisorService = {
  async getAllForms(
    access: SupervisorAccessContext
  ): Promise<TrainingSupervisorFormRecord[]> {
    if (!access || !access.allowed) return [];
    const cached = readLocalCache();

    const [firestoreList, sheetRaw] = await Promise.all([
      (async (): Promise<TrainingSupervisorFormRecord[]> => {
        if (isFirestoreQuotaPaused()) return [];
        try {
          const snap = await getDocs(collection(db, COLLECTION_NAME));
          return snap.docs.map((d) => normalizeStoredRecord(d.data(), d.id));
        } catch (err) {
          if (isFirestoreQuotaError(err)) markFirestoreQuotaExceeded();
          else console.warn('[trainingSupervisorService] Firestore getAllForms warning:', err);
          return [];
        }
      })(),
      fetchSupervisorFormsFromSheets().catch(() => null),
    ]);

    const sheetList = Array.isArray(sheetRaw)
      ? sheetRaw.map((item) => normalizeStoredRecord(item, String(item?.id || '')))
      : [];

    const merged = mergeNonDestructiveById([cached, sheetList, firestoreList]);
    writeLocalCache(merged);

    if (firestoreList.length > 0 && sheetRaw !== null) {
      mirrorMissingRecordsToSheets(
        'supervisor_form',
        firestoreList,
        sheetList,
        (rec) => pushSupervisorFormToSheets(rec)
      ).catch(() => {});
    }

    return filterSupervisorFormsByAccess(merged, access).sort((a, b) =>
      b.updatedAt.localeCompare(a.updatedAt)
    );
  },

  subscribeForms(
    access: SupervisorAccessContext,
    onData: (forms: TrainingSupervisorFormRecord[]) => void,
    onError?: (err: Error) => void
  ): Unsubscribe {
    if (!access || !access.allowed) {
      onData([]);
      return () => {};
    }

    const emitScoped = (allForms: TrainingSupervisorFormRecord[]) => {
      const scoped = filterSupervisorFormsByAccess(allForms, access).sort((a, b) =>
        b.updatedAt.localeCompare(a.updatedAt)
      );
      onData(scoped);
    };

    emitScoped(readLocalCache());

    let latestFirestore: TrainingSupervisorFormRecord[] = [];
    let unsubFirestore: Unsubscribe = () => {};

    if (!isFirestoreQuotaPaused()) {
      const colRef = collection(db, COLLECTION_NAME);
      unsubFirestore = onSnapshot(
        colRef,
        (snap) => {
          const list = snap.docs.map((d) => normalizeStoredRecord(d.data(), d.id));
          latestFirestore = list;
          const merged = mergeNonDestructiveById([readLocalCache(), list]);
          writeLocalCache(merged);
          emitScoped(merged);
        },
        (err) => {
          if (isFirestoreQuotaError(err)) markFirestoreQuotaExceeded();
          const cached = filterSupervisorFormsByAccess(readLocalCache(), access);
          if (cached.length > 0) onData(cached);
          if (onError) onError(err);
        }
      );
    }

    // Realtime Google Spreadsheet polling + BroadcastChannel sync + non-destructive backfill
    const sheetChannel = createSpreadsheetRealtimeChannel<TrainingSupervisorFormRecord[]>({
      channelName: SUPERVISOR_FORM_SYNC_CHANNEL,
      intervalMs: 12000,
      storageKeys: [LOCAL_CACHE_KEY],
      readLocal: () => readLocalCache(),
      fetchRemote: async () => {
        const sheetRaw = await fetchSupervisorFormsFromSheets();
        if (!Array.isArray(sheetRaw)) return readLocalCache();
        const sheetList = sheetRaw.map((item) =>
          normalizeStoredRecord(item, String(item?.id || ''))
        );
        const merged = mergeNonDestructiveById([readLocalCache(), sheetList, latestFirestore]);
        writeLocalCache(merged);

        if (latestFirestore.length > 0) {
          mirrorMissingRecordsToSheets(
            'supervisor_form',
            latestFirestore,
            sheetList,
            (rec) => pushSupervisorFormToSheets(rec)
          ).catch(() => {});
        }
        return merged;
      },
    });

    const unsubSheet = sheetChannel.subscribe((allForms) => {
      emitScoped(allForms);
    });

    return () => {
      unsubFirestore();
      unsubSheet();
    };
  },

  async saveForm(
    payload: SaveSupervisorFormPayload
  ): Promise<TrainingSupervisorFormRecord> {
    const {
      access,
      actorId,
      actorName,
      snapshot,
      organizer,
      organizerIsManual,
      documentChecklist,
      successSummary,
      problemsFound,
      conclusion,
      recommendations,
      organizerApproval,
      supervisorApproval,
      requestedStatus,
      explicitApprovalConfirmed,
      existingRecord,
      isNewVersionCreation,
      changeNote,
    } = payload;

    assertSupervisorAccessForTraining(access, snapshot.trainingId);

    const version = Math.max(1, normalizeNonNegativeInt(payload.version || existingRecord?.version || 1));
    if (version > 1 && isNewVersionCreation && !access.isAdmin) {
      throw new Error('Hanya Admin yang dapat membuat periode/versi baru Form Supervisor.');
    }

    const docId = existingRecord?.id || buildSupervisorFormDocId(snapshot.trainingId, version);
    const docRef = doc(db, COLLECTION_NAME, docId);

    // Check live existing record to enforce duplicate guard & disahkan lock
    let currentStored: TrainingSupervisorFormRecord | null = existingRecord || null;
    try {
      const snap = await getDoc(docRef);
      if (snap.exists()) {
        currentStored = normalizeStoredRecord(snap.data(), snap.id);
      }
    } catch {
      // Fallback to existingRecord passed in
    }

    if (isNewVersionCreation && currentStored) {
      throw new Error(
        `Form Supervisor versi ${version} untuk pelatihan ini sudah ada. Gunakan versi berikutnya.`
      );
    }

    if (currentStored?.status === 'disahkan' && !access.isAdmin) {
      throw new Error(
        'Form Supervisor ini sudah berstatus DISAHKAN dan terkunci. Hubungi Admin jika perlu dibuka kembali.'
      );
    }

    const cleanChecklist = normalizeDocumentChecklist(documentChecklist);
    const cleanSuccess: SupervisorSuccessSummary = {
      passedUnconditional: normalizeNonNegativeInt(successSummary?.passedUnconditional),
      passedConditional: normalizeNonNegativeInt(successSummary?.passedConditional),
      failed: normalizeNonNegativeInt(successSummary?.failed),
    };

    const validation = evaluateSupervisorFormCompleteness({
      trainingName: snapshot.trainingName,
      trainingLocation: snapshot.trainingLocation,
      trainingDateLabel: snapshot.trainingDateLabel,
      organizer,
      participantTotal: snapshot.participantSummary.total,
      documentChecklist: cleanChecklist,
      successSummary: cleanSuccess,
      problemsFound,
      conclusion,
      recommendations,
    });

    if (validation.successExceedsParticipants) {
      throw new Error(
        validation.successMismatchWarning ||
          'Jumlah keberhasilan tidak boleh melebihi total peserta pelatihan.'
      );
    }

    if (requestedStatus === 'lengkap' && !validation.isCompleteForLengkap) {
      throw new Error(
        `Belum dapat diubah ke status Lengkap. Lengkapi: ${validation.missingFields.slice(0, 3).join(', ')}.`
      );
    }

    if (requestedStatus === 'disahkan') {
      if (!validation.canApprove) {
        throw new Error(
          `Form belum lengkap untuk disahkan. Lengkapi: ${validation.missingFields.slice(0, 3).join(', ')}.`
        );
      }
      if (!explicitApprovalConfirmed) {
        throw new Error(
          'Pengesahan wajib dilakukan melalui konfirmasi eksplisit pada dialog pengesahan.'
        );
      }
      if (!String(supervisorApproval?.signerName || '').trim()) {
        throw new Error('Nama penandatangan Supervisor wajib diisi sebelum pengesahan.');
      }
    }

    const nowIso = new Date().toISOString();
    const isReopen =
      currentStored?.status === 'disahkan' && requestedStatus !== 'disahkan';
    const isApprove =
      currentStored?.status !== 'disahkan' && requestedStatus === 'disahkan';

    let action: SupervisorChangeHistoryEntry['action'] = currentStored ? 'update' : 'create';
    let summary = changeNote || (currentStored ? 'Memperbarui isi Form Supervisor' : 'Membuat Form Supervisor Pelatihan');
    if (isNewVersionCreation) {
      action = 'new_version';
      summary = changeNote || `Membuat versi ${version} (${payload.periodLabel || 'Periode Baru'})`;
    } else if (isApprove) {
      action = 'approve';
      summary = changeNote || 'Mengesahkan Form Supervisor Pelatihan (Status: Disahkan)';
    } else if (isReopen) {
      action = 'reopen';
      summary = changeNote || `Admin membuka kembali form dari Disahkan ke ${requestedStatus}`;
    } else if (currentStored && currentStored.status !== requestedStatus) {
      action = 'status_change';
      summary = changeNote || `Mengubah status form dari ${currentStored.status} menjadi ${requestedStatus}`;
    }

    const prevHistory = Array.isArray(currentStored?.changeHistory)
      ? currentStored.changeHistory
      : [];
    const nextHistory: SupervisorChangeHistoryEntry[] = [
      ...prevHistory,
      {
        timestamp: nowIso,
        actorId: String(actorId || 'unknown').slice(0, 128),
        actorName: String(actorName || 'Pengguna').slice(0, 160),
        actorRole: access.actorRole!,
        action,
        summary: String(summary).slice(0, 260),
      },
    ].slice(-MAX_HISTORY_ENTRIES);

    const record: TrainingSupervisorFormRecord = {
      id: docId,
      trainingId: snapshot.trainingId,
      version,
      periodLabel: String(
        payload.periodLabel || currentStored?.periodLabel || `Periode ${version}`
      )
        .trim()
        .slice(0, 100),
      trainingName: snapshot.trainingName.slice(0, 240),
      trainingLocation: snapshot.trainingLocation.slice(0, 240),
      trainingStartDate: snapshot.trainingStartDate.slice(0, 64),
      trainingEndDate: snapshot.trainingEndDate.slice(0, 64),
      trainingDateLabel: snapshot.trainingDateLabel.slice(0, 160),
      organizer: String(organizer || '').trim().slice(0, 240),
      organizerIsManual: Boolean(organizerIsManual),
      participantSummary: snapshot.participantSummary,
      trainerSummary: snapshot.trainerSummary,
      documentChecklist: cleanChecklist,
      successSummary: cleanSuccess,
      problemsFound: String(problemsFound || '').trim().slice(0, 6000),
      conclusion: String(conclusion || '').trim().slice(0, 6000),
      recommendations: String(recommendations || '').trim().slice(0, 6000),
      organizerApproval: normalizeApprovalBlock(organizerApproval, 'PANITIA PELAKSANA'),
      supervisorApproval: normalizeApprovalBlock(
        {
          ...supervisorApproval,
          confirmed: isApprove ? true : Boolean(supervisorApproval?.confirmed),
          confirmedAt: isApprove
            ? nowIso
            : supervisorApproval?.confirmed
            ? supervisorApproval.confirmedAt || nowIso
            : undefined,
        },
        'SUPERVISOR'
      ),
      status: requestedStatus,
      supervisorUserId: String(
        currentStored?.supervisorUserId || actorId || 'unknown'
      ).slice(0, 128),
      supervisorName: String(
        supervisorApproval?.signerName || currentStored?.supervisorName || actorName || 'Supervisor'
      ).slice(0, 160),
      supervisorRole: (currentStored?.supervisorRole || access.actorRole!) as SupervisorActorRole,
      lastSyncedAt: snapshot.syncedAt || nowIso,
      createdAt: currentStored?.createdAt || nowIso,
      updatedAt: nowIso,
      createdById: currentStored?.createdById || String(actorId || 'unknown').slice(0, 128),
      createdByName: currentStored?.createdByName || String(actorName || 'Pengguna').slice(0, 160),
      updatedById: String(actorId || 'unknown').slice(0, 128),
      updatedByName: String(actorName || 'Pengguna').slice(0, 160),
      changeHistory: nextHistory,
    };

    if (requestedStatus === 'disahkan') {
      record.approvedAt = currentStored?.approvedAt || nowIso;
      record.approvedById = currentStored?.approvedById || String(actorId || '').slice(0, 128);
      record.approvedByName = currentStored?.approvedByName || String(actorName || '').slice(0, 160);
    }

    const sanitizedPayload = stripUndefinedDeep(record);

    let firestoreSaved = false;
    let firestoreErr: any = null;
    if (!isFirestoreQuotaPaused()) {
      try {
        await setDoc(docRef, sanitizedPayload);
        firestoreSaved = true;
      } catch (err: any) {
        if (isFirestoreQuotaError(err)) {
          markFirestoreQuotaExceeded();
        } else {
          firestoreErr = err;
          console.warn('[trainingSupervisorService] Firestore saveForm warning, continuing to Spreadsheet:', err?.message || err);
        }
      }
    }

    // Realtime non-destructive push to Google Spreadsheet (Form_Supervisor_Pelatihan) with automatic retry queue
    const sheetSync = await pushSupervisorFormToSheets(sanitizedPayload);

    if (!firestoreSaved && !sheetSync.synced && !sheetSync.queued && firestoreErr) {
      handleFirestoreError(
        firestoreErr,
        currentStored ? OperationType.UPDATE : OperationType.CREATE,
        `${COLLECTION_NAME}/${docId}`
      );
    }

    upsertLocalCacheItem(sanitizedPayload);
    return sanitizedPayload;
  },

  /**
   * REFRESH DATA ONLY:
   * Synchronizes identity, participant counts, golongan, and trainer counts
   * WITHOUT overwriting manual inputs (checklist, keberhasilan, masalah, kesimpulan, saran, manual organizer, approvals).
   */
  async syncAutoDataOnly(params: {
    access: SupervisorAccessContext;
    actorId: string;
    actorName: string;
    existingRecord: TrainingSupervisorFormRecord;
    snapshot: SupervisorAutoDataSnapshot;
  }): Promise<TrainingSupervisorFormRecord> {
    const { access, actorId, actorName, existingRecord, snapshot } = params;
    assertSupervisorAccessForTraining(access, existingRecord.trainingId);

    if (existingRecord.status === 'disahkan' && !access.isAdmin) {
      throw new Error(
        'Form Supervisor sudah disahkan dan terkunci. Hanya Admin yang dapat menyinkronkan ulang data.'
      );
    }

    const nowIso = new Date().toISOString();
    const nextOrganizer = existingRecord.organizerIsManual
      ? existingRecord.organizer
      : snapshot.organizerFromDb || existingRecord.organizer;

    const refreshEntry: SupervisorChangeHistoryEntry = {
      timestamp: nowIso,
      actorId: String(actorId || 'unknown').slice(0, 128),
      actorName: String(actorName || 'Pengguna').slice(0, 160),
      actorRole: access.actorRole!,
      action: 'refresh_data',
      summary: `Sinkronisasi data otomatis (Peserta: ${snapshot.participantSummary.total}, Pelatih: ${snapshot.trainerSummary.total}) tanpa mengubah isian manual`,
    };
    const nextHistory: SupervisorChangeHistoryEntry[] = [
      ...(Array.isArray(existingRecord.changeHistory) ? existingRecord.changeHistory : []),
      refreshEntry,
    ].slice(-MAX_HISTORY_ENTRIES);

    const updatedRecord: TrainingSupervisorFormRecord = stripUndefinedDeep({
      ...existingRecord,
      trainingName: snapshot.trainingName.slice(0, 240),
      trainingLocation: snapshot.trainingLocation.slice(0, 240),
      trainingStartDate: snapshot.trainingStartDate.slice(0, 64),
      trainingEndDate: snapshot.trainingEndDate.slice(0, 64),
      trainingDateLabel: snapshot.trainingDateLabel.slice(0, 160),
      organizer: String(nextOrganizer || '').trim().slice(0, 240),
      participantSummary: snapshot.participantSummary,
      trainerSummary: snapshot.trainerSummary,
      lastSyncedAt: snapshot.syncedAt || nowIso,
      updatedAt: nowIso,
      updatedById: String(actorId || 'unknown').slice(0, 128),
      updatedByName: String(actorName || 'Pengguna').slice(0, 160),
      changeHistory: nextHistory,
    });

    const docRef = doc(db, COLLECTION_NAME, existingRecord.id);
    let firestoreSaved = false;
    let firestoreErr: any = null;
    if (!isFirestoreQuotaPaused()) {
      try {
        await setDoc(docRef, updatedRecord);
        firestoreSaved = true;
      } catch (err: any) {
        if (isFirestoreQuotaError(err)) {
          markFirestoreQuotaExceeded();
        } else {
          firestoreErr = err;
          console.warn('[trainingSupervisorService] Firestore syncAutoDataOnly warning, continuing to Spreadsheet:', err?.message || err);
        }
      }
    }

    const sheetSync = await pushSupervisorFormToSheets(updatedRecord);

    if (!firestoreSaved && !sheetSync.synced && !sheetSync.queued && firestoreErr) {
      handleFirestoreError(
        firestoreErr,
        OperationType.UPDATE,
        `${COLLECTION_NAME}/${existingRecord.id}`
      );
    }

    upsertLocalCacheItem(updatedRecord);
    return updatedRecord;
  },
};

export { SUPERVISOR_DOCUMENT_CHECKLIST_ITEMS };
