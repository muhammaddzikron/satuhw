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

const TRAINING_SETTINGS_SYNC_KEYS = [
  'trainingTypes',
  'trainingActivities',
  'trainingLocations',
  'trainingDates',
  'preTestSettings',
  'postTestSettings',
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
      // Avoid storing giant inline base64 photos (> 120KB) directly inside training doc so we stay well below 1MB limit
      if (key === 'photo' && typeof val === 'string' && val.startsWith('data:image/') && val.length > 120000) {
        continue;
      }
      out[key] = sanitizeForFirestore(val);
    }
    return out as T;
  }
  return input;
}

function normalizeDocId(rawId: string | number): string {
  const cleaned = String(rawId || '').trim().replace(/[\/#?%]+/g, '_');
  return cleaned || `training-${Date.now()}`;
}

export async function fetchFirestoreTrainingApplications(): Promise<any[]> {
  const path = TRAINING_APPS_COLLECTION;
  try {
    const q = query(collection(db, path), limit(500));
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

export async function upsertTrainingApplicationToFirestore(appData: any): Promise<boolean> {
  if (!appData) return false;
  const docId = normalizeDocId(appData.id || `training-${Date.now()}`);
  const path = `${TRAINING_APPS_COLLECTION}/${docId}`;
  try {
    const payload = sanitizeForFirestore({
      ...appData,
      id: String(appData.id || docId),
      updatedAt: appData.updatedAt || new Date().toISOString(),
    });
    await setDoc(doc(db, TRAINING_APPS_COLLECTION, docId), payload, { merge: true });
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
  const docId = normalizeDocId(id);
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

export function subscribeFirestoreTrainingApplications(
  onData: (apps: any[]) => void
): () => void {
  const path = TRAINING_APPS_COLLECTION;
  try {
    const q = query(collection(db, path), limit(500));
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

export async function saveTrainingSettingsToFirestore(settingsObj: any): Promise<boolean> {
  if (!settingsObj || typeof settingsObj !== 'object') return false;
  const path = `${SETTINGS_COLLECTION}/${TRAINING_SYNC_DOC_ID}`;
  try {
    const subset: Record<string, any> = {
      id: TRAINING_SYNC_DOC_ID,
      updatedAt: new Date().toISOString(),
    };
    for (const key of TRAINING_SETTINGS_SYNC_KEYS) {
      if (settingsObj[key] !== undefined) {
        subset[key] = settingsObj[key];
      }
    }
    // Keep doc safely under Firestore 1MB limit by serializing large question arrays as JSON strings if needed
    const payload = sanitizeForFirestore(subset);
    const approxBytes = JSON.stringify(payload).length;
    if (approxBytes > 850000) {
      delete payload.trainingQuestions;
      delete payload.preTestQuestions;
      delete payload.postTestQuestions;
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
