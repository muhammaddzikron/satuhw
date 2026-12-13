import {
  collection,
  doc,
  getDocs,
  setDoc,
  deleteDoc,
  onSnapshot,
  query,
  limit,
  getDoc,
} from 'firebase/firestore';
import { db, OperationType, handleFirestoreError } from '../lib/firebase';

const TRAINING_APPS_COLLECTION = 'training_applications';
const SETTINGS_COLLECTION = 'settings';
const TRAINING_SYNC_DOC_ID = 'training_sync';
const TRAINING_TEST_ACCESS_DOC_ID = 'training_test_access';
const ACTIVITIES_COLLECTION = 'hw_activities';

const TRAINING_SETTINGS_SYNC_KEYS = [
  'trainingTypes',
  'trainingActivities',
  'trainingLocations',
  'trainingDates',
  'preTestSettings',
  'postTestSettings',
  'testAccessByTarget',
  'testSettingsUpdatedAt',
  'trainingQuestions',
  'preTestQuestions',
  'postTestQuestions',
  'testConfigsByTarget',
  'trainingJenjangs',
  'trainingCurricula',
  'trainingTrainerConfigs',
  'trainingPaymentConfigs',
  'assignedTasks',
] as const;

function sanitizeForFirestore<T>(input: T): T {
  if (input === null || input === undefined) return input;
  if (Array.isArray(input)) {
    return input
      .filter((item) => item !== undefined)
      .map((item) => sanitizeForFirestore(item)) as unknown as T;
  }
  if (typeof input === 'object') {
    const out: Record<string, any> = {};
    for (const [key, val] of Object.entries(input as Record<string, any>)) {
      if (val === undefined || typeof val === 'function') continue;
      // Avoid storing giant inline base64 images (> 120KB) directly inside Firestore docs (1MB limit)
      if (
        (key === 'photo' || key === 'gambarUrl' || key === 'imageUrl' || key === 'gambar' || key === 'posterUrl' || key === 'coverImage') &&
        typeof val === 'string' &&
        val.startsWith('data:image/') &&
        val.length > 120000
      ) {
        continue;
      }
      out[key] = sanitizeForFirestore(val);
    }
    return out as T;
  }
  return input;
}

