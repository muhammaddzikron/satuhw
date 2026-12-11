import { ProfilPengurus, ProfilPengurusStatus, User } from '../types';
import { fetchSheetsApi, postSheetsApi } from '../utils/sheetsClient';
import { safeStorageSet } from '../utils/safeStorage';
import { isAdminPortalUser } from '../utils/authRoles';
import {
  DEFAULT_JENJANG_PELATIHAN_OPTIONS,
  mergeJenjangOptions,
  normalizeWhatsappNumber,
  parseJenjangList,
  sanitizeSocialUrl,
  sortProfilPengurus,
  validateWhatsappNumber,
} from '../utils/profilPengurusUtils';

const STORAGE_PROFILES_KEY = 'hw_profil_pengurus_v1';
const STORAGE_JENJANG_KEY = 'hw_profil_pengurus_jenjang_v1';
const BROADCAST_CHANNEL = 'satuhw_profil_pengurus_sync';

function emitRealtimeUpdate() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event('profil_pengurus_updated'));
    try {
      if (typeof BroadcastChannel !== 'undefined') {
        const bc = new BroadcastChannel(BROADCAST_CHANNEL);
        bc.postMessage({ type: 'updated', ts: Date.now() });
        bc.close();
      }
    } catch {
      // ignore broadcast errors in restricted contexts
    }
  }
}

function normalizeProfileRow(raw: any, fallbackOrder = 1): ProfilPengurus | null {
  if (!raw || typeof raw !== 'object') return null;
  const id = String(raw.id || '').trim();
  const nama = String(raw.nama || raw.namaLengkap || '').trim();
  const jabatan = String(raw.jabatan || '').trim();
  if (!id || !nama) return null;

  const rawStatus = String(raw.status || 'aktif').trim().toLowerCase();
  const status: ProfilPengurusStatus = rawStatus === 'nonaktif' ? 'nonaktif' : 'aktif';
  const urutanNum = Number(raw.urutan);
  const urutan = Number.isFinite(urutanNum) && urutanNum >= 0 ? Math.floor(urutanNum) : fallbackOrder;
  const now = new Date().toISOString();

  return {
    id,
    nama,
    foto: String(raw.foto || raw.photo || '').trim(),
    jabatan,
    whatsapp: normalizeWhatsappNumber(raw.whatsapp || raw.noWa || ''),
    instagram: String(raw.instagram || '').trim(),
    facebook: String(raw.facebook || '').trim(),
    tiktok: String(raw.tiktok || '').trim(),
    youtube: String(raw.youtube || '').trim(),
    website: String(raw.website || '').trim(),
    sosial_media_lain: String(raw.sosial_media_lain || raw.sosialMediaLain || '').trim(),
    jenjang_pelatihan: parseJenjangList(raw.jenjang_pelatihan ?? raw.jenjangPelatihan),
    status,
    urutan,
    created_at: String(raw.created_at || raw.createdAt || now),
    updated_at: String(raw.updated_at || raw.updatedAt || now),
  };
}

