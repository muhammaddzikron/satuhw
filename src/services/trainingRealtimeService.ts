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
import {
  db,
  OperationType,
  handleFirestoreError,
  isFirestoreQuotaPaused,
  isFirestoreQuotaError,
  markFirestoreQuotaExceeded,
} from '../lib/firebase';

const TRAINING_APPS_COLLECTION = 'training_applications';
const SETTINGS_COLLECTION = 'settings';
const TRAINING_SYNC_DOC_ID = 'training_sync';
const TRAINING_TEST_ACCESS_DOC_ID = 'training_test_access';
const ACTIVITIES_COLLECTION = 'hw_activities';

const CACHE_TTL_MS = 60 * 1000; // Reuse recent Firestore reads for 60s to preserve free-tier daily quota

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

// ============================================================================
// SHARED SINGLETON REALTIME CHANNELS & IN-MEMORY SNAPSHOT CACHES
// Ensures multiple components share ONE onSnapshot listener per resource and
// fetch* calls reuse live snapshot data instead of issuing duplicate getDocs/getDoc reads.
// ============================================================================

type TrainingAppsBundle = { active: any[]; deleted: any[] };

const trainingAppsState: {
  cache: TrainingAppsBundle | null;
  fetchedAt: number;
  inFlight: Promise<TrainingAppsBundle> | null;
  listeners: Set<(payload: TrainingAppsBundle) => void>;
  unsubSnapshot: (() => void) | null;
  snapshotHydrated: boolean;
} = {
  cache: null,
  fetchedAt: 0,
  inFlight: null,
  listeners: new Set(),
  unsubSnapshot: null,
  snapshotHydrated: false,
};

const testAccessState: {
  cache: Record<string, any> | null;
  fetchedAt: number;
  inFlight: Promise<Record<string, any> | null> | null;
  listeners: Set<(patch: Record<string, any>) => void>;
  unsubSnapshot: (() => void) | null;
  snapshotHydrated: boolean;
} = {
  cache: null,
  fetchedAt: 0,
  inFlight: null,
  listeners: new Set(),
  unsubSnapshot: null,
  snapshotHydrated: false,
};

const trainingSettingsState: {
  cache: Record<string, any> | null;
  fetchedAt: number;
  inFlight: Promise<Record<string, any> | null> | null;
  listeners: Set<(patch: Record<string, any>) => void>;
  unsubSnapshot: (() => void) | null;
  snapshotHydrated: boolean;
} = {
  cache: null,
  fetchedAt: 0,
  inFlight: null,
  listeners: new Set(),
  unsubSnapshot: null,
  snapshotHydrated: false,
};

const activitiesState: {
  cache: any[] | null;
  fetchedAt: number;
  inFlight: Promise<any[]> | null;
  listeners: Set<(activities: any[]) => void>;
  unsubSnapshot: (() => void) | null;
  snapshotHydrated: boolean;
} = {
  cache: null,
  fetchedAt: 0,
  inFlight: null,
  listeners: new Set(),
  unsubSnapshot: null,
  snapshotHydrated: false,
};

function teardownAllSharedSnapshots(): void {
  if (trainingAppsState.unsubSnapshot) {
    try { trainingAppsState.unsubSnapshot(); } catch {}
    trainingAppsState.unsubSnapshot = null;
    trainingAppsState.snapshotHydrated = false;
  }
  if (testAccessState.unsubSnapshot) {
    try { testAccessState.unsubSnapshot(); } catch {}
    testAccessState.unsubSnapshot = null;
    testAccessState.snapshotHydrated = false;
  }
  if (trainingSettingsState.unsubSnapshot) {
    try { trainingSettingsState.unsubSnapshot(); } catch {}
    trainingSettingsState.unsubSnapshot = null;
    trainingSettingsState.snapshotHydrated = false;
  }
  if (activitiesState.unsubSnapshot) {
    try { activitiesState.unsubSnapshot(); } catch {}
    activitiesState.unsubSnapshot = null;
    activitiesState.snapshotHydrated = false;
  }
}

function handleSharedSnapshotError(error: unknown, operationType: OperationType, path: string): void {
  if (isFirestoreQuotaError(error)) {
    markFirestoreQuotaExceeded();
    teardownAllSharedSnapshots();
    return;
  }
  try {
    handleFirestoreError(error, operationType, path);
  } catch {
    // Handled and logged via structured FirestoreErrorInfo
  }
}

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