function normalizeDocId(rawId: string | number, prefix = 'training'): string {
  const cleaned = String(rawId || '').trim().replace(/[\/#?%]+/g, '_');
  return cleaned || `${prefix}-${Date.now()}`;
}

/**
 * Extracts compact test access/schedule configuration (WITHOUT large question arrays)
 * so both Firestore and Google Sheets can persist Pre Test / Post Test open-close states reliably.
 */
export function buildCompactTestAccessPayload(settingsObj: any): {
  preTestSettings?: any;
  postTestSettings?: any;
  testAccessByTarget: Record<string, { preTest?: any; postTest?: any }>;
  testSettingsUpdatedAt: string;
} {
  const nowIso = String(settingsObj?.testSettingsUpdatedAt || new Date().toISOString());
  const accessMap: Record<string, { preTest?: any; postTest?: any }> = {};

  const existingAccess =
    settingsObj?.testAccessByTarget && typeof settingsObj.testAccessByTarget === 'object'
      ? settingsObj.testAccessByTarget
      : {};
  for (const [k, v] of Object.entries(existingAccess)) {
    if (v && typeof v === 'object') {
      accessMap[k] = {
        ...((v as any).preTest ? { preTest: (v as any).preTest } : {}),
        ...((v as any).postTest ? { postTest: (v as any).postTest } : {}),
      };
    }
  }

  const targetMap =
    settingsObj?.testConfigsByTarget && typeof settingsObj.testConfigsByTarget === 'object'
      ? settingsObj.testConfigsByTarget
      : {};
  for (const [k, v] of Object.entries(targetMap)) {
    if (v && typeof v === 'object') {
      accessMap[k] = {
        ...(accessMap[k] || {}),
        ...((v as any).preTest ? { preTest: (v as any).preTest } : {}),
        ...((v as any).postTest ? { postTest: (v as any).postTest } : {}),
      };
    }
  }

  if (settingsObj?.preTestSettings || settingsObj?.postTestSettings) {
    accessMap.global = {
      ...(accessMap.global || {}),
      ...(settingsObj.preTestSettings ? { preTest: settingsObj.preTestSettings } : {}),
      ...(settingsObj.postTestSettings ? { postTest: settingsObj.postTestSettings } : {}),
    };
  }

  return {
    ...(settingsObj?.preTestSettings ? { preTestSettings: settingsObj.preTestSettings } : {}),
    ...(settingsObj?.postTestSettings ? { postTestSettings: settingsObj.postTestSettings } : {}),
    testAccessByTarget: accessMap,
    testSettingsUpdatedAt: nowIso,
  };
}

// ============================================================================
// TRAINING APPLICATIONS REALTIME (Firestore)
// ============================================================================

export async function fetchAllFirestoreTrainingApplications(): Promise<{ active: any[]; deleted: any[] }> {
  const path = TRAINING_APPS_COLLECTION;
  try {
    const q = query(collection(db, path), limit(500));
    const snap = await getDocs(q);
    const active: any[] = [];
    const deleted: any[] = [];
    snap.docs.forEach((d) => {
      const raw = { ...d.data(), id: String((d.data() as any)?.id || d.id) } as any;
      if (!raw) return;
      if (String(raw.status || '').toLowerCase().trim() === 'deleted') {
        deleted.push(raw);
      } else {
        active.push(raw);
      }
    });
    return { active, deleted };
  } catch (error) {
    try {
      handleFirestoreError(error, OperationType.LIST, path);
    } catch {
      return { active: [], deleted: [] };
    }
  }
}

export async function fetchFirestoreTrainingApplications(): Promise<any[]> {
  const { active } = await fetchAllFirestoreTrainingApplications();
  return active;
}

export async function upsertTrainingApplicationToFirestore(appData: any, replaceFullDoc = false): Promise<boolean> {
  if (!appData) return false;
  const docId = normalizeDocId(appData.id || `training-${Date.now()}`, 'training');
  const path = `${TRAINING_APPS_COLLECTION}/${docId}`;
  try {
    const payload = sanitizeForFirestore({
      ...appData,
      id: String(appData.id || docId),
      updatedAt: appData.updatedAt || new Date().toISOString(),
    });
    await setDoc(doc(db, TRAINING_APPS_COLLECTION, docId), payload, replaceFullDoc ? { merge: false } : { merge: true });
    return true;
  } catch (error) {
    try {
      handleFirestoreError(error, OperationType.WRITE, path);
    } catch {
      return false;
    }
  }
}

/**
 * Overwrites a Firestore training_applications doc with a wiped deletion tombstone (`status: 'deleted'`)
 * so every connected client immediately removes stale cached copies and wipes old progress data.
 */
export async function markTrainingApplicationDeletedInFirestore(docInfo: any): Promise<boolean> {
  if (!docInfo || !docInfo.id) return false;
  const docId = normalizeDocId(docInfo.id, 'training');
  const path = `${TRAINING_APPS_COLLECTION}/${docId}`;
  const nowIso = new Date().toISOString();
  try {
    const tombstone = sanitizeForFirestore({
      id: String(docInfo.id || docId),
      userId: String(docInfo.userId || ''),
      nama: String(docInfo.nama || docInfo.namaLengkap || ''),
      email: String(docInfo.email || ''),
      noWa: String(docInfo.noWa || docInfo.noHp || ''),
      noKta: String(docInfo.noKta || docInfo.nomorKta || docInfo.nbm || ''),
      nomorKta: String(docInfo.nomorKta || docInfo.noKta || docInfo.nbm || ''),
      nbm: String(docInfo.nbm || docInfo.noKta || ''),
      activityId: String(docInfo.activityId || ''),
      pelatihanAkanDiikuti: String(docInfo.pelatihanAkanDiikuti || ''),
      jenisPelatihan: String(docInfo.jenisPelatihan || ''),
      status: 'deleted',
      deletedAt: nowIso,
      updatedAt: nowIso,
      kehadiran: '{}',
      tugas: '[]',
      preTestScore: null,
      preTestData: '',
      preTestSubmittedAt: '',
      postTestScore: null,
      postTestData: '',
      postTestSubmittedAt: '',
      nilai: '',
      statusKelulusan: '',
      validasiPiagam: false,
      validasiPiagamAt: '',
      nomorPiagam: '',
      remark: ''
    });
    await setDoc(doc(db, TRAINING_APPS_COLLECTION, docId), tombstone, { merge: false });
    return true;
  } catch (error) {
    try {
      handleFirestoreError(error, OperationType.WRITE, path);
    } catch {
      return false;
    }
  }
}

export async function deleteTrainingApplicationFromFirestore(id: string | number): Promise<boolean> {
  const docId = normalizeDocId(id, 'training');
  const path = `${TRAINING_APPS_COLLECTION}/${docId}`;
  try {
    await deleteDoc(doc(db, TRAINING_APPS_COLLECTION, docId));
    return true;
  } catch (error) {
    try {
      handleFirestoreError(error, OperationType.DELETE, path);
    } catch {
      return false;
    }
  }
}

export function subscribeAllFirestoreTrainingApplications(
  onData: (payload: { active: any[]; deleted: any[] }) => void
): () => void {
  const path = TRAINING_APPS_COLLECTION;
  try {
    const q = query(collection(db, path), limit(500));
    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const active: any[] = [];
        const deleted: any[] = [];
        snapshot.docs.forEach((d) => {
          const raw = { ...d.data(), id: String((d.data() as any)?.id || d.id) } as any;
          if (!raw) return;
          if (String(raw.status || '').toLowerCase().trim() === 'deleted') {
            deleted.push(raw);
          } else {
            active.push(raw);
          }
        });
        onData({ active, deleted });
      },
      (error) => {
        try {
          handleFirestoreError(error, OperationType.LIST, path);
        } catch {
          // Handled and logged via structured FirestoreErrorInfo
        }
      }
    );
    return unsubscribe;
  } catch {
    return () => {};
  }
}

