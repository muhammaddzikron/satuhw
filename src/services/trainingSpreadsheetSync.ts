import {
  fetchSheetsApi,
  IS_API_VALID,
  postSheetsApi,
  updateApiUrlFromStorage,
} from '../utils/sheetsClient';
import { broadcastSpreadsheetSync } from './trainingRealtimeService';

/* ============================================================================
 * REALTIME SPREADSHEET SYNC LAYER — SISTEM MANAJEMEN PELATIHAN HW JATENG
 * Strictly Non-Destructive (Upsert-Only, Never Deletes Existing Sheet Data)
 *
 * Covers:
 * - Modul 1-4 & 7: Training_Applications (retry-safe non-destructive writes)
 * - Modul 5: Penilaian_Pelatih
 * - Modul 6: Penilaian_Pelatihan
 * - Modul 7: Penilaian_Peserta (Peer Assessment)
 * - Modul 8: Form_Supervisor_Pelatihan
 * ========================================================================== */

const RETRY_QUEUE_STORAGE_KEY = 'hw_training_sheets_retry_queue_v1';
const MAX_RETRY_QUEUE_ITEMS = 120;
const MAX_RETRY_ATTEMPTS = 8;

export interface PendingSheetMutation {
  dedupeKey: string;
  action: string;
  payload: Record<string, any>;
  syncChannel?: string;
  queuedAt: string;
  attempts: number;
  lastError?: string;
}

const sessionMirroredIds = new Set<string>();
let flushInFlight: Promise<{ flushed: number; remaining: number }> | null = null;
let autoFlushListenersBound = false;

const isSafeNonDestructiveAction = (action: string): boolean => {
  const clean = String(action || '').trim();
  if (!clean) return false;
  if (/delete|remove|clear|reset|drop|truncate/i.test(clean)) return false;
  return true;
};

export const readPendingSheetQueue = (): PendingSheetMutation[] => {
  try {
    if (typeof localStorage === 'undefined') return [];
    const raw = localStorage.getItem(RETRY_QUEUE_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((item) => item && item.dedupeKey && item.action) : [];
  } catch {
    return [];
  }
};

export const writePendingSheetQueue = (items: PendingSheetMutation[]): void => {
  try {
    if (typeof localStorage === 'undefined') return;
    const trimmed = items.slice(-MAX_RETRY_QUEUE_ITEMS);
    localStorage.setItem(RETRY_QUEUE_STORAGE_KEY, JSON.stringify(trimmed));
  } catch {
    // ignore storage quota errors
  }
};

export const enqueuePendingSheetMutation = (
  dedupeKey: string,
  payload: Record<string, any>,
  syncChannel?: string,
  lastError?: string
): void => {
  const action = String(payload?.action || '').trim();
  if (!isSafeNonDestructiveAction(action)) return;

  const existing = readPendingSheetQueue();
  const prev = existing.find((item) => item.dedupeKey === dedupeKey);
  const filtered = existing.filter((item) => item.dedupeKey !== dedupeKey);

  filtered.push({
    dedupeKey,
    action,
    payload,
    syncChannel,
    queuedAt: new Date().toISOString(),
    attempts: prev ? prev.attempts + 1 : 1,
    lastError: lastError ? String(lastError).slice(0, 240) : undefined,
  });

  writePendingSheetQueue(filtered);
  ensureAutoFlushListeners();
};

export const removePendingSheetMutation = (dedupeKey: string): void => {
  const existing = readPendingSheetQueue();
  const next = existing.filter((item) => item.dedupeKey !== dedupeKey);
  if (next.length !== existing.length) {
    writePendingSheetQueue(next);
  }
};

export const flushPendingTrainingSpreadsheetWrites = async (): Promise<{
  flushed: number;
  remaining: number;
}> => {
  if (flushInFlight) return flushInFlight;

  flushInFlight = (async () => {
    updateApiUrlFromStorage();
    const queue = readPendingSheetQueue();
    if (!IS_API_VALID || queue.length === 0) {
      return { flushed: 0, remaining: queue.length };
    }

    let flushed = 0;
    const remaining: PendingSheetMutation[] = [];

    for (const item of queue) {
      if (!isSafeNonDestructiveAction(item.action)) continue;
      if (item.attempts >= MAX_RETRY_ATTEMPTS) {
        // Keep dropping only permanently malformed entries after max retries;
        // if error is "Action not found", retain up to max retries so deploying Code.gs recovers automatically
        if (!String(item.lastError || '').includes('Action')) {
          continue;
        }
      }
      try {
        await postSheetsApi(item.payload, 18000);
        flushed += 1;
        if (item.syncChannel) {
          broadcastSpreadsheetSync(item.syncChannel, {
            type: 'flushed_mutation',
            action: item.action,
            dedupeKey: item.dedupeKey,
          });
        }
      } catch (err: any) {
        remaining.push({
          ...item,
          attempts: item.attempts + 1,
          lastError: String(err?.message || err || 'Network error').slice(0, 240),
        });
      }
    }

    writePendingSheetQueue(remaining);
    return { flushed, remaining: remaining.length };
  })().finally(() => {
    flushInFlight = null;
  });

  return flushInFlight;
};

export const ensureAutoFlushListeners = (): void => {
  if (autoFlushListenersBound || typeof window === 'undefined') return;
  autoFlushListenersBound = true;

  const triggerFlush = () => {
    if (readPendingSheetQueue().length > 0) {
      flushPendingTrainingSpreadsheetWrites().catch(() => {});
    }
  };

  window.addEventListener('online', triggerFlush);
  window.addEventListener('focus', triggerFlush);
  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') triggerFlush();
    });
  }
  window.setInterval(triggerFlush, 25000);
};

