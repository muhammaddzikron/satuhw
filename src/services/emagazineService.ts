import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  onSnapshot,
  setDoc
} from 'firebase/firestore';
import { db, isFirestoreQuotaPaused, markFirestoreQuotaExceeded } from '../lib/firebase';
import { useAuthStore } from '../store/useAuthStore';
import type { EMagazine, User } from '../types';
import { safeStorageSet } from '../utils/safeStorage';

const COLLECTION_NAME = 'e_magazines';
const LOCAL_CACHE_KEY = 'satuhw_emagazines_cache_v1';
const VIEWED_SESSION_KEY = 'satuhw_viewed_emagazines_v1';
const VIEW_DEDUP_WINDOW_MS = 6 * 60 * 60 * 1000;

let cachedSessionToken: string | null = null;
let cachedSessionUserKey: string | null = null;

function getUserSessionKey(user: User): string {
  return `${user.id || ''}::${user.email || ''}::${user.role || ''}::${user.activeRole || ''}`;
}

export function clearEmagazineSession(): void {
  cachedSessionToken = null;
  cachedSessionUserKey = null;
}

function stripUndefined<T extends Record<string, any>>(obj: T): Record<string, any> {
  const out: Record<string, any> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) out[k] = v;
  }
  return out;
}

export function normalizeEmagazineRecord(raw: any): EMagazine {
  const now = new Date().toISOString();
  return {
    id: String(raw?.id || '').trim(),
    title: String(raw?.title || '').trim(),
    google_drive_url: String(raw?.google_drive_url || '').trim(),
    google_drive_file_id: String(raw?.google_drive_file_id || '').trim(),
    resource_key: raw?.resource_key ? String(raw.resource_key).trim() : undefined,
    cover_url: String(raw?.cover_url || '').trim(),
    cover_aspect_ratio: Number(raw?.cover_aspect_ratio || 0) > 0 ? Number(raw.cover_aspect_ratio) : 0.707,
    total_pages: Math.max(1, Math.floor(Number(raw?.total_pages || 1) || 1)),
    is_published: Boolean(raw?.is_published),
    view_count: Math.max(0, Math.floor(Number(raw?.view_count || 0) || 0)),
    created_by: raw?.created_by ? String(raw.created_by) : undefined,
    created_by_name: raw?.created_by_name ? String(raw.created_by_name) : undefined,
    created_at: String(raw?.created_at || now),
    updated_at: String(raw?.updated_at || now),
    published_at: raw?.published_at ? String(raw.published_at) : undefined
  };
}

function sortMagazinesNewest(list: EMagazine[]): EMagazine[] {
  return [...list].sort((a, b) => {
    const tA = new Date(a.published_at || a.updated_at || a.created_at || 0).getTime() || 0;
    const tB = new Date(b.published_at || b.updated_at || b.created_at || 0).getTime() || 0;
    return tB - tA;
  });
}

function readLocalMagazines(): EMagazine[] {
  try {
    const raw = localStorage.getItem(LOCAL_CACHE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? sortMagazinesNewest(parsed.map(normalizeEmagazineRecord).filter((m) => Boolean(m.id && m.google_drive_file_id)))
      : [];
  } catch {
    return [];
  }
}

function writeLocalMagazines(items: EMagazine[]): void {
  try {
    safeStorageSet(LOCAL_CACHE_KEY, sortMagazinesNewest(items));
  } catch {
    // ignore storage quota errors
  }
}

function emitEmagazineUpdated(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event('emagazines_updated'));
  }
}

function mergeMagazines(a: EMagazine[], b: EMagazine[]): EMagazine[] {
  const map = new Map<string, EMagazine>();
  for (const item of a) {
    if (item?.id) map.set(item.id, normalizeEmagazineRecord(item));
  }
  for (const item of b) {
    if (!item?.id) continue;
    const normalized = normalizeEmagazineRecord(item);
    const prev = map.get(normalized.id);
    if (!prev) {
      map.set(normalized.id, normalized);
      continue;
    }
    const prevTime = new Date(prev.updated_at || prev.created_at || 0).getTime() || 0;
    const nextTime = new Date(normalized.updated_at || normalized.created_at || 0).getTime() || 0;
    if (nextTime >= prevTime) {
      map.set(normalized.id, {
        ...normalized,
        view_count: Math.max(prev.view_count, normalized.view_count)
      });
    }
  }
  return sortMagazinesNewest(Array.from(map.values()));
}