function parseTrainingApplicationsDocs(docs: any[]): TrainingAppsBundle {
  const active: any[] = [];
  const deleted: any[] = [];
  docs.forEach((d) => {
    const raw = { ...d.data(), id: String((d.data() as any)?.id || d.id) } as any;
    if (!raw) return;
    if (String(raw.status || '').toLowerCase().trim() === 'deleted') {
      deleted.push(raw);
    } else {
      active.push(raw);
    }
  });
  return { active, deleted };
}

export async function fetchAllFirestoreTrainingApplications(): Promise<TrainingAppsBundle> {
  // Reuse live realtime snapshot or fresh cache with 0 Firestore reads
  if (
    trainingAppsState.cache &&
    (trainingAppsState.snapshotHydrated || Date.now() - trainingAppsState.fetchedAt < CACHE_TTL_MS)
  ) {
    return trainingAppsState.cache;
  }

  if (isFirestoreQuotaPaused()) {
    return trainingAppsState.cache || { active: [], deleted: [] };
  }

  if (trainingAppsState.inFlight) {
    return trainingAppsState.inFlight;
  }

  const path = TRAINING_APPS_COLLECTION;
  trainingAppsState.inFlight = (async () => {
    try {
      const q = query(collection(db, path), limit(250));
      const snap = await getDocs(q);
      const bundle = parseTrainingApplicationsDocs(snap.docs);
      trainingAppsState.cache = bundle;
      trainingAppsState.fetchedAt = Date.now();
      return bundle;
    } catch (error) {
      if (isFirestoreQuotaError(error)) {
        markFirestoreQuotaExceeded();
        teardownAllSharedSnapshots();
        return trainingAppsState.cache || { active: [], deleted: [] };
      }
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch {
        return trainingAppsState.cache || { active: [], deleted: [] };
      }
    } finally {
      trainingAppsState.inFlight = null;
    }
  })();

  return trainingAppsState.inFlight;
}

export async function fetchFirestoreTrainingApplications(): Promise<any[]> {
  const { active } = await fetchAllFirestoreTrainingApplications();
  return active;
}

