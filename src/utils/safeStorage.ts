/**
 * Safe LocalStorage Utility with automatic quota protection and base64 pruning
 */

// Strip heavy base64 strings WITHOUT dropping any array items
export function stripHeavyBase64Only(data: any): any {
  if (!data) return data;

  if (Array.isArray(data)) {
    return data.map(item => stripHeavyBase64Only(item));
  }

  if (typeof data === 'object') {
    const copy: Record<string, any> = {};
    for (const [k, v] of Object.entries(data)) {
      if (typeof v === 'string') {
        if (
          v.startsWith('data:image/') ||
          (v.length > 2048 && (k.toLowerCase().includes('photo') || k.toLowerCase().includes('foto') || k.toLowerCase().includes('bukti') || k.toLowerCase().includes('lampiran') || k.toLowerCase().includes('ktp')))
        ) {
          copy[k] = '';
        } else {
          copy[k] = v;
        }
      } else if (typeof v === 'object' && v !== null) {
        copy[k] = stripHeavyBase64Only(v);
      } else {
        copy[k] = v;
      }
    }
    return copy;
  }

  return data;
}

// Helper to sanitize heavy base64 strings when saving to limited browser localStorage (last-resort fallback)
export function pruneHeavyDataForStorage(data: any): any {
  if (!data) return data;

  if (Array.isArray(data)) {
    return data.slice(0, 200).map(item => pruneHeavyDataForStorage(item));
  }

  if (typeof data === 'object') {
    const copy: Record<string, any> = {};
    for (const [k, v] of Object.entries(data)) {
      if (typeof v === 'string') {
        if (v.startsWith('data:image/') || (v.length > 4096 && (k.toLowerCase().includes('photo') || k.toLowerCase().includes('foto') || k.toLowerCase().includes('bukti') || k.toLowerCase().includes('lampiran') || k.toLowerCase().includes('ktp')))) {
          copy[k] = v.length > 200 ? v.substring(0, 80) + '...[truncated-local-cache]' : v;
        } else {
          copy[k] = v;
        }
      } else if (typeof v === 'object' && v !== null) {
        copy[k] = pruneHeavyDataForStorage(v);
      } else {
        copy[k] = v;
      }
    }
    return copy;
  }

  return data;
}

export function safeStorageSet(key: string, value: any): boolean {
  if (typeof window === 'undefined' || !window.localStorage) return false;

  let rawString: string;
  try {
    rawString = typeof value === 'string' ? value : JSON.stringify(value);
  } catch (stringifyErr) {
    console.warn(`[SafeStorage] JSON.stringify failed for key "${key}":`, stringifyErr);
    return false;
  }

  try {
    localStorage.setItem(key, rawString);
    return true;
  } catch (err: any) {
    console.warn(`[SafeStorage] localStorage.setItem for key "${key}" failed, stripping base64 to preserve full dataset...`);

    let parsedVal = value;
    if (typeof value === 'string') {
      try {
        parsedVal = JSON.parse(value);
      } catch {
        parsedVal = value;
      }
    }

    const nonCriticalKeys = [
      'contents',
      'hw_activities',
      'activity_applications',
      'hw_deleted_activities',
      'hw_deleted_activity_titles',
      'deleted_activity_app_ids',
      'hw_materi_cache_umum',
      'hw_materi_cache_admin'
    ];

    try {
      // 1. Strip base64 payloads WITHOUT truncating any array rows
      const base64Stripped = stripHeavyBase64Only(parsedVal);
      localStorage.setItem(key, JSON.stringify(base64Stripped));
      return true;
    } catch {
      // 2. Clear non-critical caches and retry saving ALL rows without base64
      try {
        for (const k of nonCriticalKeys) {
          if (k !== key) {
            localStorage.removeItem(k);
          }
        }
        const base64Stripped = stripHeavyBase64Only(parsedVal);
        localStorage.setItem(key, JSON.stringify(base64Stripped));
        return true;
      } catch {
        // 3. Last resort only: if even compact array exceeds quota, skip overwriting mock_members with a truncated 200-item slice
        if (key === 'mock_members') {
          console.warn(`[SafeStorage] Full mock_members exceeds localStorage quota; keeping full list in memory without truncating.`);
          return false;
        }
        try {
          const pruned = pruneHeavyDataForStorage(parsedVal);
          localStorage.setItem(key, JSON.stringify(pruned));
          return true;
        } catch {
          console.warn(`[SafeStorage] Could not persist key "${key}" even after cleaning. Storage quota full.`);
          return false;
        }
      }
    }
  }
}

export function safeStorageGet<T = any>(key: string, defaultValue: T): T {
  if (typeof window === 'undefined' || !window.localStorage) return defaultValue;
  try {
    const item = localStorage.getItem(key);
    if (!item) return defaultValue;
    return JSON.parse(item) as T;
  } catch (e) {
    return defaultValue;
  }
}

export function safeStorageRemove(key: string): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    localStorage.removeItem(key);
  } catch (e) {}
}
