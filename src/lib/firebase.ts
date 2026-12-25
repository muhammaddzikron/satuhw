import { initializeApp, getApps, getApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import {
  getFirestore,
  initializeFirestore,
  doc,
  getDocFromServer,
  type Firestore,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);

function createFirestoreInstance(): Firestore {
  try {
    return initializeFirestore(
      app,
      { experimentalAutoDetectLongPolling: true },
      firebaseConfig.firestoreDatabaseId
    );
  } catch {
    return getFirestore(app, firebaseConfig.firestoreDatabaseId);
  }
}

export const db = createFirestoreInstance();
export const auth = getAuth(app);

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

const QUOTA_PAUSE_STORAGE_KEY = 'hw_firestore_quota_paused_until';
const QUOTA_PAUSE_DURATION_MS = 15 * 60 * 1000; // 15 minutes cooldown when daily quota is exhausted

let quotaPausedUntilMemory = 0;
let quotaWarnLogged = false;

export function isFirestoreQuotaError(error: unknown): boolean {
  const code = String((error as any)?.code || '').toLowerCase();
  const msg = (error instanceof Error ? error.message : String(error || '')).toLowerCase();
  return (
    code === 'resource-exhausted' ||
    msg.includes('resource-exhausted') ||
    msg.includes('quota limit exceeded') ||
    msg.includes('quota exceeded') ||
    msg.includes('free daily read units') ||
    msg.includes('free daily write units') ||
    msg.includes('free tier database')
  );
}

export function isFirestoreQuotaPaused(): boolean {
  const now = Date.now();
  if (quotaPausedUntilMemory > now) return true;
  if (typeof window !== 'undefined') {
    try {
      const stored = Number(window.sessionStorage.getItem(QUOTA_PAUSE_STORAGE_KEY) || '0');
      if (Number.isFinite(stored) && stored > now) {
        quotaPausedUntilMemory = stored;
        return true;
      }
    } catch {
      // Ignore storage errors
    }
  }
  return false;
}

export function markFirestoreQuotaExceeded(): void {
  const until = Date.now() + QUOTA_PAUSE_DURATION_MS;
  quotaPausedUntilMemory = until;
  if (typeof window !== 'undefined') {
    try {
      window.sessionStorage.setItem(QUOTA_PAUSE_STORAGE_KEY, String(until));
    } catch {
      // Ignore storage errors
    }
  }
  if (!quotaWarnLogged) {
    quotaWarnLogged = true;
    console.warn(
      'Firestore daily free-tier quota limit reached. Temporarily switching to Google Sheets & local cache until quota resets.'
    );
  }
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  if (isFirestoreQuotaError(error)) {
    markFirestoreQuotaExceeded();
    throw new Error('FIRESTORE_QUOTA_EXCEEDED');
  }

  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

let connectionTested = false;

export async function testFirestoreConnection(): Promise<boolean> {
  if (isFirestoreQuotaPaused()) return false;
  if (connectionTested) return true;
  connectionTested = true;
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return true;
  } catch (error) {
    if (isFirestoreQuotaError(error)) {
      markFirestoreQuotaExceeded();
      return false;
    }
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
    return false;
  }
}