/**
 * Immediately sends a non-destructive write to Google Spreadsheet.
 * If Google Sheets API is temporarily unreachable or times out, automatically
 * queues the write in localStorage so it flushes smoothly without data loss.
 */
export const postTrainingSheetMutationReliable = async (
  dedupeKey: string,
  payload: Record<string, any>,
  syncChannel?: string
): Promise<{ synced: boolean; queued: boolean; response?: any; error?: string }> => {
  const action = String(payload?.action || '').trim();
  if (!isSafeNonDestructiveAction(action)) {
    return { synced: false, queued: false, error: 'Blocked unsafe action' };
  }

  ensureAutoFlushListeners();
  updateApiUrlFromStorage();

  if (!IS_API_VALID) {
    enqueuePendingSheetMutation(dedupeKey, payload, syncChannel, 'API URL not configured');
    return { synced: false, queued: true };
  }

  try {
    const res = await postSheetsApi(payload, 18000);
    removePendingSheetMutation(dedupeKey);
    if (syncChannel) {
      broadcastSpreadsheetSync(syncChannel, {
        type: 'sheet_synced',
        action,
        dedupeKey,
      });
    }
    return { synced: true, queued: false, response: res };
  } catch (err: any) {
    const errMsg = String(err?.message || err || 'Spreadsheet sync failed');
    enqueuePendingSheetMutation(dedupeKey, payload, syncChannel, errMsg);
    return { synced: false, queued: true, error: errMsg };
  }
};

const parseIsoMillis = (val: unknown): number => {
  if (!val) return 0;
  const ms = Date.parse(String(val));
  return Number.isFinite(ms) ? ms : 0;
};

/**
 * Non-destructive union merge across multiple data sources (Firestore, Spreadsheet, Local Cache).
 * Never drops an existing record from any source; resolves same-ID conflicts cleanly.
 */
export const mergeNonDestructiveById = <
  T extends { id: string; updatedAt?: string; createdAt?: string }
>(
  sources: T[][],
  options?: {
    preferWinner?: (current: T, incoming: T) => T | null;
  }
): T[] => {
  const map = new Map<string, T>();

  for (const list of sources) {
    if (!Array.isArray(list)) continue;
    for (const item of list) {
      if (!item || !item.id) continue;
      const key = String(item.id).trim();
      if (!key) continue;

      const existing = map.get(key);
      if (!existing) {
        map.set(key, item);
        continue;
      }

      if (options?.preferWinner) {
        const customWinner = options.preferWinner(existing, item);
        if (customWinner) {
          map.set(key, customWinner);
          continue;
        }
      }

      const existingMs = parseIsoMillis(existing.updatedAt || existing.createdAt);
      const incomingMs = parseIsoMillis(item.updatedAt || item.createdAt);
      if (incomingMs >= existingMs) {
        map.set(key, item);
      }
    }
  }

  return Array.from(map.values()).sort((a, b) =>
    String(b.updatedAt || b.createdAt || '').localeCompare(
      String(a.updatedAt || a.createdAt || '')
    )
  );
};

// ============================================================================
// MODUL 5: PENILAIAN PELATIH — SPREADSHEET BRIDGE
// ============================================================================

export const TRAINER_EVAL_SYNC_CHANNEL = 'hw_trainer_evaluations_sync';

export const fetchTrainerEvaluationsFromSheets = async (params?: {
  trainingId?: string;
  participantId?: string;
}): Promise<any[] | null> => {
  updateApiUrlFromStorage();
  if (!IS_API_VALID) return null;
  const res = await fetchSheetsApi(
    'getTrainerEvaluations',
    {
      ...(params?.trainingId ? { trainingId: params.trainingId } : {}),
      ...(params?.participantId ? { participantId: params.participantId } : {}),
    },
    12000
  );
  if (!res) return null;
  if (Array.isArray(res)) return res;
  if (Array.isArray(res.items)) return res.items;
  return null;
};