function readViewedTracker(): Record<string, number> {
  try {
    const raw = localStorage.getItem(VIEWED_SESSION_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export const emagazineService = {
  async ensureSessionToken(forceRefresh = false): Promise<string | null> {
    const authState = useAuthStore.getState();
    const { user, isAuthenticated, token: authToken } = authState;
    if (!isAuthenticated || !user) {
      clearEmagazineSession();
      return null;
    }

    const userKey = getUserSessionKey(user);
    if (!forceRefresh && cachedSessionToken && cachedSessionUserKey === userKey) {
      return cachedSessionToken;
    }

    try {
      const resp = await fetch('/api/emagazine/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          user: {
            id: user.id,
            uid: user.uid,
            email: user.email,
            namaLengkap: user.namaLengkap || user.nama,
            role: user.role,
            activeRole: user.activeRole,
            roles: user.roles,
            adminType: (user as any).adminType
          },
          authToken: authToken || null
        })
      });
      if (!resp.ok) return null;
      const data = await resp.json();
      if (data?.token) {
        cachedSessionToken = String(data.token);
        cachedSessionUserKey = userKey;
        return cachedSessionToken;
      }
      return null;
    } catch {
      return null;
    }
  },

  async syncToServer(items: EMagazine[]): Promise<void> {
    try {
      const token = await this.ensureSessionToken();
      if (!token) return;
      await fetch('/api/emagazine/sync', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({ magazines: items })
      });
    } catch {
      // non-blocking sync
    }
  },

  async listMagazines(options: { includeAll?: boolean } = {}): Promise<EMagazine[]> {
    const includeAll = Boolean(options.includeAll);
    const localItems = readLocalMagazines();
    let merged = localItems;

    if (!isFirestoreQuotaPaused()) {
      try {
        const snap = await getDocs(collection(db, COLLECTION_NAME));
        const remote = snap.docs
          .map((d) => normalizeEmagazineRecord({ ...d.data(), id: d.id }))
          .filter((m) => Boolean(m.id && m.google_drive_file_id));
        merged = mergeMagazines(remote, localItems);
        if (remote.length > 0) {
          writeLocalMagazines(merged);
        }
      } catch (err: any) {
        const msg = String(err?.message || '').toLowerCase();
        if (String(err?.code || '').toLowerCase() === 'resource-exhausted' || msg.includes('quota')) {
          markFirestoreQuotaExceeded();
        }
      }
    }

    if (merged.length === 0) {
      try {
        const token = includeAll ? await this.ensureSessionToken() : null;
        const headers: Record<string, string> = {};
        if (token) headers.Authorization = `Bearer ${token}`;
        const resp = await fetch(`/api/emagazine/list${includeAll ? '?all=1' : ''}`, { headers });
        if (resp.ok) {
          const data = await resp.json();
          if (Array.isArray(data?.magazines)) {
            merged = sortMagazinesNewest(data.magazines.map(normalizeEmagazineRecord));
            writeLocalMagazines(merged);
          }
        }
      } catch {
        // ignore fallback error
      }
    }

    return includeAll ? merged : merged.filter((m) => m.is_published);
  },

  subscribeMagazines(
    onData: (items: EMagazine[]) => void,
    options: { includeAll?: boolean } = {}
  ): () => void {
    const includeAll = Boolean(options.includeAll);
    const filterItems = (list: EMagazine[]) =>
      includeAll ? sortMagazinesNewest(list) : sortMagazinesNewest(list.filter((m) => m.is_published));

    onData(filterItems(readLocalMagazines()));

    let unsubFirestore: (() => void) | null = null;
    if (!isFirestoreQuotaPaused()) {
      unsubFirestore = onSnapshot(
        collection(db, COLLECTION_NAME),
        (snapshot) => {
          const remote = snapshot.docs
            .map((d) => normalizeEmagazineRecord({ ...d.data(), id: d.id }))
            .filter((m) => Boolean(m.id && m.google_drive_file_id));
          writeLocalMagazines(remote);
          onData(filterItems(remote));
        },
        (err: any) => {
          const msg = String(err?.message || '').toLowerCase();
          if (String(err?.code || '').toLowerCase() === 'resource-exhausted' || msg.includes('quota')) {
            markFirestoreQuotaExceeded();
          }
          onData(filterItems(readLocalMagazines()));
        }
      );
    }

    const onLocalSync = () => {
      onData(filterItems(readLocalMagazines()));
    };
    window.addEventListener('emagazines_updated', onLocalSync);

    return () => {
      if (unsubFirestore) unsubFirestore();
      window.removeEventListener('emagazines_updated', onLocalSync);
    };
  },

  async saveMagazine(
    payload: Omit<EMagazine, 'id' | 'created_at' | 'updated_at' | 'view_count'> & {
      id?: string;
      view_count?: number;
      created_at?: string;
    }
  ): Promise<EMagazine> {
    const now = new Date().toISOString();
    const existingList = readLocalMagazines();
    const existing = payload.id ? existingList.find((m) => m.id === payload.id) : undefined;
    const id = payload.id || `emag-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

    const record: EMagazine = normalizeEmagazineRecord({
      ...existing,
      ...payload,
      id,
      view_count: payload.view_count ?? existing?.view_count ?? 0,
      created_at: payload.created_at || existing?.created_at || now,
      updated_at: now,
      published_at: payload.is_published
        ? (payload.published_at || existing?.published_at || now)
        : (payload.published_at ?? existing?.published_at)
    });

    if (!isFirestoreQuotaPaused()) {
      await setDoc(doc(db, COLLECTION_NAME, id), stripUndefined(record));
    }

    const updatedLocal = mergeMagazines([record], existingList);
    writeLocalMagazines(updatedLocal);
    emitEmagazineUpdated();

    const token = await this.ensureSessionToken();
    if (token) {
      fetch('/api/emagazine/upsert', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({ magazine: record })
      }).catch(() => {});
    }

    return record;
  },

  async togglePublish(magazine: EMagazine): Promise<EMagazine> {
    const nextPublished = !magazine.is_published;
    const now = new Date().toISOString();
    return this.saveMagazine({
      ...magazine,
      is_published: nextPublished,
      published_at: nextPublished ? (magazine.published_at || now) : magazine.published_at
    });
  },

  async deleteMagazine(id: string): Promise<void> {
    if (!id) return;
    if (!isFirestoreQuotaPaused()) {
      await deleteDoc(doc(db, COLLECTION_NAME, id));
    }
    const remaining = readLocalMagazines().filter((m) => m.id !== id);
    writeLocalMagazines(remaining);
    emitEmagazineUpdated();

    const token = await this.ensureSessionToken();
    if (token) {
      fetch(`/api/emagazine/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: {
          Authorization: `Bearer ${token}`
        }
      }).catch(() => {});
    }
  },

  async incrementViewCount(magazine: EMagazine): Promise<void> {
    if (!magazine?.id || !magazine.is_published) return;
    const now = Date.now();
    const tracker = readViewedTracker();
    const lastViewed = Number(tracker[magazine.id] || 0);
    if (lastViewed > 0 && now - lastViewed < VIEW_DEDUP_WINDOW_MS) {
      return;
    }

    tracker[magazine.id] = now;
    try {
      safeStorageSet(VIEWED_SESSION_KEY, tracker);
    } catch {
      // ignore storage quota
    }

    const nextCount = Math.max(1, Number(magazine.view_count || 0) + 1);
    const updatedRecord: EMagazine = {
      ...magazine,
      view_count: nextCount,
      updated_at: magazine.updated_at || new Date().toISOString()
    };

    const existingList = readLocalMagazines();
    writeLocalMagazines(
      existingList.map((m) => (m.id === magazine.id ? { ...m, view_count: nextCount } : m))
    );
    emitEmagazineUpdated();

    if (!isFirestoreQuotaPaused()) {
      try {
        await setDoc(doc(db, COLLECTION_NAME, magazine.id), stripUndefined(updatedRecord), { merge: true });
      } catch {
        // non-blocking view increment
      }
    }

    fetch(`/api/emagazine/view/${encodeURIComponent(magazine.id)}`, { method: 'POST' }).catch(() => {});
  }
};