export async function upsertTrainingApplicationToFirestore(appData: any, replaceFullDoc = false): Promise<boolean> {
  if (!appData || isFirestoreQuotaPaused()) return false;
  const docId = normalizeDocId(appData.id || `training-${Date.now()}`, 'training');
  const path = `${TRAINING_APPS_COLLECTION}/${docId}`;
  try {
    const payload = sanitizeForFirestore({
      ...appData,
      id: String(appData.id || docId),
      updatedAt: appData.updatedAt || new Date().toISOString(),
    });
    await setDoc(doc(db, TRAINING_APPS_COLLECTION, docId), payload, replaceFullDoc ? { merge: false } : { merge: true });
    if (trainingAppsState.cache) {
      const active = trainingAppsState.cache.active.filter((x) => String(x?.id) !== String(payload.id));
      const deleted = trainingAppsState.cache.deleted.filter((x) => String(x?.id) !== String(payload.id));
      if (String(payload.status || '').toLowerCase().trim() === 'deleted') {
        deleted.push(payload);
      } else {
        active.push(payload);
      }
      trainingAppsState.cache = { active, deleted };
      trainingAppsState.fetchedAt = Date.now();
    }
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
  if (!docInfo || !docInfo.id || isFirestoreQuotaPaused()) return false;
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
    if (trainingAppsState.cache) {
      trainingAppsState.cache = {
        active: trainingAppsState.cache.active.filter((x) => String(x?.id) !== String(tombstone.id)),
        deleted: [
          ...trainingAppsState.cache.deleted.filter((x) => String(x?.id) !== String(tombstone.id)),
          tombstone,
        ],
      };
      trainingAppsState.fetchedAt = Date.now();
    }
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
  if (isFirestoreQuotaPaused()) return false;
  const docId = normalizeDocId(id, 'training');
  const path = `${TRAINING_APPS_COLLECTION}/${docId}`;
  try {
    await deleteDoc(doc(db, TRAINING_APPS_COLLECTION, docId));
    if (trainingAppsState.cache) {
      trainingAppsState.cache = {
        active: trainingAppsState.cache.active.filter((x) => String(x?.id) !== String(id) && String(x?.id) !== docId),
        deleted: trainingAppsState.cache.deleted.filter((x) => String(x?.id) !== String(id) && String(x?.id) !== docId),
      };
      trainingAppsState.fetchedAt = Date.now();
    }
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
  onData: (payload: TrainingAppsBundle) => void
): () => void {
  const path = TRAINING_APPS_COLLECTION;

  if (trainingAppsState.cache) {
    try { onData(trainingAppsState.cache); } catch {}
  }

  if (isFirestoreQuotaPaused()) {
    return () => {};
  }

  trainingAppsState.listeners.add(onData);

  if (!trainingAppsState.unsubSnapshot) {
    try {
      const q = query(collection(db, path), limit(250));
      trainingAppsState.unsubSnapshot = onSnapshot(
        q,
        (snapshot) => {
          const bundle = parseTrainingApplicationsDocs(snapshot.docs);
          trainingAppsState.cache = bundle;
          trainingAppsState.fetchedAt = Date.now();
          trainingAppsState.snapshotHydrated = true;
          trainingAppsState.listeners.forEach((cb) => {
            try { cb(bundle); } catch {}
          });
        },
        (error) => {
          handleSharedSnapshotError(error, OperationType.LIST, path);
        }
      );
    } catch {
      trainingAppsState.unsubSnapshot = null;
    }
  }

  return () => {
    trainingAppsState.listeners.delete(onData);
    if (trainingAppsState.listeners.size === 0 && trainingAppsState.unsubSnapshot) {
      try { trainingAppsState.unsubSnapshot(); } catch {}
      trainingAppsState.unsubSnapshot = null;
      trainingAppsState.snapshotHydrated = false;
    }
  };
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
  if (!settingsObj || typeof settingsObj !== 'object' || isFirestoreQuotaPaused()) return false;
  const path = `${SETTINGS_COLLECTION}/${TRAINING_TEST_ACCESS_DOC_ID}`;
  try {
    const compact = buildCompactTestAccessPayload(settingsObj);
    const payload = sanitizeForFirestore({
      id: TRAINING_TEST_ACCESS_DOC_ID,
      ...compact,
      updatedAt: compact.testSettingsUpdatedAt,
    });
    await setDoc(doc(db, SETTINGS_COLLECTION, TRAINING_TEST_ACCESS_DOC_ID), payload, { merge: true });
    testAccessState.cache = { ...(testAccessState.cache || {}), ...payload };
    testAccessState.fetchedAt = Date.now();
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
  if (
    testAccessState.cache &&
    (testAccessState.snapshotHydrated || Date.now() - testAccessState.fetchedAt < CACHE_TTL_MS)
  ) {
    return testAccessState.cache;
  }

  if (isFirestoreQuotaPaused()) {
    return testAccessState.cache;
  }

  if (testAccessState.inFlight) {
    return testAccessState.inFlight;
  }

  const path = `${SETTINGS_COLLECTION}/${TRAINING_TEST_ACCESS_DOC_ID}`;
  testAccessState.inFlight = (async () => {
    try {
      const snap = await getDoc(doc(db, SETTINGS_COLLECTION, TRAINING_TEST_ACCESS_DOC_ID));
      const data = snap.exists() ? (snap.data() as Record<string, any>) : null;
      testAccessState.cache = data;
      testAccessState.fetchedAt = Date.now();
      return data;
    } catch (error) {
      if (isFirestoreQuotaError(error)) {
        markFirestoreQuotaExceeded();
        teardownAllSharedSnapshots();
        return testAccessState.cache;
      }
      try {
        handleFirestoreError(error, OperationType.GET, path);
      } catch {
        return testAccessState.cache;
      }
    } finally {
      testAccessState.inFlight = null;
    }
  })();

  return testAccessState.inFlight;
}

export function subscribeFirestoreTrainingTestAccess(
  onData: (accessPatch: Record<string, any>) => void
): () => void {
  const path = `${SETTINGS_COLLECTION}/${TRAINING_TEST_ACCESS_DOC_ID}`;

  if (testAccessState.cache) {
    try { onData(testAccessState.cache); } catch {}
  }

  if (isFirestoreQuotaPaused()) {
    return () => {};
  }

  testAccessState.listeners.add(onData);

  if (!testAccessState.unsubSnapshot) {
    try {
      testAccessState.unsubSnapshot = onSnapshot(
        doc(db, SETTINGS_COLLECTION, TRAINING_TEST_ACCESS_DOC_ID),
        (snap) => {
          testAccessState.snapshotHydrated = true;
          testAccessState.fetchedAt = Date.now();
          if (snap.exists()) {
            const data = snap.data() as Record<string, any>;
            if (data && typeof data === 'object') {
              testAccessState.cache = data;
              testAccessState.listeners.forEach((cb) => {
                try { cb(data); } catch {}
              });
            }
          }
        },
        (error) => {
          handleSharedSnapshotError(error, OperationType.GET, path);
        }
      );
    } catch {
      testAccessState.unsubSnapshot = null;
    }
  }

  return () => {
    testAccessState.listeners.delete(onData);
    if (testAccessState.listeners.size === 0 && testAccessState.unsubSnapshot) {
      try { testAccessState.unsubSnapshot(); } catch {}
      testAccessState.unsubSnapshot = null;
      testAccessState.snapshotHydrated = false;
    }
  };
}

// ============================================================================
// TRAINING SETTINGS REALTIME (Firestore)
// ============================================================================

export async function saveTrainingSettingsToFirestore(settingsObj: any): Promise<boolean> {
  if (!settingsObj || typeof settingsObj !== 'object' || isFirestoreQuotaPaused()) return false;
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
    trainingSettingsState.cache = { ...(trainingSettingsState.cache || {}), ...payload };
    trainingSettingsState.fetchedAt = Date.now();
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
  if (
    trainingSettingsState.cache &&
    (trainingSettingsState.snapshotHydrated || Date.now() - trainingSettingsState.fetchedAt < CACHE_TTL_MS)
  ) {
    return trainingSettingsState.cache;
  }

  if (isFirestoreQuotaPaused()) {
    return trainingSettingsState.cache;
  }

  if (trainingSettingsState.inFlight) {
    return trainingSettingsState.inFlight;
  }

  const path = `${SETTINGS_COLLECTION}/${TRAINING_SYNC_DOC_ID}`;
  trainingSettingsState.inFlight = (async () => {
    try {
      const snap = await getDoc(doc(db, SETTINGS_COLLECTION, TRAINING_SYNC_DOC_ID));
      const data = snap.exists() ? (snap.data() as Record<string, any>) : null;
      trainingSettingsState.cache = data;
      trainingSettingsState.fetchedAt = Date.now();
      return data;
    } catch (error) {
      if (isFirestoreQuotaError(error)) {
        markFirestoreQuotaExceeded();
        teardownAllSharedSnapshots();
        return trainingSettingsState.cache;
      }
      try {
        handleFirestoreError(error, OperationType.GET, path);
      } catch {
        return trainingSettingsState.cache;
      }
    } finally {
      trainingSettingsState.inFlight = null;
    }
  })();

  return trainingSettingsState.inFlight;
}

export function subscribeFirestoreTrainingSettings(
  onData: (settingsPatch: Record<string, any>) => void
): () => void {
  const path = `${SETTINGS_COLLECTION}/${TRAINING_SYNC_DOC_ID}`;

  if (trainingSettingsState.cache) {
    try { onData(trainingSettingsState.cache); } catch {}
  }

  if (isFirestoreQuotaPaused()) {
    return () => {};
  }

  trainingSettingsState.listeners.add(onData);

  if (!trainingSettingsState.unsubSnapshot) {
    try {
      trainingSettingsState.unsubSnapshot = onSnapshot(
        doc(db, SETTINGS_COLLECTION, TRAINING_SYNC_DOC_ID),
        (snap) => {
          trainingSettingsState.snapshotHydrated = true;
          trainingSettingsState.fetchedAt = Date.now();
          if (snap.exists()) {
            const data = snap.data() as Record<string, any>;
            if (data && typeof data === 'object') {
              trainingSettingsState.cache = data;
              trainingSettingsState.listeners.forEach((cb) => {
                try { cb(data); } catch {}
              });
            }
          }
        },
        (error) => {
          handleSharedSnapshotError(error, OperationType.GET, path);
        }
      );
    } catch {
      trainingSettingsState.unsubSnapshot = null;
    }
  }

  return () => {
    trainingSettingsState.listeners.delete(onData);
    if (trainingSettingsState.listeners.size === 0 && trainingSettingsState.unsubSnapshot) {
      try { trainingSettingsState.unsubSnapshot(); } catch {}
      trainingSettingsState.unsubSnapshot = null;
      trainingSettingsState.snapshotHydrated = false;
    }
  };
}

// ============================================================================
// ACTIVITIES (AGENDA KEGIATAN) REALTIME SYNC (Firestore `hw_activities`)
// ============================================================================

export async function fetchFirestoreActivities(): Promise<any[]> {
  if (
    activitiesState.cache &&
    (activitiesState.snapshotHydrated || Date.now() - activitiesState.fetchedAt < CACHE_TTL_MS)
  ) {
    return activitiesState.cache;
  }

  if (isFirestoreQuotaPaused()) {
    return activitiesState.cache || [];
  }

  if (activitiesState.inFlight) {
    return activitiesState.inFlight;
  }

  const path = ACTIVITIES_COLLECTION;
  activitiesState.inFlight = (async () => {
    try {
      const q = query(collection(db, path), limit(150));
      const snap = await getDocs(q);
      const docs = snap.docs
        .map((d) => ({ ...d.data(), id: String((d.data() as any)?.id || d.id) }))
        .filter((item: any) => item && item.status !== 'deleted');
      activitiesState.cache = docs;
      activitiesState.fetchedAt = Date.now();
      return docs;
    } catch (error) {
      if (isFirestoreQuotaError(error)) {
        markFirestoreQuotaExceeded();
        teardownAllSharedSnapshots();
        return activitiesState.cache || [];
      }
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch {
        return activitiesState.cache || [];
      }
    } finally {
      activitiesState.inFlight = null;
    }
  })();

  return activitiesState.inFlight;
}

export async function upsertActivityToFirestore(activityData: any): Promise<boolean> {
  if (!activityData || isFirestoreQuotaPaused()) return false;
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
    if (activitiesState.cache) {
      activitiesState.cache = [
        ...activitiesState.cache.filter((x) => String(x?.id) !== String(payload.id)),
        ...(payload.status === 'deleted' ? [] : [payload]),
      ];
      activitiesState.fetchedAt = Date.now();
    }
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
  if (isFirestoreQuotaPaused()) return false;
  const docId = normalizeDocId(id, 'act');
  const path = `${ACTIVITIES_COLLECTION}/${docId}`;
  try {
    await deleteDoc(doc(db, ACTIVITIES_COLLECTION, docId));
    if (activitiesState.cache) {
      activitiesState.cache = activitiesState.cache.filter((x) => String(x?.id) !== String(id) && String(x?.id) !== docId);
      activitiesState.fetchedAt = Date.now();
    }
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

  if (activitiesState.cache) {
    try { onData(activitiesState.cache); } catch {}
  }

  if (isFirestoreQuotaPaused()) {
    return () => {};
  }

  activitiesState.listeners.add(onData);

  if (!activitiesState.unsubSnapshot) {
    try {
      const q = query(collection(db, path), limit(150));
      activitiesState.unsubSnapshot = onSnapshot(
        q,
        (snapshot) => {
          const docs = snapshot.docs
            .map((d) => ({ ...d.data(), id: String((d.data() as any)?.id || d.id) }))
            .filter((item: any) => item && item.status !== 'deleted');
          activitiesState.cache = docs;
          activitiesState.fetchedAt = Date.now();
          activitiesState.snapshotHydrated = true;
          activitiesState.listeners.forEach((cb) => {
            try { cb(docs); } catch {}
          });
        },
        (error) => {
          handleSharedSnapshotError(error, OperationType.LIST, path);
        }
      );
    } catch {
      activitiesState.unsubSnapshot = null;
    }
  }

  return () => {
    activitiesState.listeners.delete(onData);
    if (activitiesState.listeners.size === 0 && activitiesState.unsubSnapshot) {
      try { activitiesState.unsubSnapshot(); } catch {}
      activitiesState.unsubSnapshot = null;
      activitiesState.snapshotHydrated = false;
    }
  };
}
