import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  increment,
  limit,
  onSnapshot,
  query,
  setDoc,
  updateDoc
} from 'firebase/firestore';
import {
  db,
  isFirestoreQuotaError,
  isFirestoreQuotaPaused,
  markFirestoreQuotaExceeded
} from '../lib/firebase';
import { useAuthStore } from '../store/useAuthStore';
import type { EMagazine, User } from '../types';
import { safeStorageSet } from '../utils/safeStorage';

const MAX_QUERY_LIMIT = 100;

const COLLECTION_NAME = 'e_magazines';
const LOCAL_CACHE_KEY = 'satuhw_emagazines_cache_v1';
const DELETED_SEEDS_KEY = 'satuhw_emagazines_deleted_seeds_v1';
const VIEWED_SESSION_KEY = 'satuhw_viewed_emagazines_v1';
const VIEW_DEDUP_WINDOW_MS = 6 * 60 * 60 * 1000;

const DEAD_LOCAL_ASSET_IDS = new Set(['local-aistudio-buku-novel-hw-967b4677']);
const DEAD_LOCAL_ASSET_URLS = new Set(['/assets/aistudio/Buku_Novel_HW_967b4677.pdf']);

function isDeadLocalAssetRecord(item: EMagazine): boolean {
  return (
    DEAD_LOCAL_ASSET_IDS.has(item.google_drive_file_id) ||
    DEAD_LOCAL_ASSET_URLS.has(item.google_drive_url)
  );
}

export const DEFAULT_SAMPLE_EMAGAZINES: EMagazine[] = [];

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

let memoryMagazinesCache: EMagazine[] | null = null;

function extractDriveIdFromUrlLoose(rawUrl: string): { fileId?: string; resourceKey?: string } {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed || trimmed.startsWith('/assets/')) return {};
  try {
    const parsed = new URL(trimmed.startsWith('http://') || trimmed.startsWith('https://') ? trimmed : `https://${trimmed}`);
    const host = parsed.hostname.toLowerCase();
    if (host !== 'drive.google.com' && host !== 'docs.google.com' && host !== 'drive.usercontent.google.com') {
      return {};
    }
    const rk = (parsed.searchParams.get('resourcekey') || '').trim() || undefined;
    const qId = (parsed.searchParams.get('id') || parsed.searchParams.get('srcid') || '').trim();
    if (/^[a-zA-Z0-9_-]{10,120}$/.test(qId)) {
      return { fileId: qId, resourceKey: rk };
    }
    const pathMatch =
      parsed.pathname.match(/\/file\/d\/([a-zA-Z0-9_-]{10,120})/i) ||
      parsed.pathname.match(/\/d\/([a-zA-Z0-9_-]{10,120})/i);
    if (pathMatch?.[1]) {
      return { fileId: pathMatch[1], resourceKey: rk };
    }
  } catch {
    // ignore invalid url
  }
  return {};
}

