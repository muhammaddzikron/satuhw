/**
 * Pure Google Spreadsheet Realtime Sync Hub (100% Spreadsheet-backed, zero Firestore dependency).
 * Provides:
 * - Compact Pre/Post Test access payload extraction for Google Sheets cell limits (50,000 chars)
 * - Shared, ref-counted, visibility-aware Spreadsheet realtime sync channels across components,
 *   browser tabs (BroadcastChannel + storage events), and devices (smart visibility-aware polling + focus sync).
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

export function broadcastSpreadsheetSync(channelName: string, payload: Record<string, any> = {}): void {
  if (typeof window === 'undefined') return;
  try {
    if ('BroadcastChannel' in window) {
      const bc = new BroadcastChannel(channelName);
      bc.postMessage({ ...payload, ts: Date.now() });
      bc.close();
    }
  } catch {
    // Ignore BroadcastChannel errors in restricted browsers
  }
}

export interface SpreadsheetRealtimeChannelOptions<T> {
  channelName: string;
  intervalMs: number;
  minFocusGapMs?: number;
  windowEventNames?: string[];
  storageKeys?: string[];
  readLocal: () => T | null;
  fetchRemote: () => Promise<T | null>;
}

export interface SpreadsheetRealtimeChannel<T> {
  subscribe: (callback: (data: T) => void) => () => void;
  triggerImmediateRefresh: () => void;
}

export function createSpreadsheetRealtimeChannel<T>(
  options: SpreadsheetRealtimeChannelOptions<T>
): SpreadsheetRealtimeChannel<T> {
  const {
    channelName,
    intervalMs,
    minFocusGapMs = 6000,
    windowEventNames = [],
    storageKeys = [],
    readLocal,
    fetchRemote,
  } = options;

  const listeners = new Set<(data: T) => void>();
  let pollTimer: number | null = null;
  let bc: BroadcastChannel | null = null;
  let lastRemoteSyncAt = 0;
  let inFlightRemote: Promise<void> | null = null;
  let lastEmittedFingerprint = '';

  const computeFingerprint = (data: T): string => {
    try {
      return JSON.stringify(data);
    } catch {
      return String(Date.now());
    }
  };

  const notifyAll = (data: T | null, force = false) => {
    if (data === null || data === undefined) return;
    const fp = computeFingerprint(data);
    if (!force && fp === lastEmittedFingerprint) return;
    lastEmittedFingerprint = fp;
    listeners.forEach((cb) => {
      try {
        cb(data);
      } catch {
        // Isolate subscriber errors
      }
    });
  };

  const emitLocalNow = () => {
    try {
      const local = readLocal();
      if (local !== null && local !== undefined) {
        notifyAll(local, true);
      }
    } catch {
      // Ignore local parse errors
    }
  };

  const syncFromSpreadsheet = (force = false) => {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
    if (!force && typeof document !== 'undefined' && document.visibilityState !== 'visible') return;
    if (!force && Date.now() - lastRemoteSyncAt < minFocusGapMs) return;
    if (inFlightRemote) return;

    lastRemoteSyncAt = Date.now();
    inFlightRemote = fetchRemote()
      .then((fresh) => {
        if (fresh !== null && fresh !== undefined) {
          notifyAll(fresh, false);
        }
      })
      .catch(() => {})
      .finally(() => {
        inFlightRemote = null;
      });
  };

  const handleWindowEvent = (e: Event) => {
    const detail = (e as CustomEvent)?.detail;
    if (detail !== undefined && detail !== null) {
      notifyAll(detail as T, true);
      return;
    }
    emitLocalNow();
  };

  const handleStorageEvent = (e: StorageEvent) => {
    if (!e.key || storageKeys.includes(e.key)) {
      emitLocalNow();
    }
  };

  const handleVisibilityOrFocus = () => {
    if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return;
    syncFromSpreadsheet(false);
  };

  const handleOnline = () => {
    syncFromSpreadsheet(true);
  };

  const startSharedChannel = () => {
    if (typeof window === 'undefined') return;

    windowEventNames.forEach((evt) => window.addEventListener(evt, handleWindowEvent));
    if (storageKeys.length > 0) {
      window.addEventListener('storage', handleStorageEvent);
    }
    window.addEventListener('focus', handleVisibilityOrFocus);
    window.addEventListener('online', handleOnline);
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', handleVisibilityOrFocus);
    }

    try {
      if ('BroadcastChannel' in window) {
        bc = new BroadcastChannel(channelName);
        bc.onmessage = () => emitLocalNow();
      }
    } catch {
      bc = null;
    }

    pollTimer = window.setInterval(() => {
      syncFromSpreadsheet(false);
    }, intervalMs);
  };

  const stopSharedChannel = () => {
    if (typeof window === 'undefined') return;

    windowEventNames.forEach((evt) => window.removeEventListener(evt, handleWindowEvent));
    if (storageKeys.length > 0) {
      window.removeEventListener('storage', handleStorageEvent);
    }
    window.removeEventListener('focus', handleVisibilityOrFocus);
    window.removeEventListener('online', handleOnline);
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
    }

    if (bc) {
      try { bc.close(); } catch {}
      bc = null;
    }
    if (pollTimer !== null) {
      window.clearInterval(pollTimer);
      pollTimer = null;
    }
    lastEmittedFingerprint = '';
  };

  return {
    subscribe(callback: (data: T) => void): () => void {
      const wasEmpty = listeners.size === 0;
      listeners.add(callback);

      // Immediately hydrate subscriber from local cache
      try {
        const local = readLocal();
        if (local !== null && local !== undefined) {
          callback(local);
        }
      } catch {}

      if (wasEmpty) {
        startSharedChannel();
        syncFromSpreadsheet(true);
      } else if (Date.now() - lastRemoteSyncAt >= intervalMs) {
        syncFromSpreadsheet(false);
      }

      return () => {
        listeners.delete(callback);
        if (listeners.size === 0) {
          stopSharedChannel();
        }
      };
    },
    triggerImmediateRefresh() {
      syncFromSpreadsheet(true);
    },
  };
}