export function subscribeFirestoreTrainingApplications(
  onData: (apps: any[]) => void
): () => void {
  return subscribeAllFirestoreTrainingApplications(({ active }) => onData(active));
}

// ============================================================================
// PRE TEST & POST TEST ACCESS REALTIME (Dedicated compact Firestore doc)
// ============================================================================

export async function saveTrainingTestAccessToFirestore(settingsObj: any): Promise<boolean> {
  if (!settingsObj || typeof settingsObj !== 'object') return false;
  const path = `${SETTINGS_COLLECTION}/${TRAINING_TEST_ACCESS_DOC_ID}`;
  try {
    const compact = buildCompactTestAccessPayload(settingsObj);
    const payload = sanitizeForFirestore({
      id: TRAINING_TEST_ACCESS_DOC_ID,
      ...compact,
      updatedAt: compact.testSettingsUpdatedAt,
    });
    await setDoc(doc(db, SETTINGS_COLLECTION, TRAINING_TEST_ACCESS_DOC_ID), payload, { merge: true });
    return true;
  } catch (error) {
    try {
      handleFirestoreError(error, OperationType.WRITE, path);
    } catch {
      return false;
    }
  }
}

export async function fetchTrainingTestAccessFromFirestore(): Promise<Record<string, any> | null> {
  const path = `${SETTINGS_COLLECTION}/${TRAINING_TEST_ACCESS_DOC_ID}`;
  try {
    const snap = await getDoc(doc(db, SETTINGS_COLLECTION, TRAINING_TEST_ACCESS_DOC_ID));
    if (!snap.exists()) return null;
    return snap.data() as Record<string, any>;
  } catch (error) {
    try {
      handleFirestoreError(error, OperationType.GET, path);
    } catch {
      return null;
    }
  }
}