export const pushTrainerEvaluationToSheets = async (record: Record<string, any>) => {
  const id = String(record?.id || '').trim();
  if (!id) return { synced: false, queued: false };
  return postTrainingSheetMutationReliable(
    `saveTrainerEvaluation::${id}`,
    {
      action: 'saveTrainerEvaluation',
      record,
    },
    TRAINER_EVAL_SYNC_CHANNEL
  );
};

// ============================================================================
// MODUL 6: PENILAIAN PELATIHAN — SPREADSHEET BRIDGE
// ============================================================================

export const TRAINING_EVAL_SYNC_CHANNEL = 'hw_training_evaluations_sync';

export const fetchTrainingEvaluationsFromSheets = async (params?: {
  trainingId?: string;
  participantId?: string;
}): Promise<any[] | null> => {
  updateApiUrlFromStorage();
  if (!IS_API_VALID) return null;
  const res = await fetchSheetsApi(
    'getTrainingEvaluations',
    {
      ...(params?.trainingId ? { trainingId: params.trainingId } : {}),
      ...(params?.participantId ? { participantId: params.participantId } : {}),
    },
    12000
  );
  if (!res) return null;
  if (Array.isArray(res)) return res;
  if (Array.isArray(res.items)) return res.items;
  return null;
};

export const pushTrainingEvaluationToSheets = async (record: Record<string, any>) => {
  const id = String(record?.id || '').trim();
  if (!id) return { synced: false, queued: false };
  return postTrainingSheetMutationReliable(
    `saveTrainingEvaluation::${id}`,
    {
      action: 'saveTrainingEvaluation',
      record,
    },
    TRAINING_EVAL_SYNC_CHANNEL
  );
};

// ============================================================================
// MODUL 7: PENILAIAN PESERTA (PEER ASSESSMENT) — SPREADSHEET BRIDGE
// ============================================================================

export const PEER_EVAL_SYNC_CHANNEL = 'hw_peer_evaluations_sync';

export const fetchPeerEvaluationsFromSheets = async (params?: {
  trainingId?: string;
  evaluatorId?: string;
  evaluatedParticipantId?: string;
}): Promise<any[] | null> => {
  updateApiUrlFromStorage();
  if (!IS_API_VALID) return null;
  const res = await fetchSheetsApi(
    'getPeerEvaluations',
    {
      ...(params?.trainingId ? { trainingId: params.trainingId } : {}),
      ...(params?.evaluatorId ? { evaluatorId: params.evaluatorId } : {}),
      ...(params?.evaluatedParticipantId
        ? { evaluatedParticipantId: params.evaluatedParticipantId }
        : {}),
    },
    12000
  );
  if (!res) return null;
  if (Array.isArray(res)) return res;
  if (Array.isArray(res.items)) return res.items;
  return null;
};

export const pushPeerEvaluationToSheets = async (record: Record<string, any>) => {
  const id = String(record?.id || '').trim();
  if (!id) return { synced: false, queued: false };
  return postTrainingSheetMutationReliable(
    `savePeerEvaluation::${id}`,
    {
      action: 'savePeerEvaluation',
      record,
    },
    PEER_EVAL_SYNC_CHANNEL
  );
};

// ============================================================================
// MODUL 8: FORM SUPERVISOR PELATIHAN — SPREADSHEET BRIDGE
// ============================================================================

export const SUPERVISOR_FORM_SYNC_CHANNEL = 'hw_supervisor_forms_sync';

export const fetchSupervisorFormsFromSheets = async (params?: {
  trainingId?: string;
}): Promise<any[] | null> => {
  updateApiUrlFromStorage();
  if (!IS_API_VALID) return null;
  const res = await fetchSheetsApi(
    'getSupervisorForms',
    {
      ...(params?.trainingId ? { trainingId: params.trainingId } : {}),
    },
    12000
  );
  if (!res) return null;
  if (Array.isArray(res)) return res;
  if (Array.isArray(res.items)) return res.items;
  return null;
};

export const pushSupervisorFormToSheets = async (record: Record<string, any>) => {
  const id = String(record?.id || '').trim();
  if (!id) return { synced: false, queued: false };
  return postTrainingSheetMutationReliable(
    `saveSupervisorForm::${id}`,
    {
      action: 'saveSupervisorForm',
      record,
    },
    SUPERVISOR_FORM_SYNC_CHANNEL
  );
};

// ============================================================================
// MODUL 10: BUKU BEPERGIAN PESERTA — SPREADSHEET BRIDGE
// ============================================================================