function readLocalProfiles(): ProfilPengurus[] {
  try {
    const raw = localStorage.getItem(STORAGE_PROFILES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const normalized = parsed
      .map((item, idx) => normalizeProfileRow(item, idx + 1))
      .filter((x): x is ProfilPengurus => Boolean(x));
    return sortProfilPengurus(normalized);
  } catch {
    return [];
  }
}

function writeLocalProfiles(list: ProfilPengurus[]) {
  const sorted = sortProfilPengurus(list);
  safeStorageSet(STORAGE_PROFILES_KEY, JSON.stringify(sorted));
}

function readLocalJenjangOptions(): string[] {
  try {
    const raw = localStorage.getItem(STORAGE_JENJANG_KEY);
    if (!raw) return [...DEFAULT_JENJANG_PELATIHAN_OPTIONS];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [...DEFAULT_JENJANG_PELATIHAN_OPTIONS];
    return mergeJenjangOptions(parsed);
  } catch {
    return [...DEFAULT_JENJANG_PELATIHAN_OPTIONS];
  }
}

function writeLocalJenjangOptions(options: string[]) {
  const merged = mergeJenjangOptions(options);
  safeStorageSet(STORAGE_JENJANG_KEY, JSON.stringify(merged));
}

function buildActorPayload(actor?: User | null) {
  return {
    actorId: actor?.id || '',
    actorEmail: actor?.email || '',
    actorName: actor?.namaLengkap || actor?.email || 'Admin',
    actorRole: actor?.activeRole || actor?.role || '',
  };
}

function validateAndCleanProfileInput(
  input: Partial<ProfilPengurus>
): { ok: true; data: Omit<ProfilPengurus, 'id' | 'created_at' | 'updated_at'> } | { ok: false; error: string } {
  const nama = String(input.nama || '').trim();
  const jabatan = String(input.jabatan || '').trim();
  if (!nama) return { ok: false, error: 'Nama lengkap wajib diisi.' };
  if (!jabatan) return { ok: false, error: 'Jabatan organisasi wajib diisi.' };

  const waCheck = validateWhatsappNumber(input.whatsapp);
  if (!waCheck.valid) {
    return { ok: false, error: waCheck.error || 'Format nomor WhatsApp tidak valid.' };
  }

  const igCheck = sanitizeSocialUrl(input.instagram, 'instagram');
  if (!igCheck.valid) return { ok: false, error: `Instagram: ${igCheck.error}` };

  const fbCheck = sanitizeSocialUrl(input.facebook, 'facebook');
  if (!fbCheck.valid) return { ok: false, error: `Facebook: ${fbCheck.error}` };

  const ttCheck = sanitizeSocialUrl(input.tiktok, 'tiktok');
  if (!ttCheck.valid) return { ok: false, error: `TikTok: ${ttCheck.error}` };

  const ytCheck = sanitizeSocialUrl(input.youtube, 'youtube');
  if (!ytCheck.valid) return { ok: false, error: `YouTube: ${ytCheck.error}` };

  const webCheck = sanitizeSocialUrl(input.website, 'website');
  if (!webCheck.valid) return { ok: false, error: `Website: ${webCheck.error}` };

  const otherCheck = sanitizeSocialUrl(input.sosial_media_lain, 'sosial_media_lain');
  if (!otherCheck.valid) return { ok: false, error: `Media Sosial Lainnya: ${otherCheck.error}` };

  const urutanNum = Number(input.urutan);
  const urutan = Number.isFinite(urutanNum) && urutanNum >= 1 ? Math.floor(urutanNum) : 1;
  const status: ProfilPengurusStatus = input.status === 'nonaktif' ? 'nonaktif' : 'aktif';

  return {
    ok: true,
    data: {
      nama,
      foto: String(input.foto || '').trim(),
      jabatan,
      whatsapp: waCheck.normalized,
      instagram: igCheck.url,
      facebook: fbCheck.url,
      tiktok: ttCheck.url,
      youtube: ytCheck.url,
      website: webCheck.url,
      sosial_media_lain: otherCheck.url,
      jenjang_pelatihan: parseJenjangList(input.jenjang_pelatihan),
      status,
      urutan,
    },
  };
}

export const profilPengurusService = {
  getLocalSnapshot(): ProfilPengurus[] {
    return readLocalProfiles();
  },

  getLocalJenjangOptions(): string[] {
    return mergeJenjangOptions(readLocalJenjangOptions(), readLocalProfiles());
  },

  subscribe(callback: () => void): () => void {
    const handler = () => callback();
    window.addEventListener('profil_pengurus_updated', handler);
    let bc: BroadcastChannel | null = null;
    if (typeof BroadcastChannel !== 'undefined') {
      try {
        bc = new BroadcastChannel(BROADCAST_CHANNEL);
        bc.onmessage = () => callback();
      } catch {
        // ignore
      }
    }
    return () => {
      window.removeEventListener('profil_pengurus_updated', handler);
      if (bc) {
        try {
          bc.close();
        } catch {
          // ignore
        }
      }
    };
  },

  /**
   * Public read: returns ONLY active profiles sorted by urutan ascending.
   */
  async getPublicProfiles(forceRefresh = false): Promise<ProfilPengurus[]> {
    const localActive = readLocalProfiles().filter((p) => p.status === 'aktif');
    if (!forceRefresh && localActive.length > 0) {
      // Trigger non-blocking background refresh
      this.fetchFromRemote(false, null).catch(() => {});
      return sortProfilPengurus(localActive);
    }

    const remote = await this.fetchFromRemote(false, null);
    if (remote) {
      return sortProfilPengurus(remote.filter((p) => p.status === 'aktif'));
    }
    return sortProfilPengurus(localActive);
  },

  /**
   * Admin read: returns all profiles (aktif & nonaktif) plus extensible jenjang options.
   */
  async getAllProfiles(actor?: User | null, forceRefresh = true): Promise<{
    profiles: ProfilPengurus[];
    jenjangOptions: string[];
  }> {
    if (!isAdminPortalUser(actor)) {
      const pub = await this.getPublicProfiles(forceRefresh);
      return {
        profiles: pub,
        jenjangOptions: mergeJenjangOptions(readLocalJenjangOptions(), pub),
      };
    }

    if (forceRefresh) {
      const remote = await this.fetchFromRemote(true, actor);
      if (remote) {
        return {
          profiles: sortProfilPengurus(remote),
          jenjangOptions: mergeJenjangOptions(readLocalJenjangOptions(), remote),
        };
      }
    }

    const local = readLocalProfiles();
    return {
      profiles: sortProfilPengurus(local),
      jenjangOptions: mergeJenjangOptions(readLocalJenjangOptions(), local),
    };
  },

  async fetchFromRemote(includeAll: boolean, actor?: User | null): Promise<ProfilPengurus[] | null> {
    try {
      const params: Record<string, any> = {
        includeAll: includeAll ? 'true' : 'false',
      };
      if (includeAll && actor) {
        Object.assign(params, buildActorPayload(actor));
      }
      const res = await fetchSheetsApi('getProfilPengurus', params, 12000);
      if (!res) return null;

      const rawList = Array.isArray(res)
        ? res
        : Array.isArray(res.profiles)
        ? res.profiles
        : Array.isArray(res.data)
        ? res.data
        : null;

      if (!rawList) return null;

      const normalized = sortProfilPengurus(
        rawList
          .map((item: any, idx: number) => normalizeProfileRow(item, idx + 1))
          .filter((x: ProfilPengurus | null): x is ProfilPengurus => Boolean(x))
      );

      if (Array.isArray(res.jenjangOptions) && res.jenjangOptions.length > 0) {
        writeLocalJenjangOptions(res.jenjangOptions);
      }

      if (includeAll) {
        writeLocalProfiles(normalized);
      } else {
        // Merge active remote profiles without wiping local inactive drafts when offline
        const existingLocal = readLocalProfiles();
        const inactiveLocal = existingLocal.filter((p) => p.status === 'nonaktif');
        const activeIds = new Set(normalized.map((p) => p.id));
        const merged = [
          ...normalized,
          ...inactiveLocal.filter((p) => !activeIds.has(p.id)),
        ];
        writeLocalProfiles(merged);
      }

      return normalized;
    } catch {
      return null;
    }
  },

  async saveProfile(
    input: Partial<ProfilPengurus>,
    actor?: User | null
  ): Promise<{ ok: boolean; profile?: ProfilPengurus; synced?: boolean; error?: string }> {
    if (!isAdminPortalUser(actor)) {
      return { ok: false, error: 'Akses ditolak. Hanya Admin yang dapat mengelola Direktori Profil.' };
    }

    const validated = validateAndCleanProfileInput(input);
    if (!validated.ok) {
      return { ok: false, error: (validated as { ok: false; error: string }).error };
    }
    const cleanData = (validated as { ok: true; data: Omit<ProfilPengurus, 'id' | 'created_at' | 'updated_at'> }).data;

    const existing = readLocalProfiles();
    const isUpdate = Boolean(input.id && existing.some((p) => p.id === input.id));
    const prev = isUpdate ? existing.find((p) => p.id === input.id) : undefined;
    const now = new Date().toISOString();

    const nextUrutan =
      input.urutan !== undefined && Number.isFinite(Number(input.urutan)) && Number(input.urutan) >= 1
        ? Math.floor(Number(input.urutan))
        : prev?.urutan ?? (existing.length > 0 ? Math.max(...existing.map((p) => Number(p.urutan) || 0)) + 1 : 1);

    const record: ProfilPengurus = {
      id: isUpdate && input.id ? input.id : `PP-${Date.now()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`,
      ...cleanData,
      urutan: nextUrutan,
      created_at: prev?.created_at || now,
      updated_at: now,
    };

    const updatedList = isUpdate
      ? existing.map((p) => (p.id === record.id ? record : p))
      : [...existing, record];

    writeLocalProfiles(updatedList);
    emitRealtimeUpdate();

    try {
      const res = await postSheetsApi(
        {
          action: 'saveProfilPengurus',
          profile: record,
          ...buildActorPayload(actor),
        },
        20000
      );

      if (res && res.profile) {
        const syncedRecord = normalizeProfileRow(res.profile, record.urutan) || record;
        const freshList = readLocalProfiles().map((p) => (p.id === syncedRecord.id ? syncedRecord : p));
        writeLocalProfiles(freshList);
        emitRealtimeUpdate();
        return { ok: true, profile: syncedRecord, synced: true };
      }

      return { ok: true, profile: record, synced: res?.status !== 'local' };
    } catch (err: any) {
      const msg = String(err?.message || '');
      if (msg.toLowerCase().includes('akses ditolak') || msg.toLowerCase().includes('unauthorized')) {
        // Revert optimistic local save if server explicitly rejected permissions
        writeLocalProfiles(existing);
        emitRealtimeUpdate();
        return { ok: false, error: msg };
      }
      // Keep local cache saved when Apps Script hasn't been redeployed yet or transient offline
      return { ok: true, profile: record, synced: false };
    }
  },

  async deleteProfile(
    id: string,
    actor?: User | null
  ): Promise<{ ok: boolean; synced?: boolean; error?: string }> {
    if (!isAdminPortalUser(actor)) {
      return { ok: false, error: 'Akses ditolak. Hanya Admin yang dapat menghapus profil.' };
    }

    const existing = readLocalProfiles();
    const filtered = existing.filter((p) => p.id !== id);
    writeLocalProfiles(filtered);
    emitRealtimeUpdate();

    try {
      const res = await postSheetsApi(
        {
          action: 'deleteProfilPengurus',
          id,
          ...buildActorPayload(actor),
        },
        15000
      );
      return { ok: true, synced: res?.status !== 'local' };
    } catch (err: any) {
      const msg = String(err?.message || '');
      if (msg.toLowerCase().includes('akses ditolak') || msg.toLowerCase().includes('unauthorized')) {
        writeLocalProfiles(existing);
        emitRealtimeUpdate();
        return { ok: false, error: msg };
      }
      return { ok: true, synced: false };
    }
  },

  async toggleStatus(
    profile: ProfilPengurus,
    nextStatus: ProfilPengurusStatus,
    actor?: User | null
  ): Promise<{ ok: boolean; profile?: ProfilPengurus; error?: string }> {
    return this.saveProfile({ ...profile, status: nextStatus }, actor);
  },

  async reorderProfiles(
    orderedProfiles: ProfilPengurus[],
    actor?: User | null
  ): Promise<{ ok: boolean; profiles: ProfilPengurus[]; synced?: boolean; error?: string }> {
    if (!isAdminPortalUser(actor)) {
      return {
        ok: false,
        profiles: readLocalProfiles(),
        error: 'Akses ditolak. Hanya Admin yang dapat mengatur urutan profil.',
      };
    }

    const now = new Date().toISOString();
    const reindexed = orderedProfiles.map((p, idx) => ({
      ...p,
      urutan: idx + 1,
      updated_at: now,
    }));

    const previous = readLocalProfiles();
    writeLocalProfiles(reindexed);
    emitRealtimeUpdate();

    try {
      const res = await postSheetsApi(
        {
          action: 'reorderProfilPengurus',
          orders: reindexed.map((p) => ({ id: p.id, urutan: p.urutan })),
          ...buildActorPayload(actor),
        },
        18000
      );
      return { ok: true, profiles: reindexed, synced: res?.status !== 'local' };
    } catch (err: any) {
      const msg = String(err?.message || '');
      if (msg.toLowerCase().includes('akses ditolak') || msg.toLowerCase().includes('unauthorized')) {
        writeLocalProfiles(previous);
        emitRealtimeUpdate();
        return { ok: false, profiles: previous, error: msg };
      }
      return { ok: true, profiles: reindexed, synced: false };
    }
  },

  async saveCustomJenjangOptions(
    options: string[],
    actor?: User | null
  ): Promise<{ ok: boolean; options: string[]; error?: string }> {
    if (!isAdminPortalUser(actor)) {
      return {
        ok: false,
        options: this.getLocalJenjangOptions(),
        error: 'Akses ditolak. Hanya Admin yang dapat mengelola daftar jenjang pelatihan.',
      };
    }

    const merged = mergeJenjangOptions(options);
    writeLocalJenjangOptions(merged);
    emitRealtimeUpdate();

    try {
      await postSheetsApi(
        {
          action: 'saveProfilJenjangOptions',
          options: merged,
          ...buildActorPayload(actor),
        },
        15000
      );
    } catch {
      // Local storage keeps the options intact even if remote script isn't redeployed yet
    }

    return { ok: true, options: merged };
  },
};