export function subscribeFirestoreTrainingTestAccess(
  onData: (accessPatch: Record<string, any>) => void
): () => void {
  const path = `${SETTINGS_COLLECTION}/${TRAINING_TEST_ACCESS_DOC_ID}`;
  try {
    const unsubscribe = onSnapshot(
      doc(db, SETTINGS_COLLECTION, TRAINING_TEST_ACCESS_DOC_ID),
      (snap) => {
        if (snap.exists()) {
          const data = snap.data() as Record<string, any>;
          if (data && typeof data === 'object') {
            onData(data);
          }
        }
      },
      (error) => {
        try {
          handleFirestoreError(error, OperationType.GET, path);
        } catch {
          // Handled and logged via structured FirestoreErrorInfo
        }
      }
    );
    return unsubscribe;
  } catch {
    return () => {};
  }
}

// ============================================================================
// TRAINING SETTINGS REALTIME (Firestore)
// ============================================================================

export async function saveTrainingSettingsToFirestore(settingsObj: any): Promise<boolean> {
  if (!settingsObj || typeof settingsObj !== 'object') return false;
  const path = `${SETTINGS_COLLECTION}/${TRAINING_SYNC_DOC_ID}`;
  try {
    const compactAccess = buildCompactTestAccessPayload(settingsObj);
    const subset: Record<string, any> = {
      id: TRAINING_SYNC_DOC_ID,
      updatedAt: new Date().toISOString(),
      testAccessByTarget: compactAccess.testAccessByTarget,
      testSettingsUpdatedAt: compactAccess.testSettingsUpdatedAt,
    };
    for (const key of TRAINING_SETTINGS_SYNC_KEYS) {
      if (settingsObj[key] !== undefined) {
        subset[key] = settingsObj[key];
      }
    }

    // Keep doc safely under Firestore 1MB limit while ALWAYS preserving pre/post test open-close statuses
    const payload = sanitizeForFirestore(subset);
    if (JSON.stringify(payload).length > 750000) {
      delete payload.trainingQuestions;
      delete payload.preTestQuestions;
      delete payload.postTestQuestions;
    }
    if (JSON.stringify(payload).length > 750000 && payload.testConfigsByTarget && typeof payload.testConfigsByTarget === 'object') {
      const strippedTargets: Record<string, any> = {};
      for (const [k, entry] of Object.entries(payload.testConfigsByTarget)) {
        if (entry && typeof entry === 'object') {
          strippedTargets[k] = {
            targetKey: (entry as any).targetKey || k,
            ...((entry as any).preTest ? { preTest: (entry as any).preTest } : {}),
            ...((entry as any).postTest ? { postTest: (entry as any).postTest } : {}),
          };
        }
      }
      payload.testConfigsByTarget = strippedTargets;
    }

    await setDoc(doc(db, SETTINGS_COLLECTION, TRAINING_SYNC_DOC_ID), payload, { merge: true });
    return true;
  } catch (error) {
    try {
      handleFirestoreError(error, OperationType.WRITE, path);
    } catch {
      return false;
    }
  }
}

export async function fetchTrainingSettingsFromFirestore(): Promise<Record<string, any> | null> {
  const path = `${SETTINGS_COLLECTION}/${TRAINING_SYNC_DOC_ID}`;
  try {
    const snap = await getDoc(doc(db, SETTINGS_COLLECTION, TRAINING_SYNC_DOC_ID));
    if (!snap.exists()) return null;
    return snap.data() as Record<string, any>;
  } catch (error) {
    try {
      handleFirestoreError(error, OperationType.GET, path);
    } catch {
      return null;
    }
  }
}