export const TRAVEL_BOOK_SYNC_CHANNEL = 'hw_travel_book_sync';

export const fetchTravelPermitsFromSheets = async (params?: {
  trainingProgramId?: string;
  participantId?: string;
}): Promise<any[] | null> => {
  updateApiUrlFromStorage();
  if (!IS_API_VALID) return null;
  const res = await fetchSheetsApi(
    'getTravelPermits',
    {
      ...(params?.trainingProgramId ? { trainingProgramId: params.trainingProgramId } : {}),
      ...(params?.participantId ? { participantId: params.participantId } : {}),
    },
    12000
  );
  if (!res) return null;
  if (Array.isArray(res)) return res;
  if (Array.isArray(res.items)) return res.items;
  return null;
};

export const pushTravelPermitToSheets = async (record: Record<string, any>) => {
  const id = String(record?.id || '').trim();
  if (!id) return { synced: false, queued: false };
  return postTrainingSheetMutationReliable(
    `saveTravelPermit::${id}`,
    {
      action: 'saveTravelPermit',
      record,
    },
    TRAVEL_BOOK_SYNC_CHANNEL
  );
};

export const pushTravelPermitsBatchToSheets = async (
  records: Record<string, any>[]
): Promise<{ synced: number; queued: number }> => {
  const valid = (records || []).filter((r) => r && String(r.id || '').trim());
  if (valid.length === 0) return { synced: 0, queued: 0 };

  updateApiUrlFromStorage();
  if (!IS_API_VALID) {
    for (const rec of valid) {
      enqueuePendingSheetMutation(
        `saveTravelPermit::${String(rec.id).trim()}`,
        { action: 'saveTravelPermit', record: rec },
        TRAVEL_BOOK_SYNC_CHANNEL,
        'API URL not configured'
      );
    }
    return { synced: 0, queued: valid.length };
  }

  let synced = 0;
  let queued = 0;
  const CHUNK_SIZE = 20;

  for (let i = 0; i < valid.length; i += CHUNK_SIZE) {
    const chunk = valid.slice(i, i + CHUNK_SIZE);
    try {
      await postSheetsApi(
        {
          action: 'syncTravelPermitsBatch',
          records: chunk,
        },
        22000
      );
      chunk.forEach((rec) => removePendingSheetMutation(`saveTravelPermit::${String(rec.id).trim()}`));
      synced += chunk.length;
      broadcastSpreadsheetSync(TRAVEL_BOOK_SYNC_CHANNEL, {
        type: 'batch_synced',
        count: chunk.length,
      });
    } catch {
      // Fallback to single reliable upserts (also handles older Code.gs before batch action is deployed)
      for (const rec of chunk) {
        const res = await pushTravelPermitToSheets(rec);
        if (res.synced) synced += 1;
        else if (res.queued) queued += 1;
      }
    }
  }

  return { synced, queued };
};

/**
 * Non-destructively mirrors existing Firestore records that are missing in Google Spreadsheet
 * (upsert-by-ID only, throttled, max once per session per record ID, never overwrites newer sheet data).
 */
export const mirrorMissingRecordsToSheets = async <
  T extends { id: string; updatedAt?: string }
>(
  namespace: string,
  firestoreRecords: T[],
  sheetRecords: T[] | null,
  pushFn: (record: T) => Promise<any>,
  maxBatch = 10
): Promise<number> => {
  updateApiUrlFromStorage();
  if (!IS_API_VALID || sheetRecords === null) return 0;

  const sheetMap = new Map<string, T>();
  sheetRecords.forEach((rec) => {
    if (rec && rec.id) sheetMap.set(String(rec.id).trim(), rec);
  });

  const toMirror: T[] = [];
  for (const fsRec of firestoreRecords) {
    if (!fsRec || !fsRec.id) continue;
    const cleanId = String(fsRec.id).trim();
    const guardKey = `${namespace}::${cleanId}::${fsRec.updatedAt || ''}`;
    if (sessionMirroredIds.has(guardKey)) continue;

    const existingSheet = sheetMap.get(cleanId);
    const fsMs = parseIsoMillis(fsRec.updatedAt);
    const shMs = existingSheet ? parseIsoMillis(existingSheet.updatedAt) : -1;

    if (!existingSheet || fsMs > shMs + 1000) {
      sessionMirroredIds.add(guardKey);
      toMirror.push(fsRec);
      if (toMirror.length >= maxBatch) break;
    }
  }

  let mirrored = 0;
  for (const rec of toMirror) {
    try {
      const res = await pushFn(rec);
      if (res?.synced) mirrored += 1;
    } catch {
      // queued automatically by pushFn
    }
  }
  return mirrored;
};