export function normalizeEmagazineRecord(raw: any): EMagazine {
  const now = new Date().toISOString();
  const rawUrl = String(raw?.google_drive_url || '').trim();
  const rawFileId = String(raw?.google_drive_file_id || '').trim();
  const extracted = extractDriveIdFromUrlLoose(rawUrl);
  const resolvedFileId = extracted.fileId || rawFileId;
  const resolvedResourceKey = raw?.resource_key
    ? String(raw.resource_key).trim()
    : extracted.resourceKey;

  const rawCover = String(raw?.cover_url || '').trim();
  const cleanCover = rawCover.includes('[truncated-local-cache]') ? '' : rawCover;

  return {
    id: String(raw?.id || '').trim(),
    title: String(raw?.title || '').trim(),
    google_drive_url: rawUrl,
    google_drive_file_id: resolvedFileId,
    resource_key: resolvedResourceKey || undefined,
    cover_url: cleanCover,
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
  if (memoryMagazinesCache) {
    return memoryMagazinesCache.filter((m) => Boolean(m.id && m.google_drive_file_id) && !isDeadLocalAssetRecord(m));
  }
  try {
    const raw = localStorage.getItem(LOCAL_CACHE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? sortMagazinesNewest(
          parsed
            .map(normalizeEmagazineRecord)
            .filter((m) => Boolean(m.id && m.google_drive_file_id) && !isDeadLocalAssetRecord(m))
        )
      : [];
  } catch {
    return [];
  }
}

function writeLocalMagazines(items: EMagazine[]): void {
  const sorted = sortMagazinesNewest(items);
  memoryMagazinesCache = sorted;
  try {
    safeStorageSet(LOCAL_CACHE_KEY, sorted);
  } catch {
    // ignore storage quota errors
  }
}

function readDeletedSeedIds(): Set<string> {
  try {
    const raw = localStorage.getItem(DELETED_SEEDS_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return new Set();
    return new Set(parsed.map((id) => String(id || '').trim()).filter(Boolean));
  } catch {
    return new Set();
  }
}

function writeDeletedSeedIds(ids: Set<string>): void {
  try {
    safeStorageSet(DELETED_SEEDS_KEY, Array.from(ids));
  } catch {
    // ignore storage quota errors
  }
}

function markSeedDeleted(id: string): void {
  const deleted = readDeletedSeedIds();
  deleted.add(id);
  writeDeletedSeedIds(deleted);
}

function unmarkSeedDeleted(id: string): void {
  const deleted = readDeletedSeedIds();
  if (deleted.delete(id)) {
    writeDeletedSeedIds(deleted);
  }
}

function withActiveSampleSeeds(items: EMagazine[]): EMagazine[] {
  const deletedIds = readDeletedSeedIds();
  const filtered = items.filter((item) => !deletedIds.has(item.id) && !isDeadLocalAssetRecord(item));
  const existingIds = new Set(filtered.map((item) => item.id));
  const missingSeeds = DEFAULT_SAMPLE_EMAGAZINES.filter(
    (seed) => !deletedIds.has(seed.id) && !existingIds.has(seed.id)
  );
  return sortMagazinesNewest([...filtered, ...missingSeeds]);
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
        cover_url: normalized.cover_url || prev.cover_url,
        view_count: Math.max(prev.view_count, normalized.view_count)
      });
    } else if (!prev.cover_url && normalized.cover_url) {
      map.set(normalized.id, {
        ...prev,
        cover_url: normalized.cover_url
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

  getCachedMagazines(options: { includeAll?: boolean } = {}): EMagazine[] {
    const includeAll = Boolean(options.includeAll);
    const seeded = withActiveSampleSeeds(readLocalMagazines());
    return includeAll ? seeded : seeded.filter((m) => m.is_published);
  },

  async listMagazines(options: { includeAll?: boolean } = {}): Promise<EMagazine[]> {
    const includeAll = Boolean(options.includeAll);
    const localItems = readLocalMagazines();
    let merged = localItems;
    let firestoreOk = false;

    if (!isFirestoreQuotaPaused()) {
      try {
        const snap = await getDocs(query(collection(db, COLLECTION_NAME), limit(MAX_QUERY_LIMIT)));
        firestoreOk = true;
        const remote = snap.docs
          .map((d) => normalizeEmagazineRecord({ ...d.data(), id: d.id }))
          .filter((m) => Boolean(m.id && m.google_drive_file_id));
        merged = remote.length > 0 ? remote : localItems;
        if (remote.length > 0) {
          writeLocalMagazines(withActiveSampleSeeds(remote));
        }
      } catch (err: any) {
        if (isFirestoreQuotaError(err)) {
          markFirestoreQuotaExceeded();
        }
      }
    }

    if (!firestoreOk || merged.length === 0) {
      try {
        const token = includeAll ? await this.ensureSessionToken() : null;
        const headers: Record<string, string> = {};
        if (token) headers.Authorization = `Bearer ${token}`;
        const resp = await fetch(`/api/emagazine/list${includeAll ? '?all=1' : ''}`, { headers });
        if (resp.ok) {
          const data = await resp.json();
          if (Array.isArray(data?.magazines) && data.magazines.length > 0) {
            const serverItems = data.magazines.map(normalizeEmagazineRecord);
            merged = mergeMagazines(serverItems, merged);
            writeLocalMagazines(withActiveSampleSeeds(merged));
          }
        }
      } catch {
        // ignore fallback error
      }
    }

    merged = withActiveSampleSeeds(merged);
    if (localItems.length === 0 && merged.length > 0) {
      writeLocalMagazines(merged);
    }

    return includeAll ? merged : merged.filter((m) => m.is_published);
  },

  subscribeMagazines(
    onData: (items: EMagazine[]) => void,
    options: { includeAll?: boolean } = {}
  ): () => void {
    const includeAll = Boolean(options.includeAll);
    const filterItems = (list: EMagazine[]) => {
      const seeded = withActiveSampleSeeds(list);
      return includeAll ? seeded : seeded.filter((m) => m.is_published);
    };

    onData(filterItems(readLocalMagazines()));

    let unsubFirestore: (() => void) | null = null;
    if (!isFirestoreQuotaPaused()) {
      unsubFirestore = onSnapshot(
        query(collection(db, COLLECTION_NAME), limit(MAX_QUERY_LIMIT)),
        (snapshot) => {
          const remote = snapshot.docs
            .map((d) => normalizeEmagazineRecord({ ...d.data(), id: d.id }))
            .filter((m) => Boolean(m.id && m.google_drive_file_id));
          const withSeeds = withActiveSampleSeeds(remote);
          writeLocalMagazines(withSeeds);
          onData(filterItems(withSeeds));
        },
        (err: any) => {
          if (isFirestoreQuotaError(err)) {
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
    if (payload.id) {
      unmarkSeedDeleted(payload.id);
    }
    const existingList = readLocalMagazines();
    const existing = payload.id
      ? withActiveSampleSeeds(existingList).find((m) => m.id === payload.id)
      : undefined;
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
      try {
        await setDoc(doc(db, COLLECTION_NAME, id), stripUndefined(record));
      } catch (err: any) {
        if (isFirestoreQuotaError(err)) {
          markFirestoreQuotaExceeded();
        } else {
          throw err;
        }
      }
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
    if (DEFAULT_SAMPLE_EMAGAZINES.some((seed) => seed.id === id)) {
      markSeedDeleted(id);
    }
    if (!isFirestoreQuotaPaused()) {
      try {
        await deleteDoc(doc(db, COLLECTION_NAME, id));
      } catch (err: any) {
        if (isFirestoreQuotaError(err)) {
          markFirestoreQuotaExceeded();
        }
        // ignore if seed does not exist in Firestore yet
      }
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
    writeLocalMagazines(mergeMagazines(existingList, [updatedRecord]));
    emitEmagazineUpdated();

    if (!isFirestoreQuotaPaused()) {
      try {
        await updateDoc(doc(db, COLLECTION_NAME, magazine.id), {
          view_count: increment(1)
        });
      } catch (err: any) {
        if (isFirestoreQuotaError(err)) {
          markFirestoreQuotaExceeded();
        }
        // non-blocking view increment (e.g. local sample seed not persisted in Firestore)
      }
    }

    fetch(`/api/emagazine/view/${encodeURIComponent(magazine.id)}`, { method: 'POST' }).catch(() => {});
  }
};