export function subscribeFirestoreTrainingSettings(
  onData: (settingsPatch: Record<string, any>) => void
): () => void {
  const path = `${SETTINGS_COLLECTION}/${TRAINING_SYNC_DOC_ID}`;
  try {
    const unsubscribe = onSnapshot(
      doc(db, SETTINGS_COLLECTION, TRAINING_SYNC_DOC_ID),
      (snap) => {
        if (snap.exists()) {
          const data = snap.data() as Record<string, any>;
          if (data && typeof data === 'object') {
            onData(data);
          }
        }
      },
      (error) => {
        try {
          handleFirestoreError(error, OperationType.GET, path);
        } catch {
          // Handled and logged via structured FirestoreErrorInfo
        }
      }
    );
    return unsubscribe;
  } catch {
    return () => {};
  }
}

// ============================================================================
// ACTIVITIES (AGENDA KEGIATAN) REALTIME SYNC (Firestore `hw_activities`)
// ============================================================================

export async function fetchFirestoreActivities(): Promise<any[]> {
  const path = ACTIVITIES_COLLECTION;
  try {
    const q = query(collection(db, path), limit(300));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ ...d.data(), id: String((d.data() as any)?.id || d.id) }))
      .filter((item: any) => item && item.status !== 'deleted');
  } catch (error) {
    try {
      handleFirestoreError(error, OperationType.LIST, path);
    } catch {
      return [];
    }
  }
}

export async function upsertActivityToFirestore(activityData: any): Promise<boolean> {
  if (!activityData) return false;
  const docId = normalizeDocId(activityData.id || `act-${Date.now()}`, 'act');
  const path = `${ACTIVITIES_COLLECTION}/${docId}`;
  try {
    const proposalLink = String(activityData.proposalUrl ?? activityData.linkProposal ?? activityData.proposal ?? activityData.silabusUrl ?? '').trim();
    const jadwalLink = String(activityData.jadwalUrl ?? activityData.jadwalPelatihanUrl ?? activityData.linkJadwal ?? '').trim();
    const payload = sanitizeForFirestore({
      ...activityData,
      id: String(activityData.id || docId),
      proposalUrl: proposalLink,
      proposal: proposalLink,
      linkProposal: proposalLink,
      jadwalUrl: jadwalLink,
      jadwalPelatihanUrl: jadwalLink,
      linkJadwal: jadwalLink,
      nomorSuratPiagam: String(activityData.nomorSuratPiagam ?? activityData.nomorPiagam ?? activityData.noSuratPiagam ?? '').trim(),
      piagamTemplateUrl: String(activityData.piagamTemplateUrl ?? activityData.templatePiagamUrl ?? activityData.linkTemplatePiagam ?? '').trim(),
      updatedAt: activityData.updatedAt || new Date().toISOString(),
    });
    await setDoc(doc(db, ACTIVITIES_COLLECTION, docId), payload, { merge: true });
    return true;
  } catch (error) {
    try {
      handleFirestoreError(error, OperationType.WRITE, path);
    } catch {
      return false;
    }
  }
}

export async function deleteActivityFromFirestore(id: string | number): Promise<boolean> {
  const docId = normalizeDocId(id, 'act');
  const path = `${ACTIVITIES_COLLECTION}/${docId}`;
  try {
    await deleteDoc(doc(db, ACTIVITIES_COLLECTION, docId));
    return true;
  } catch (error) {
    try {
      handleFirestoreError(error, OperationType.DELETE, path);
    } catch {
      return false;
    }
  }
}

export function subscribeFirestoreActivities(
  onData: (activities: any[]) => void
): () => void {
  const path = ACTIVITIES_COLLECTION;
  try {
    const q = query(collection(db, path), limit(300));
    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const docs = snapshot.docs
          .map((d) => ({ ...d.data(), id: String((d.data() as any)?.id || d.id) }))
          .filter((item: any) => item && item.status !== 'deleted');
        onData(docs);
      },
      (error) => {
        try {
          handleFirestoreError(error, OperationType.LIST, path);
        } catch {
          // Handled and logged via structured FirestoreErrorInfo
        }
      }
    );
    return unsubscribe;
  } catch {
    return () => {};
  }
}
