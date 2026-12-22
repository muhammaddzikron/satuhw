import { safeStorageSet } from '../utils/safeStorage';
import { User, Materi, Content, UserRole } from '../types';
import { INITIAL_SPREADSHEET_DATA } from './initialSpreadsheetData';
import { getMasterMembersList, invalidateMasterMembersCache } from './masterMembersService';
import { resolveEffectiveMateriApproval } from './kwardaPtmaService';
import { toProperName, sanitizeMemberList, isPlaceholderMemberName, resolveMemberDisplayName } from '../utils/nameUtils';
import { pickValidImageUrl, normalizeDateForInput, getDriveDirectLink } from '../lib/utils';
import { isBase64Image, uploadBase64ImageToDrive, PROFILE_DRIVE_FOLDER_ID } from '../utils/imageUploadUtils';
import {
  DEFAULT_TRAINING_TYPES,
  DEFAULT_UPGRADE_FEES,
  normalizeTrainingKey,
  syncRolesAndPelatihan,
  consolidateTrainingApplications,
  DEFAULT_JM1_SOLO_ACTIVITY,
  migrateParticipantToJayaMelati1Solo,
  isSameTrainingParticipant,
  normalizeParticipantName,
  TRAINING_ROLE_KEYS,
  doesTrainingRecordMatchMember,
  isTrainingRecordBlockedByTombstone,
  computeMemberAfterTrainingDeletion,
  purgeDeletedTrainingLocalCaches,
  isLegacySoloTrainingActivity,
  isLegacySoloOrPlainJayaMelati1Activity,
  isLegacySoloTrainingParticipant,
  isPlainJayaMelati1OrphanParticipant,
  normalizeParticipantProgramWithActivities,
  sanitizeTrainingSettingsObject,
  resolveTrainingRoleFromApp,
  mergeMemberWithTrainingRoles,
  isActiveRegisteredTrainingApp
} from '../utils/trainingUtils';
import {
  isOnlyTrainingActivity,
  sortActivityAppsByDate,
  sortActivitiesNewestFirst,
  extractYoutubeId,
  resolveVideoMetadata
} from '../utils/activityUtils';
import {
  parseTestScheduleSettings,
  DEFAULT_PRE_TEST_SETTINGS,
  DEFAULT_POST_TEST_SETTINGS,
  DEFAULT_50_QUESTIONS
} from '../data/trainingQuestions';
import { DEFAULT_JENJANG_CONFIGS } from '../data/trainingData';
import {
  API_URL,
  IS_API_VALID,
  updateApiUrlFromStorage,
  fetchSheetsApi,
  postSheetsApi
} from '../utils/sheetsClient';
import {
  cleanData,
  parseRolesField,
  invalidateMemberOverridesCache,
  applyMemberOverrides,
  applyMemberListOverrides,
  isActivityDeleted,
  isSameActivity,
  isValidMemberName
} from '../utils/memberUtils';
import {
  canCreateActivity,
  canDeleteSpecificActivity,
  canManageActivity,
  canManageMemberRoles,
  isAdminPortalUser,
  isPanduAdminUser,
  isSuperAdminUser,
  isValidMemberRole,
  REQUESTABLE_MEMBER_ROLES
} from '../utils/authRoles';
import { useAuthStore } from '../store/useAuthStore';
import { qrAttendanceService } from './qrAttendanceService';
import { pickLatestSingletonContent } from '../utils/contentUtils';
import {
  buildCompactTestAccessPayload,
  broadcastSpreadsheetSync,
  createSpreadsheetRealtimeChannel,
  type SpreadsheetRealtimeChannel
} from './trainingRealtimeService';
import {
  enqueuePendingSheetMutation,
  ensureAutoFlushListeners,
  flushPendingTrainingSpreadsheetWrites
} from './trainingSpreadsheetSync';
import { doc, setDoc } from 'firebase/firestore';
import {
  db,
  isFirestoreQuotaPaused,
  isFirestoreQuotaError,
  markFirestoreQuotaExceeded
} from '../lib/firebase';

let sharedTrainingAppsChannel: SpreadsheetRealtimeChannel<any[]> | null = null;
let sharedSettingsChannel: SpreadsheetRealtimeChannel<any> | null = null;
let sharedActivitiesChannel: SpreadsheetRealtimeChannel<any[]> | null = null;

const TRAINING_PAYMENT_MAP_LOCAL_KEY = 'hw_training_payment_map';
const TRAINING_PAYMENT_MAP_TS_KEY = 'hw_training_payment_map_ts';
let TRAINING_BULK_WRITE_LOCK_UNTIL = 0;

function normalizeTrainingPaymentStatus(raw: unknown): 'Lunas' | 'Belum Lunas' | '' {
  const s = String(raw || '').trim().toLowerCase();
  if (!s) return '';
  if (s === 'l' || (s.includes('lunas') && !s.includes('belum'))) return 'Lunas';
  if (s === 'b' || s.includes('belum')) return 'Belum Lunas';
  return '';
}

function parseTrainingPaymentMap(raw: unknown): Record<string, 'Lunas' | 'Belum Lunas'> {
  const result: Record<string, 'Lunas' | 'Belum Lunas'> = {};
  let obj: any = null;
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    obj = raw;
  } else if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (trimmed.startsWith('{')) {
      try {
        const parsed = JSON.parse(trimmed);
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) obj = parsed;
      } catch {}
    }
  }
  if (!obj) return result;
  Object.entries(obj).forEach(([k, v]) => {
    const key = String(k || '').trim();
    const norm = normalizeTrainingPaymentStatus(v);
    if (key && norm) result[key] = norm;
  });
  return result;
}

function serializeCompactTrainingPaymentMap(map: Record<string, 'Lunas' | 'Belum Lunas'>): string {
  const compact: Record<string, 'L' | 'B'> = {};
  Object.entries(map || {}).forEach(([k, v]) => {
    const key = String(k || '').trim();
    const norm = normalizeTrainingPaymentStatus(v);
    if (key && norm) {
      compact[key] = norm === 'Lunas' ? 'L' : 'B';
    }
  });
  return JSON.stringify(compact);
}

function readLocalTrainingPaymentMap(): Record<string, 'Lunas' | 'Belum Lunas'> {
  if (typeof localStorage === 'undefined') return {};
  try {
    const raw = localStorage.getItem(TRAINING_PAYMENT_MAP_LOCAL_KEY);
    if (raw) {
      const parsed = parseTrainingPaymentMap(raw);
      if (Object.keys(parsed).length > 0) return parsed;
    }
  } catch {}
  try {
    const rawSettings = localStorage.getItem('hw_settings');
    if (rawSettings) {
      const parsedSettings = JSON.parse(rawSettings);
      if (parsedSettings?.trainingPaymentMap) {
        return parseTrainingPaymentMap(parsedSettings.trainingPaymentMap);
      }
    }
  } catch {}
  return {};
}

function readLocalTrainingPaymentMapTs(): number {
  if (typeof localStorage === 'undefined') return 0;
  try {
    return Number(localStorage.getItem(TRAINING_PAYMENT_MAP_TS_KEY) || 0) || 0;
  } catch {
    return 0;
  }
}

function writeLocalTrainingPaymentMap(
  map: Record<string, 'Lunas' | 'Belum Lunas'>,
  ts: number = Date.now()
): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(TRAINING_PAYMENT_MAP_LOCAL_KEY, serializeCompactTrainingPaymentMap(map));
    localStorage.setItem(TRAINING_PAYMENT_MAP_TS_KEY, String(ts));
  } catch {}
}

function applyTrainingPaymentMapToList(
  list: any[],
  paymentMap?: Record<string, 'Lunas' | 'Belum Lunas'>
): any[] {
  if (!Array.isArray(list)) return [];
  const map = paymentMap || readLocalTrainingPaymentMap();
  if (!map || Object.keys(map).length === 0) return list;
  return list.map((item) => {
    if (!item || !item.id) return item;
    const mapped = map[String(item.id).trim()];
    if (!mapped) return item;
    if (item.statusPembayaran === mapped) return item;
    return { ...item, statusPembayaran: mapped };
  });
}

export { API_URL, IS_API_VALID, updateApiUrlFromStorage, fetchSheetsApi };
export { parseRolesField, applyMemberOverrides, applyMemberListOverrides, invalidateMemberOverridesCache };

export interface SaveMemberOptions {
  allowRoleAndActivationChange?: boolean;
  allowTrainingRoleGrant?: boolean;
  allowTrainingRoleRevoke?: boolean;
  isNewRegistration?: boolean;
}

interface CacheItem<T> {
  data: T;
  timestamp: number;
}
const MEMORY_CACHE = new Map<string, CacheItem<any>>();
const IN_FLIGHT_PROMISES = new Map<string, Promise<any>>();
const DEFAULT_CACHE_TTL = 20000;

let FULL_MEMBERS_MEMORY_CACHE: User[] | null = null;
let REMOTE_MEMBERS_FETCHED_AT = 0;
const MEMBERS_REMOTE_SYNCED_KEY = 'hw_members_remote_synced';

export interface PanduAdminEntry {
  id?: string;
  email?: string;
  namaLengkap?: string;
  updatedAt?: string;
}

const PANDU_ADMINS_LOCAL_KEY = 'hw_pandu_admin_accounts';
const PANDU_ADMINS_TS_KEY = 'hw_pandu_admin_accounts_ts';

function normalizePanduAdminList(raw: any): PanduAdminEntry[] {
  let list: any[] = [];
  if (Array.isArray(raw)) {
    list = raw;
  } else if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (trimmed.startsWith('[')) {
      try {
        const parsed = JSON.parse(trimmed);
        if (Array.isArray(parsed)) list = parsed;
      } catch {}
    }
  }
  const map = new Map<string, PanduAdminEntry>();
  list.forEach((item: any) => {
    if (!item || typeof item !== 'object') return;
    const id = String(item.id || '').trim();
    const email = String(item.email || '').trim().toLowerCase();
    const namaLengkap = String(item.namaLengkap || item.nama || '').trim();
    const updatedAt = String(item.updatedAt || '');
    const key = email || id.replace(/^user-/, '');
    if (!key) return;
    map.set(key, { id, email, namaLengkap, updatedAt });
  });
  return Array.from(map.values());
}

function readLocalPanduAdminTs(): number {
  try {
    return Number(localStorage.getItem(PANDU_ADMINS_TS_KEY) || 0) || 0;
  } catch {
    return 0;
  }
}

export function readLocalPanduAdminAccounts(): PanduAdminEntry[] {
  try {
    const raw = localStorage.getItem(PANDU_ADMINS_LOCAL_KEY);
    if (raw) return normalizePanduAdminList(raw);
    const settingsStr = localStorage.getItem('hw_settings');
    if (settingsStr) {
      const parsed = JSON.parse(settingsStr);
      if (parsed && parsed.panduAdminAccounts !== undefined) {
        return normalizePanduAdminList(parsed.panduAdminAccounts);
      }
    }
  } catch {}
  return [];
}

function writeLocalPanduAdminAccounts(list: PanduAdminEntry[], ts?: number): PanduAdminEntry[] {
  const normalized = normalizePanduAdminList(list);
  const effectiveTs = ts || Date.now();
  try {
    safeStorageSet(PANDU_ADMINS_LOCAL_KEY, normalized);
    localStorage.setItem(PANDU_ADMINS_TS_KEY, String(effectiveTs));
    const settingsStr = localStorage.getItem('hw_settings');
    if (settingsStr) {
      const parsed = JSON.parse(settingsStr);
      if (parsed && typeof parsed === 'object') {
        parsed.panduAdminAccounts = normalized;
        parsed.panduAdminAccountsUpdatedAt = String(effectiveTs);
        safeStorageSet('hw_settings', parsed);
        emitEvent('hw_settings_updated', parsed);
      }
    }
  } catch {}
  return normalized;
}

export function isMatchedInPanduAdminList(
  candidate: { id?: any; email?: any } | null | undefined,
  list: PanduAdminEntry[]
): boolean {
  if (!candidate || !Array.isArray(list) || list.length === 0) return false;
  const candId = String(candidate.id || '').trim();
  const candIdClean = candId.replace(/^user-/, '');
  const candEmail = String(candidate.email || '').trim().toLowerCase();
  return list.some(entry => {
    const eId = String(entry.id || '').trim();
    const eIdClean = eId.replace(/^user-/, '');
    const eEmail = String(entry.email || '').trim().toLowerCase();
    return Boolean(
      (candId && eId && (eId === candId || (candIdClean && eIdClean === candIdClean))) ||
        (candEmail && eEmail && eEmail === candEmail)
    );
  });
}

const BENDAHARA_ADMINS_LOCAL_KEY = 'hw_bendahara_admin_accounts';
const BENDAHARA_ADMINS_TS_KEY = 'hw_bendahara_admin_accounts_ts';

function readLocalBendaharaAdminTs(): number {
  try {
    return Number(localStorage.getItem(BENDAHARA_ADMINS_TS_KEY) || 0) || 0;
  } catch {
    return 0;
  }
}

export function readLocalBendaharaAdminAccounts(): PanduAdminEntry[] {
  try {
    const raw = localStorage.getItem(BENDAHARA_ADMINS_LOCAL_KEY);
    if (raw) return normalizePanduAdminList(raw);
    const settingsStr = localStorage.getItem('hw_settings');
    if (settingsStr) {
      const parsed = JSON.parse(settingsStr);
      if (parsed && parsed.bendaharaAdminAccounts !== undefined) {
        return normalizePanduAdminList(parsed.bendaharaAdminAccounts);
      }
    }
  } catch {}
  return [];
}

function writeLocalBendaharaAdminAccounts(list: PanduAdminEntry[], ts?: number): PanduAdminEntry[] {
  const normalized = normalizePanduAdminList(list);
  const effectiveTs = ts || Date.now();
  try {
    safeStorageSet(BENDAHARA_ADMINS_LOCAL_KEY, normalized);
    localStorage.setItem(BENDAHARA_ADMINS_TS_KEY, String(effectiveTs));
    const settingsStr = localStorage.getItem('hw_settings');
    if (settingsStr) {
      const parsed = JSON.parse(settingsStr);
      if (parsed && typeof parsed === 'object') {
        parsed.bendaharaAdminAccounts = normalized;
        parsed.bendaharaAdminAccountsUpdatedAt = String(effectiveTs);
        safeStorageSet('hw_settings', parsed);
        emitEvent('hw_settings_updated', parsed);
      }
    }
  } catch {}
  return normalized;
}

export function isMatchedInBendaharaAdminList(
  candidate: { id?: any; email?: any } | null | undefined,
  list: PanduAdminEntry[]
): boolean {
  return isMatchedInPanduAdminList(candidate, list);
}

const PELATIH_QABILAH_LOCAL_KEY = 'hw_pelatih_qabilah_accounts';
const PELATIH_QABILAH_TS_KEY = 'hw_pelatih_qabilah_accounts_ts';

function readLocalPelatihQabilahTs(): number {
  try {
    return Number(localStorage.getItem(PELATIH_QABILAH_TS_KEY) || 0) || 0;
  } catch {
    return 0;
  }
}

export function readLocalPelatihQabilahAccounts(): PanduAdminEntry[] {
  try {
    const raw = localStorage.getItem(PELATIH_QABILAH_LOCAL_KEY);
    if (raw) return normalizePanduAdminList(raw);
    const settingsStr = localStorage.getItem('hw_settings');
    if (settingsStr) {
      const parsed = JSON.parse(settingsStr);
      if (parsed && parsed.pelatihQabilahAccounts !== undefined) {
        return normalizePanduAdminList(parsed.pelatihQabilahAccounts);
      }
    }
  } catch {}
  return [];
}

function writeLocalPelatihQabilahAccounts(list: PanduAdminEntry[], ts?: number): PanduAdminEntry[] {
  const normalized = normalizePanduAdminList(list);
  const effectiveTs = ts || Date.now();
  try {
    safeStorageSet(PELATIH_QABILAH_LOCAL_KEY, normalized);
    localStorage.setItem(PELATIH_QABILAH_TS_KEY, String(effectiveTs));
    const settingsStr = localStorage.getItem('hw_settings');
    if (settingsStr) {
      const parsed = JSON.parse(settingsStr);
      if (parsed && typeof parsed === 'object') {
        parsed.pelatihQabilahAccounts = normalized;
        parsed.pelatihQabilahAccountsUpdatedAt = String(effectiveTs);
        safeStorageSet('hw_settings', parsed);
        emitEvent('hw_settings_updated', parsed);
      }
    }
  } catch {}
  return normalized;
}

export function isMatchedInPelatihQabilahList(
  candidate: { id?: any; email?: any } | null | undefined,
  list: PanduAdminEntry[]
): boolean {
  return isMatchedInPanduAdminList(candidate, list);
}


function compactMembersForLocalStorage(members: User[]): any[] {
  return members.map((m: any) => {
    const out: Record<string, any> = {
      id: m.id,
      namaLengkap: m.namaLengkap || m.nama || '',
      role: m.role || 'umum',
      isVerified: Boolean(m.isVerified)
    };
    if (m.email) out.email = m.email;
    const kta = String(m.noKta || m.nomorKta || m.nbm || '').trim();
    if (kta) out.noKta = kta;
    if (Array.isArray(m.roles) && m.roles.length > 0) out.roles = m.roles;
    if (m.activeRole && m.activeRole !== out.role) out.activeRole = m.activeRole;
    if (m.pendidikan) out.pendidikan = m.pendidikan;
    if (Array.isArray(m.pelatihan) && m.pelatihan.length > 0) out.pelatihan = m.pelatihan;
    if (m.jenisKelamin) out.jenisKelamin = m.jenisKelamin;
    if (m.golongan) out.golongan = m.golongan;
    if (m.golonganPelatih) out.golonganPelatih = m.golonganPelatih;
    if (m.asalKwarda) out.asalKwarda = m.asalKwarda;
    if (m.qabilah) out.qabilah = m.qabilah;
    if (m.alamat) out.alamat = m.alamat;
    if (m.tempatLahir) out.tempatLahir = m.tempatLahir;
    if (m.tanggalLahir) out.tanggalLahir = m.tanggalLahir;
    if (m.noHp) out.noHp = m.noHp;
    if (m.sosmed) out.sosmed = m.sosmed;
    if (m.status) out.status = m.status;
    if (m.statusAktivasi) out.statusAktivasi = m.statusAktivasi;
    if (m.statusPembayaran) out.statusPembayaran = m.statusPembayaran;
    if (Array.isArray(m.upgradeRequests) && m.upgradeRequests.length > 0) out.upgradeRequests = m.upgradeRequests;
    if (m.upgradeRequestDetails && typeof m.upgradeRequestDetails === 'object' && Object.keys(m.upgradeRequestDetails).length > 0) {
      out.upgradeRequestDetails = m.upgradeRequestDetails;
    }
    if (typeof m.photo === 'string' && m.photo && !m.photo.startsWith('data:')) out.photo = m.photo;
    if (m.updatedAt) out.updatedAt = m.updatedAt;
    return out;
  });
}

function persistMembersCache(members: User[], isRemoteSynced: boolean = false) {
  FULL_MEMBERS_MEMORY_CACHE = members;
  const saved = safeStorageSet('mock_members', compactMembersForLocalStorage(members));
  try {
    if (saved && (isRemoteSynced || REMOTE_MEMBERS_FETCHED_AT > 0)) {
      localStorage.setItem(MEMBERS_REMOTE_SYNCED_KEY, 'true');
    } else if (!saved) {
      // Do not leave a stale partial seed in localStorage if full cache couldn't fit
      localStorage.removeItem('mock_members');
      localStorage.removeItem(MEMBERS_REMOTE_SYNCED_KEY);
    }
  } catch {}
}

export const clearSheetsCache = (keyPrefix?: string) => {
  if (!keyPrefix) {
    MEMORY_CACHE.clear();
  } else {
    for (const key of MEMORY_CACHE.keys()) {
      if (key.startsWith(keyPrefix) || key.includes(keyPrefix)) {
        MEMORY_CACHE.delete(key);
      }
    }
  }
};

const cachedFetch = async <T>(
  cacheKey: string,
  fetchFn: () => Promise<T>,
  ttl: number = DEFAULT_CACHE_TTL
): Promise<T> => {
  const cached = MEMORY_CACHE.get(cacheKey);
  const now = Date.now();
  if (cached && now - cached.timestamp < ttl) {
    return cached.data;
  }

  const inFlight = IN_FLIGHT_PROMISES.get(cacheKey);
  if (inFlight) {
    return inFlight;
  }

  const promise = (async () => {
    try {
      const data = await fetchFn();
      MEMORY_CACHE.set(cacheKey, { data, timestamp: Date.now() });
      return data;
    } finally {
      IN_FLIGHT_PROMISES.delete(cacheKey);
    }
  })();

  IN_FLIGHT_PROMISES.set(cacheKey, promise);
  return promise;
};

const REALTIME_MEMBER_CHANNEL = 'satuhw_realtime_members';
const REALTIME_CONTENT_CHANNEL = 'satuhw_realtime_contents';

const emitEvent = (eventName: string, detail?: any) => {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(detail !== undefined ? new CustomEvent(eventName, { detail }) : new Event(eventName));
    if (eventName === 'member_updated' && typeof BroadcastChannel !== 'undefined') {
      try {
        const ch = new BroadcastChannel(REALTIME_MEMBER_CHANNEL);
        ch.postMessage({ type: 'member_updated', memberId: detail?.id || null, email: detail?.email || null, ts: Date.now() });
        ch.close();
      } catch {}
    }
    if ((eventName === 'contents_updated' || eventName === 'hw_contents_updated') && typeof BroadcastChannel !== 'undefined') {
      try {
        const ch = new BroadcastChannel(REALTIME_CONTENT_CHANNEL);
        ch.postMessage({ type: 'contents_updated', section: detail?.section || null, ts: Date.now() });
        ch.close();
      } catch {}
    }
  }
};

const EXTRA_DEFAULT_MATERI: Materi[] = [
  {
    id: 'mat-jati2-modul-1',
    judul: 'Kurikulum Lanjutan Jaya Melati 2: Dinamika Kelompok & Manajemen Konflik',
    konten: 'Modul pendalaman kepemimpinan pembina lanjutan, supervisi qabilah, fasilitasi dinamika kelompok, dan teknik resolusi konflik.',
    kategori: 'jati2',
    tanggal: '2025-01-15T00:00:00.000Z',
    coverImage: 'https://upload.wikimedia.org/wikipedia/id/b/ba/Logo_Hizbul_Wathan.png',
    driveUrl: 'https://drive.google.com/drive/folders/1_UKrjfEemjoxDZsiz0WqKRVVVfRWZEXX'
  },
  {
    id: 'mat-jati2-modul-2',
    judul: 'Kurikulum Jaya Melati 2: Desain Instruksional & Praktik Micro-Teaching',
    konten: 'Penyusunan kurikulum pelatihan kepanduan, silabus pembinaan satuan, dan teknik pengajaran kepanduan interaktif.',
    kategori: 'jati2',
    tanggal: '2025-01-16T00:00:00.000Z',
    coverImage: 'https://upload.wikimedia.org/wikipedia/id/b/ba/Logo_Hizbul_Wathan.png',
    driveUrl: 'https://drive.google.com/drive/folders/1_UKrjfEemjoxDZsiz0WqKRVVVfRWZEXX'
  },
  {
    id: 'mat-jari1-modul-1',
    judul: 'Buku Panduan Jaya Matahari 1: Kepemimpinan Dewan Pasukan & Regu Kerja',
    konten: 'Kajian metode kepanduan bagi remaja penuntun, dinamika regu kerja, etika kepemimpinan Pratama dan Pinru.',
    kategori: 'jari1',
    tanggal: '2025-01-18T00:00:00.000Z',
    coverImage: 'https://upload.wikimedia.org/wikipedia/id/b/ba/Logo_Hizbul_Wathan.png',
    driveUrl: 'https://drive.google.com/drive/folders/1Yuu5YSPNrjn3_T9mOwdXjZlEWu2vJvYU'
  },
  {
    id: 'mat-jari1-modul-2',
    judul: 'Buku Panduan Jaya Matahari 1: Survival Lapangan, Peta Kompas & PPGD',
    konten: 'Navigasi darat, membaca peta pita, teknik survival alam terbuka, serta pertolongan pertama gawat darurat (PPGD).',
    kategori: 'jari1',
    tanggal: '2025-01-19T00:00:00.000Z',
    coverImage: 'https://upload.wikimedia.org/wikipedia/id/b/ba/Logo_Hizbul_Wathan.png',
    driveUrl: 'https://drive.google.com/drive/folders/1Yuu5YSPNrjn3_T9mOwdXjZlEWu2vJvYU'
  },
  {
    id: 'mat-jari2-modul-1',
    judul: 'Kurikulum Jaya Matahari 2: Kepelatihan Kader Utama & Penggerak Qabilah',
    konten: 'Pembekalan kader instruktur muda Hizbul Wathan untuk penguatan qabilah berbasis sekolah dan pesantren Muhammadiyah.',
    kategori: 'jari2',
    tanggal: '2025-01-20T00:00:00.000Z',
    coverImage: 'https://upload.wikimedia.org/wikipedia/id/b/ba/Logo_Hizbul_Wathan.png',
    driveUrl: 'https://drive.google.com/drive/folders/1_UKrjfEemjoxDZsiz0WqKRVVVfRWZEXX'
  },
  {
    id: 'mat-jawi-modul-1',
    judul: 'Kurikulum Jaya Pertiwi: Pembinaan Khusus Kepanduan Putri Hizbul Wathan',
    konten: 'Panduan pembinaan kepanduan putri, etika keislaman, tata boga kepanduan, dan kepemimpinan kader putri Aisyiyah/HW.',
    kategori: 'jawi',
    tanggal: '2025-01-20T00:00:00.000Z',
    coverImage: 'https://upload.wikimedia.org/wikipedia/id/b/ba/Logo_Hizbul_Wathan.png',
    driveUrl: 'https://drive.google.com/drive/folders/1_UKrjfEemjoxDZsiz0WqKRVVVfRWZEXX'
  },
  {
    id: 'mat-sugli-modul-1',
    judul: 'Petunjuk Teknis Dewan Sugli: Tata Kerja & Manajemen Kafilah Penuntun HW',
    konten: 'Pedoman penyelenggaraan dewan kerja penuntun (Dewan Sugli) tingkat Kwarda dan Kwarwil se-Jawa Tengah.',
    kategori: 'sugli',
    tanggal: '2025-01-20T00:00:00.000Z',
    coverImage: 'https://upload.wikimedia.org/wikipedia/id/b/ba/Logo_Hizbul_Wathan.png',
    driveUrl: 'https://drive.google.com/drive/folders/1bAvtgUjiSSbq5YYN9UYHQvW_JZZ6N78J'
  },
  {
    id: 'mat-kwarda-modul-1',
    judul: 'Pedoman Standarisasi Administrasi & Keorganisasian Kwarda HW se-Jawa Tengah',
    konten: 'Buku pedoman baku persuratan, pengarsipan berkas administrasi, akreditasi qabilah, dan koordinasi program kerja Kwartir Wilayah.',
    kategori: 'kwarda',
    tanggal: '2025-01-22T00:00:00.000Z',
    coverImage: 'https://upload.wikimedia.org/wikipedia/id/b/ba/Logo_Hizbul_Wathan.png',
    driveUrl: 'https://drive.google.com/drive/folders/1mR0e9iYJb0pT9_O1Qk8lq9f_SAMPLE'
  },
  {
    id: 'mat-ptma-modul-1',
    judul: 'Diktat Pembinaan Kepanduan HW di Perguruan Tinggi Muhammadiyah & Aisyiyah',
    konten: 'Panduan tata kelola Kafilah Penuntun di PTMA, integrasi Al-Islam Kemuhammadiyahan dan pengabdian masyarakat Pandu HW.',
    kategori: 'ptma',
    tanggal: '2025-01-25T00:00:00.000Z',
    coverImage: 'https://upload.wikimedia.org/wikipedia/id/b/ba/Logo_Hizbul_Wathan.png',
    driveUrl: 'https://drive.google.com/drive/folders/1_UKrjfEemjoxDZsiz0WqKRVVVfRWZEXX'
  }
];

const DEFAULT_ACTIVITIES = [
  {
    id: 'keg-silaturahmi-pelatih',
    namaKegiatan: 'Pertemuan Silaturahmi Pelatih Nasional, Pandu Senior HW Jateng dan Alumni Jaya Melati 2',
    title: 'Pertemuan Silaturahmi Pelatih Nasional, Pandu Senior HW Jateng dan Alumni Jaya Melati 2',
    kategori: 'Silaturahmi',
    category: 'Silaturahmi',
    tanggal: '29-30 Agustus 2026',
    startDate: '2026-08-29',
    endDate: '2026-08-30',
    lokasi: 'Unimugo Kebumen',
    location: 'Unimugo Kebumen',
    biaya: 'Rp 100.000 / Kwarda/Qabilah PTMA',
    biayaPelatihan: 'Rp 100.000 / Kwarda/Qabilah PTMA',
    status: 'Buka',
    kuota: '200 Orang',
    deskripsi: 'Pertemuan silaturahmi Pelatih Nasional, Pandu Senior HW Jateng, dan Alumni Jaya Melati 2 HW Jateng (di Klaten) - di Universitas Muhammadiyah Gombong (UNIMUGO) untuk penguatan silaturahmi, perkaderan, dan konsolidasi kepanduan Hizbul Wathan.',
    description: 'Pertemuan silaturahmi Pelatih Nasional, Pandu Senior HW Jateng, dan Alumni Jaya Melati 2 HW Jateng (di Klaten) - di Universitas Muhammadiyah Gombong (UNIMUGO) untuk penguatan silaturahmi, perkaderan, dan konsolidasi kepanduan Hizbul Wathan.',
    gambarUrl: 'https://s3.ap-southeast-1.amazonaws.com/cdn.e-ujian.com/lembaga-header-portal/header_14134_14134.jpeg',
    imageUrl: 'https://s3.ap-southeast-1.amazonaws.com/cdn.e-ujian.com/lembaga-header-portal/header_14134_14134.jpeg',
    themeSongUrl: 'https://hwjateng.com/pelatnas.mp3',
    themeSongTitle: 'Pelatih Nasional HW',
    youtubeUrl: '',
    videoUrl: '',
    proposalUrl: 'https://drive.google.com/file/d/1glD4rL-ZxA_g1Kpe9hQKFDS',
    proposal: 'https://drive.google.com/file/d/1glD4rL-ZxA_g1Kpe9hQKFDS',
    linkProposal: 'https://drive.google.com/file/d/1glD4rL-ZxA_g1Kpe9hQKFDS',
    rekeningPembiayaan: 'Bank Syariah Indonesia (BSI) 7307427448 a.n. Kwarwil HW Jateng',
    rekeningPembayaran: 'Bank Syariah Indonesia (BSI) 7307427448 a.n. Kwarwil HW Jateng',
    noWhatsappPanitia: '089688754000',
    konfirmasiPembayaran: '089688754000',
    penyelenggara: 'Kwartir Wilayah HW Jawa Tengah',
    createdBy: 'muhammaddzikron@gmail.com',
    creatorName: 'Muhammad Dzikron',
    isPublished: true,
    isPelatihan: false,
    createdAt: '2026-08-01T00:00:00.000Z',
    updatedAt: '2026-08-01T00:00:00.000Z'
  }
];

export const initMockData = () => {
  if (typeof window === 'undefined') return;
  updateApiUrlFromStorage();

  // Purge obsolete KTA storage caches and legacy CSV KTA members
  try {
    localStorage.removeItem('kta_applications');
    localStorage.removeItem('kta_applications_initialized');
    localStorage.removeItem('mock_kta_applications');
    localStorage.removeItem('hw_deleted_kta_ids');
  } catch {}

  try {
    const isRemoteSyncedCache = localStorage.getItem(MEMBERS_REMOTE_SYNCED_KEY) === 'true';
    if (IS_API_VALID) {
      // When connected to live Google Spreadsheet, do NOT pre-seed 188 local mock members into localStorage.
      // Purge any un-synced partial seed so Dashboard directly reads total live members from Spreadsheet.
      if (!isRemoteSyncedCache) {
        localStorage.removeItem('mock_members');
      }
    } else {
      const masterMembers = getMasterMembersList();
      const existingStored = localStorage.getItem('mock_members');
      if (!existingStored) {
        safeStorageSet('mock_members', masterMembers);
      }
    }
    safeStorageSet('mock_members_initialized', 'true');
  } catch (e) {
    console.error('initMockData error:', e);
  }

  if (!localStorage.getItem('materi_initialized') || !localStorage.getItem('materi')) {
    const parsedMateri = INITIAL_SPREADSHEET_DATA.materi.map((m: any, idx: number) => ({
      id: m.id || `materi-${1000 + idx}`,
      judul: m.judul || '',
      konten: m.konten || '',
      kategori: m.kategori || 'umum',
      tanggal: m.tanggal || new Date().toISOString(),
      coverImage: m.coverImage || m.coverimage || 'https://upload.wikimedia.org/wikipedia/id/b/ba/Logo_Hizbul_Wathan.png',
      driveUrl: m.driveUrl || m.driveurl || '',
      linkExternal: m.linkExternal || m.linkexternal || ''
    }));
    safeStorageSet('materi', parsedMateri);
    safeStorageSet('materi_initialized', 'true');
  }

  if (!localStorage.getItem('contents_initialized') || !localStorage.getItem('contents')) {
    safeStorageSet('contents', INITIAL_SPREADSHEET_DATA.contents || []);
    safeStorageSet('contents_initialized', 'true');
  }

  if (!localStorage.getItem('training_applications_initialized') || !localStorage.getItem('training_applications')) {
    safeStorageSet('training_applications', []);
    safeStorageSet('training_applications_initialized', 'true');
  }

  // Synchronously strip legacy Solo & plain "Jaya Melati 1" cache entries from localStorage on startup
  try {
    const rawSettings = localStorage.getItem('hw_settings');
    const parsedSettings = rawSettings ? JSON.parse(rawSettings) : null;
    const rawActs = localStorage.getItem('hw_activities');
    const parsedActs = rawActs ? JSON.parse(rawActs) : [];
    const nonLegacyActs = [
      ...(Array.isArray(parsedSettings?.trainingActivities) ? parsedSettings.trainingActivities : []),
      ...(Array.isArray(parsedActs) ? parsedActs : [])
    ].filter((a: any) => a && !isLegacySoloOrPlainJayaMelati1Activity(a));

    if (parsedSettings && typeof parsedSettings === 'object') {
      safeStorageSet('hw_settings', sanitizeTrainingSettingsObject(parsedSettings));
    }
    if (Array.isArray(parsedActs)) {
      safeStorageSet(
        'hw_activities',
        parsedActs.filter((a: any) => a && !isLegacySoloOrPlainJayaMelati1Activity(a))
      );
    }

    const delActIds: string[] = (() => {
      try { return JSON.parse(localStorage.getItem('hw_deleted_activities') || '[]').map(String); } catch { return []; }
    })();
    safeStorageSet('hw_deleted_activities', Array.from(new Set([...delActIds, 'act-jm1-solo', 'act-jati1-default'])));

    const delActTitles: string[] = (() => {
      try { return JSON.parse(localStorage.getItem('hw_deleted_activity_titles') || '[]').map(String); } catch { return []; }
    })();
    safeStorageSet('hw_deleted_activity_titles', Array.from(new Set([...delActTitles, 'Pelatihan Jaya Melati 1 Solo', 'Jaya Melati 1'])));

    const rawTrain = localStorage.getItem('training_applications');
    if (rawTrain) {
      const parsedTrain = JSON.parse(rawTrain);
      if (Array.isArray(parsedTrain)) {
        const cleanedTrain = parsedTrain
          .filter((t: any) => t && !isLegacySoloTrainingParticipant(t) && !isPlainJayaMelati1OrphanParticipant(t, nonLegacyActs))
          .map((t: any) => normalizeParticipantProgramWithActivities(t, nonLegacyActs));
        safeStorageSet('training_applications', cleanedTrain);
      }
    }
  } catch {}
};

initMockData();

export const sheetsService = {
  updateApiUrlFromStorage() {
    updateApiUrlFromStorage();
    return IS_API_VALID;
  },

  async fetch(action: string, params: Record<string, any> = {}, timeoutMs: number = 10000): Promise<any> {
    return fetchSheetsApi(action, params, timeoutMs);
  },

  async post(data: any): Promise<any> {
    return postSheetsApi(data);
  },

  isMock: () => !IS_API_VALID,

  isMockEnabled() {
    return !IS_API_VALID;
  },

  // --- AUTH ---
  async login(email: string, password: string): Promise<{ user: User; token: string }> {
    const cleanEmail = (email || '').trim().toLowerCase();
    const cleanPass = (password || '').trim();

    if (
      (cleanEmail === 'medkom' || cleanEmail === 'medkom@hwjateng.com' || cleanEmail === 'user medkom') &&
      (cleanPass === '12345hwhw' || cleanPass === '12345hw' || cleanPass === 'medkom@hwjateng.com100%')
    ) {
      const medkomUser: User = {
        id: '1777209184010',
        email: 'medkom@hwjateng.com',
        namaLengkap: 'User medkom',
        role: 'admin',
        roles: ['admin'],
        activeRole: 'admin',
        jenisKelamin: 'P',
        golongan: 'Pengenal',
        pelatihan: ['Jati 1', 'Jati 2'],
        pendidikan: 'S1',
        asalKwarda: 'Kebumen',
        qabilah: 'Medkom',
        alamat: 'Kebumen',
        noHp: '081286854000',
        sosmed: '@medkomhwjateng',
        isVerified: true,
        password: '12345hwhw'
      };
      return { token: 'medkom-admin-token', user: medkomUser };
    }

    if (
      (cleanEmail === 'diklat' || cleanEmail === 'diklat@hwjateng.com' || cleanEmail === 'admin diklat') &&
      cleanPass === 'didiklatjtg'
    ) {
      const diklatUser: User = {
        id: 'admin-diklat-1',
        email: 'diklat@hwjateng.com',
        namaLengkap: 'Admin Diklat HW',
        role: 'admin',
        roles: ['admin', 'diklat'],
        activeRole: 'admin',
        adminType: 'diklat',
        jenisKelamin: 'L',
        golongan: 'Pembina',
        pelatihan: ['Jati 3'],
        pendidikan: 'S1',
        asalKwarda: 'Pusdiklat',
        qabilah: 'Diklat HW Jateng',
        alamat: 'Pusdiklat HW Jateng',
        noHp: '081234567890',
        sosmed: '@diklathwjateng',
        isVerified: true,
        password: 'didiklatjtg'
      };
      return { token: 'diklat-admin-token', user: diklatUser };
    }

    const storedSuperPass = (typeof localStorage !== 'undefined' ? localStorage.getItem('hw_super_admin_password') : null) || 'adnimku';
    if ((cleanEmail === 'admin' || cleanEmail === 'admin@hw.org') && cleanPass === storedSuperPass) {
      const adminUser: User = {
        id: 'super-admin',
        email: 'admin@hw.org',
        namaLengkap: 'Super Admin HW',
        role: 'superadmin',
        roles: ['superadmin', 'admin', 'kwarda', 'sugli'],
        activeRole: 'superadmin',
        jenisKelamin: 'L',
        golongan: 'Pembina',
        pelatihan: ['Jati 3'],
        pendidikan: 'S1',
        asalKwarda: 'Pusat',
        qabilah: 'Pusat',
        alamat: 'Jawa Tengah',
        noHp: '08000000000',
        sosmed: '@hwjateng',
        isVerified: true
      };
      return { token: 'super-admin-token', user: adminUser };
    }

    updateApiUrlFromStorage();
    if (IS_API_VALID) {
      try {
        const res: any = await Promise.race([
          this.post({ action: 'login', email: cleanEmail, password: cleanPass }),
          new Promise((_, reject) => setTimeout(() => reject(new Error('API Timeout')), 6000))
        ]);
        if (res && res.error) {
          throw new Error(String(res.error));
        }
        if (res && res.user) {
          const rawUserRoles = parseRolesField(res.user.roles, res.user.role);
          if (!rawUserRoles.includes('superadmin') && !rawUserRoles.includes('admin')) {
            await this.getSettings().catch(() => null);
          }
          // Trust live Spreadsheet response directly on login (do not let stale local overrides revert roles/status)
          let finalUser = this.mapUser(res.user);
          const isRemoteAdmin = isAdminPortalUser(finalUser);
          if (!isRemoteAdmin && !finalUser.isVerified) {
            throw new Error('Akun Anda belum diaktifkan oleh Admin / Super Admin. Silakan tunggu aktivasi.');
          }
          const userToCache = finalUser;
          setTimeout(() => {
            try {
              const stored = localStorage.getItem('mock_members');
              let parsed = stored ? JSON.parse(stored) : [];
              if (!Array.isArray(parsed)) parsed = [];
              const idx = parsed.findIndex(
                (m: any) =>
                  (userToCache.id && m.id === userToCache.id) ||
                  (userToCache.email && m.email?.toLowerCase() === userToCache.email.toLowerCase())
              );
              if (idx >= 0) {
                const cachedMember = { ...parsed[idx] };
                if (
                  userToCache.role !== 'admin' &&
                  userToCache.role !== 'admin_pandu' &&
                  userToCache.role !== 'admin_bendahara' &&
                  userToCache.role !== 'superadmin' &&
                  userToCache.role !== 'diklat' &&
                  userToCache.role !== 'admin_diklat'
                ) {
                  delete (cachedMember as any).adminType;
                }
                parsed[idx] = { ...cachedMember, ...userToCache };
              } else {
                parsed.push(userToCache);
              }
              safeStorageSet('mock_members', parsed);
            } catch {}
          }, 0);
          return { token: res.token || `sheets-token-${finalUser.id}`, user: finalUser };
        }
      } catch (err: any) {
        const msg = String(err?.message || '');
        if (
          msg.toLowerCase().includes('belum diverifikasi') ||
          msg.toLowerCase().includes('belum diaktifkan') ||
          msg.toLowerCase().includes('email atau password salah')
        ) {
          throw err;
        }
        console.warn('Google Sheets login fallback to local cache:', msg || err);
      }
    }

    return this.mockLogin(cleanEmail, cleanPass);
  },

  mapUser(data: any): User {
    if (!data) return {} as User;
    const getVal = (keys: string[]): string => {
      for (const k of keys) {
        if (data[k] !== undefined && data[k] !== null && String(data[k]).trim() !== '') {
          return String(data[k]).trim();
        }
      }
      const rawKeys = Object.keys(data);
      for (const target of keys) {
        const cleanTarget = target.toLowerCase().replace(/[^a-z0-9]/g, '');
        const matchedKey = rawKeys.find(rk => rk.toLowerCase().replace(/[^a-z0-9]/g, '') === cleanTarget);
        if (matchedKey && data[matchedKey] !== undefined && data[matchedKey] !== null && String(data[matchedKey]).trim() !== '') {
          return String(data[matchedKey]).trim();
        }
      }
      return '';
    };

    const parseArrayField = (val: any): any[] => {
      if (!val) return [];
      if (Array.isArray(val)) return val;
      if (typeof val !== 'string') return [val];
      const trimmed = val.trim();
      if (!trimmed) return [];
      if (trimmed.startsWith('[') && trimmed.endsWith(']')) {
        try {
          return JSON.parse(trimmed);
        } catch {}
      }
      return trimmed.split(',').map(s => s.trim()).filter(Boolean);
    };

    const idValue = getVal(['id', 'Id', 'userId', 'userid']);
    const emailValue = getVal(['email', 'Email', 'EMAIL', 'alamatEmail', 'alamat_email', 'Alamat Email', 'E-mail']);
    const namaValue = getVal(['namaLengkap', 'namalengkap', 'nama', 'Nama', 'nama_lengkap', 'Nama Lengkap', 'FullName', 'Nama Peserta']);
    const ktaValue = getVal(['noKta', 'nokta', 'nomorKta', 'nomorkta', 'nomorKtaHwJateng', 'Nomor KTA HW Jateng', 'Nomor KTA', 'nbm', 'NBM', 'noNbm']);
    const phoneValue = getVal(['noHp', 'nohp', 'noWa', 'nowa', 'phone', 'Phone', 'telepon', 'whatsapp', 'No HP', 'No WA', 'No WhatsApp']);
    const kwardaValue = getVal(['asalKwarda', 'asalkwarda', 'kwarda', 'Kwarda', 'asalDaerah', 'asaldaerah', 'daerah', 'Asal Daerah', 'Asal Kwarda']);
    const qabilahValue = getVal(['qabilah', 'Qabilah', 'pangkalan', 'Pangkalan', 'gudep', 'Gudep']);
    const alamatValue = getVal(['alamat', 'Alamat', 'domisili', 'Domisili', 'Alamat Lengkap']);
    const tempatLahirValue = getVal(['tempatLahir', 'tempatlahir', 'tempat_lahir', 'Tempat Lahir']);
    const tanggalLahirValue = getVal(['tanggalLahir', 'tanggallahir', 'tanggal_lahir', 'Tanggal Lahir']);
    const genderValue = getVal(['jenisKelamin', 'jeniskelamin', 'gender', 'Gender', 'jk', 'JK', 'Jenis Kelamin']);
    const golonganValue = getVal(['golongan', 'Golongan', 'tingkatan', 'Tingkatan', 'jenjang']);
    const golonganPelatihValue = getVal(['golonganPelatih', 'golonganpelatih', 'Golongan Pelatih', 'Pelatih Golongan']);
    const pendidikanValue = getVal(['pendidikan', 'Pendidikan', 'Pendidikan Terakhir']);
    const sosmedValue = getVal(['sosmed', 'Sosmed', 'instagram', 'Instagram', 'Media Sosial']);
    const rawPhotoValue = getVal(['photo', 'foto', 'Photo', 'Foto', 'photoUrl', 'image', 'Image', 'Foto Profil']);
    const photoValue =
      typeof rawPhotoValue === 'string' && rawPhotoValue.trim()
        ? rawPhotoValue.includes('...[truncated-local-cache]')
          ? ''
          : rawPhotoValue.startsWith('data:')
          ? rawPhotoValue
          : getDriveDirectLink(rawPhotoValue) || rawPhotoValue.trim()
        : '';

    const stableId = idValue
      ? String(idValue)
      : emailValue
      ? `user-${emailValue.toLowerCase().replace(/[^a-zA-Z0-9]/g, '_')}`
      : phoneValue
      ? `user-${phoneValue.replace(/[^0-9]/g, '')}`
      : `user-${Date.now()}`;

    const rawVerified = data.isVerified !== undefined ? data.isVerified : data.isverified;
    const isVerified = rawVerified === true || rawVerified === 'true' || rawVerified === 1 || rawVerified === '1';

    const parseUpgradeDetailsField = (val: any): Record<string, any> => {
      if (!val) return {};
      if (typeof val === 'object' && !Array.isArray(val)) return val;
      if (typeof val === 'string') {
        const trimmed = val.trim();
        if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
          try {
            const parsed = JSON.parse(trimmed);
            if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) return parsed;
          } catch {}
        }
      }
      return {};
    };
    const rawUpgradeDetails =
      data.upgradeRequestDetails !== undefined
        ? data.upgradeRequestDetails
        : data.upgraderequestdetails !== undefined
        ? data.upgraderequestdetails
        : getVal(['upgradeRequestDetails', 'upgraderequestdetails']);

    const rawWasPlaceholderName =
      Boolean((data as any)?._needsEmailNameResolution) ||
      Boolean((data as any)?._rawWasAnggotaHw) ||
      isPlaceholderMemberName(namaValue);
    const resolvedName = resolveMemberDisplayName(
      ((data as any)?._needsEmailNameResolution || (data as any)?._rawWasAnggotaHw) ? '' : namaValue,
      emailValue
    );
    const user: User = {
      id: stableId,
      email: emailValue,
      namaLengkap: resolvedName,
      ...(rawWasPlaceholderName && !isPlaceholderMemberName(resolvedName) ? { _needsEmailNameResolution: true } : {}),
      jenisKelamin: genderValue.toUpperCase().startsWith('P') || genderValue.toLowerCase() === 'perempuan' ? 'P' : 'L',
      golongan: golonganValue || 'Dewasa',
      golonganPelatih: golonganPelatihValue,
      pelatihan: parseArrayField(getVal(['pelatihan', 'Pelatihan', 'pelatihanAkanDiikuti', 'tingkatPelatihan'])),
      pendidikan: pendidikanValue,
      asalKwarda: kwardaValue,
      qabilah: qabilahValue,
      alamat: alamatValue,
      tempatLahir: tempatLahirValue,
      tanggalLahir: normalizeDateForInput(tanggalLahirValue),
      noHp: phoneValue,
      sosmed: sosmedValue,
      role: 'umum' as UserRole,
      roles: [] as UserRole[],
      activeRole: 'umum' as UserRole,
      isVerified,
      nbm: ktaValue,
      noKta: ktaValue,
      nomorKta: ktaValue,
      upgradeRequests: parseArrayField(getVal(['upgradeRequests', 'upgraderequests'])),
      upgradeRequestDetails: parseUpgradeDetailsField(rawUpgradeDetails),
      photo: photoValue,
      password: data.password || '',
      updatedAt: getVal(['updatedAt', 'updatedat'])
    } as any;

    const rawRoleFromHeaders = getVal(['roles', 'Roles', 'role', 'Role', 'hakAkses', 'Hak Akses']);
    const rolesArr = parseRolesField(data.roles || rawRoleFromHeaders, data.role || rawRoleFromHeaders);
    const hasExplicitHigherAdmin = rolesArr.includes('superadmin') || rolesArr.includes('admin');
    if (!hasExplicitHigherAdmin) {
      const isRegisteredBendaharaAdmin = isMatchedInBendaharaAdminList(
        { id: stableId, email: emailValue },
        readLocalBendaharaAdminAccounts()
      );
      const isRegisteredPanduAdmin = isMatchedInPanduAdminList(
        { id: stableId, email: emailValue },
        readLocalPanduAdminAccounts()
      );
      if (!rolesArr.includes('admin_bendahara') && isRegisteredBendaharaAdmin) {
        rolesArr.unshift('admin_bendahara');
        (user as any).adminType = 'bendahara';
        user.isVerified = true;
      } else if (rolesArr.includes('admin_bendahara')) {
        (user as any).adminType = (data as any).adminType || 'bendahara';
      } else if (!rolesArr.includes('admin_pandu') && isRegisteredPanduAdmin) {
        rolesArr.unshift('admin_pandu');
        (user as any).adminType = 'pandu';
        user.isVerified = true;
      } else if (rolesArr.includes('admin_pandu')) {
        (user as any).adminType = (data as any).adminType || 'pandu';
      }
    }
    const isRegisteredPelatihQabilah = isMatchedInPelatihQabilahList(
      { id: stableId, email: emailValue },
      readLocalPelatihQabilahAccounts()
    );
    if (!rolesArr.includes('pelatih_qabilah') && isRegisteredPelatihQabilah) {
      rolesArr.push('pelatih_qabilah');
    }
    const synced = syncRolesAndPelatihan(rolesArr, user.pelatihan, undefined, true);

    user.roles = (synced.roles && synced.roles.length > 0 ? synced.roles : ['umum']) as UserRole[];
    user.role = (synced.primaryRole || 'umum') as UserRole;
    user.pelatihan = synced.pelatihan;
    const rawActiveRole = (data.activeRole || '').toString().trim().toLowerCase();
    const safeActiveRole =
      rawActiveRole &&
      (rawActiveRole !== 'superadmin' || user.role === 'superadmin') &&
      (rawActiveRole !== 'admin' || user.role === 'admin' || user.role === 'superadmin') &&
      (rawActiveRole !== 'admin_pandu' || user.role === 'admin_pandu' || user.role === 'admin' || user.role === 'superadmin') &&
      (rawActiveRole !== 'admin_bendahara' || user.role === 'admin_bendahara' || user.role === 'admin' || user.role === 'superadmin')
        ? (data.activeRole as UserRole)
        : ((synced.primaryRole || 'umum') as UserRole);
    user.activeRole = safeActiveRole;

    const rawStatus = (getVal(['status', 'Status']) || (user.isVerified ? 'approved' : 'pending')).toLowerCase().trim();
    user.status =
      rawStatus === 'approved' || rawStatus === 'aktif' || rawStatus === 'disetujui' || user.isVerified
        ? 'approved'
        : rawStatus === 'rejected' || rawStatus === 'ditolak'
        ? 'rejected'
        : 'pending';

    return user;
  },

  mockLogin(emailOrId: string, password: string): { user: User; token: string } {
    const cleanInput = (emailOrId || '').trim().toLowerCase();
    const cleanPass = (password || '').trim();
    const cleanDigits = cleanInput.replace(/[^0-9]/g, '');

    if ((cleanInput === 'diklat' || cleanInput === 'diklat@hwjateng.com' || cleanInput === 'admin diklat') && cleanPass === 'didiklatjtg') {
      return {
        token: 'diklat-admin-token',
        user: {
          id: 'admin-diklat-1',
          email: 'diklat@hwjateng.com',
          namaLengkap: 'Admin Diklat HW',
          role: 'admin',
          roles: ['admin', 'diklat'],
          activeRole: 'admin',
          adminType: 'diklat',
          jenisKelamin: 'L',
          golongan: 'Pembina',
          pelatihan: ['Jati 3'],
          pendidikan: 'S1',
          asalKwarda: 'Pusdiklat',
          qabilah: 'Diklat HW Jateng',
          alamat: 'Pusdiklat HW Jateng',
          noHp: '081234567890',
          sosmed: '@diklathwjateng',
          isVerified: true,
          password: 'didiklatjtg'
        }
      };
    }

    const storedSuperPassMock = (typeof localStorage !== 'undefined' ? localStorage.getItem('hw_super_admin_password') : null) || 'adnimku';
    if ((cleanInput === 'admin' || cleanInput === 'admin@hw.org') && cleanPass === storedSuperPassMock) {
      return {
        token: 'super-admin-token',
        user: {
          id: 'super-admin',
          email: 'admin@hw.org',
          namaLengkap: 'Super Admin HW',
          role: 'superadmin',
          roles: ['superadmin', 'admin', 'kwarda', 'sugli'],
          activeRole: 'superadmin',
          jenisKelamin: 'L',
          golongan: 'Pembina',
          pelatihan: ['Jati 3'],
          pendidikan: 'S1',
          asalKwarda: 'Pusat',
          qabilah: 'Pusat',
          alamat: 'Jawa Tengah',
          noHp: '08000000000',
          sosmed: '@hwjateng',
          isVerified: true
        }
      };
    }

    let members: any[] = [];
    try {
      const stored = localStorage.getItem('mock_members');
      if (stored) members = JSON.parse(stored);
      if (!Array.isArray(members)) members = [];
    } catch {}

    try {
      const masterList = getMasterMembersList();
      masterList.forEach((mm: any) => {
        if (!mm) return;
        const mmEmail = mm.email ? mm.email.trim().toLowerCase() : '';
        const mmId = mm.id ? String(mm.id) : '';
        const existingIdx = members.findIndex((m: any) => {
          if (!m) return false;
          const mEmail = m.email ? m.email.trim().toLowerCase() : '';
          const mId = m.id ? String(m.id) : '';
          return (mmEmail && mEmail === mmEmail) || (mmId && mId === mmId);
        });
        if (existingIdx === -1) members.push(mm);
        else {
          const ex = members[existingIdx];
          members[existingIdx] = {
            ...mm,
            ...ex
          };
        }
      });
    } catch {}

    const found = members.find((m: any) => {
      if (!m) return false;
      const mEmail = (m.email || '').trim().toLowerCase();
      const mHp = String(m.noHp || m.nohp || m.noWa || '').replace(/[^0-9]/g, '');
      const mId = String(m.id || '').trim().toLowerCase();
      return (mEmail && mEmail === cleanInput) || (mId && mId === cleanInput) || (mHp && cleanDigits && mHp.length > 5 && mHp === cleanDigits);
    });

    if (!cleanPass) throw new Error('Password tidak boleh kosong.');

    if (found) {
      const roles = Array.isArray(found.roles) ? found.roles : found.role ? [found.role] : ['umum'];
      const isPanduMatch = isMatchedInPanduAdminList({ id: found.id, email: found.email }, readLocalPanduAdminAccounts());
      const isBendaharaMatch = isMatchedInBendaharaAdminList({ id: found.id, email: found.email }, readLocalBendaharaAdminAccounts());
      const isAdmin =
        found.role === 'superadmin' ||
        found.role === 'admin' ||
        found.role === 'admin_pandu' ||
        found.role === 'admin_bendahara' ||
        roles.includes('superadmin') ||
        roles.includes('admin') ||
        roles.includes('admin_pandu') ||
        roles.includes('admin_bendahara') ||
        isPanduMatch ||
        isBendaharaMatch ||
        cleanInput === 'admin@hw.org' ||
        cleanInput === 'admin@hw.or.id';
      const isMedkom = (found.email && found.email.toLowerCase() === 'medkom@hwjateng.com') || found.id === '1777209184010';
      const storedPass = (found as any).password ? String((found as any).password).trim() : '';

      let isValid = false;
      if (isMedkom) {
        isValid = storedPass && storedPass !== 'adnimku' && storedPass !== '12345hw'
          ? cleanPass === storedPass || cleanPass === '12345hwhw'
          : cleanPass === '12345hwhw' || cleanPass === '12345hw' || cleanPass === 'adnimku';
      } else if (isAdmin) {
        isValid = storedPass && storedPass !== 'adnimku' && storedPass !== 'admin'
          ? cleanPass === storedPass || cleanPass === 'adnimku'
          : cleanPass === '12345hw' || cleanPass === 'adnimku';
      } else {
        isValid = storedPass && storedPass !== 'adnimku' && storedPass !== 'admin'
          ? cleanPass === storedPass
          : cleanPass === '12345hw';
      }

      if (isValid) {
        const mapped = applyMemberOverrides(this.mapUser(found));
        if (!isAdmin && mapped.isVerified === false) {
          throw new Error('Akun Anda belum diaktifkan oleh Admin / Super Admin. Silakan tunggu aktivasi.');
        }
        return { token: `sheets-local-${mapped.email || mapped.id}`, user: mapped };
      }
      throw new Error('Password yang Anda masukkan salah.');
    }

    if (cleanPass === '12345hw') {
      return {
        token: `mock-token-${cleanInput}`,
        user: {
          id: `user-${cleanInput.replace(/[^a-zA-Z0-9]/g, '_')}`,
          email: cleanInput,
          namaLengkap: cleanInput.split('@')[0].toUpperCase(),
          role: 'umum',
          roles: ['umum'],
          activeRole: 'umum',
          jenisKelamin: 'L',
          golongan: 'Dewasa',
          pelatihan: [],
          pendidikan: 'S1',
          asalKwarda: 'Banyumas',
          qabilah: 'HW Jateng',
          alamat: 'Jawa Tengah',
          noHp: '081234567890',
          sosmed: '@anggota_hw',
          isVerified: true
        }
      };
    }

    throw new Error('Email/ID atau password salah.');
  },

  async checkRegistrationDuplicate(
    email: string,
    noKta?: string,
    forceRefresh = true
  ): Promise<{ duplicateEmail: boolean; duplicateKta: boolean; message: string }> {
    const cleanEmail = String(email || '').trim().toLowerCase();
    const cleanNoKta = String(noKta || '').trim();
    const normalizeKtaKey = (val: unknown): string => {
      const stripped = String(val || '').replace(/[^a-zA-Z0-9]/g, '').toLowerCase();
      if (!stripped || stripped.length < 3 || /^(0+|na|none|null|undefined|belum|belumpunya|kosong|tidakada)$/.test(stripped)) {
        return '';
      }
      return stripped;
    };

    const targetKtaKey = normalizeKtaKey(cleanNoKta);
    const existingMembers = await this.getMembers(forceRefresh);

    const duplicateEmail = Boolean(
      cleanEmail &&
      existingMembers.some((m: any) => String(m?.email || '').trim().toLowerCase() === cleanEmail)
    );

    const duplicateKta = Boolean(
      targetKtaKey &&
      existingMembers.some((m: any) => {
        const candidates = [m?.noKta, m?.nomorKta, m?.nbm, m?.nomorKtaHwJateng];
        return candidates.some((c) => {
          const k = normalizeKtaKey(c);
          return Boolean(k && k === targetKtaKey);
        });
      })
    );

    let message = '';
    if (duplicateKta && duplicateEmail) {
      message = `Nomor KTA HW Jateng "${cleanNoKta}" dan Email "${cleanEmail}" sudah terdaftar. Akun yang sudah terdaftar tidak dapat mendaftar kembali, silakan masuk melalui halaman Login.`;
    } else if (duplicateKta) {
      message = `Nomor KTA HW Jateng "${cleanNoKta}" sudah terdaftar pada akun lain. Pemilik nomor KTA yang sudah terdaftar tidak dapat mendaftar kembali, silakan masuk melalui halaman Login.`;
    } else if (duplicateEmail) {
      message = `Email "${cleanEmail}" sudah terdaftar. Akun yang sudah terdaftar tidak dapat mendaftar kembali, silakan masuk melalui halaman Login.`;
    }

    return { duplicateEmail, duplicateKta, message };
  },

  async register(userData: any): Promise<any> {
    const cleanEmail = (userData.email || '').trim().toLowerCase();
    const cleanPass = (userData.password || '').trim() || '12345hw';
    const cleanNoKta = String(userData.noKta || userData.nomorKta || '').trim();
    if (!cleanEmail || !cleanEmail.includes('@')) throw new Error('Alamat email tidak valid.');

    const dupCheck = await this.checkRegistrationDuplicate(cleanEmail, cleanNoKta, true);
    if (dupCheck.duplicateEmail || dupCheck.duplicateKta) {
      throw new Error(dupCheck.message);
    }

    let finalPhoto = userData.photo || '';
    if (isBase64Image(finalPhoto)) {
      const uploaded = await uploadBase64ImageToDrive(finalPhoto, {
        prefix: 'Profil',
        folder: 'Profil',
        folderId: PROFILE_DRIVE_FOLDER_ID,
        nameHint: userData.namaLengkap || cleanEmail.split('@')[0]
      });
      finalPhoto = uploaded.isDriveUrl
        ? (getDriveDirectLink(uploaded.previewUrl || uploaded.url) || uploaded.previewUrl || uploaded.url)
        : (uploaded.url || finalPhoto);
    } else if (finalPhoto) {
      finalPhoto = getDriveDirectLink(finalPhoto) || finalPhoto;
    }

    const nowIso = new Date().toISOString();
    // New member accounts ALWAYS start as 'umum' and pending activation — only Admin / Super Admin can activate or assign roles
    const newMember: User = {
      id: userData.id || `user-${cleanEmail.replace(/[^a-zA-Z0-9]/g, '_')}`,
      email: cleanEmail,
      namaLengkap: toProperName(userData.namaLengkap || '') || userData.namaLengkap || '',
      noKta: cleanNoKta,
      tempatLahir: userData.tempatLahir || '',
      tanggalLahir: userData.tanggalLahir || '',
      jenisKelamin: userData.jenisKelamin || 'L',
      golongan: userData.golongan || 'Penghela',
      asalKwarda: userData.asalKwarda || '',
      qabilah: userData.qabilah || '',
      alamat: userData.alamat || '',
      noHp: userData.noHp || '',
      sosmed: userData.sosmed || '',
      statusPembayaran: 'Belum Bayar',
      statusAktivasi: 'Belum Aktif',
      status: 'pending',
      isVerified: false,
      role: 'umum',
      roles: ['umum'],
      activeRole: 'umum',
      upgradeRequests: [],
      photo: finalPhoto,
      pelatihan: Array.isArray(userData.pelatihan) ? userData.pelatihan : [],
      pendidikan: userData.pendidikan || '',
      updatedAt: nowIso
    };
    (newMember as any).nomorKta = cleanNoKta;
    (newMember as any).nbm = cleanNoKta;
    (newMember as any).password = cleanPass;

    updateApiUrlFromStorage();
    let syncedRemote = false;
    if (IS_API_VALID) {
      try {
        const regRes = await this.post({
          action: 'register',
          ...newMember,
          noKta: cleanNoKta,
          nomorKta: cleanNoKta,
          nbm: cleanNoKta,
          roles: JSON.stringify(['umum']),
          role: 'umum',
          isVerified: false,
          statusAktivasi: 'Belum Aktif',
          status: 'pending',
          password: cleanPass
        });
        if (regRes && regRes.error) {
          const errStr = String(regRes.error);
          if (/terdaftar|duplicate|exists|sudah ada/i.test(errStr)) {
            throw new Error(errStr);
          }
        }
        if (regRes && !regRes.error) {
          syncedRemote = true;
          if (regRes.id) newMember.id = String(regRes.id);
        }
      } catch (err: any) {
        if (err?.message && /terdaftar|duplicate|exists|sudah ada/i.test(String(err.message))) {
          throw err;
        }
        console.warn('Google Sheets register warning:', err);
      }
    }

    if (!syncedRemote) {
      await this.saveMember(newMember, { isNewRegistration: true });
    } else {
      // Update local cache cleanly without double-posting saveMember
      clearSheetsCache('members');
      try {
        const baseMembers = FULL_MEMBERS_MEMORY_CACHE
          ? [...FULL_MEMBERS_MEMORY_CACHE]
          : (() => {
              const stored = localStorage.getItem('mock_members');
              const parsed = stored ? JSON.parse(stored) : [];
              return Array.isArray(parsed) ? parsed : [];
            })();
        baseMembers.push(newMember);
        persistMembersCache(sanitizeMemberList(baseMembers), REMOTE_MEMBERS_FETCHED_AT > 0);
      } catch {}
      emitEvent('member_updated', newMember);
    }

    return {
      success: true,
      user: newMember,
      requiresActivation: true,
      message: 'Pendaftaran berhasil tersimpan. Akun Anda menunggu aktivasi oleh Admin / Super Admin.'
    };
  },

  async updateSuperAdminPassword(userObj: User, newPassword: string): Promise<{ success: boolean; message: string }> {
    const cleanPass = String(newPassword || '').trim();
    if (cleanPass.length < 5) {
      throw new Error('Password baru minimal 5 karakter.');
    }

    if (userObj.id === 'super-admin' || (userObj.email || '').trim().toLowerCase() === 'admin@hw.org') {
      try {
        localStorage.setItem('hw_super_admin_password', cleanPass);
      } catch {}
      try {
        await this.saveMember(
          {
            ...userObj,
            id: userObj.id || 'super-admin',
            email: userObj.email || 'admin@hw.org',
            role: 'superadmin',
            roles: Array.isArray(userObj.roles) && userObj.roles.length > 0 ? userObj.roles : ['superadmin'],
            password: cleanPass
          },
          { allowRoleAndActivationChange: true }
        );
      } catch (err) {
        console.warn('Super admin password spreadsheet sync warning:', err);
      }
      return { success: true, message: 'Password Super Admin berhasil diperbarui.' };
    }

    await this.saveMember(
      {
        ...userObj,
        password: cleanPass
      },
      { allowRoleAndActivationChange: false }
    );
    return { success: true, message: 'Password Super Admin berhasil diperbarui dan tersinkron ke Spreadsheet.' };
  },

  async forgotPassword(email: string): Promise<any> {
    if (!IS_API_VALID) {
      return { success: true, message: 'Instruksi reset password telah dicatat (Mode Lokal).' };
    }
    return this.post({ action: 'forgotPassword', email });
  },

  async verifyForgotPassword(
    email: string,
    noHp: string
  ): Promise<{
    success: boolean;
    password?: string;
    user?: Partial<User>;
    message?: string;
    source?: 'spreadsheet' | 'fallback';
  }> {
    const cleanEmail = String(email || '').trim().toLowerCase();
    const rawPhone = String(noHp || '').trim();
    const normalizePhone = (val: unknown): string => {
      let digits = String(val ?? '').replace(/[^0-9]/g, '');
      if (!digits) return '';
      if (digits.startsWith('0062')) digits = '62' + digits.slice(4);
      else if (digits.startsWith('0')) digits = '62' + digits.slice(1);
      else if (digits.startsWith('8')) digits = '62' + digits;
      return digits;
    };

    const normInputPhone = normalizePhone(rawPhone);
    if (!cleanEmail || !rawPhone) {
      return {
        success: false,
        message: 'Silakan isi Email aktif dan Nomor WhatsApp aktif yang terdaftar.'
      };
    }
    if (normInputPhone.length < 9) {
      return {
        success: false,
        message: 'Format Nomor WhatsApp tidak valid. Masukkan minimal 9 digit nomor aktif.'
      };
    }

    const isPrivilegedAccount = (m: any): boolean => {
      if (!m) return false;
      const mEmail = String(m.email || '').trim().toLowerCase();
      const mId = String(m.id || '').trim().toLowerCase();
      if (
        mEmail === 'admin@hw.org' ||
        mEmail === 'medkom@hwjateng.com' ||
        mEmail === 'diklat@hwjateng.com' ||
        mId === 'super-admin' ||
        mId === '1777209184010'
      ) {
        return true;
      }
      const roles = Array.isArray(m.roles) ? m.roles : m.role ? [m.role] : [];
      return roles.some((r: any) => {
        const s = String(r || '').trim().toLowerCase();
        return s === 'admin' || s === 'admin_pandu' || s === 'admin_bendahara' || s === 'superadmin' || s === 'admin_diklat' || s === 'diklat';
      });
    };

    updateApiUrlFromStorage();
    if (IS_API_VALID) {
      try {
        const res: any = await postSheetsApi(
          { action: 'verifyForgotPassword', email: cleanEmail, noHp: rawPhone },
          12000
        );
        if (res && res.success && res.password) {
          return {
            success: true,
            password: String(res.password).trim(),
            user: res.user,
            source: 'spreadsheet'
          };
        }
        if (res && res.error) {
          const errStr = String(res.error);
          if (!errStr.toLowerCase().includes('action not found')) {
            return { success: false, message: errStr };
          }
        }
      } catch (err: any) {
        const msg = String(err?.message || '');
        const isMissingAction =
          msg.toLowerCase().includes('action not found') ||
          msg.toLowerCase().includes('belum tersedia') ||
          msg.toLowerCase().includes('verifyforgotpassword');
        if (!isMissingAction) {
          return {
            success: false,
            message: msg || 'Email atau Nomor WhatsApp tidak cocok dengan database anggota.'
          };
        }
      }
    }

    // Fallback when Apps Script is offline or hasn't been redeployed with verifyForgotPassword yet
    const members = await this.getMembers(true);
    const matched = members.find((m: any) => {
      if (!m) return false;
      const mEmail = String(m.email || '').trim().toLowerCase();
      const mId = String(m.id || '').trim().toLowerCase();
      const mPhone = normalizePhone(m.noHp || m.noWa || m.telepon || m.nohp || '');
      const emailOk = mEmail === cleanEmail || mId === cleanEmail;
      const phoneOk = Boolean(mPhone && mPhone.length >= 9 && mPhone === normInputPhone);
      return emailOk && phoneOk;
    });

    if (!matched) {
      return {
        success: false,
        message: 'Email dan Nomor WhatsApp tidak cocok atau belum terdaftar di database anggota.'
      };
    }

    if (isPrivilegedAccount(matched)) {
      return {
        success: false,
        message: 'Akun Admin/Super Admin tidak dapat dicek lewat formulir publik. Silakan hubungi Super Admin / Medkom HW Jateng.'
      };
    }

    // Check local cache for any password previously saved on this browser
    let savedPass = String((matched as any).password || '').trim();
    if (!savedPass) {
      try {
        const ovStr = localStorage.getItem('member_custom_edits');
        if (ovStr) {
          const ov = JSON.parse(ovStr) || {};
          const cand = ov[String(matched.id)] || ov[cleanEmail];
          if (cand && cand.password) savedPass = String(cand.password).trim();
        }
      } catch {}
    }
    if (!savedPass || savedPass === 'adnimku' || savedPass === 'admin') {
      savedPass = '12345hw';
    }

    return {
      success: true,
      password: savedPass,
      user: matched,
      source: 'fallback'
    };
  },

  async resetMemberPassword(
    email: string,
    noHp: string,
    newPassword: string
  ): Promise<{
    success: boolean;
    password?: string;
    user?: Partial<User>;
    message: string;
  }> {
    const cleanEmail = String(email || '').trim().toLowerCase();
    const rawPhone = String(noHp || '').trim();
    const cleanNewPass = String(newPassword || '').trim();

    if (!cleanEmail || !rawPhone) {
      throw new Error('Email aktif dan Nomor WhatsApp aktif wajib diisi untuk verifikasi.');
    }
    if (cleanNewPass.length < 5) {
      throw new Error('Password baru minimal 5 karakter.');
    }
    if (cleanNewPass.length > 64) {
      throw new Error('Password baru maksimal 64 karakter.');
    }

    const normalizePhone = (val: unknown): string => {
      let digits = String(val ?? '').replace(/[^0-9]/g, '');
      if (!digits) return '';
      if (digits.startsWith('0062')) digits = '62' + digits.slice(4);
      else if (digits.startsWith('0')) digits = '62' + digits.slice(1);
      else if (digits.startsWith('8')) digits = '62' + digits;
      return digits;
    };
    const normInputPhone = normalizePhone(rawPhone);
    if (normInputPhone.length < 9) {
      throw new Error('Format Nomor WhatsApp tidak valid.');
    }

    const syncLocalPasswordCache = (targetId: string, targetEmail: string, updatedPass: string) => {
      try {
        const stored = localStorage.getItem('mock_members');
        if (stored) {
          const parsed = JSON.parse(stored);
          if (Array.isArray(parsed)) {
            const next = parsed.map((m: any) => {
              const mId = String(m?.id || '').trim();
              const mEmail = String(m?.email || '').trim().toLowerCase();
              if ((targetId && mId === targetId) || (targetEmail && mEmail === targetEmail)) {
                return { ...m, password: updatedPass, updatedAt: new Date().toISOString() };
              }
              return m;
            });
            safeStorageSet('mock_members', next);
          }
        }
      } catch {}
      if (FULL_MEMBERS_MEMORY_CACHE) {
        FULL_MEMBERS_MEMORY_CACHE = FULL_MEMBERS_MEMORY_CACHE.map((m: any) => {
          const mId = String(m?.id || '').trim();
          const mEmail = String(m?.email || '').trim().toLowerCase();
          if ((targetId && mId === targetId) || (targetEmail && mEmail === targetEmail)) {
            return { ...m, password: updatedPass, updatedAt: new Date().toISOString() };
          }
          return m;
        });
      }
      clearSheetsCache('members');
    };

    updateApiUrlFromStorage();
    if (IS_API_VALID) {
      try {
        const res: any = await postSheetsApi(
          {
            action: 'resetMemberPassword',
            email: cleanEmail,
            noHp: rawPhone,
            newPassword: cleanNewPass
          },
          15000
        );
        if (res && res.success) {
          syncLocalPasswordCache(String(res.user?.id || ''), cleanEmail, cleanNewPass);
          return {
            success: true,
            password: cleanNewPass,
            user: res.user,
            message: res.message || 'Password berhasil diubah dan tersimpan realtime di Spreadsheet.'
          };
        }
        if (res && res.error && !String(res.error).toLowerCase().includes('action not found')) {
          throw new Error(String(res.error));
        }
      } catch (err: any) {
        const msg = String(err?.message || '');
        const isMissingAction =
          msg.toLowerCase().includes('action not found') ||
          msg.toLowerCase().includes('belum tersedia') ||
          msg.toLowerCase().includes('resetmemberpassword');
        if (!isMissingAction) {
          throw err;
        }
      }
    }

    // Realtime fallback via existing saveMember action (writes password column directly to Users sheet)
    const members = await this.getMembers(true);
    const matched = members.find((m: any) => {
      if (!m) return false;
      const mEmail = String(m.email || '').trim().toLowerCase();
      const mId = String(m.id || '').trim().toLowerCase();
      const mPhone = normalizePhone(m.noHp || m.noWa || m.telepon || m.nohp || '');
      return (mEmail === cleanEmail || mId === cleanEmail) && Boolean(mPhone && mPhone.length >= 9 && mPhone === normInputPhone);
    });

    if (!matched) {
      throw new Error('Verifikasi gagal: Email dan Nomor WhatsApp tidak cocok dengan data anggota.');
    }

    const roles = Array.isArray(matched.roles) ? matched.roles : matched.role ? [matched.role] : [];
    const isPriv =
      cleanEmail === 'admin@hw.org' ||
      cleanEmail === 'medkom@hwjateng.com' ||
      cleanEmail === 'diklat@hwjateng.com' ||
      roles.some((r: any) => ['admin', 'admin_pandu', 'admin_bendahara', 'superadmin', 'admin_diklat', 'diklat'].includes(String(r || '').toLowerCase()));
    if (isPriv) {
      throw new Error('Password akun Admin/Super Admin tidak dapat diubah lewat formulir publik.');
    }

    await this.saveMember(
      {
        ...matched,
        password: cleanNewPass
      },
      { allowRoleAndActivationChange: false }
    );
    syncLocalPasswordCache(String(matched.id || ''), cleanEmail, cleanNewPass);

    return {
      success: true,
      password: cleanNewPass,
      user: matched,
      message: 'Password baru berhasil disimpan realtime ke Spreadsheet.'
    };
  },

  // --- MATERI ---
  mapMateri(data: any): Materi {
    if (!data || typeof data !== 'object') {
      return { id: String(Date.now()), judul: '', konten: '', kategori: 'umum', tanggal: '' };
    }
    return {
      id: String(data.id || data.ID || data._id || Math.random()),
      judul: String(data.judul || data.Judul || data.title || data.nama || ''),
      konten: String(data.konten || data.Konten || data.description || data.deskripsi || ''),
      kategori: String(data.kategori || data.Kategori || data.category || 'umum').toLowerCase(),
      tanggal: String(data.tanggal || data.Tanggal || data.date || ''),
      coverImage: String(data.coverImage || data.coverimage || data.CoverImage || data.image || ''),
      linkExternal: String(data.linkExternal || data.linkexternal || data.LinkExternal || ''),
      driveUrl: String(data.driveUrl || data.driveurl || data.DriveUrl || ''),
      pemateri: data.pemateri || data.Pemateri,
      orgCode: data.orgCode || data.orgcode,
      kategoriMateri: data.kategoriMateri || data.kategorimateri,
      source: data.source
    };
  },

  getMockMateri(): Materi[] {
    return [
      {
        id: 'materi-1',
        judul: 'Sejarah Hizbul Wathan',
        konten: 'Hizbul Wathan didirikan oleh KH Ahmad Dahlan pada tahun 1918 di Yogyakarta. Organisasi ini berfokus pada pembentukan karakter pemuda muslim melalui kegiatan kepanduan.',
        kategori: 'umum',
        tanggal: new Date().toISOString(),
        coverImage: 'https://upload.wikimedia.org/wikipedia/id/b/ba/Logo_Hizbul_Wathan.png'
      },
      {
        id: 'materi-2',
        judul: 'Undang-Undang Pandu HW',
        konten: '1. Pandu HW itu dapat dipercaya. 2. Pandu HW itu setia dan teguh hati. 3. Pandu HW itu siap menolong dan berjasa.',
        kategori: 'umum',
        tanggal: new Date().toISOString(),
        coverImage: 'https://upload.wikimedia.org/wikipedia/id/b/ba/Logo_Hizbul_Wathan.png'
      },
      {
        id: 'materi-3',
        judul: 'Materi Jati 1: Dasar Kepemimpinan',
        konten: 'Karakter pemimpin dalam HW harus memiliki sifat Siddiq, Amanah, Tabligh, dan Fathonah.',
        kategori: 'jati1',
        tanggal: new Date().toISOString(),
        coverImage: 'https://upload.wikimedia.org/wikipedia/id/b/ba/Logo_Hizbul_Wathan.png'
      }
    ];
  },

  async getMateri(role?: string): Promise<Materi[]> {
    const roleKey = role || 'semua';
    return cachedFetch(`materi_${roleKey}`, async () => {
      let deletedIds: string[] = [];
      try {
        const dStr = localStorage.getItem('hw_deleted_materi_ids');
        if (dStr) deletedIds = JSON.parse(dStr).map(String);
      } catch {}

      const map = new Map<string, Materi>();

      // 1. Seed defaults
      const baseDefaults = Array.isArray(INITIAL_SPREADSHEET_DATA.materi) ? INITIAL_SPREADSHEET_DATA.materi : [];
      [...baseDefaults, ...EXTRA_DEFAULT_MATERI].forEach((m: any) => {
        const mapped = this.mapMateri(m);
        if (!deletedIds.includes(String(mapped.id))) {
          map.set(String(mapped.id), mapped);
        }
      });

      // 2. LocalStorage materi
      try {
        const stored = localStorage.getItem('materi');
        if (stored) {
          const parsed = JSON.parse(stored);
          if (Array.isArray(parsed)) {
            parsed.forEach((m: any) => {
              const mapped = this.mapMateri(m);
              if (mapped.judul && !deletedIds.includes(String(mapped.id))) {
                map.set(String(mapped.id), mapped);
              }
            });
          }
        }
      } catch {}

      // 3. Merge Kwarda/PTMA materi cache
      const mergeKwardaMateriItems = (items: any[]) => {
        if (!Array.isArray(items)) return;
        items.forEach((om: any) => {
          if (!om || !om.namaMateri) return;
          const id = String(om.id);
          if (deletedIds.includes(id)) return;
          const approval = resolveEffectiveMateriApproval(om);
          map.set(id, {
            id,
            judul: om.namaMateri,
            konten: om.keterangan || `Materi ${om.kategoriMateri || ''}`,
            kategori: om.orgCode && Number(om.orgCode) >= 36 ? 'ptma' : 'kwarda',
            tanggal: om.createdAt || om.updatedAt || new Date().toISOString(),
            coverImage: 'https://upload.wikimedia.org/wikipedia/id/b/ba/Logo_Hizbul_Wathan.png',
            driveUrl: om.linkDrive || '',
            pemateri: om.pemateri,
            orgCode: om.orgCode,
            kategoriMateri: om.kategoriMateri,
            source: 'kwarda_ptma',
            approvalStatus: approval.approvalStatus,
            approvedAt: approval.approvedAt,
            approvedBy: approval.approvedBy,
            rejectionNote: approval.rejectionNote
          });
        });
      };

      try {
        const oStr = localStorage.getItem('hw_kwarda_ptma_materi');
        if (oStr) {
          mergeKwardaMateriItems(JSON.parse(oStr));
        }
      } catch {}

      // 4. Fetch from Google Spreadsheet if active (both Materi & KwardaPtma_Materi)
      updateApiUrlFromStorage();
      if (IS_API_VALID) {
        const [remote, remoteKwardaMateri] = await Promise.all([
          fetchSheetsApi('getMateri', { role: 'semua' }, 8000),
          fetchSheetsApi('getKwardaPtmaData', { type: 'materi' }, 8000).catch(() => null)
        ]);
        let listData: any[] = [];
        if (Array.isArray(remote)) listData = remote;
        else if (remote && Array.isArray(remote.data)) listData = remote.data;
        else if (remote && Array.isArray(remote.materi)) listData = remote.materi;

        if (listData.length > 0) {
          listData.forEach(item => {
            const mapped = this.mapMateri(item);
            if (mapped.judul && !deletedIds.includes(String(mapped.id))) {
              map.set(String(mapped.id), mapped);
            }
          });
        }

        if (Array.isArray(remoteKwardaMateri) && remoteKwardaMateri.length > 0) {
          safeStorageSet('hw_kwarda_ptma_materi', remoteKwardaMateri);
          mergeKwardaMateriItems(remoteKwardaMateri);
        }
      }

      const fullList = Array.from(map.values());
      safeStorageSet('materi', fullList);

      const isAdminRoleQuery = role === 'admin' || role === 'superadmin';
      return fullList.filter(m => {
        // Materi dari Kwarda/PTMA hanya tayang ke anggota/publik setelah disetujui (approved) oleh Admin
        if (!isAdminRoleQuery && (m.source === 'kwarda_ptma' || m.orgCode)) {
          const st = m.approvalStatus || 'approved';
          if (st !== 'approved') return false;
        }
        if (!role || role === 'semua' || role === 'admin' || role === 'superadmin' || role === 'all') return true;
        const k = String(m.kategori || '').toLowerCase().trim().replace(/[\s_-]+/g, '');
        const r = String(role).toLowerCase().trim().replace(/[\s_-]+/g, '');
        return k === r || k.includes(r) || r.includes(k);
      });
    }, 20000);
  },

  async restoreDefaultMateri(): Promise<Materi[]> {
    clearSheetsCache('materi');
    try {
      localStorage.removeItem('hw_deleted_materi_ids');
    } catch {}

    const baseDefaults = Array.isArray(INITIAL_SPREADSHEET_DATA.materi) ? INITIAL_SPREADSHEET_DATA.materi : [];
    const restored: Materi[] = [];
    [...baseDefaults, ...EXTRA_DEFAULT_MATERI].forEach((m: any, idx: number) => {
      if (!m || !m.judul) return;
      const mapped = this.mapMateri({ ...m, id: m.id || `materi-default-${idx}` });
      if (!restored.some(r => r.id === mapped.id || r.judul === mapped.judul)) {
        restored.push(mapped);
      }
    });

    safeStorageSet('materi', restored);

    if (IS_API_VALID) {
      Promise.allSettled(restored.slice(0, 30).map(item => this.post({ action: 'saveMateri', ...item }))).catch(() => {});
    }

    emitEvent('materi_updated', restored);
    return restored;
  },

  async detectAllStoredMateri(): Promise<{
    allMateri: Materi[];
    total: number;
    categories: Record<string, number>;
    sources: Record<string, number>;
    timestamp: string;
  }> {
    clearSheetsCache('materi');
    const all = await this.getMateri('semua');
    const categories: Record<string, number> = {};
    const sources: Record<string, number> = {
      'Spreadsheet Materi': 0,
      'Kwarda & PTMA': 0,
      'Kurikulum Standar HW': 0,
      'Konten Web / Lainnya': 0
    };

    all.forEach(m => {
      const kat = m.kategori || 'umum';
      categories[kat] = (categories[kat] || 0) + 1;
      if (m.source === 'kwarda_ptma' || m.orgCode) {
        sources['Kwarda & PTMA']++;
      } else if (String(m.id).startsWith('materi-default-') || String(m.id).startsWith('mat-')) {
        sources['Kurikulum Standar HW']++;
      } else {
        sources['Spreadsheet Materi']++;
      }
    });

    return {
      allMateri: all,
      total: all.length,
      categories,
      sources,
      timestamp: new Date().toISOString()
    };
  },

  subscribeToMateri(callback: (materi: Materi[]) => void): () => void {
    this.getMateri('semua').then(callback).catch(() => callback([]));
    const handler = () => {
      clearSheetsCache('materi');
      this.getMateri('semua').then(callback).catch(() => {
        try {
          const stored = localStorage.getItem('materi');
          if (stored) {
            const parsed = JSON.parse(stored)
              .map((m: any) => this.mapMateri(m))
              .filter((m: Materi) => !(m.source === 'kwarda_ptma' || m.orgCode) || (m.approvalStatus || 'approved') === 'approved');
            callback(parsed);
          }
        } catch {}
      });
    };
    if (typeof window !== 'undefined') window.addEventListener('materi_updated', handler);
    return () => {
      if (typeof window !== 'undefined') window.removeEventListener('materi_updated', handler);
    };
  },

  async saveMateri(materi: any): Promise<any> {
    clearSheetsCache('materi');
    const rawId = materi.id ? String(materi.id) : `materi-${Date.now()}`;
    const normKat = normalizeTrainingKey(materi.kategori) || (materi.kategori || 'umum').toLowerCase().trim();
    let coverImg = materi.coverImage || materi.coverimage || 'https://upload.wikimedia.org/wikipedia/id/b/ba/Logo_Hizbul_Wathan.png';
    if (isBase64Image(coverImg)) {
      const uploaded = await uploadBase64ImageToDrive(coverImg, {
        prefix: 'Materi',
        folder: 'Materi',
        nameHint: materi.judul || rawId
      });
      coverImg = uploaded.url || coverImg;
    }
    const itemData = cleanData({
      ...materi,
      id: rawId,
      kategori: normKat,
      driveUrl: materi.driveUrl || materi.driveurl || '',
      coverImage: coverImg,
      linkExternal: materi.linkExternal || materi.linkexternal || ''
    });

    try {
      const dStr = localStorage.getItem('hw_deleted_materi_ids');
      if (dStr) {
        const filtered = JSON.parse(dStr).filter((id: string) => id !== rawId);
        safeStorageSet('hw_deleted_materi_ids', filtered);
      }
    } catch {}

    try {
      const stored = localStorage.getItem('materi') || '[]';
      let list: Materi[] = JSON.parse(stored);
      if (!Array.isArray(list)) list = [];
      const idx = list.findIndex(m => String(m.id) === rawId);
      if (idx >= 0) list[idx] = { ...list[idx], ...itemData } as Materi;
      else list.unshift(itemData as Materi);
      safeStorageSet('materi', list);
    } catch {}

    emitEvent('materi_updated');

    updateApiUrlFromStorage();
    if (IS_API_VALID) {
      try {
        const res = await this.post({
          action: 'saveMateri',
          ...itemData,
          driveurl: itemData.driveUrl,
          coverimage: itemData.coverImage,
          linkexternal: itemData.linkExternal
        });
        return { success: true, data: itemData, spreadsheetSynced: true, ...res };
      } catch (err) {
        console.warn('Sheets saveMateri warning:', err);
      }
    }

    return { success: true, data: itemData };
  },

  async deleteMateri(id: string): Promise<any> {
    clearSheetsCache('materi');
    const strId = String(id);
    try {
      const dStr = localStorage.getItem('hw_deleted_materi_ids');
      const deletedIds = dStr ? JSON.parse(dStr) : [];
      if (!deletedIds.includes(strId)) {
        deletedIds.push(strId);
        safeStorageSet('hw_deleted_materi_ids', deletedIds);
      }
    } catch {}

    try {
      const stored = localStorage.getItem('materi') || '[]';
      const list = JSON.parse(stored);
      if (Array.isArray(list)) {
        safeStorageSet('materi', list.filter((m: any) => String(m.id) !== strId));
      }
    } catch {}

    emitEvent('materi_updated');

    updateApiUrlFromStorage();
    if (IS_API_VALID) {
      try {
        await this.post({ action: 'deleteMateri', id: strId });
      } catch (err) {
        console.warn('Sheets deleteMateri warning:', err);
      }
    }
    return { success: true };
  },

  // --- MEMBERS ---
  getCachedMembersSync(): User[] {
    if (FULL_MEMBERS_MEMORY_CACHE && FULL_MEMBERS_MEMORY_CACHE.length > 0) {
      return FULL_MEMBERS_MEMORY_CACHE;
    }
    try {
      // Only return localStorage cache if it came from a verified live Spreadsheet sync (never partial 188 seed)
      const isRemoteSynced = localStorage.getItem(MEMBERS_REMOTE_SYNCED_KEY) === 'true';
      if (!isRemoteSynced && IS_API_VALID) {
        return [];
      }
      const stored = localStorage.getItem('mock_members');
      if (stored) {
        const parsed = JSON.parse(stored);
        if (Array.isArray(parsed) && parsed.length > 0) {
          const clean = sanitizeMemberList(applyMemberListOverrides(parsed.map((m: any) => this.mapUser(m))));
          if (clean.length > 0) {
            FULL_MEMBERS_MEMORY_CACHE = clean;
          }
          return clean;
        }
      }
    } catch {}
    return [];
  },

  hasSyncedRemoteMembers(): boolean {
    return REMOTE_MEMBERS_FETCHED_AT > 0;
  },

  async getMembers(forceRefresh = false): Promise<User[]> {
    const fetcher = async () => {
      let deletedMemberIds: string[] = [];
      try {
        const dStr = localStorage.getItem('hw_deleted_member_ids');
        if (dStr) deletedMemberIds = JSON.parse(dStr).map(String);
      } catch {}

      const memberMap = new Map<string, any>();
      const addMemberToMap = (m: any) => {
        if (!m) return;
        const name = (m.namaLengkap || m.nama || '').trim();
        if (!isValidMemberName(name)) return;
        const idStr = m.id ? String(m.id).trim() : '';
        if (idStr && deletedMemberIds.includes(idStr)) return;
        const emailKey = m.email ? m.email.toLowerCase().trim() : '';
        const key = idStr || (emailKey ? `email:${emailKey}` : `name:${name.toLowerCase()}`);
        const prev = memberMap.get(key) || {};
        memberMap.set(key, { ...prev, ...m });
      };

      // 1. Seed master members
      getMasterMembersList().forEach(addMemberToMap);

      // 2. Existing in-memory or LocalStorage members
      if (FULL_MEMBERS_MEMORY_CACHE && FULL_MEMBERS_MEMORY_CACHE.length > 0) {
        FULL_MEMBERS_MEMORY_CACHE.forEach(addMemberToMap);
      } else {
        try {
          const stored = localStorage.getItem('mock_members');
          if (stored) {
            const parsed = JSON.parse(stored);
            if (Array.isArray(parsed)) parsed.forEach(addMemberToMap);
          }
        } catch {}
      }

      // 3. Google Spreadsheet getMembers (generous timeout + 1 retry for 3,000+ rows)
      updateApiUrlFromStorage();
      let syncedFromRemote = false;
      if (IS_API_VALID) {
        let shouldSyncSettings = forceRefresh || REMOTE_MEMBERS_FETCHED_AT === 0;
        try {
          if (
            !shouldSyncSettings &&
            (!localStorage.getItem(PANDU_ADMINS_LOCAL_KEY) ||
              !localStorage.getItem(BENDAHARA_ADMINS_LOCAL_KEY) ||
              !localStorage.getItem(PELATIH_QABILAH_LOCAL_KEY))
          ) {
            shouldSyncSettings = true;
          }
        } catch {}
        const [remoteFirst] = await Promise.all([
          fetchSheetsApi('getMembers', {}, 28000),
          shouldSyncSettings ? this.getSettings().catch(() => null) : Promise.resolve(null)
        ]);
        let remote = remoteFirst;
        if (!remote) {
          remote = await fetchSheetsApi('getMembers', {}, 30000);
        }
        let remoteList: any[] = [];
        if (Array.isArray(remote)) remoteList = remote;
        else if (remote && Array.isArray(remote.data)) remoteList = remote.data;
        else if (remote && Array.isArray(remote.members)) remoteList = remote.members;

        if (remoteList.length > 0) {
          syncedFromRemote = true;
          REMOTE_MEMBERS_FETCHED_AT = Date.now();
          // Prune stale local member_custom_edits when Spreadsheet has newer or equal updatedAt
          let storedOverrides: Record<string, any> = {};
          let overridesModified = false;
          try {
            const ovStr = localStorage.getItem('member_custom_edits');
            if (ovStr) storedOverrides = JSON.parse(ovStr) || {};
          } catch {}

          remoteList.forEach(raw => {
            const mapped = this.mapUser(raw);
            if (!deletedMemberIds.includes(String(mapped.id))) {
              addMemberToMap(mapped);
              const remoteTs = Date.parse(String((mapped as any).updatedAt || '')) || 0;
              if (remoteTs > 0) {
                const mId = String(mapped.id || '').trim();
                const mIdClean = mId.replace(/^user-/, '');
                const mEmail = mapped.email ? mapped.email.toLowerCase().trim() : '';
                [mId, mIdClean, mIdClean ? `user-${mIdClean}` : '', mEmail].filter(Boolean).forEach(k => {
                  const ov = storedOverrides[k];
                  if (ov) {
                    const ovTs = Date.parse(String(ov.updatedAt || '')) || 0;
                    if (remoteTs >= ovTs) {
                      delete storedOverrides[k];
                      overridesModified = true;
                    }
                  }
                });
              }
            }
          });

          if (overridesModified) {
            safeStorageSet('member_custom_edits', storedOverrides);
            invalidateMemberOverridesCache();
          }
        }
      }

      const finalResult = sanitizeMemberList(
        applyMemberListOverrides(Array.from(memberMap.values()).map(m => this.mapUser(m)))
      ).map((m: any) => {
        if (!m || typeof m !== 'object') return m;
        const copy = { ...m };
        if (copy._needsEmailNameResolution) {
          copy._rawWasAnggotaHw = true;
          delete copy._needsEmailNameResolution;
        }
        return copy;
      });

      // Persist full dataset in memory and compact non-truncated dataset in localStorage
      if (syncedFromRemote || !FULL_MEMBERS_MEMORY_CACHE || finalResult.length >= FULL_MEMBERS_MEMORY_CACHE.length) {
        persistMembersCache(finalResult, syncedFromRemote);
      }

      if (syncedFromRemote) {
        emitEvent('member_updated');
      }

      return FULL_MEMBERS_MEMORY_CACHE || finalResult;
    };

    if (forceRefresh) {
      clearSheetsCache('members');
      const existingInFlight = IN_FLIGHT_PROMISES.get('members');
      if (existingInFlight) {
        return existingInFlight;
      }
      const p = fetcher().then(data => {
        MEMORY_CACHE.set('members', { data, timestamp: Date.now() });
        IN_FLIGHT_PROMISES.delete('members');
        return data;
      }).catch(err => {
        IN_FLIGHT_PROMISES.delete('members');
        throw err;
      });
      IN_FLIGHT_PROMISES.set('members', p);
      return p;
    }
    return cachedFetch('members', fetcher, 15000);
  },

  async saveMember(userData: any, options: SaveMemberOptions = {}): Promise<any> {
    clearSheetsCache('members');
    invalidateMemberOverridesCache();
    invalidateMasterMembersCache();

    const actor = useAuthStore.getState().user;
    const actorIsAdmin = canManageMemberRoles(actor);
    const actorIsSuperAdmin = isSuperAdminUser(actor);
    const canModifyProtectedFields = Boolean(options.allowRoleAndActivationChange && actorIsAdmin);
    const canGrantTrainingRole = Boolean(options.allowTrainingRoleGrant && (actorIsAdmin || isPanduAdminUser(actor)));
    const canRevokeTrainingRole = Boolean(options.allowTrainingRoleRevoke && (actorIsAdmin || isPanduAdminUser(actor)));
    const isNewRegistration = Boolean(options.isNewRegistration);

    const resolvedSaveName = resolveMemberDisplayName(
      userData.namaLengkap || userData.nama,
      userData.email
    );
    const properName = toProperName(resolvedSaveName);
    const rawId =
      userData.id !== undefined && userData.id !== null && String(userData.id).trim() !== ''
        ? String(userData.id).trim()
        : userData.email
        ? `user-${userData.email.toLowerCase().replace(/[^a-zA-Z0-9]/g, '_')}`
        : `user-${Date.now()}`;

    // Look up existing authoritative member record in cache so non-admin saves can NEVER mutate roles or activation
    const cachedList = FULL_MEMBERS_MEMORY_CACHE
      ? [...FULL_MEMBERS_MEMORY_CACHE]
      : (() => {
          try {
            const stored = localStorage.getItem('mock_members');
            const parsed = stored ? JSON.parse(stored) : [];
            return Array.isArray(parsed) ? parsed : [];
          } catch {
            return [];
          }
        })();

    const cleanEmailLookup =
      userData.email && !String(userData.email).startsWith('member_') && !String(userData.email).startsWith('user_')
        ? String(userData.email).toLowerCase().trim()
        : '';
    const prevEmailLookup = userData.previousEmail ? String(userData.previousEmail).toLowerCase().trim() : '';

    const existingMember = cachedList.find((m: any) => {
      if (!m) return false;
      const mId = m.id ? String(m.id).trim() : '';
      const mEmail =
        m.email && !String(m.email).startsWith('member_') && !String(m.email).startsWith('user_')
          ? String(m.email).toLowerCase().trim()
          : '';
      return (rawId && mId === rawId) || (cleanEmailLookup && mEmail === cleanEmailLookup) || (prevEmailLookup && mEmail === prevEmailLookup);
    });

    let effectiveRolesInput: any;
    let effectivePrimaryRoleInput: any;
    let effectiveActiveRole: any;
    let effectiveIsVerified: boolean;
    let effectiveStatusAktivasi: string;
    let effectiveStatus: string;

    if (canModifyProtectedFields || canRevokeTrainingRole) {
      // Authorized Admin / Super Admin role & activation edit (or training participant deletion revocation)
      const requestedRoles = parseRolesField(userData.roles, userData.role);
      const existingRoles = existingMember ? parseRolesField(existingMember.roles, existingMember.role) : [];
      // Defense-in-depth: only Super Admin may grant or escalate admin / admin_pandu / admin_bendahara / superadmin roles
      const safeRequestedRoles = actorIsSuperAdmin
        ? requestedRoles
        : requestedRoles.filter(r => {
            if (r === 'superadmin') return existingRoles.includes('superadmin');
            if (r === 'admin') return existingRoles.includes('admin');
            if (r === 'admin_pandu') return existingRoles.includes('admin_pandu');
            if (r === 'admin_bendahara') return existingRoles.includes('admin_bendahara');
            return true;
          });
      effectiveRolesInput = safeRequestedRoles.length > 0 ? safeRequestedRoles : ['umum'];
      effectivePrimaryRoleInput =
        userData.role && safeRequestedRoles.includes(userData.role) ? userData.role : effectiveRolesInput[0];
      effectiveIsVerified =
        userData.isVerified !== undefined
          ? Boolean(userData.isVerified)
          : existingMember?.isVerified !== undefined
          ? Boolean(existingMember.isVerified)
          : false;
      effectiveStatusAktivasi =
        userData.statusAktivasi || (effectiveIsVerified ? 'Aktif' : 'Belum Aktif');
      effectiveStatus =
        userData.status || (effectiveIsVerified ? 'approved' : 'pending');
      effectiveActiveRole =
        userData.activeRole && effectiveRolesInput.includes(userData.activeRole)
          ? userData.activeRole
          : effectivePrimaryRoleInput;
    } else if (canGrantTrainingRole) {
      // Registered/approved training participant: preserve existing authoritative roles and safely add granted training role(s)
      const rawGrantList: string[] = Array.isArray((userData as any)._grantedTrainingRoles)
        ? (userData as any)._grantedTrainingRoles
        : [];
      const singleGrant = (userData as any)._grantedTrainingRole ? [String((userData as any)._grantedTrainingRole)] : [];
      const candidateGrants = [...rawGrantList, ...singleGrant]
        .map((r) => normalizeTrainingKey(r))
        .filter((r) => TRAINING_ROLE_KEYS.has(r));
      const rolesToGrant = candidateGrants.length > 0 ? Array.from(new Set(candidateGrants)) : ['jati1'];

      const merged = mergeMemberWithTrainingRoles(
        {
          ...(existingMember || {}),
          role: existingMember?.role ?? userData.role,
          roles: existingMember?.roles ?? userData.roles,
          activeRole: existingMember?.activeRole ?? userData.activeRole,
          pelatihan: userData.pelatihan ?? existingMember?.pelatihan,
          statusAktivasi: existingMember?.statusAktivasi,
          status: existingMember?.status,
          isVerified: existingMember?.isVerified
        },
        rolesToGrant
      );

      effectiveRolesInput = merged.roles;
      effectivePrimaryRoleInput = merged.role;
      effectiveActiveRole = merged.activeRole;
      effectiveIsVerified = true;
      effectiveStatusAktivasi = 'Aktif';
      effectiveStatus = 'approved';
    } else if (isNewRegistration && !existingMember) {
      // New self-registration ALWAYS starts as 'umum' & pending activation
      effectiveRolesInput = ['umum'];
      effectivePrimaryRoleInput = 'umum';
      effectiveActiveRole = 'umum';
      effectiveIsVerified = false;
      effectiveStatusAktivasi = 'Belum Aktif';
      effectiveStatus = 'pending';
    } else {
      // Non-admin save (profile update, photo update, training sync, etc.):
      // STRICTLY preserve existing authoritative roles & activation status — never allow self-escalation!
      const authSource = existingMember || (actor && (String(actor.id) === rawId || (cleanEmailLookup && String(actor.email || '').toLowerCase().trim() === cleanEmailLookup)) ? actor : null);
      effectiveRolesInput = authSource ? parseRolesField(authSource.roles, authSource.role) : ['umum'];
      effectivePrimaryRoleInput = authSource?.role && isValidMemberRole(authSource.role) ? authSource.role : effectiveRolesInput[0];
      effectiveActiveRole =
        authSource?.activeRole && effectiveRolesInput.includes(authSource.activeRole)
          ? authSource.activeRole
          : effectivePrimaryRoleInput;
      effectiveIsVerified = authSource?.isVerified !== undefined ? Boolean(authSource.isVerified) : false;
      effectiveStatusAktivasi = authSource?.statusAktivasi || (effectiveIsVerified ? 'Aktif' : 'Belum Aktif');
      effectiveStatus = authSource?.status || (effectiveIsVerified ? 'approved' : 'pending');
    }

    const synced = syncRolesAndPelatihan(effectiveRolesInput, userData.pelatihan ?? existingMember?.pelatihan ?? [], effectivePrimaryRoleInput, true);
    const primaryRole = synced.primaryRole;

    // Track Admin Pandu registry so appointed Admin Pandu persists in Spreadsheet Settings
    // even when deployed Code.gs has not yet added 'admin_pandu' to VALID_ROLES_MAP
    const currentPanduRegistry = readLocalPanduAdminAccounts();
    const currentBendaharaRegistry = readLocalBendaharaAdminAccounts();
    const rawIdCleanLookup = String(rawId || '').trim().replace(/^user-/, '');
    const matchesPanduTarget = (entry: PanduAdminEntry) => {
      const eId = String(entry.id || '').trim();
      const eIdClean = eId.replace(/^user-/, '');
      const eEmail = String(entry.email || '').trim().toLowerCase();
      return Boolean(
        (rawId && eId && (eId === rawId || (rawIdCleanLookup && eIdClean === rawIdCleanLookup))) ||
          (cleanEmailLookup && eEmail && eEmail === cleanEmailLookup) ||
          (prevEmailLookup && eEmail && eEmail === prevEmailLookup)
      );
    };
    const wasPanduInRegistry = currentPanduRegistry.some(matchesPanduTarget);
    const hasPanduAdminRole =
      (synced.roles.includes('admin_pandu') || primaryRole === 'admin_pandu') &&
      !synced.roles.includes('superadmin') &&
      !synced.roles.includes('admin') &&
      !synced.roles.includes('admin_bendahara') &&
      primaryRole !== 'superadmin' &&
      primaryRole !== 'admin' &&
      primaryRole !== 'admin_bendahara';
    const shouldSyncPanduRegistry = canModifyProtectedFields && (hasPanduAdminRole || wasPanduInRegistry);

    const wasBendaharaInRegistry = currentBendaharaRegistry.some(matchesPanduTarget);
    const hasBendaharaAdminRole =
      (synced.roles.includes('admin_bendahara') || primaryRole === 'admin_bendahara') &&
      !synced.roles.includes('superadmin') &&
      !synced.roles.includes('admin') &&
      primaryRole !== 'superadmin' &&
      primaryRole !== 'admin';
    const shouldSyncBendaharaRegistry = canModifyProtectedFields && (hasBendaharaAdminRole || wasBendaharaInRegistry);

    const currentPelatihQabilahRegistry = readLocalPelatihQabilahAccounts();
    const wasPelatihQabilahInRegistry = currentPelatihQabilahRegistry.some(matchesPanduTarget);
    const hasPelatihQabilahRole =
      synced.roles.includes('pelatih_qabilah') || primaryRole === 'pelatih_qabilah';
    const shouldSyncPelatihQabilahRegistry =
      canModifyProtectedFields && (hasPelatihQabilahRole || wasPelatihQabilahInRegistry);

    let finalPhoto = typeof userData.photo === 'string' ? userData.photo.trim() : '';
    let clientPhotoDriveError = '';
    if (finalPhoto.includes('...[truncated-local-cache]')) {
      finalPhoto = '';
    }
    if (isBase64Image(finalPhoto)) {
      const uploaded = await uploadBase64ImageToDrive(finalPhoto, {
        prefix: 'Profil',
        folder: 'Profil',
        folderId: PROFILE_DRIVE_FOLDER_ID,
        nameHint: properName || userData.namaLengkap || rawId
      });
      if (uploaded.isDriveUrl) {
        finalPhoto = getDriveDirectLink(uploaded.previewUrl || uploaded.url) || uploaded.previewUrl || uploaded.url;
      } else {
        finalPhoto = uploaded.url || finalPhoto;
        if (uploaded.error) clientPhotoDriveError = uploaded.error;
      }
    } else if (finalPhoto) {
      finalPhoto = getDriveDirectLink(finalPhoto) || finalPhoto;
    }

    const nowIso = new Date().toISOString();
    const cleanUpgradeReqs = Array.isArray(userData.upgradeRequests)
      ? userData.upgradeRequests
      : typeof userData.upgradeRequests === 'string' && userData.upgradeRequests.trim().startsWith('[')
      ? (() => { try { return JSON.parse(userData.upgradeRequests); } catch { return []; } })()
      : Array.isArray(existingMember?.upgradeRequests)
      ? existingMember.upgradeRequests
      : [];

    const cleanUpgradeDetails: Record<string, any> = (() => {
      const base =
        existingMember?.upgradeRequestDetails && typeof existingMember.upgradeRequestDetails === 'object'
          ? { ...existingMember.upgradeRequestDetails }
          : {};
      const incoming = (userData as any).upgradeRequestDetails;
      if (incoming && typeof incoming === 'object' && !Array.isArray(incoming)) {
        return { ...base, ...incoming };
      }
      if (typeof incoming === 'string' && incoming.trim().startsWith('{')) {
        try {
          const parsed = JSON.parse(incoming);
          if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
            return { ...base, ...parsed };
          }
        } catch {}
      }
      return base;
    })();

    const hasExplicitNoKta =
      Object.prototype.hasOwnProperty.call(userData, 'noKta') ||
      Object.prototype.hasOwnProperty.call(userData, 'nomorKta');
    const cleanNoKta = hasExplicitNoKta
      ? String((userData as any).noKta ?? (userData as any).nomorKta ?? '').trim()
      : String((userData as any).noKta ?? (userData as any).nomorKta ?? userData.nbm ?? '').trim();

    const cleanGolongan = String(userData.golongan ?? existingMember?.golongan ?? 'Dewasa').trim() || 'Dewasa';
    const cleanGolonganPelatih = String((userData as any).golonganPelatih ?? (existingMember as any)?.golonganPelatih ?? '').trim();

    const cleanMemberPayloadInput = { ...(userData || {}) };
    delete cleanMemberPayloadInput._needsEmailNameResolution;
    delete cleanMemberPayloadInput._rawWasAnggotaHw;
    delete cleanMemberPayloadInput._grantedTrainingRole;
    delete cleanMemberPayloadInput._grantedTrainingRoles;

    const cleanUserData: User = {
      ...(existingMember || {}),
      ...cleanMemberPayloadInput,
      id: rawId,
      namaLengkap: resolveMemberDisplayName(
        properName || userData.namaLengkap || existingMember?.namaLengkap,
        cleanEmailLookup || userData.email || existingMember?.email
      ),
      tanggalLahir: normalizeDateForInput(userData.tanggalLahir || (userData as any)?.tanggallahir || existingMember?.tanggalLahir || ''),
      photo: finalPhoto,
      golongan: cleanGolongan,
      golonganPelatih: cleanGolonganPelatih,
      noKta: cleanNoKta,
      nomorKta: cleanNoKta,
      nbm: cleanNoKta,
      role: primaryRole as UserRole,
      roles: synced.roles as UserRole[],
      pelatihan: synced.pelatihan,
      upgradeRequests: cleanUpgradeReqs,
      upgradeRequestDetails: cleanUpgradeDetails,
      activeRole: (effectiveActiveRole && synced.roles.includes(effectiveActiveRole) ? effectiveActiveRole : primaryRole) as UserRole,
      isVerified: effectiveIsVerified,
      statusAktivasi: effectiveStatusAktivasi as any,
      status: effectiveStatus as any,
      updatedAt: nowIso
    } as any;

    const clearMemberOverrideKeys = () => {
      try {
        const storedOverrides = localStorage.getItem('member_custom_edits');
        if (!storedOverrides) return;
        const overrides = JSON.parse(storedOverrides) || {};
        const idStr = String(cleanUserData.id).trim();
        const idClean = idStr.replace(/^user-/, '');
        [idStr, idClean, idClean ? `user-${idClean}` : '', cleanEmailLookup, prevEmailLookup]
          .filter(Boolean)
          .forEach(k => delete overrides[k]);
        safeStorageSet('member_custom_edits', overrides);
        invalidateMemberOverridesCache();
      } catch {}
    };

    // Short-lived optimistic override buffer while Spreadsheet write is in flight
    try {
      const storedOverrides = localStorage.getItem('member_custom_edits');
      const overrides = storedOverrides ? JSON.parse(storedOverrides) : {};
      const idStr = String(cleanUserData.id).trim();
      const idClean = idStr.replace(/^user-/, '');
      if (idStr) overrides[idStr] = cleanUserData;
      if (idClean) overrides[idClean] = cleanUserData;
      if (idClean) overrides[`user-${idClean}`] = cleanUserData;
      if (cleanEmailLookup) {
        overrides[cleanEmailLookup] = cleanUserData;
      }
      if (prevEmailLookup && prevEmailLookup !== cleanEmailLookup) {
        delete overrides[prevEmailLookup];
      }
      safeStorageSet('member_custom_edits', overrides);
      invalidateMemberOverridesCache();
    } catch {}

    const nextPanduTs = Date.now();
    let nextPanduListForRemote: PanduAdminEntry[] | null = null;
    if (shouldSyncPanduRegistry) {
      const filteredPandu = currentPanduRegistry.filter(entry => !matchesPanduTarget(entry));
      if (hasPanduAdminRole) {
        filteredPandu.push({
          id: rawId,
          email: cleanEmailLookup || String(cleanUserData.email || '').trim().toLowerCase(),
          namaLengkap: cleanUserData.namaLengkap,
          updatedAt: nowIso
        });
        (cleanUserData as any).adminType = 'pandu';
      } else if ((cleanUserData as any).adminType === 'pandu') {
        delete (cleanUserData as any).adminType;
      }
      nextPanduListForRemote = writeLocalPanduAdminAccounts(filteredPandu, nextPanduTs);
    }

    const nextBendaharaTs = Date.now();
    let nextBendaharaListForRemote: PanduAdminEntry[] | null = null;
    if (shouldSyncBendaharaRegistry) {
      const filteredBendahara = currentBendaharaRegistry.filter(entry => !matchesPanduTarget(entry));
      if (hasBendaharaAdminRole) {
        filteredBendahara.push({
          id: rawId,
          email: cleanEmailLookup || String(cleanUserData.email || '').trim().toLowerCase(),
          namaLengkap: cleanUserData.namaLengkap,
          updatedAt: nowIso
        });
        (cleanUserData as any).adminType = 'bendahara';
      } else if ((cleanUserData as any).adminType === 'bendahara') {
        delete (cleanUserData as any).adminType;
      }
      nextBendaharaListForRemote = writeLocalBendaharaAdminAccounts(filteredBendahara, nextBendaharaTs);
    }

    const nextPelatihQabilahTs = Date.now();
    let nextPelatihQabilahListForRemote: PanduAdminEntry[] | null = null;
    if (shouldSyncPelatihQabilahRegistry) {
      const filteredPelatih = currentPelatihQabilahRegistry.filter(entry => !matchesPanduTarget(entry));
      if (hasPelatihQabilahRole) {
        filteredPelatih.push({
          id: rawId,
          email: cleanEmailLookup || String(cleanUserData.email || '').trim().toLowerCase(),
          namaLengkap: cleanUserData.namaLengkap,
          updatedAt: nowIso
        });
      }
      nextPelatihQabilahListForRemote = writeLocalPelatihQabilahAccounts(filteredPelatih, nextPelatihQabilahTs);
    }

    try {
      const baseMembers = [...cachedList];
      const idx = baseMembers.findIndex((m: any) => {
        if (!m) return false;
        const mId = m.id ? String(m.id) : '';
        const mEmail =
          m.email && !m.email.startsWith('member_') && !m.email.startsWith('user_') ? m.email.toLowerCase().trim() : '';
        return (rawId && mId === rawId) || (cleanEmailLookup && mEmail === cleanEmailLookup) || (prevEmailLookup && mEmail === prevEmailLookup);
      });

      if (idx >= 0) baseMembers[idx] = { ...baseMembers[idx], ...cleanUserData };
      else baseMembers.push(cleanUserData);

      const updatedMembers = sanitizeMemberList(applyMemberListOverrides(baseMembers));
      persistMembersCache(updatedMembers, REMOTE_MEMBERS_FETCHED_AT > 0);
    } catch (e) {
      console.warn('Error updating local mock_members in saveMember:', e);
    }

    // If edited member is the currently logged-in user, sync useAuthStore immediately
    if (
      actor &&
      ((actor.id && String(actor.id) === String(cleanUserData.id)) ||
        (actor.email && cleanEmailLookup && String(actor.email).toLowerCase().trim() === cleanEmailLookup))
    ) {
      useAuthStore.getState().updateUser(cleanUserData);
    }

    emitEvent('member_updated', cleanUserData);

    updateApiUrlFromStorage();
    if (IS_API_VALID) {
      const canPersistProtectedRemote = canModifyProtectedFields || canGrantTrainingRole || canRevokeTrainingRole;
      const rolesArr = cleanUserData.roles && cleanUserData.roles.length > 0 ? cleanUserData.roles : [cleanUserData.role];
      const payload = {
        ...cleanUserData,
        previousEmail: userData.previousEmail || '',
        previousName: userData.previousName || '',
        preserveProtectedFields: !canPersistProtectedRemote,
        actorRole: canPersistProtectedRemote ? (actorIsSuperAdmin ? 'superadmin' : 'admin') : 'member',
        actorId: actor?.id || '',
        actorEmail: actor?.email || '',
        nama: cleanUserData.namaLengkap,
        noWa: cleanUserData.noHp ?? '',
        noHp: cleanUserData.noHp ?? '',
        noKta: cleanNoKta,
        nomorKta: cleanNoKta,
        nbm: cleanNoKta,
        golongan: cleanGolongan,
        golonganPelatih: cleanGolonganPelatih,
        asalDaerah: cleanUserData.asalKwarda ?? '',
        asalKwarda: cleanUserData.asalKwarda ?? '',
        qabilah: cleanUserData.qabilah ?? '',
        alamat: cleanUserData.alamat ?? '',
        sosmed: cleanUserData.sosmed ?? '',
        foto: cleanUserData.photo ?? '',
        role: primaryRole,
        roles: JSON.stringify(rolesArr),
        hakAkses: rolesArr.join(', '),
        roleJson: JSON.stringify(rolesArr),
        rolesJson: JSON.stringify(rolesArr),
        pelatihan: JSON.stringify(Array.isArray(cleanUserData.pelatihan) ? cleanUserData.pelatihan : []),
        pelatihanJson: JSON.stringify(Array.isArray(cleanUserData.pelatihan) ? cleanUserData.pelatihan : []),
        upgradeRequests: JSON.stringify(cleanUpgradeReqs),
        upgradeRequestDetails: JSON.stringify(cleanUpgradeDetails),
        isVerified: effectiveIsVerified,
        statusAktivasi: effectiveStatusAktivasi,
        status: effectiveStatus,
        updatedAt: nowIso
      };
      try {
        const res = await this.post({ action: 'saveMember', ...payload });
        if (res && res.error) {
          return { success: false, synced: false, error: res.error, message: res.error, member: cleanUserData };
        }
        // Sync server-converted Drive photo URL (if Apps Script converted base64 during saveMember)
        if (res && typeof res.photo === 'string' && res.photo.trim() && !res.photo.startsWith('data:')) {
          const normalizedServerPhoto = getDriveDirectLink(res.photo.trim()) || res.photo.trim();
          cleanUserData.photo = normalizedServerPhoto;
          if (
            actor &&
            ((actor.id && String(actor.id) === String(cleanUserData.id)) ||
              (actor.email && cleanEmailLookup && String(actor.email).toLowerCase().trim() === cleanEmailLookup))
          ) {
            useAuthStore.getState().updateUser({ photo: normalizedServerPhoto });
          }
          try {
            const stored = localStorage.getItem('mock_members');
            const parsed = stored ? JSON.parse(stored) : [];
            if (Array.isArray(parsed)) {
              const updatedList = parsed.map((m: any) =>
                m && (String(m.id) === String(cleanUserData.id) || (cleanEmailLookup && String(m.email || '').toLowerCase().trim() === cleanEmailLookup))
                  ? { ...m, photo: normalizedServerPhoto }
                  : m
              );
              persistMembersCache(updatedList, REMOTE_MEMBERS_FETCHED_AT > 0);
            }
          } catch {}
        }
        if (nextPanduListForRemote !== null || nextBendaharaListForRemote !== null || nextPelatihQabilahListForRemote !== null) {
          const registrySettingsPatch: Record<string, string> = {};
          if (nextPanduListForRemote !== null) {
            registrySettingsPatch.panduAdminAccounts = JSON.stringify(nextPanduListForRemote);
            registrySettingsPatch.panduAdminAccountsUpdatedAt = String(nextPanduTs);
          }
          if (nextBendaharaListForRemote !== null) {
            registrySettingsPatch.bendaharaAdminAccounts = JSON.stringify(nextBendaharaListForRemote);
            registrySettingsPatch.bendaharaAdminAccountsUpdatedAt = String(nextBendaharaTs);
          }
          if (nextPelatihQabilahListForRemote !== null) {
            registrySettingsPatch.pelatihQabilahAccounts = JSON.stringify(nextPelatihQabilahListForRemote);
            registrySettingsPatch.pelatihQabilahAccountsUpdatedAt = String(nextPelatihQabilahTs);
          }
          await this.post({
            action: 'saveSettings',
            settings: registrySettingsPatch
          }).catch(err => console.warn('Sync staff admin registry settings warning:', err));
        }
        // Remote Spreadsheet write succeeded — clear local override buffer so Spreadsheet stays authoritative
        clearMemberOverrideKeys();
        clearSheetsCache('members');
        emitEvent('member_updated', cleanUserData);
        const driveWarning =
          (res && typeof res.driveError === 'string' && res.driveError) ||
          (isBase64Image(cleanUserData.photo) ? clientPhotoDriveError : '');
        return {
          success: true,
          synced: true,
          driveWarning: driveWarning || undefined,
          message: driveWarning
            ? `Data tersimpan ke Spreadsheet, namun unggah foto ke Google Drive belum berhasil: ${driveWarning}`
            : 'Data anggota tersimpan realtime ke Google Spreadsheet',
          member: cleanUserData,
          ...res
        };
      } catch (err: any) {
        console.warn('Google Sheets saveMember warning:', err);
        return { success: true, synced: false, message: 'Data tersimpan lokal, sinkronisasi Spreadsheet tertunda', member: cleanUserData };
      }
    }

    return { success: true, synced: false, message: 'Tersimpan di cache lokal', member: cleanUserData };
  },

  async fixAnggotaHwNames(targetMembers?: User[]): Promise<{
    success: boolean;
    updatedCount: number;
    unsupported?: boolean;
    message?: string;
  }> {
    updateApiUrlFromStorage();
    if (!IS_API_VALID) {
      return { success: false, updatedCount: 0, message: 'URL Google Spreadsheet belum dikonfigurasi.' };
    }

    try {
      const res: any = await postSheetsApi({ action: 'fixAnggotaHwNames' }, 30000);
      if (res && res.success) {
        clearSheetsCache('members');
        return {
          success: true,
          updatedCount: Number(res.updatedCount || 0),
          message: res.message || `Berhasil memperbarui ${res.updatedCount || 0} nama Anggota HW dari email.`
        };
      }
    } catch (err: any) {
      const msg = String(err?.message || '').toLowerCase();
      if (msg.includes('action not found') || msg.includes('belum tersedia')) {
        if (!targetMembers || targetMembers.length === 0) {
          return { success: false, updatedCount: 0, unsupported: true };
        }
        let updated = 0;
        const batchSize = 4;
        for (let i = 0; i < targetMembers.length; i += batchSize) {
          const chunk = targetMembers.slice(i, i + batchSize);
          await Promise.all(
            chunk.map(async (m) => {
              try {
                const saveRes = await this.saveMember(
                  {
                    ...m,
                    previousEmail: m.email || '',
                    previousName: 'Anggota HW',
                    namaLengkap: m.namaLengkap
                  },
                  { allowRoleAndActivationChange: false }
                );
                if (saveRes && saveRes.synced !== false && !saveRes.error) {
                  updated += 1;
                }
              } catch {}
            })
          );
        }
        clearSheetsCache('members');
        return {
          success: true,
          updatedCount: updated,
          message: `${updated} data Anggota HW berhasil diperbarui ke nama pemilik email di Google Spreadsheet.`
        };
      }
      throw err;
    }

    return { success: false, updatedCount: 0 };
  },

  async updateMember(idOrUser: string | Partial<User>, maybeUpdates?: Partial<User>, options?: SaveMemberOptions): Promise<any> {
    clearSheetsCache('members');
    const mergedData: any =
      typeof idOrUser === 'string'
        ? { id: idOrUser, ...(maybeUpdates || {}) }
        : { ...(idOrUser || {}), ...(maybeUpdates || {}) };

    try {
      const stored = localStorage.getItem('mock_members');
      if (stored) {
        const list = JSON.parse(stored);
        if (Array.isArray(list)) {
          const existing = list.find(
            (m: any) =>
              (mergedData.id && String(m.id) === String(mergedData.id)) ||
              (mergedData.email && m.email && m.email.toLowerCase() === mergedData.email.toLowerCase())
          );
          if (existing) {
            return this.saveMember({ ...existing, ...mergedData }, options);
          }
        }
      }
    } catch {}
    return this.saveMember(mergedData, options);
  },

  async deleteMember(id: string): Promise<any> {
    clearSheetsCache('members');
    const cleanId = String(id || '').trim();
    try {
      const dStr = localStorage.getItem('hw_deleted_member_ids');
      const deleted = dStr ? JSON.parse(dStr) : [];
      if (!deleted.includes(cleanId)) {
        deleted.push(cleanId);
        safeStorageSet('hw_deleted_member_ids', deleted);
      }
      const currentMembers = FULL_MEMBERS_MEMORY_CACHE
        ? [...FULL_MEMBERS_MEMORY_CACHE]
        : (() => {
            const stored = localStorage.getItem('mock_members');
            const parsed = stored ? JSON.parse(stored) : [];
            return Array.isArray(parsed) ? parsed : [];
          })();
      if (currentMembers.length > 0) {
        persistMembersCache(currentMembers.filter((m: any) => String(m.id) !== cleanId));
      }
    } catch {}
    emitEvent('member_updated');

    updateApiUrlFromStorage();
    if (IS_API_VALID) {
      try {
        return await this.post({ action: 'deleteMember', id: cleanId });
      } catch {}
    }
    return { success: true };
  },

  subscribeToMembers(callback: (members: User[]) => void): () => void {
    const emitCurrentCache = () => {
      if (FULL_MEMBERS_MEMORY_CACHE && FULL_MEMBERS_MEMORY_CACHE.length > 0) {
        callback(FULL_MEMBERS_MEMORY_CACHE);
        return;
      }
      try {
        const isRemoteSynced = localStorage.getItem(MEMBERS_REMOTE_SYNCED_KEY) === 'true';
        if (!isRemoteSynced && IS_API_VALID) return;
        const cached = localStorage.getItem('mock_members');
        if (cached) {
          const parsed = JSON.parse(cached);
          if (Array.isArray(parsed) && parsed.length > 0) {
            callback(sanitizeMemberList(applyMemberListOverrides(parsed)));
          }
        }
      } catch {}
    };

    emitCurrentCache();

    // Always force a live Spreadsheet sync if remote hasn't been synced in this session yet
    const needsFreshRemote = REMOTE_MEMBERS_FETCHED_AT === 0;
    this.getMembers(needsFreshRemote).then(fresh => {
      if (fresh && fresh.length > 0) callback(fresh);
    }).catch(() => {});

    const handler = () => {
      emitCurrentCache();
    };

    const handleFocus = () => {
      if (Date.now() - REMOTE_MEMBERS_FETCHED_AT > 30000) {
        this.getMembers(true).then(fresh => {
          if (fresh && fresh.length > 0) callback(fresh);
        }).catch(() => {});
      }
    };

    const pollInterval = typeof window !== 'undefined'
      ? window.setInterval(() => {
          if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
            this.getMembers(true).then(fresh => {
              if (fresh && fresh.length > 0) callback(fresh);
            }).catch(() => {});
          }
        }, 60000)
      : null;

    if (typeof window !== 'undefined') {
      window.addEventListener('member_updated', handler);
      window.addEventListener('focus', handleFocus);
    }
    return () => {
      if (typeof window !== 'undefined') {
        window.removeEventListener('member_updated', handler);
        window.removeEventListener('focus', handleFocus);
      }
      if (pollInterval !== null) window.clearInterval(pollInterval);
    };
  },

  subscribeToMember(memberId: string, callback: (member: User | null) => void): () => void {
    const cleanId = String(memberId || '').trim();
    const getMatch = (list: any[]): User | null => {
      const currentEmail = String(useAuthStore.getState().user?.email || '').trim().toLowerCase();
      const match = list.find(
        (m: any) =>
          (cleanId && (String(m.id) === cleanId || String(m.uid) === cleanId)) ||
          (currentEmail && m.email && String(m.email).trim().toLowerCase() === currentEmail)
      );
      return match ? applyMemberOverrides(match) : null;
    };

    const resolveFromCache = () => {
      if (FULL_MEMBERS_MEMORY_CACHE && FULL_MEMBERS_MEMORY_CACHE.length > 0) {
        const match = getMatch(FULL_MEMBERS_MEMORY_CACHE);
        if (match) {
          callback(match);
          return true;
        }
      }
      try {
        const stored = localStorage.getItem('mock_members');
        if (stored) {
          const parsed = JSON.parse(stored);
          if (Array.isArray(parsed)) {
            const match = getMatch(parsed);
            if (match) {
              callback(match);
              return true;
            }
          }
        }
      } catch {}
      return false;
    };

    const refreshFromRemote = () => {
      this.getMembers(true)
        .then(list => {
          const match = getMatch(list);
          if (match) callback(match);
        })
        .catch(() => {});
    };

    resolveFromCache();
    // Always sync fresh role/activation status from Google Spreadsheet on mount
    refreshFromRemote();

    const handler = () => {
      resolveFromCache();
    };

    const handleFocusOrVisible = () => {
      if (typeof document === 'undefined' || document.visibilityState === 'visible') {
        if (Date.now() - REMOTE_MEMBERS_FETCHED_AT > 8000) {
          refreshFromRemote();
        }
      }
    };

    let broadcastChannel: BroadcastChannel | null = null;
    if (typeof window !== 'undefined' && typeof BroadcastChannel !== 'undefined') {
      try {
        broadcastChannel = new BroadcastChannel(REALTIME_MEMBER_CHANNEL);
        broadcastChannel.onmessage = () => {
          refreshFromRemote();
        };
      } catch {}
    }

    const pollInterval =
      typeof window !== 'undefined'
        ? window.setInterval(() => {
            if (typeof document === 'undefined' || document.visibilityState === 'visible') {
              refreshFromRemote();
            }
          }, 25000)
        : null;

    if (typeof window !== 'undefined') {
      window.addEventListener('member_updated', handler);
      window.addEventListener('focus', handleFocusOrVisible);
      document.addEventListener('visibilitychange', handleFocusOrVisible);
    }
    return () => {
      if (typeof window !== 'undefined') {
        window.removeEventListener('member_updated', handler);
        window.removeEventListener('focus', handleFocusOrVisible);
        document.removeEventListener('visibilitychange', handleFocusOrVisible);
      }
      if (pollInterval !== null) window.clearInterval(pollInterval);
      if (broadcastChannel) {
        try { broadcastChannel.close(); } catch {}
      }
    };
  },

  async requestUpgrade(
    userId: string,
    category: string,
    userObj?: any,
    details?: {
      noKta?: string;
      documentUrl?: string;
      roleLabel?: string;
      documentLabel?: string;
      fee?: string;
    }
  ): Promise<any> {
    try {
      const cleanCat = normalizeTrainingKey(String(category || '').trim().toLowerCase());
      if (!cleanCat || !REQUESTABLE_MEMBER_ROLES.has(cleanCat)) {
        return { success: false, message: 'Role pengajuan tidak valid atau tidak dapat diajukan secara mandiri.' };
      }

      const cleanNoKta = String(details?.noKta ?? userObj?.noKta ?? userObj?.nomorKta ?? userObj?.nbm ?? '').trim();
      const cleanDocUrl = String(details?.documentUrl ?? '').trim();
      const cleanRoleLabel = String(details?.roleLabel ?? cleanCat).trim();
      const cleanDocLabel = String(details?.documentLabel ?? '').trim();
      const cleanFee = String(details?.fee ?? '').trim();
      const nowIso = new Date().toISOString();

      const members = await this.getMembers(true);
      let memberToUpdate: any = members.find(
        (m: any) =>
          (m.id && String(m.id) === String(userId)) ||
          (userObj?.email && m.email && String(m.email).trim().toLowerCase() === String(userObj.email).trim().toLowerCase())
      );

      if (!memberToUpdate && userObj) {
        memberToUpdate = { ...userObj, id: userId };
      }

      const currentRequests = Array.isArray(memberToUpdate?.upgradeRequests) ? [...memberToUpdate.upgradeRequests] : [];
      if (!currentRequests.includes(cleanCat)) {
        currentRequests.push(cleanCat);
      }
      const updatedRequests = currentRequests;

      const existingDetails =
        memberToUpdate?.upgradeRequestDetails && typeof memberToUpdate.upgradeRequestDetails === 'object'
          ? { ...memberToUpdate.upgradeRequestDetails }
          : {};
      const detailEntry = {
        role: cleanCat,
        roleLabel: cleanRoleLabel,
        noKta: cleanNoKta,
        documentUrl: cleanDocUrl,
        documentLabel: cleanDocLabel,
        fee: cleanFee,
        status: 'pending' as const,
        requestedAt: nowIso,
        updatedAt: nowIso
      };
      const updatedDetails = {
        ...existingDetails,
        [cleanCat]: detailEntry
      };

      // Update ONLY upgradeRequests / upgradeRequestDetails / noKta — NEVER alter approved roles or activation status!
      let remoteSynced = false;
      updateApiUrlFromStorage();
      if (IS_API_VALID) {
        try {
          const reqRes = await this.post({
            action: 'requestUpgrade',
            userId: memberToUpdate?.id || userId,
            category: cleanCat,
            roleLabel: cleanRoleLabel,
            email: memberToUpdate?.email || userObj?.email || '',
            namaLengkap: memberToUpdate?.namaLengkap || userObj?.namaLengkap || '',
            noHp: memberToUpdate?.noHp || userObj?.noHp || '',
            asalKwarda: memberToUpdate?.asalKwarda || userObj?.asalKwarda || '',
            noKta: cleanNoKta,
            documentLabel: cleanDocLabel,
            documentUrl: cleanDocUrl,
            fee: cleanFee,
            requestedAt: nowIso
          });
          if (reqRes && !reqRes.error) {
            remoteSynced = true;
          }
        } catch (e) {
          console.error('requestUpgrade API error:', e);
        }
      }

      let saveRes: any = null;
      if (memberToUpdate) {
        saveRes = await this.saveMember(
          {
            ...memberToUpdate,
            id: memberToUpdate.id || userId,
            ...(cleanNoKta ? { noKta: cleanNoKta, nomorKta: cleanNoKta, nbm: cleanNoKta } : {}),
            upgradeRequests: updatedRequests,
            upgradeRequestDetails: updatedDetails
          },
          { allowRoleAndActivationChange: false }
        );
        if (saveRes?.synced) {
          remoteSynced = true;
        }
      }

      clearSheetsCache('members');
      return {
        success: true,
        synced: remoteSynced,
        upgradeRequests: updatedRequests,
        upgradeRequestDetails: updatedDetails,
        noKta: cleanNoKta,
        message: 'Pengajuan role berhasil dikirim ke Google Spreadsheet dan menunggu persetujuan Admin / Super Admin!'
      };
    } catch (e: any) {
      console.error('requestUpgrade error:', e);
      return { success: false, message: e.message || 'Gagal mengajukan role' };
    }
  },

  // --- TRAINING APPLICATIONS ---
  async getTrainingApplications(forceRefresh = false): Promise<any[]> {
    const syncLoggedInMemberOnTombstones = (deletedDocs: any[], activeApps: any[]) => {
      if (!Array.isArray(deletedDocs) || deletedDocs.length === 0) return;
      const authState = useAuthStore.getState();
      const currentUser = authState.user;
      if (!currentUser) return;

      const matchedVictims = deletedDocs.filter((d) => d && doesTrainingRecordMatchMember(d, currentUser));
      if (matchedVictims.length === 0) return;

      purgeDeletedTrainingLocalCaches(matchedVictims);
      const cleaned = computeMemberAfterTrainingDeletion(currentUser, deletedDocs, activeApps);
      if (cleaned.changed) {
        authState.updateUser({
          pelatihan: cleaned.pelatihan,
          roles: cleaned.roles as any,
          role: cleaned.role as any,
          activeRole: cleaned.activeRole as any,
          trainingAppId: cleaned.trainingAppId
        } as any);
        try {
          const cachedMembers = FULL_MEMBERS_MEMORY_CACHE
            ? [...FULL_MEMBERS_MEMORY_CACHE]
            : JSON.parse(localStorage.getItem('mock_members') || '[]');
          if (Array.isArray(cachedMembers) && cachedMembers.length > 0) {
            const nextMembers = cachedMembers.map((m: any) =>
              m && doesTrainingRecordMatchMember(matchedVictims[0], m)
                ? {
                    ...m,
                    pelatihan: cleaned.pelatihan,
                    roles: cleaned.roles,
                    role: cleaned.role,
                    activeRole: cleaned.activeRole,
                    trainingAppId: cleaned.trainingAppId
                  }
                : m
            );
            persistMembersCache(nextMembers, REMOTE_MEMBERS_FETCHED_AT > 0);
            emitEvent('member_updated');
          }
        } catch {}
      }
    };

    const readNonLegacyActs = (): any[] => {
      try {
        const s = JSON.parse(localStorage.getItem('hw_settings') || '{}');
        const a = JSON.parse(localStorage.getItem('hw_activities') || '[]');
        return [
          ...(Array.isArray(s?.trainingActivities) ? s.trainingActivities : []),
          ...(Array.isArray(a) ? a : [])
        ].filter((item: any) => item && !isLegacySoloOrPlainJayaMelati1Activity(item));
      } catch {
        return [];
      }
    };

    const filterDeletedTrainingApps = (rawList: any[], deletedDocs: any[], deletedIds: string[]): any[] => {
      const nonLegacyActs = readNonLegacyActs();
      return rawList
        .filter((item) => {
          if (!item) return false;
          if (isLegacySoloTrainingParticipant(item)) return false;
          if (isTrainingRecordBlockedByTombstone(item, deletedDocs, deletedIds)) return false;
          if (isPlainJayaMelati1OrphanParticipant(item, nonLegacyActs)) return false;
          return true;
        })
        .map((item) => normalizeParticipantProgramWithActivities(item, nonLegacyActs));
    };

    const fetcher = async () => {
      let deletedIds: string[] = [];
      try {
        const dStr = localStorage.getItem('hw_deleted_training_ids');
        if (dStr) deletedIds = JSON.parse(dStr).map(String);
      } catch {}

      let localStored: any[] = [];
      try {
        const stored = localStorage.getItem('training_applications');
        if (stored) localStored = JSON.parse(stored);
        if (!Array.isArray(localStored)) localStored = [];
      } catch {
        localStored = [];
      }

      let combined: any[] = [...localStored];
      let removedFromSheet: any[] = [];

      updateApiUrlFromStorage();
      const remote = IS_API_VALID
        ? await fetchSheetsApi('getTrainingApplications', {}, 12000).catch(() => null)
        : null;

      let remoteList: any[] | null = null;
      if (Array.isArray(remote)) remoteList = remote;
      else if (remote && Array.isArray(remote.data)) remoteList = remote.data;
      else if (remote && Array.isArray(remote.applications)) remoteList = remote.applications;

      if (remoteList !== null) {
        const nowMs = Date.now();
        const remoteById = new Map<string, any>();
        remoteList.forEach((r: any) => {
          if (r && r.id) remoteById.set(String(r.id).trim(), r);
        });

        // Keep very recent local writes (< 20s old) while in-flight to Google Sheets,
        // and overlay strictly newer local updates for matching IDs (within 45s).
        const recentPendingLocal: any[] = [];
        const localById = new Map<string, any>();
        localStored.forEach((loc: any) => {
          if (!loc) return;
          const locId = String(loc.id || '').trim();
          const locTs = loc.updatedAt ? new Date(loc.updatedAt).getTime() : 0;
          if (locId) localById.set(locId, loc);
          const inRemote =
            (locId && remoteById.has(locId)) ||
            remoteList!.some((r: any) => r && isSameTrainingParticipant(r, loc));
          if (!inRemote) {
            if (locTs > 0 && nowMs - locTs < 20000) {
              recentPendingLocal.push(loc);
            } else {
              removedFromSheet.push(loc);
            }
          }
        });

        const mergedRemote = remoteList.map((r: any) => {
          if (!r) return r;
          const rId = String(r.id || '').trim();
          const loc = (rId && localById.get(rId)) || localStored.find((l: any) => l && isSameTrainingParticipant(l, r));
          if (!loc) return r;
          const locTs = loc.updatedAt ? new Date(loc.updatedAt).getTime() : 0;
          const remTs = r.updatedAt ? new Date(r.updatedAt).getTime() : 0;
          if (locTs > 0 && nowMs - locTs < 45000 && (remTs === 0 || locTs > remTs + 1000)) {
            return { ...r, ...loc };
          }
          if (r.validasiPiagam === undefined) {
            const isLulus = String(r.statusKelulusan || '').trim().toLowerCase() === 'lulus';
            return {
              ...r,
              validasiPiagam: isLulus,
              validasiPiagamAt: isLulus ? (r.validasiPiagamAt || loc.validasiPiagamAt || '') : ''
            };
          }
          return r;
        });

        combined = [...mergedRemote, ...recentPendingLocal];
      }

      combined = filterDeletedTrainingApps(combined, [], deletedIds);
      const paymentMap = readLocalTrainingPaymentMap();
      const cleanTrainings = applyTrainingPaymentMapToList(
        consolidateTrainingApplications(combined).filter(
          (t: any) => !isLegacySoloTrainingParticipant(t)
        ),
        paymentMap
      );
      safeStorageSet('training_applications', cleanTrainings);
      MEMORY_CACHE.set('trainingApplications', { data: cleanTrainings, timestamp: Date.now() });
      if (removedFromSheet.length > 0) {
        syncLoggedInMemberOnTombstones(removedFromSheet, cleanTrainings);
      }
      return cleanTrainings;
    };

    if (forceRefresh) {
      clearSheetsCache('trainingApplications');
      return fetcher();
    }
    return cachedFetch('trainingApplications', fetcher, 15000);
  },

  subscribeToTrainingApplications(callback: (apps: any[]) => void): () => void {
    const readDeletedIds = (): string[] => {
      try {
        const dStr = localStorage.getItem('hw_deleted_training_ids');
        if (dStr) return JSON.parse(dStr).map(String);
      } catch {}
      return [];
    };

    const readNonLegacyActs = (): any[] => {
      try {
        const s = JSON.parse(localStorage.getItem('hw_settings') || '{}');
        const a = JSON.parse(localStorage.getItem('hw_activities') || '[]');
        return [
          ...(Array.isArray(s?.trainingActivities) ? s.trainingActivities : []),
          ...(Array.isArray(a) ? a : [])
        ].filter((item: any) => item && !isLegacySoloOrPlainJayaMelati1Activity(item));
      } catch {
        return [];
      }
    };

    const readLocalConsolidated = (): any[] | null => {
      try {
        const stored = localStorage.getItem('training_applications');
        if (!stored) return null;
        const parsed = JSON.parse(stored);
        if (!Array.isArray(parsed)) return null;
        const deletedIds = readDeletedIds();
        const nonLegacyActs = readNonLegacyActs();
        const consolidated = applyTrainingPaymentMapToList(
          consolidateTrainingApplications(
            parsed
              .filter(
                (t: any) =>
                  t &&
                  !isLegacySoloTrainingParticipant(t) &&
                  !isTrainingRecordBlockedByTombstone(t, [], deletedIds) &&
                  !isPlainJayaMelati1OrphanParticipant(t, nonLegacyActs)
              )
              .map((t: any) => normalizeParticipantProgramWithActivities(t, nonLegacyActs))
          )
        );
        MEMORY_CACHE.set('trainingApplications', { data: consolidated, timestamp: Date.now() });
        return consolidated;
      } catch {
        return null;
      }
    };

    ensureAutoFlushListeners();
    flushPendingTrainingSpreadsheetWrites().catch(() => {});

    if (!sharedTrainingAppsChannel) {
      sharedTrainingAppsChannel = createSpreadsheetRealtimeChannel<any[]>({
        channelName: 'hw_training_sync',
        intervalMs: 15000,
        minFocusGapMs: 5000,
        windowEventNames: ['training_applications_updated'],
        storageKeys: ['training_applications', 'hw_deleted_training_ids', TRAINING_PAYMENT_MAP_LOCAL_KEY],
        readLocal: readLocalConsolidated,
        fetchRemote: async () => {
          if (Date.now() < TRAINING_BULK_WRITE_LOCK_UNTIL) {
            return null;
          }
          return this.getTrainingApplications(true);
        },
      });
    }

    return sharedTrainingAppsChannel.subscribe(callback);
  },

  async createTrainingApplication(appData: any): Promise<any> {
    clearSheetsCache('trainingApplications');
    const nowIso = new Date().toISOString();
    let existingList: any[] = [];
    try {
      const stored = localStorage.getItem('training_applications') || '[]';
      existingList = JSON.parse(stored);
      if (!Array.isArray(existingList)) existingList = [];
    } catch {}

    const targetId = String(appData.id || `training-${Date.now()}`).trim();
    const isFreshParticipant = Boolean(appData.isNewParticipant || appData.freshStartAt);

    const existingApp = isFreshParticipant
      ? undefined
      : existingList.find(
          x =>
            x &&
            String(x.status || '').toLowerCase().trim() !== 'deleted' &&
            (String(x.id) === targetId ||
              (x.email &&
                appData.email &&
                x.email.toLowerCase() === appData.email.toLowerCase() &&
                normalizeTrainingKey(x.pelatihanAkanDiikuti) === normalizeTrainingKey(appData.pelatihanAkanDiikuti)))
        );

    const shouldStartFresh = isFreshParticipant || !existingApp;
    const freshStartTimestamp = shouldStartFresh
      ? String(appData.freshStartAt || nowIso)
      : (appData.freshStartAt || existingApp?.freshStartAt || '');

    const { isNewParticipant: _omitNewFlag, ...cleanInput } = appData || {};

    const newApp = cleanData(
      shouldStartFresh
        ? {
            ...cleanInput,
            id: targetId,
            status: (cleanInput.status || 'pending').toString().toLowerCase().trim(),
            tanggalAjuan: cleanInput.tanggalAjuan || nowIso,
            createdAt: cleanInput.createdAt || nowIso,
            freshStartAt: freshStartTimestamp,
            kehadiran: cleanInput.kehadiran || '{}',
            tugas: cleanInput.tugas || '[]',
            preTestScore: null,
            preTestData: '',
            preTestSubmittedAt: '',
            postTestScore: null,
            postTestData: '',
            postTestSubmittedAt: '',
            nilai: '',
            remark: cleanInput.remark || '',
            statusKelulusan: cleanInput.statusKelulusan || 'Proses Pelatihan',
            validasiPiagam: false,
            validasiPiagamAt: '',
            nomorPiagam: '',
            updatedAt: nowIso
          }
        : {
            ...existingApp,
            ...cleanInput,
            id: targetId,
            status: (cleanInput.status || existingApp?.status || 'pending').toString().toLowerCase().trim(),
            tanggalAjuan: cleanInput.tanggalAjuan || existingApp?.tanggalAjuan || nowIso,
            ...(freshStartTimestamp ? { freshStartAt: freshStartTimestamp } : {}),
            preTestScore: cleanInput.preTestScore !== undefined ? cleanInput.preTestScore : existingApp?.preTestScore,
            preTestData: cleanInput.preTestData || existingApp?.preTestData || '',
            preTestSubmittedAt: cleanInput.preTestSubmittedAt || existingApp?.preTestSubmittedAt || '',
            postTestScore: cleanInput.postTestScore !== undefined ? cleanInput.postTestScore : existingApp?.postTestScore,
            postTestData: cleanInput.postTestData || existingApp?.postTestData || '',
            postTestSubmittedAt: cleanInput.postTestSubmittedAt || existingApp?.postTestSubmittedAt || '',
            updatedAt: nowIso
          }
    );

    // Ensure the new targetId is not blocked in local deleted IDs
    try {
      const dStr = localStorage.getItem('hw_deleted_training_ids');
      if (dStr) {
        const parsedDel = JSON.parse(dStr);
        if (Array.isArray(parsedDel) && parsedDel.includes(targetId)) {
          safeStorageSet('hw_deleted_training_ids', parsedDel.filter((x: any) => String(x) !== targetId));
        }
      }
    } catch {}

    const filtered = existingList.filter((x) => {
      if (!x) return false;
      if (String(x.id) === String(newApp.id)) return false;
      if (shouldStartFresh && isSameTrainingParticipant(x, newApp)) return false;
      return true;
    });
    filtered.unshift(newApp);
    const consolidated = consolidateTrainingApplications(filtered);
    const explicitPay = normalizeTrainingPaymentStatus(newApp.statusPembayaran);
    if (explicitPay && newApp.id) {
      const nextPayMap = { ...readLocalTrainingPaymentMap(), [String(newApp.id).trim()]: explicitPay };
      writeLocalTrainingPaymentMap(nextPayMap, Date.now());
    }
    safeStorageSet('training_applications', consolidated);
    MEMORY_CACHE.set('trainingApplications', { data: consolidated, timestamp: Date.now() });
    emitEvent('training_applications_updated');
    broadcastSpreadsheetSync('hw_training_sync', { type: 'application_saved', id: newApp.id });

    updateApiUrlFromStorage();
    const saveAppPayload = {
      action: shouldStartFresh ? 'applyTraining' : 'saveTrainingApplication',
      ...newApp,
      isNewParticipant: shouldStartFresh
    };
    if (IS_API_VALID) {
      try {
        await this.post(saveAppPayload);
      } catch (e: any) {
        const msg = String(e?.message || e || '').toLowerCase();
        if (!shouldStartFresh && msg.includes('not found')) {
          const fallbackPayload = {
            action: 'applyTraining',
            ...newApp,
            isNewParticipant: false
          };
          try {
            await this.post(fallbackPayload);
          } catch (fallbackErr: any) {
            console.warn('Sheets applyTraining fallback warning:', fallbackErr);
            enqueuePendingSheetMutation(`applyTraining::${newApp.id}`, fallbackPayload, 'hw_training_sync', fallbackErr?.message);
          }
        } else {
          console.warn('Sheets saveTrainingApplication warning:', e);
          enqueuePendingSheetMutation(`saveTrainingApp::${newApp.id}`, saveAppPayload, 'hw_training_sync', e?.message);
        }
      }
      clearSheetsCache('trainingApplications');
    } else {
      enqueuePendingSheetMutation(`saveTrainingApp::${newApp.id}`, saveAppPayload, 'hw_training_sync', 'API URL not configured');
    }

    return newApp;
  },

  async saveTrainingApplicationAndSyncMember(appData: any): Promise<any> {
    clearSheetsCache('trainingApplications');
    clearSheetsCache('members');
    const savedApp = await this.createTrainingApplication(appData);

    const userId = appData.userId;
    const email = appData.email;
    const rawKta = String(appData.noKta || appData.nomorKta || appData.nbm || '').trim();
    const normalizeKta = (v: unknown): string => {
      const s = String(v || '').replace(/[^a-zA-Z0-9]/g, '').toLowerCase();
      return s.length >= 3 && !/^0+$/.test(s) ? s : '';
    };
    const appKtaKey = normalizeKta(rawKta);

    if (userId || email || appKtaKey || appData.nama) {
      try {
        const members = await this.getMembers();
        const m = members.find((x: any) => {
          if (userId && String(x.id) === String(userId)) return true;
          if (email && x.email && String(x.email).toLowerCase().trim() === String(email).toLowerCase().trim()) return true;
          if (appKtaKey) {
            const mKtaCandidates = [x.noKta, x.nomorKta, x.nbm, x.nomorKtaHwJateng];
            if (mKtaCandidates.some((c) => normalizeKta(c) === appKtaKey)) return true;
          }
          if (appData.nama && String(x.namaLengkap || x.nama || '').toLowerCase().trim() === String(appData.nama).toLowerCase().trim()) {
            return true;
          }
          return false;
        });

        const statusNorm = String(appData.status || '').trim().toLowerCase();
        const isRegisteredActive = isActiveRegisteredTrainingApp(appData);
        const isApproved = statusNorm === 'approved' || statusNorm === 'terverifikasi' || statusNorm === 'disetujui';
        const isApprovedOrLunas = isApproved || appData.statusPembayaran === 'Lunas';
        const { roleKey: targetRoleKey, shortLabel: targetShortLabel } = resolveTrainingRoleFromApp(appData);

        if (m) {
          const pelatihanList: string[] = Array.isArray(m.pelatihan) ? [...m.pelatihan] : [];
          if (appData.pelatihanAkanDiikuti && !pelatihanList.includes(appData.pelatihanAkanDiikuti)) {
            pelatihanList.push(appData.pelatihanAkanDiikuti);
          }
          if (isRegisteredActive && !pelatihanList.some((p) => normalizeTrainingKey(p) === targetRoleKey)) {
            pelatihanList.push(targetShortLabel);
          }

          const merged = isRegisteredActive
            ? mergeMemberWithTrainingRoles(m, [targetRoleKey], pelatihanList)
            : null;
          const resolvedKta = rawKta || String(m.noKta || (m as any).nomorKta || (m as any).nbm || '').trim();

          await this.saveMember(
            {
              ...m,
              namaLengkap: appData.nama || m.namaLengkap,
              email: appData.email || m.email,
              noHp: appData.noWa || appData.noHp || m.noHp,
              noKta: resolvedKta,
              nomorKta: resolvedKta,
              nbm: resolvedKta,
              tempatLahir: appData.tempatLahir || (m as any).tempatLahir,
              tanggalLahir: appData.tanggalLahir || (m as any).tanggalLahir,
              jenisKelamin: appData.jenisKelamin || m.jenisKelamin,
              qabilah: appData.qabilah || m.qabilah,
              asalKwarda: appData.asalDaerah || m.asalKwarda,
              golongan: appData.golonganAnggota || m.golongan,
              pelatihan: merged ? merged.pelatihan : pelatihanList,
              ...(isRegisteredActive && merged
                ? {
                    role: merged.role,
                    roles: merged.roles,
                    activeRole: merged.activeRole,
                    statusAktivasi: merged.statusAktivasi,
                    status: merged.status,
                    isVerified: merged.isVerified,
                    _grantedTrainingRole: targetRoleKey,
                    _grantedTrainingRoles: [targetRoleKey]
                  }
                : {}),
              statusPembayaran: appData.statusPembayaran || (isApprovedOrLunas ? 'Lunas' : m.statusPembayaran || 'Belum Bayar')
            },
            isRegisteredActive ? { allowTrainingRoleGrant: true } : { allowRoleAndActivationChange: false }
          );
        } else if (appData.nama && appData.nama.trim()) {
          const initPelatihan = Array.from(
            new Set([appData.pelatihanAkanDiikuti, ...(isRegisteredActive ? [targetShortLabel] : [])].filter(Boolean))
          );
          await this.saveMember(
            {
              id: userId || `user-manual-${Date.now()}`,
              namaLengkap: appData.nama.trim(),
              email: appData.email || '',
              noHp: appData.noWa || appData.noHp || '',
              noKta: rawKta,
              nomorKta: rawKta,
              nbm: rawKta,
              tempatLahir: appData.tempatLahir || '',
              tanggalLahir: appData.tanggalLahir || '',
              jenisKelamin: appData.jenisKelamin || 'L',
              qabilah: appData.qabilah || '',
              asalKwarda: appData.asalDaerah || '',
              golongan: appData.golonganAnggota || 'Pengenal',
              pelatihan: initPelatihan,
              role: isRegisteredActive ? targetRoleKey : 'umum',
              roles: isRegisteredActive ? ['umum', targetRoleKey] : ['umum'],
              activeRole: isRegisteredActive ? targetRoleKey : 'umum',
              _grantedTrainingRole: targetRoleKey,
              _grantedTrainingRoles: [targetRoleKey],
              statusPembayaran: appData.statusPembayaran || (isApprovedOrLunas ? 'Lunas' : 'Belum Bayar'),
              statusAktivasi: isRegisteredActive ? 'Aktif' : 'Belum Aktif',
              status: isRegisteredActive ? 'approved' : 'pending',
              isVerified: isRegisteredActive,
              createdAt: new Date().toISOString()
            },
            isRegisteredActive ? { allowTrainingRoleGrant: true } : { isNewRegistration: true }
          );
        }
      } catch (err) {
        console.error('Error syncing member in saveTrainingApplicationAndSyncMember:', err);
      }
    }
    return { success: true, application: savedApp };
  },

  async applyTraining(trainingData: any): Promise<any> {
    clearSheetsCache('trainingApplications');
    const existingApps = await this.getTrainingApplications();
    const duplicate = existingApps.find((item: any) => {
      if (item.status === 'rejected' || item.status === 'deleted') return false;
      const itemActId = String(item.activityId || '').trim();
      const dataActId = String(trainingData.activityId || '').trim();
      const samePelatihan =
        itemActId && dataActId
          ? itemActId === dataActId
          : Boolean(
              item.pelatihanAkanDiikuti &&
                String(item.pelatihanAkanDiikuti).toLowerCase().trim() ===
                  String(trainingData.pelatihanAkanDiikuti || '').toLowerCase().trim()
            );
      if (!samePelatihan) return false;

      const itemUserId = String(item.userId || '');
      const dataUserId = String(trainingData.userId || '');
      const isUserMatch =
        dataUserId && itemUserId && dataUserId === itemUserId && !dataUserId.startsWith('guest-') && !itemUserId.startsWith('guest-');

      const itemEmail = String(item.email || '').trim().toLowerCase();
      const dataEmail = String(trainingData.email || '').trim().toLowerCase();
      const isEmailMatch = dataEmail && itemEmail && dataEmail !== '-' && itemEmail !== '-' && dataEmail === itemEmail;

      const itemWa = String(item.noWa || item.noHp || '').trim();
      const dataWa = String(trainingData.noWa || trainingData.noHp || '').trim();
      const isWaMatch = dataWa && itemWa && dataWa !== '-' && itemWa !== '-' && dataWa === itemWa;

      return !!(isUserMatch || isEmailMatch || isWaMatch);
    });

    if (duplicate) {
      throw new Error('Anda sudah mendaftar di pelatihan ini dan statusnya masih aktif/proses.');
    }

    const nowIso = new Date().toISOString();
    const savedApp = await this.createTrainingApplication({
      ...trainingData,
      id: trainingData.id || `training-${Date.now()}`,
      isNewParticipant: true,
      freshStartAt: nowIso
    });

    // Automatically grant & activate the matching training role for the registered participant
    try {
      const { roleKey: targetRoleKey, shortLabel: targetShortLabel } = resolveTrainingRoleFromApp(savedApp);
      const authState = useAuthStore.getState();
      const currentUser = authState.user;
      const appEmail = String(savedApp.email || '').trim().toLowerCase();
      const appUid = String(savedApp.userId || '').trim();
      const appKta = String(savedApp.noKta || savedApp.nomorKta || savedApp.nbm || '').replace(/[^a-zA-Z0-9]/g, '').toLowerCase();

      const matchesIdentity = (candidate: any) => {
        if (!candidate) return false;
        if (appUid && String(candidate.id || '') === appUid) return true;
        if (appEmail && candidate.email && String(candidate.email).trim().toLowerCase() === appEmail) return true;
        if (appKta.length >= 3) {
          const cands = [candidate.noKta, candidate.nomorKta, candidate.nbm, candidate.nomorKtaHwJateng];
          if (cands.some((c) => String(c || '').replace(/[^a-zA-Z0-9]/g, '').toLowerCase() === appKta)) return true;
        }
        return false;
      };

      if (currentUser && matchesIdentity(currentUser)) {
        const mergedUser = mergeMemberWithTrainingRoles(
          currentUser,
          [targetRoleKey],
          [savedApp.pelatihanAkanDiikuti, targetShortLabel].filter(Boolean)
        );
        if (mergedUser.changed) {
          authState.updateUser({
            role: mergedUser.role as any,
            roles: mergedUser.roles as any,
            activeRole: mergedUser.activeRole as any,
            pelatihan: mergedUser.pelatihan,
            statusAktivasi: mergedUser.statusAktivasi as any,
            status: mergedUser.status as any,
            isVerified: mergedUser.isVerified
          } as any);
        }
      }

      const membersList = FULL_MEMBERS_MEMORY_CACHE
        ? [...FULL_MEMBERS_MEMORY_CACHE]
        : this.getCachedMembersSync();
      const mIdx = membersList.findIndex(matchesIdentity);
      if (mIdx >= 0) {
        const m = membersList[mIdx];
        const mergedMember = mergeMemberWithTrainingRoles(
          m,
          [targetRoleKey],
          [savedApp.pelatihanAkanDiikuti, targetShortLabel].filter(Boolean)
        );
        if (mergedMember.changed) {
          const updatedMember = {
            ...m,
            role: mergedMember.role,
            roles: mergedMember.roles,
            activeRole: mergedMember.activeRole,
            pelatihan: mergedMember.pelatihan,
            statusAktivasi: mergedMember.statusAktivasi,
            status: mergedMember.status,
            isVerified: mergedMember.isVerified,
            _grantedTrainingRole: targetRoleKey,
            _grantedTrainingRoles: [targetRoleKey]
          };
          if (canManageMemberRoles(currentUser) || isPanduAdminUser(currentUser)) {
            await this.saveMember(updatedMember, { allowTrainingRoleGrant: true }).catch(() => {});
          } else {
            membersList[mIdx] = updatedMember;
            persistMembersCache(sanitizeMemberList(applyMemberListOverrides(membersList)), REMOTE_MEMBERS_FETCHED_AT > 0);
            emitEvent('member_updated', updatedMember);
          }
        }
      }
    } catch (syncErr) {
      console.warn('applyTraining role sync warning:', syncErr);
    }

    return { success: true, application: savedApp };
  },

  async deleteTrainingApplication(id: string, targetAppInfo?: any): Promise<boolean> {
    clearSheetsCache('trainingApplications');
    clearSheetsCache('members');
    const cleanId = String(id || '').trim();

    let localList: any[] = [];
    try {
      const stored = localStorage.getItem('training_applications');
      if (stored) {
        const parsed = JSON.parse(stored);
        if (Array.isArray(parsed)) localList = parsed;
      }
    } catch {}
    let legacyLocalList: any[] = [];
    try {
      const storedHw = localStorage.getItem('hw_training_applications');
      if (storedHw) {
        const parsedHw = JSON.parse(storedHw);
        if (Array.isArray(parsedHw)) legacyLocalList = parsedHw;
      }
    } catch {}
    if (localList.length === 0) {
      const cached = MEMORY_CACHE.get('trainingApplications')?.data;
      if (Array.isArray(cached)) localList = [...cached];
    }

    const allCandidates = [...localList, ...legacyLocalList];
    const resolvedTarget =
      targetAppInfo ||
      allCandidates.find((t: any) => t && String(t.id || '').trim() === cleanId) ||
      { id: cleanId };

    const isMatchingVictim = (t: any): boolean => {
      if (!t) return false;
      if (cleanId && String(t.id || '').trim() === cleanId) return true;
      if (resolvedTarget && (resolvedTarget.email || resolvedTarget.noKta || resolvedTarget.nbm || resolvedTarget.nama || resolvedTarget.userId)) {
        return isSameTrainingParticipant(t, resolvedTarget);
      }
      return false;
    };

    const matchedDocsMap = new Map<string, any>();
    allCandidates.forEach((item: any) => {
      if (isMatchingVictim(item)) {
        const k = String(item.id || '').trim();
        if (k) matchedDocsMap.set(k, item);
      }
    });
    if (cleanId && !matchedDocsMap.has(cleanId)) {
      matchedDocsMap.set(cleanId, { ...resolvedTarget, id: cleanId });
    }
    const matchedVictimsList = Array.from(matchedDocsMap.values());
    const allMatchedIds = Array.from(matchedDocsMap.keys());

    // 1. Persist deleted IDs and purge from localStorage, MEMORY_CACHE & offline test submission caches
    let remainingLocal: any[] = [];
    try {
      const dStr = localStorage.getItem('hw_deleted_training_ids');
      const deleted: string[] = dStr ? JSON.parse(dStr).map(String) : [];
      const mergedDeleted = Array.from(new Set([...deleted, ...allMatchedIds]));
      safeStorageSet('hw_deleted_training_ids', mergedDeleted);

      remainingLocal = localList.filter((t: any) => !isMatchingVictim(t));
      safeStorageSet('training_applications', remainingLocal);
      MEMORY_CACHE.set('trainingApplications', { data: remainingLocal, timestamp: Date.now() });

      purgeDeletedTrainingLocalCaches(matchedVictimsList);
    } catch {}

    emitEvent('training_applications_updated');
    broadcastSpreadsheetSync('hw_training_sync', { type: 'application_deleted', id: cleanId, ids: allMatchedIds });

    // 2. Disconnect & clean member training history, temporary training role, and trainingAppId
    try {
      const remainingAllActive = [...remainingLocal];
      const memberEmail = String(resolvedTarget?.email || '').trim().toLowerCase();
      const memberUid = String(resolvedTarget?.userId || '').trim();
      const normalizeKta = (v: unknown): string => {
        const s = String(v || '').replace(/[^a-zA-Z0-9]/g, '').toLowerCase();
        return s.length >= 3 && !/^0+$/.test(s) ? s : '';
      };
      const targetKtaKey = normalizeKta(resolvedTarget?.noKta || resolvedTarget?.nomorKta || resolvedTarget?.nbm);

      const matchesMemberIdentity = (rec: any): boolean => {
        if (!rec) return false;
        if (doesTrainingRecordMatchMember(resolvedTarget, rec)) return true;
        if (memberUid && !memberUid.startsWith('user-manual-') && String(rec.userId || rec.id || '').trim() === memberUid) return true;
        if (memberEmail && memberEmail.includes('@') && String(rec.email || '').trim().toLowerCase() === memberEmail) return true;
        if (targetKtaKey) {
          const cands = [rec.noKta, rec.nomorKta, rec.nbm, rec.nomorKtaHwJateng];
          if (cands.some((c) => normalizeKta(c) === targetKtaKey)) return true;
        }
        return false;
      };

      if (memberEmail || memberUid || targetKtaKey || resolvedTarget?.nama) {
        const members = await this.getMembers();
        const m = members.find((x: any) => matchesMemberIdentity(x));
        if (m) {
          const cleaned = computeMemberAfterTrainingDeletion(m, matchedVictimsList, remainingAllActive);

          await this.saveMember(
            {
              ...m,
              pelatihan: cleaned.pelatihan,
              role: cleaned.role,
              roles: cleaned.roles,
              activeRole: cleaned.activeRole,
              trainingAppId: cleaned.trainingAppId
            },
            { allowTrainingRoleRevoke: true }
          ).catch(() => {});

          // Sync logged-in user session immediately if the current browser user is this member
          const authState = useAuthStore.getState();
          if (authState.user && matchesMemberIdentity(authState.user)) {
            authState.updateUser({
              pelatihan: cleaned.pelatihan,
              role: cleaned.role as any,
              roles: cleaned.roles as any,
              activeRole: cleaned.activeRole as any,
              trainingAppId: cleaned.trainingAppId
            } as any);
          }
        }
      }
    } catch (memberCleanupErr) {
      console.warn('Member training cleanup warning:', memberCleanupErr);
    }

    // 4. Delete all matching rows from Google Sheets as well
    updateApiUrlFromStorage();
    if (IS_API_VALID) {
      try {
        await this.post({
          action: 'deleteTrainingApplication',
          id: cleanId,
          ids: allMatchedIds,
          userId: resolvedTarget?.userId || '',
          email: resolvedTarget?.email || '',
          noKta: resolvedTarget?.noKta || resolvedTarget?.nomorKta || resolvedTarget?.nbm || '',
          noWa: resolvedTarget?.noWa || resolvedTarget?.noHp || '',
          nama: resolvedTarget?.nama || resolvedTarget?.namaLengkap || '',
          activityId: resolvedTarget?.activityId || '',
          pelatihanAkanDiikuti: resolvedTarget?.pelatihanAkanDiikuti || ''
        });
      } catch (e) {
        console.warn('deleteTrainingApplication Sheets warning:', e);
      }
    }
    return true;
  },

  async updateTrainingStatus(
    id: string,
    status: 'approved' | 'rejected' | 'pending' | 'deleted',
    param3?: string,
    param4?: string,
    extraAppInfo?: any
  ): Promise<any> {
    clearSheetsCache('trainingApplications');
    clearSheetsCache('members');
    const remark = param3 || param4;

    if (status === 'deleted') {
      await this.deleteTrainingApplication(id, extraAppInfo);
      return { success: true };
    }

    const list = await this.getTrainingApplications();
    const idx = list.findIndex((t: any) => String(t.id) === String(id));
    let updated: any = null;
    if (idx >= 0) {
      list[idx] = { ...list[idx], status, ...(remark !== undefined ? { remark } : {}), updatedAt: new Date().toISOString() };
      updated = list[idx];
      safeStorageSet('training_applications', list);
    }
    emitEvent('training_applications_updated');
    broadcastSpreadsheetSync('hw_training_sync', { type: 'status_updated', id, status });

    updateApiUrlFromStorage();
    const statusPayload = { action: 'updateTrainingStatus', id, status, remark };
    if (IS_API_VALID) {
      try {
        await this.post(statusPayload);
      } catch (e: any) {
        console.warn('updateTrainingStatus Sheets warning:', e);
        enqueuePendingSheetMutation(`updateTrainingStatus::${id}`, statusPayload, 'hw_training_sync', e?.message);
      }
      clearSheetsCache('trainingApplications');
    } else {
      enqueuePendingSheetMutation(`updateTrainingStatus::${id}`, statusPayload, 'hw_training_sync', 'API URL not configured');
    }

    if ((status === 'approved' || status === 'pending') && updated) {
      try {
        const members = await this.getMembers();
        const normalizeKta = (v: unknown): string => {
          const s = String(v || '').replace(/[^a-zA-Z0-9]/g, '').toLowerCase();
          return s.length >= 3 && !/^0+$/.test(s) ? s : '';
        };
        const appKtaKey = normalizeKta(updated.noKta || updated.nomorKta || updated.nbm);

        const m = members.find((x: any) => {
          if (updated.userId && String(x.id) === String(updated.userId)) return true;
          if (updated.email && x.email && String(x.email).toLowerCase().trim() === String(updated.email).toLowerCase().trim()) return true;
          if (appKtaKey) {
            const mKtaCandidates = [x.noKta, x.nomorKta, x.nbm, x.nomorKtaHwJateng];
            if (mKtaCandidates.some((c) => normalizeKta(c) === appKtaKey)) return true;
          }
          if (updated.nama && String(x.namaLengkap || x.nama || '').toLowerCase().trim() === String(updated.nama).toLowerCase().trim()) {
            return true;
          }
          return false;
        });

        if (m) {
          const { roleKey: targetRoleKey, shortLabel: targetShortLabel } = resolveTrainingRoleFromApp(updated);
          const pelatihanList: string[] = Array.isArray(m.pelatihan) ? [...m.pelatihan] : [];
          if (updated.pelatihanAkanDiikuti && !pelatihanList.includes(updated.pelatihanAkanDiikuti)) {
            pelatihanList.push(updated.pelatihanAkanDiikuti);
          }
          if (!pelatihanList.some((p) => normalizeTrainingKey(p) === targetRoleKey)) {
            pelatihanList.push(targetShortLabel);
          }

          const merged = mergeMemberWithTrainingRoles(m, [targetRoleKey], pelatihanList);

          await this.saveMember(
            {
              ...m,
              role: merged.role,
              roles: merged.roles,
              activeRole: merged.activeRole,
              statusAktivasi: merged.statusAktivasi,
              status: merged.status,
              isVerified: merged.isVerified,
              statusPembayaran: status === 'approved' ? 'Lunas' : (m.statusPembayaran || updated.statusPembayaran || 'Belum Bayar'),
              pelatihan: merged.pelatihan,
              _grantedTrainingRole: targetRoleKey,
              _grantedTrainingRoles: [targetRoleKey]
            },
            { allowTrainingRoleGrant: true }
          );
        }
      } catch (err) {
        console.error('Error updating member role & training history on status update:', err);
      }
    }

    return { success: true, application: updated };
  },

  async bulkUpdateTrainingStatus(
    apps: any[],
    nextStatus: 'approved' | 'pending',
    onProgress?: (done: number, total: number) => void
  ): Promise<{ success: boolean; total: number; syncedCount: number; failedCount: number }> {
    const targets = Array.isArray(apps) ? apps.filter((a) => a && a.id) : [];
    const total = targets.length;
    if (total === 0) return { success: true, total: 0, syncedCount: 0, failedCount: 0 };

    const nowIso = new Date().toISOString();
    TRAINING_BULK_WRITE_LOCK_UNTIL = Date.now() + Math.max(45000, total * 2500);
    clearSheetsCache('trainingApplications');

    try {
      // 1. Atomic local update
      let localList: any[] = [];
      try {
        const stored = localStorage.getItem('training_applications');
        if (stored) {
          const parsed = JSON.parse(stored);
          if (Array.isArray(parsed)) localList = parsed;
        }
      } catch {}
      if (localList.length === 0) {
        const cached = MEMORY_CACHE.get('trainingApplications')?.data;
        if (Array.isArray(cached)) localList = [...cached];
      }

      const targetMap = new Map<string, any>();
      targets.forEach((a) => {
        targetMap.set(String(a.id).trim(), { ...a, status: nextStatus, updatedAt: nowIso });
      });

      const updatedLocal = localList.map((item: any) => {
        const key = String(item?.id || '').trim();
        return targetMap.has(key) ? { ...item, status: nextStatus, updatedAt: nowIso } : item;
      });
      targetMap.forEach((val, key) => {
        if (!updatedLocal.some((item: any) => String(item?.id || '').trim() === key)) {
          updatedLocal.unshift(val);
        }
      });

      const consolidated = applyTrainingPaymentMapToList(consolidateTrainingApplications(updatedLocal));
      safeStorageSet('training_applications', consolidated);
      MEMORY_CACHE.set('trainingApplications', { data: consolidated, timestamp: Date.now() });
      emitEvent('training_applications_updated');
      broadcastSpreadsheetSync('hw_training_sync', { type: 'bulk_status_updated', status: nextStatus, count: total });

      // 2. Concurrent Google Sheets writes via updateTrainingStatus (actually updates the `status` column!)
      updateApiUrlFromStorage();
      let syncedCount = 0;
      let failedCount = 0;
      let done = 0;
      onProgress?.(0, total);

      if (IS_API_VALID) {
        const batchSize = 6;
        for (let i = 0; i < targets.length; i += batchSize) {
          const chunk = targets.slice(i, i + batchSize);
          const results = await Promise.allSettled(
            chunk.map(async (app) => {
              const id = String(app.id).trim();
              await this.post({
                action: 'updateTrainingStatus',
                id,
                status: nextStatus
              });
              return id;
            })
          );
          results.forEach((r) => {
            if (r.status === 'fulfilled') syncedCount += 1;
            else failedCount += 1;
          });
          done += chunk.length;
          onProgress?.(done, total);
        }

        // 3. Sync matching training roles & pelatihan for registered/approved participants in bulk
        if (nextStatus === 'approved' || nextStatus === 'pending') {
          try {
            const members = await this.getMembers();
            const normalizeKta = (v: unknown): string => {
              const s = String(v || '').replace(/[^a-zA-Z0-9]/g, '').toLowerCase();
              return s.length >= 3 && !/^0+$/.test(s) ? s : '';
            };

            const memberRolesMap = new Map<string, { member: any; roleKeys: Set<string>; labels: Set<string> }>();

            targets.forEach((app) => {
              const appUid = String(app.userId || '').trim();
              const appEmail = String(app.email || '').toLowerCase().trim();
              const appKta = normalizeKta(app.noKta || app.nomorKta || app.nbm);
              const appNama = String(app.nama || app.namaLengkap || '').toLowerCase().trim();

              const m = members.find((x: any) => {
                if (appUid && String(x.id) === appUid) return true;
                if (appEmail && x.email && String(x.email).toLowerCase().trim() === appEmail) return true;
                if (appKta) {
                  const cands = [x.noKta, x.nomorKta, x.nbm, (x as any).nomorKtaHwJateng];
                  if (cands.some((c) => normalizeKta(c) === appKta)) return true;
                }
                if (appNama && String(x.namaLengkap || (x as any).nama || '').toLowerCase().trim() === appNama) return true;
                return false;
              });

              if (!m) return;
              const mId = String(m.id);
              const { roleKey: targetRoleKey, shortLabel: targetShortLabel } = resolveTrainingRoleFromApp(app);
              if (!memberRolesMap.has(mId)) {
                memberRolesMap.set(mId, { member: m, roleKeys: new Set(), labels: new Set() });
              }
              const bucket = memberRolesMap.get(mId)!;
              bucket.roleKeys.add(targetRoleKey);
              bucket.labels.add(targetShortLabel);
              if (app.pelatihanAkanDiikuti) bucket.labels.add(String(app.pelatihanAkanDiikuti).trim());
            });

            const memberUpdates: any[] = [];
            memberRolesMap.forEach(({ member: m, roleKeys, labels }) => {
              const rkArr = Array.from(roleKeys);
              const lblArr = Array.from(labels);
              const merged = mergeMemberWithTrainingRoles(m, rkArr, lblArr);
              if (merged.changed) {
                memberUpdates.push({
                  ...m,
                  role: merged.role,
                  roles: merged.roles,
                  activeRole: merged.activeRole,
                  statusAktivasi: merged.statusAktivasi,
                  status: merged.status,
                  isVerified: merged.isVerified,
                  pelatihan: merged.pelatihan,
                  _grantedTrainingRole: rkArr[rkArr.length - 1],
                  _grantedTrainingRoles: rkArr
                });
              }
            });

            if (memberUpdates.length > 0) {
              const memberBatchSize = 6;
              for (let i = 0; i < memberUpdates.length; i += memberBatchSize) {
                const chunk = memberUpdates.slice(i, i + memberBatchSize);
                await Promise.allSettled(
                  chunk.map((mu) => this.saveMember(mu, { allowTrainingRoleGrant: true }))
                );
              }
              clearSheetsCache('members');
            }
          } catch (memberSyncErr) {
            console.warn('Bulk member role sync warning:', memberSyncErr);
          }
        }
      } else {
        syncedCount = total;
        onProgress?.(total, total);
      }

      clearSheetsCache('trainingApplications');
      emitEvent('training_applications_updated');
      broadcastSpreadsheetSync('hw_training_sync', { type: 'bulk_status_done', status: nextStatus, count: total });

      return { success: true, total, syncedCount, failedCount };
    } finally {
      TRAINING_BULK_WRITE_LOCK_UNTIL = Date.now() + 3000;
    }
  },

  async bulkUpdateTrainingPayment(
    apps: any[],
    nextPayment: 'Lunas' | 'Belum Lunas',
    onProgress?: (done: number, total: number) => void
  ): Promise<{ success: boolean; total: number; syncedCount: number }> {
    const targets = Array.isArray(apps) ? apps.filter((a) => a && a.id) : [];
    const total = targets.length;
    if (total === 0) return { success: true, total: 0, syncedCount: 0 };

    const nowTs = Date.now();
    const nowIso = new Date(nowTs).toISOString();
    TRAINING_BULK_WRITE_LOCK_UNTIL = nowTs + 60000;
    clearSheetsCache('trainingApplications');

    try {
      // 1. Atomic local update (training_applications + hw_training_payment_map + hw_settings)
      const nextPaymentMap: Record<string, 'Lunas' | 'Belum Lunas'> = {
        ...readLocalTrainingPaymentMap()
      };
      const targetIds = new Set<string>();
      targets.forEach((a) => {
        const id = String(a.id).trim();
        if (id) {
          targetIds.add(id);
          nextPaymentMap[id] = nextPayment;
        }
      });
      writeLocalTrainingPaymentMap(nextPaymentMap, nowTs);

      try {
        const storedSettings = localStorage.getItem('hw_settings');
        if (storedSettings) {
          const parsedSettings = JSON.parse(storedSettings);
          if (parsedSettings && typeof parsedSettings === 'object') {
            safeStorageSet('hw_settings', {
              ...parsedSettings,
              trainingPaymentMap: nextPaymentMap,
              trainingPaymentMapUpdatedAt: String(nowTs)
            });
          }
        }
      } catch {}

      let localList: any[] = [];
      try {
        const stored = localStorage.getItem('training_applications');
        if (stored) {
          const parsed = JSON.parse(stored);
          if (Array.isArray(parsed)) localList = parsed;
        }
      } catch {}
      if (localList.length === 0) {
        const cached = MEMORY_CACHE.get('trainingApplications')?.data;
        if (Array.isArray(cached)) localList = [...cached];
      }

      const updatedLocal = localList.map((item: any) => {
        const key = String(item?.id || '').trim();
        return targetIds.has(key) ? { ...item, statusPembayaran: nextPayment, updatedAt: nowIso } : item;
      });
      targets.forEach((a) => {
        const key = String(a.id).trim();
        if (!updatedLocal.some((item: any) => String(item?.id || '').trim() === key)) {
          updatedLocal.unshift({ ...a, statusPembayaran: nextPayment, updatedAt: nowIso });
        }
      });

      const consolidated = applyTrainingPaymentMapToList(consolidateTrainingApplications(updatedLocal), nextPaymentMap);
      safeStorageSet('training_applications', consolidated);
      MEMORY_CACHE.set('trainingApplications', { data: consolidated, timestamp: Date.now() });
      emitEvent('training_applications_updated');
      broadcastSpreadsheetSync('hw_training_sync', { type: 'bulk_payment_updated', payment: nextPayment, count: total });

      onProgress?.(Math.max(1, Math.floor(total * 0.4)), total);

      // 2. ONE single Google Spreadsheet POST saves ALL payment statuses atomically & persistently!
      updateApiUrlFromStorage();
      if (IS_API_VALID) {
        await this.post({
          action: 'saveSettings',
          settings: {
            trainingPaymentMap: serializeCompactTrainingPaymentMap(nextPaymentMap),
            trainingPaymentMapUpdatedAt: String(nowTs)
          }
        });
        onProgress?.(Math.max(1, Math.floor(total * 0.8)), total);

        // 3. Best-effort sync to linked Users records (fetched ONCE, updated in parallel chunks of 6)
        try {
          const members = await this.getMembers();
          const normalizeKta = (v: unknown): string => {
            const s = String(v || '').replace(/[^a-zA-Z0-9]/g, '').toLowerCase();
            return s.length >= 3 && !/^0+$/.test(s) ? s : '';
          };
          const memberPayVal = nextPayment === 'Lunas' ? 'Lunas' : 'Belum Bayar';
          const toSync: any[] = [];
          const seenMemberIds = new Set<string>();

          targets.forEach((app) => {
            const appUid = String(app.userId || '').trim();
            const appEmail = String(app.email || '').toLowerCase().trim();
            const appKta = normalizeKta(app.noKta || app.nomorKta || app.nbm);
            const appNama = String(app.nama || app.namaLengkap || '').toLowerCase().trim();

            const m = members.find((x: any) => {
              if (appUid && String(x.id) === appUid) return true;
              if (appEmail && x.email && String(x.email).toLowerCase().trim() === appEmail) return true;
              if (appKta) {
                const cands = [x.noKta, x.nomorKta, x.nbm, (x as any).nomorKtaHwJateng];
                if (cands.some((c) => normalizeKta(c) === appKta)) return true;
              }
              if (appNama && String(x.namaLengkap || (x as any).nama || '').toLowerCase().trim() === appNama) return true;
              return false;
            });

            if (!m || seenMemberIds.has(String(m.id))) return;
            seenMemberIds.add(String(m.id));
            const curNorm = normalizeTrainingPaymentStatus(m.statusPembayaran);
            if (curNorm !== nextPayment) {
              toSync.push({ ...m, statusPembayaran: memberPayVal });
            }
          });

          if (toSync.length > 0) {
            const batchSize = 6;
            for (let i = 0; i < toSync.length; i += batchSize) {
              const chunk = toSync.slice(i, i + batchSize);
              await Promise.allSettled(
                chunk.map((mu) => this.saveMember(mu, { allowRoleAndActivationChange: false }))
              );
            }
            clearSheetsCache('members');
          }
        } catch (memberPayErr) {
          console.warn('Bulk member payment sync warning:', memberPayErr);
        }
      }

      onProgress?.(total, total);
      clearSheetsCache('trainingApplications');
      emitEvent('training_applications_updated');
      broadcastSpreadsheetSync('hw_training_sync', { type: 'bulk_payment_done', payment: nextPayment, count: total });
      broadcastSpreadsheetSync('hw_settings_sync', { type: 'payment_map_updated', ts: nowTs });

      return { success: true, total, syncedCount: total };
    } finally {
      TRAINING_BULK_WRITE_LOCK_UNTIL = Date.now() + 3000;
    }
  },

  async bulkMoveTrainingParticipants(
    apps: any[],
    targetActivity: any,
    onProgress?: (done: number, total: number) => void
  ): Promise<{ success: boolean; total: number; syncedCount: number; failedCount: number }> {
    const targets = Array.isArray(apps) ? apps.filter((a) => a && a.id) : [];
    const total = targets.length;
    if (total === 0 || !targetActivity) return { success: true, total: 0, syncedCount: 0, failedCount: 0 };

    const nowIso = new Date().toISOString();
    TRAINING_BULK_WRITE_LOCK_UNTIL = Date.now() + Math.max(45000, total * 2500);
    clearSheetsCache('trainingApplications');

    try {
      const patchApp = (a: any) => ({
        ...a,
        activityId: targetActivity.id || a.activityId,
        pelatihanAkanDiikuti: targetActivity.namaKegiatan || a.pelatihanAkanDiikuti,
        jenisPelatihan: targetActivity.jenisPelatihan || a.jenisPelatihan,
        lokasiPelatihan: targetActivity.lokasi || a.lokasiPelatihan,
        tanggalPelatihan: targetActivity.tanggal || a.tanggalPelatihan,
        biayaPelatihan: targetActivity.biaya || a.biayaPelatihan,
        updatedAt: nowIso
      });

      const patchedTargets = targets.map(patchApp);
      const patchedMap = new Map<string, any>();
      patchedTargets.forEach((p) => patchedMap.set(String(p.id).trim(), p));

      let localList: any[] = [];
      try {
        const stored = localStorage.getItem('training_applications');
        if (stored) {
          const parsed = JSON.parse(stored);
          if (Array.isArray(parsed)) localList = parsed;
        }
      } catch {}
      if (localList.length === 0) {
        const cached = MEMORY_CACHE.get('trainingApplications')?.data;
        if (Array.isArray(cached)) localList = [...cached];
      }

      const updatedLocal = localList.map((item: any) => {
        const key = String(item?.id || '').trim();
        return patchedMap.get(key) || item;
      });
      const consolidated = applyTrainingPaymentMapToList(consolidateTrainingApplications(updatedLocal));
      safeStorageSet('training_applications', consolidated);
      MEMORY_CACHE.set('trainingApplications', { data: consolidated, timestamp: Date.now() });
      emitEvent('training_applications_updated');
      broadcastSpreadsheetSync('hw_training_sync', { type: 'bulk_moved', count: total });

      updateApiUrlFromStorage();
      let syncedCount = 0;
      let failedCount = 0;
      let done = 0;
      onProgress?.(0, total);

      if (IS_API_VALID) {
        const batchSize = 6;
        for (let i = 0; i < patchedTargets.length; i += batchSize) {
          const chunk = patchedTargets.slice(i, i + batchSize);
          const results = await Promise.allSettled(
            chunk.map(async (item) => {
              try {
                await this.post({ action: 'saveTrainingApplication', ...cleanData(item) });
              } catch (err: any) {
                const msg = String(err?.message || err || '').toLowerCase();
                if (msg.includes('not found')) {
                  await this.post({ action: 'applyTraining', ...cleanData(item), isNewParticipant: false });
                } else {
                  throw err;
                }
              }
            })
          );
          results.forEach((r) => {
            if (r.status === 'fulfilled') syncedCount += 1;
            else failedCount += 1;
          });
          done += chunk.length;
          onProgress?.(done, total);
        }
      } else {
        syncedCount = total;
        onProgress?.(total, total);
      }

      // Sync target training role to matched members when moving participants
      try {
        const { roleKey: targetRoleKey, shortLabel: targetShortLabel } = resolveTrainingRoleFromApp({
          activityId: targetActivity.id,
          jenisPelatihan: targetActivity.jenisPelatihan,
          pelatihanAkanDiikuti: targetActivity.namaKegiatan
        });
        const members = await this.getMembers();
        const normalizeKta = (v: unknown): string => {
          const s = String(v || '').replace(/[^a-zA-Z0-9]/g, '').toLowerCase();
          return s.length >= 3 && !/^0+$/.test(s) ? s : '';
        };
        const memberUpdates: any[] = [];
        const seenMemberIds = new Set<string>();
        patchedTargets.forEach((app) => {
          if (!isActiveRegisteredTrainingApp(app)) return;
          const appUid = String(app.userId || '').trim();
          const appEmail = String(app.email || '').toLowerCase().trim();
          const appKta = normalizeKta(app.noKta || app.nomorKta || app.nbm);
          const appNama = String(app.nama || app.namaLengkap || '').toLowerCase().trim();
          const m = members.find((x: any) => {
            if (appUid && String(x.id) === appUid) return true;
            if (appEmail && x.email && String(x.email).toLowerCase().trim() === appEmail) return true;
            if (appKta && [x.noKta, x.nomorKta, x.nbm, (x as any).nomorKtaHwJateng].some((c) => normalizeKta(c) === appKta)) return true;
            if (appNama && String(x.namaLengkap || (x as any).nama || '').toLowerCase().trim() === appNama) return true;
            return false;
          });
          if (!m || seenMemberIds.has(String(m.id))) return;
          seenMemberIds.add(String(m.id));
          const merged = mergeMemberWithTrainingRoles(m, [targetRoleKey], [targetActivity.namaKegiatan, targetShortLabel].filter(Boolean));
          if (merged.changed) {
            memberUpdates.push({
              ...m,
              role: merged.role,
              roles: merged.roles,
              activeRole: merged.activeRole,
              pelatihan: merged.pelatihan,
              statusAktivasi: merged.statusAktivasi,
              status: merged.status,
              isVerified: merged.isVerified,
              _grantedTrainingRole: targetRoleKey,
              _grantedTrainingRoles: [targetRoleKey]
            });
          }
        });
        if (memberUpdates.length > 0) {
          for (let i = 0; i < memberUpdates.length; i += 6) {
            await Promise.allSettled(
              memberUpdates.slice(i, i + 6).map((mu) => this.saveMember(mu, { allowTrainingRoleGrant: true }))
            );
          }
          clearSheetsCache('members');
        }
      } catch (moveRoleErr) {
        console.warn('Bulk move member role sync warning:', moveRoleErr);
      }

      clearSheetsCache('trainingApplications');
      emitEvent('training_applications_updated');
      broadcastSpreadsheetSync('hw_training_sync', { type: 'bulk_moved_done', count: total });

      return { success: true, total, syncedCount, failedCount };
    } finally {
      TRAINING_BULK_WRITE_LOCK_UNTIL = Date.now() + 3000;
    }
  },

  async bulkDeleteTrainingParticipants(
    apps: any[],
    onProgress?: (done: number, total: number) => void
  ): Promise<{ success: boolean; total: number; syncedCount: number; failedCount: number }> {
    const targets = Array.isArray(apps) ? apps.filter((a) => a && a.id) : [];
    const total = targets.length;
    if (total === 0) return { success: true, total: 0, syncedCount: 0, failedCount: 0 };

    TRAINING_BULK_WRITE_LOCK_UNTIL = Date.now() + Math.max(45000, total * 2500);
    clearSheetsCache('trainingApplications');
    clearSheetsCache('members');

    try {
      let localList: any[] = [];
      try {
        const stored = localStorage.getItem('training_applications');
        if (stored) {
          const parsed = JSON.parse(stored);
          if (Array.isArray(parsed)) localList = parsed;
        }
      } catch {}
      if (localList.length === 0) {
        const cached = MEMORY_CACHE.get('trainingApplications')?.data;
        if (Array.isArray(cached)) localList = [...cached];
      }

      const targetIds = new Set<string>(targets.map((a) => String(a.id).trim()));
      const isVictim = (row: any) =>
        row &&
        (targetIds.has(String(row.id || '').trim()) ||
          targets.some((t) => isSameTrainingParticipant(row, t)));

      const allVictimRows = localList.filter(isVictim);
      const allVictimIds = Array.from(
        new Set([
          ...Array.from(targetIds),
          ...allVictimRows.map((r: any) => String(r?.id || '').trim()).filter(Boolean)
        ])
      );

      // 1. Atomic local purge + tombstones + payment map cleanup
      let remainingLocal: any[] = [];
      let paymentMapDirty = false;
      const nextPaymentMap = { ...readLocalTrainingPaymentMap() };
      allVictimIds.forEach((vid) => {
        if (nextPaymentMap[vid]) {
          delete nextPaymentMap[vid];
          paymentMapDirty = true;
        }
      });
      if (paymentMapDirty) {
        writeLocalTrainingPaymentMap(nextPaymentMap, Date.now());
      }

      try {
        const dStr = localStorage.getItem('hw_deleted_training_ids');
        const prevDeleted: string[] = dStr ? JSON.parse(dStr).map(String) : [];
        safeStorageSet('hw_deleted_training_ids', Array.from(new Set([...prevDeleted, ...allVictimIds])));

        remainingLocal = localList.filter((row: any) => !isVictim(row));
        safeStorageSet('training_applications', remainingLocal);
        MEMORY_CACHE.set('trainingApplications', { data: remainingLocal, timestamp: Date.now() });
        purgeDeletedTrainingLocalCaches([...targets, ...allVictimRows]);
      } catch {}

      emitEvent('training_applications_updated');
      broadcastSpreadsheetSync('hw_training_sync', { type: 'bulk_deleted', ids: allVictimIds });

      // 2. Concurrent Google Sheets deletes
      updateApiUrlFromStorage();
      let syncedCount = 0;
      let failedCount = 0;
      let done = 0;
      onProgress?.(0, total);

      if (IS_API_VALID) {
        const batchSize = 6;
        for (let i = 0; i < targets.length; i += batchSize) {
          const chunk = targets.slice(i, i + batchSize);
          const results = await Promise.allSettled(
            chunk.map(async (app) => {
              const id = String(app.id).trim();
              await this.post({
                action: 'deleteTrainingApplication',
                id,
                userId: app.userId || '',
                email: app.email || '',
                noKta: app.noKta || app.nomorKta || app.nbm || '',
                noWa: app.noWa || app.noHp || '',
                nama: app.nama || app.namaLengkap || '',
                activityId: app.activityId || '',
                pelatihanAkanDiikuti: app.pelatihanAkanDiikuti || ''
              });
            })
          );
          results.forEach((r) => {
            if (r.status === 'fulfilled') syncedCount += 1;
            else failedCount += 1;
          });
          done += chunk.length;
          onProgress?.(done, total);
        }

        if (paymentMapDirty) {
          const nowTs = Date.now();
          this.post({
            action: 'saveSettings',
            settings: {
              trainingPaymentMap: serializeCompactTrainingPaymentMap(nextPaymentMap),
              trainingPaymentMapUpdatedAt: String(nowTs)
            }
          }).catch(() => {});
        }

        // 3. Clean linked members ONCE (not N times!)
        try {
          const members = await this.getMembers();
          const normalizeKta = (v: unknown): string => {
            const s = String(v || '').replace(/[^a-zA-Z0-9]/g, '').toLowerCase();
            return s.length >= 3 && !/^0+$/.test(s) ? s : '';
          };

          const memberCleanupMap = new Map<string, { member: any; victims: any[] }>();
          targets.forEach((victim) => {
            const vUid = String(victim.userId || '').trim();
            const vEmail = String(victim.email || '').trim().toLowerCase();
            const vKta = normalizeKta(victim.noKta || victim.nomorKta || victim.nbm);

            const m = members.find((x: any) => {
              if (doesTrainingRecordMatchMember(victim, x)) return true;
              if (vUid && !vUid.startsWith('user-manual-') && String(x.id || '').trim() === vUid) return true;
              if (vEmail && vEmail.includes('@') && String(x.email || '').trim().toLowerCase() === vEmail) return true;
              if (vKta) {
                const cands = [x.noKta, x.nomorKta, x.nbm, (x as any).nomorKtaHwJateng];
                if (cands.some((c) => normalizeKta(c) === vKta)) return true;
              }
              return false;
            });

            if (m) {
              const mId = String(m.id);
              const existing = memberCleanupMap.get(mId);
              if (existing) existing.victims.push(victim);
              else memberCleanupMap.set(mId, { member: m, victims: [victim] });
            }
          });

          const cleanupEntries = Array.from(memberCleanupMap.values());
          for (let i = 0; i < cleanupEntries.length; i += 6) {
            const chunk = cleanupEntries.slice(i, i + 6);
            await Promise.allSettled(
              chunk.map(async ({ member, victims }) => {
                const cleaned = computeMemberAfterTrainingDeletion(member, victims, remainingLocal);
                await this.saveMember(
                  {
                    ...member,
                    pelatihan: cleaned.pelatihan,
                    role: cleaned.role,
                    roles: cleaned.roles,
                    activeRole: cleaned.activeRole,
                    trainingAppId: cleaned.trainingAppId
                  },
                  { allowTrainingRoleRevoke: true }
                );
              })
            );
          }
          if (cleanupEntries.length > 0) {
            clearSheetsCache('members');
          }
        } catch (cleanupErr) {
          console.warn('Bulk member cleanup warning:', cleanupErr);
        }
      } else {
        syncedCount = total;
        onProgress?.(total, total);
      }

      clearSheetsCache('trainingApplications');
      emitEvent('training_applications_updated');
      broadcastSpreadsheetSync('hw_training_sync', { type: 'bulk_deleted_done', count: total });

      return { success: true, total, syncedCount, failedCount };
    } finally {
      TRAINING_BULK_WRITE_LOCK_UNTIL = Date.now() + 3000;
    }
  },

  async bulkSetAllTrainingParticipantsToActivity(activityData?: any): Promise<{ success: boolean; count: number }> {
    clearSheetsCache('trainingApplications');
    clearSheetsCache('members');
    const list = await this.getTrainingApplications();
    const updatedList = list.map(app => {
      const migrated = migrateParticipantToJayaMelati1Solo(app);
      if (activityData) {
        return {
          ...migrated,
          pelatihanAkanDiikuti: activityData.namaKegiatan || activityData.jenisPelatihan || migrated.pelatihanAkanDiikuti,
          lokasiPelatihan: activityData.lokasi || activityData.lokasiPelatihan || migrated.lokasiPelatihan,
          tanggalPelatihan: activityData.tanggal || activityData.tanggalPelatihan || migrated.tanggalPelatihan
        };
      }
      return migrated;
    });
    safeStorageSet('training_applications', consolidateTrainingApplications(updatedList));
    emitEvent('training_applications_updated');

    if (IS_API_VALID) {
      Promise.allSettled(updatedList.slice(0, 80).map(item => this.post({ action: 'saveTrainingApplication', ...item }))).catch(() => {});
    }
    return { success: true, count: updatedList.length };
  },

  async bulkSetAllTrainingParticipantsToJayaMelati1Solo(): Promise<{ success: boolean; count: number }> {
    return this.bulkSetAllTrainingParticipantsToActivity();
  },

  async restoreSolo70TrainingParticipants(): Promise<{ success: boolean; count: number }> {
    return { success: false, count: 0 };
  },

  async clearPostTestScoresForTraining(targetActivityId: string = 'all'): Promise<{ success: boolean; count: number }> {
    clearSheetsCache('trainingApplications');
    let localStored: any[] = [];
    try {
      localStored = JSON.parse(localStorage.getItem('training_applications') || '[]');
      if (!Array.isArray(localStored)) localStored = [];
    } catch {}

    let modifiedCount = 0;
    const updatedList = localStored.map((app: any) => {
      if (!app) return app;
      const appActId = app.activityId || '';
      const appKegiatan = (app.namaKegiatan || app.pelatihanAkanDiikuti || '').toLowerCase();
      const isTarget =
        targetActivityId === 'all' ||
        !targetActivityId ||
        appActId === targetActivityId ||
        appKegiatan.includes('solo') ||
        appKegiatan.includes('jaya melati 1 solo') ||
        String(app.id || '').startsWith('train-jm1-solo') ||
        app.postTestScore !== undefined ||
        app.postTestData;

      if (isTarget) {
        modifiedCount++;
        const copy = { ...app };
        delete copy.postTestScore;
        delete copy.postTestData;
        delete copy.postTestSubmittedAt;
        delete copy.posttestscore;
        delete copy.posttestdata;
        delete copy.posttestsubmittedat;
        delete copy.post_test_score;
        delete copy.post_test_data;
        delete copy.post_test_submitted_at;
        copy.statusKelulusan = 'Proses Pelatihan';
        copy.nilai = '';
        copy.remark = 'Sedang mengikuti proses pelatihan Jaya Melati 1 Kwarda HW Solo.';
        return copy;
      }
      return app;
    });

    safeStorageSet('training_applications', consolidateTrainingApplications(updatedList));
    try {
      localStorage.removeItem('offline_post_test_submissions');
      localStorage.removeItem('post_test_submissions');
    } catch {}
    emitEvent('training_applications_updated');

    if (IS_API_VALID) {
      Promise.allSettled(
        updatedList.filter(a => a && a.id).slice(0, 80).map(item => this.post({ action: 'saveTrainingApplication', ...item }))
      ).catch(() => {});
    }

    return { success: true, count: modifiedCount || updatedList.length };
  },

  async updateAttendance(id: string | number, kehadiranStr: string, extraAppInfo?: any): Promise<any> {
    const appId = String(id || '').trim();
    const nowIso = new Date().toISOString();
    // Read local/cached list immediately so attendance is persisted in real time without waiting for remote GET
    let list: any[] = [];
    try {
      const stored = localStorage.getItem('training_applications');
      if (stored) {
        const parsed = JSON.parse(stored);
        if (Array.isArray(parsed)) list = [...parsed];
      }
    } catch {}
    if (list.length === 0) {
      const cached = MEMORY_CACHE.get('trainingApplications')?.data;
      if (Array.isArray(cached)) list = [...cached];
    }

    const combinedRaw = [...list];
    let deletedIdsLocal: string[] = [];
    try {
      const dStr = localStorage.getItem('hw_deleted_training_ids');
      if (dStr) deletedIdsLocal = JSON.parse(dStr).map(String);
    } catch {}
    if (appId && deletedIdsLocal.includes(appId) && !combinedRaw.some((item) => item && String(item.id || '').trim() === appId && String(item.status || '').toLowerCase().trim() !== 'deleted')) {
      return { success: false, deleted: true, message: 'Data peserta pelatihan telah dihapus.' };
    }

    const isTargetMatch = (item: any): boolean => {
      if (!item) return false;
      if (appId && String(item.id || '').trim() === appId) return true;
      if (extraAppInfo && isSameTrainingParticipant(item, extraAppInfo)) return true;
      return false;
    };

    const updatedRawList: any[] = [];
    let primaryUpdated: any = null;

    for (const item of combinedRaw) {
      if (!item) continue;
      if (isTargetMatch(item)) {
        const mergedItem = cleanData({
          ...item,
          ...(extraAppInfo ? {
            email: item.email || extraAppInfo.email || '',
            noKta: item.noKta || extraAppInfo.noKta || '',
            noWa: item.noWa || extraAppInfo.noWa || ''
          } : {}),
          kehadiran: kehadiranStr,
          updatedAt: nowIso
        });
        updatedRawList.push(mergedItem);
        if (!primaryUpdated || String(mergedItem.id) === appId || mergedItem.status === 'approved') {
          primaryUpdated = mergedItem;
        }
      } else {
        updatedRawList.push(item);
      }
    }

    if (!primaryUpdated && extraAppInfo) {
      primaryUpdated = cleanData({
        ...extraAppInfo,
        id: appId || `training-${Date.now()}`,
        kehadiran: kehadiranStr,
        updatedAt: nowIso
      });
      updatedRawList.unshift(primaryUpdated);
    }

    const consolidated = consolidateTrainingApplications(updatedRawList);
    const finalConsolidated = consolidated.map((c) => {
      if (isTargetMatch(c)) {
        const nextC = { ...c, kehadiran: kehadiranStr, updatedAt: nowIso };
        primaryUpdated = nextC;
        return nextC;
      }
      return c;
    });

    safeStorageSet('training_applications', finalConsolidated);
    MEMORY_CACHE.set('trainingApplications', { data: finalConsolidated, timestamp: Date.now() });
    emitEvent('training_applications_updated');
    broadcastSpreadsheetSync('hw_training_sync', { type: 'attendance_updated', id: primaryUpdated?.id || appId });

    updateApiUrlFromStorage();
    const attendancePayload = {
      action: 'updateAttendance',
      id: primaryUpdated?.id || appId,
      kehadiran: kehadiranStr,
      email: primaryUpdated?.email || extraAppInfo?.email || '',
      nama: primaryUpdated?.nama || extraAppInfo?.nama || '',
      pelatihanAkanDiikuti: primaryUpdated?.pelatihanAkanDiikuti || extraAppInfo?.pelatihanAkanDiikuti || ''
    };
    if (IS_API_VALID) {
      try {
        await this.post(attendancePayload);
      } catch (e: any) {
        const msg = String(e?.message || e || '').toLowerCase();
        if (primaryUpdated && msg.includes('not found')) {
          try {
            await this.post({ action: 'applyTraining', ...primaryUpdated });
            await this.post(attendancePayload);
          } catch (retryErr: any) {
            console.warn('updateAttendance Sheets fallback warning:', retryErr);
            enqueuePendingSheetMutation(`updateAttendance::${attendancePayload.id}`, attendancePayload, 'hw_training_sync', retryErr?.message);
          }
        } else {
          console.warn('updateAttendance Sheets warning:', e);
          enqueuePendingSheetMutation(`updateAttendance::${attendancePayload.id}`, attendancePayload, 'hw_training_sync', e?.message);
        }
      }
      clearSheetsCache('trainingApplications');
    } else {
      enqueuePendingSheetMutation(`updateAttendance::${attendancePayload.id}`, attendancePayload, 'hw_training_sync', 'API URL not configured');
    }

    return { success: true, application: primaryUpdated };
  },

  async updateAssignmentGrade(
    id: string | number,
    tugasStr?: string,
    nilaiStr?: string,
    remarkStr?: string,
    statusKelulusanStr?: string,
    extraAppInfo?: any
  ): Promise<any> {
    const appId = String(id || '').trim();
    const updates: any = { updatedAt: new Date().toISOString() };
    if (tugasStr !== undefined) updates.tugas = tugasStr;
    if (nilaiStr !== undefined) updates.nilai = nilaiStr;
    if (remarkStr !== undefined) updates.remark = remarkStr;
    if (statusKelulusanStr !== undefined) {
      updates.statusKelulusan = statusKelulusanStr;
      if (statusKelulusanStr === 'Lulus') {
        updates.validasiPiagam = true;
        updates.validasiPiagamAt = new Date().toISOString();
      } else if (statusKelulusanStr === 'Tidak Lulus' || statusKelulusanStr === 'Proses Pelatihan') {
        updates.validasiPiagam = false;
      }
    }

    let list: any[] = [];
    try {
      const stored = localStorage.getItem('training_applications');
      if (stored) {
        const parsed = JSON.parse(stored);
        if (Array.isArray(parsed)) list = [...parsed];
      }
    } catch {}
    if (list.length === 0) {
      list = await this.getTrainingApplications();
    }

    let deletedIdsLocal: string[] = [];
    try {
      const dStr = localStorage.getItem('hw_deleted_training_ids');
      if (dStr) deletedIdsLocal = JSON.parse(dStr).map(String);
    } catch {}
    if (appId && deletedIdsLocal.includes(appId) && !list.some((t) => t && String(t.id || '').trim() === appId && String(t.status || '').toLowerCase().trim() !== 'deleted')) {
      return { success: false, deleted: true, message: 'Data peserta pelatihan telah dihapus.' };
    }

    let idx = list.findIndex(t => t && String(t.id) === appId);
    if (idx === -1 && extraAppInfo) {
      idx = list.findIndex(t => t && isSameTrainingParticipant(t, extraAppInfo));
    }

    let updated: any = null;
    if (idx >= 0) {
      list[idx] = { ...list[idx], ...updates };
      updated = list[idx];
    } else if (extraAppInfo) {
      updated = cleanData({ ...extraAppInfo, id: appId || `training-${Date.now()}`, ...updates });
      list.unshift(updated);
    }

    const consolidated = consolidateTrainingApplications(list);
    safeStorageSet('training_applications', consolidated);
    MEMORY_CACHE.set('trainingApplications', { data: consolidated, timestamp: Date.now() });
    emitEvent('training_applications_updated');
    broadcastSpreadsheetSync('hw_training_sync', { type: 'assignment_updated', id: updated?.id || appId });

    updateApiUrlFromStorage();
    const gradePayload = {
      action: 'updateAssignmentGrade',
      id: updated?.id || appId,
      tugas: tugasStr,
      nilai: nilaiStr,
      remark: remarkStr,
      statusKelulusan: statusKelulusanStr,
      ...(updates.validasiPiagam !== undefined ? { validasiPiagam: updates.validasiPiagam } : {}),
      ...(updates.validasiPiagamAt !== undefined ? { validasiPiagamAt: updates.validasiPiagamAt } : {})
    };
    if (IS_API_VALID) {
      try {
        await this.post(gradePayload);
      } catch (e: any) {
        const msg = String(e?.message || e || '').toLowerCase();
        if (updated && msg.includes('not found')) {
          try {
            await this.post({ action: 'applyTraining', ...updated });
            await this.post(gradePayload);
          } catch (retryErr: any) {
            console.warn('updateAssignmentGrade Sheets fallback warning:', retryErr);
            enqueuePendingSheetMutation(`updateAssignmentGrade::${gradePayload.id}`, gradePayload, 'hw_training_sync', retryErr?.message);
          }
        } else {
          console.warn('updateAssignmentGrade Sheets warning:', e);
          enqueuePendingSheetMutation(`updateAssignmentGrade::${gradePayload.id}`, gradePayload, 'hw_training_sync', e?.message);
        }
      }
      clearSheetsCache('trainingApplications');
    } else {
      enqueuePendingSheetMutation(`updateAssignmentGrade::${gradePayload.id}`, gradePayload, 'hw_training_sync', 'API URL not configured');
    }

    return { success: true, application: updated };
  },

  async updatePiagamValidation(
    appOrId: any,
    isValidated: boolean,
    computedFinalScore?: number
  ): Promise<any> {
    const appObj = typeof appOrId === 'object' && appOrId !== null ? appOrId : null;
    const appId = String(appObj?.id || appOrId || '').trim();
    if (!appId) return { success: false };

    const nextStatus = isValidated ? 'Lulus' : 'Proses Pelatihan';
    const nowIso = new Date().toISOString();
    const nilaiStr =
      appObj?.nilai !== undefined && appObj?.nilai !== null && String(appObj.nilai).trim() !== ''
        ? String(appObj.nilai)
        : computedFinalScore !== undefined
          ? `${computedFinalScore}%`
          : undefined;

    let list: any[] = [];
    try {
      const stored = localStorage.getItem('training_applications');
      if (stored) {
        const parsed = JSON.parse(stored);
        if (Array.isArray(parsed)) list = [...parsed];
      }
    } catch {}
    if (list.length === 0) {
      list = await this.getTrainingApplications();
    }

    let deletedIdsLocal: string[] = [];
    try {
      const dStr = localStorage.getItem('hw_deleted_training_ids');
      if (dStr) deletedIdsLocal = JSON.parse(dStr).map(String);
    } catch {}
    if (appId && deletedIdsLocal.includes(appId) && !list.some((t) => t && String(t.id || '').trim() === appId && String(t.status || '').toLowerCase().trim() !== 'deleted')) {
      return { success: false, deleted: true, message: 'Data peserta pelatihan telah dihapus.' };
    }

    let idx = list.findIndex(t => t && String(t.id) === appId);
    if (idx === -1 && appObj) {
      idx = list.findIndex(t => t && isSameTrainingParticipant(t, appObj));
    }

    const patch: Record<string, any> = {
      validasiPiagam: isValidated,
      validasiPiagamAt: isValidated ? nowIso : '',
      statusKelulusan: nextStatus,
      ...(nilaiStr !== undefined ? { nilai: nilaiStr } : {}),
      updatedAt: nowIso
    };

    let updated: any = null;
    if (idx >= 0) {
      list[idx] = { ...list[idx], ...patch };
      updated = list[idx];
    } else if (appObj) {
      updated = cleanData({ ...appObj, id: appId, ...patch });
      list.unshift(updated);
    }

    const consolidated = consolidateTrainingApplications(list);
    safeStorageSet('training_applications', consolidated);
    MEMORY_CACHE.set('trainingApplications', { data: consolidated, timestamp: Date.now() });
    emitEvent('training_applications_updated');
    broadcastSpreadsheetSync('hw_training_sync', { type: 'piagam_updated', id: updated?.id || appId, isValidated });

    updateApiUrlFromStorage();
    const piagamPayload = {
      action: 'updateGrade',
      id: updated?.id || appId,
      nilai: updated?.nilai || nilaiStr || '',
      remark: updated?.remark || '',
      statusKelulusan: nextStatus,
      validasiPiagam: isValidated,
      validasiPiagamAt: isValidated ? nowIso : ''
    };
    if (IS_API_VALID) {
      try {
        await this.post(piagamPayload);
      } catch (e: any) {
        const msg = String(e?.message || e || '').toLowerCase();
        if (updated && msg.includes('not found')) {
          try {
            await this.post({ action: 'applyTraining', ...updated });
            await this.post(piagamPayload);
          } catch (retryErr: any) {
            console.warn('updatePiagamValidation Sheets fallback warning:', retryErr);
            enqueuePendingSheetMutation(`updatePiagam::${piagamPayload.id}`, piagamPayload, 'hw_training_sync', retryErr?.message);
          }
        } else {
          console.warn('updatePiagamValidation Sheets warning:', e);
          enqueuePendingSheetMutation(`updatePiagam::${piagamPayload.id}`, piagamPayload, 'hw_training_sync', e?.message);
        }
      }
      clearSheetsCache('trainingApplications');
    } else {
      enqueuePendingSheetMutation(`updatePiagam::${piagamPayload.id}`, piagamPayload, 'hw_training_sync', 'API URL not configured');
    }

    return { success: true, application: updated };
  },

  async submitAssignment(id: string, tugas: string, extraAppInfo?: any): Promise<any> {
    return this.updateAssignmentGrade(id, tugas, undefined, undefined, undefined, extraAppInfo);
  },

  async submitTestSubmission(id: string, submission: any, extraParticipantInfo?: any): Promise<any> {
    const appId = String(id || '').trim();
    // Normalize both 'post_test'/'posttest' and 'pre_test'/'pretest', and always transmit canonical 'pre_test'/'post_test'
    const rawType = String(submission?.testType || '').toLowerCase().replace(/[^a-z]/g, '');
    const isPost = rawType === 'posttest';
    const canonicalTestType: 'pre_test' | 'post_test' = isPost ? 'post_test' : 'pre_test';
    const score = Number(submission?.score ?? 0);
    const normalizedSub =
      typeof submission === 'object' && submission !== null
        ? { ...submission, testType: canonicalTestType, score }
        : submission;
    const serializedData = typeof normalizedSub === 'string' ? normalizedSub : JSON.stringify(normalizedSub);
    const submittedAt = submission?.submittedAt || new Date().toISOString();

    // Update local/cached list immediately so UI & Admin see results in real time
    let list: any[] = [];
    try {
      const stored = localStorage.getItem('training_applications');
      if (stored) {
        const parsed = JSON.parse(stored);
        if (Array.isArray(parsed)) list = [...parsed];
      }
    } catch {}
    if (list.length === 0) {
      const cached = MEMORY_CACHE.get('trainingApplications')?.data;
      if (Array.isArray(cached)) list = [...cached];
    }

    let deletedIdsLocal: string[] = [];
    try {
      const dStr = localStorage.getItem('hw_deleted_training_ids');
      if (dStr) deletedIdsLocal = JSON.parse(dStr).map(String);
    } catch {}
    if (appId && deletedIdsLocal.includes(appId) && !list.some((t) => t && String(t.id || '').trim() === appId && String(t.status || '').toLowerCase().trim() !== 'deleted')) {
      return { success: false, deleted: true, message: 'Data peserta pelatihan telah dihapus.' };
    }

    let idx = list.findIndex(t => t && String(t.id) === appId);
    if (idx === -1 && extraParticipantInfo) {
      idx = list.findIndex(t => t && isSameTrainingParticipant(t, extraParticipantInfo));
    }

    const testFields =
      !isPost
        ? { preTestScore: score, preTestData: serializedData, preTestSubmittedAt: submittedAt, updatedAt: new Date().toISOString() }
        : { postTestScore: score, postTestData: serializedData, postTestSubmittedAt: submittedAt, updatedAt: new Date().toISOString() };

    let updated: any = null;
    if (idx >= 0) {
      list[idx] = { ...list[idx], ...testFields };
      updated = list[idx];
    } else {
      updated = cleanData({
        ...(extraParticipantInfo || {}),
        id: appId || `training-${Date.now()}`,
        nama: extraParticipantInfo?.nama || 'Peserta Pelatihan',
        email: extraParticipantInfo?.email || '',
        status: extraParticipantInfo?.status || 'approved',
        ...testFields
      });
      list.unshift(updated);
    }

    const consolidated = consolidateTrainingApplications(list);
    const consolidatedUpdated =
      consolidated.find(
        (c) =>
          c &&
          (String(c.id) === String(updated?.id) ||
            (updated && isSameTrainingParticipant(c, updated)))
      ) || updated;

    safeStorageSet('training_applications', consolidated);
    MEMORY_CACHE.set('trainingApplications', { data: consolidated, timestamp: Date.now() });
    emitEvent('training_applications_updated');
    broadcastSpreadsheetSync('hw_training_sync', {
      type: 'test_submitted',
      id: consolidatedUpdated?.id || updated?.id,
      testType: canonicalTestType,
      score
    });

    updateApiUrlFromStorage();
    const targetRecord = { ...(consolidatedUpdated || updated), ...testFields };
    const testPayload = {
      action: 'submitTestSubmission',
      id: targetRecord.id,
      testType: canonicalTestType,
      score,
      data: serializedData,
      submittedAt,
      email: targetRecord.email || '',
      nama: targetRecord.nama || '',
      pelatihanAkanDiikuti: targetRecord.pelatihanAkanDiikuti || '',
      ...testFields
    };
    if (IS_API_VALID) {
      try {
        await this.post(testPayload);
      } catch (e: any) {
        const msg = String(e?.message || e || '').toLowerCase();
        if (msg.includes('not found')) {
          try {
            await this.post({ action: 'applyTraining', ...targetRecord });
            await this.post(testPayload);
          } catch (retryErr: any) {
            console.warn('submitTestSubmission Sheets fallback warning:', retryErr);
            enqueuePendingSheetMutation(`submitTest::${targetRecord.id}::${canonicalTestType}`, testPayload, 'hw_training_sync', retryErr?.message);
          }
        } else {
          console.warn('submitTestSubmission Sheets warning:', e);
          enqueuePendingSheetMutation(`submitTest::${targetRecord.id}::${canonicalTestType}`, testPayload, 'hw_training_sync', e?.message);
        }
      }
      clearSheetsCache('trainingApplications');
    } else {
      enqueuePendingSheetMutation(`submitTest::${targetRecord.id}::${canonicalTestType}`, testPayload, 'hw_training_sync', 'API URL not configured');
    }

    // Dual-backup non-blocking ke Firestore agar data Penugasan Wajib 1 (Pre/Post Test) selalu aman
    const backupDocId = String(targetRecord.id || '').trim();
    if (backupDocId && !isFirestoreQuotaPaused()) {
      const firestoreBackupPayload = cleanData({
        id: backupDocId,
        nama: targetRecord.nama || '',
        email: targetRecord.email || '',
        pelatihanAkanDiikuti: targetRecord.pelatihanAkanDiikuti || '',
        activityId: targetRecord.activityId || '',
        status: targetRecord.status || 'approved',
        ...testFields
      });
      setDoc(doc(db, 'training_applications', backupDocId), firestoreBackupPayload, { merge: true }).catch((fsErr: any) => {
        if (isFirestoreQuotaError(fsErr)) {
          markFirestoreQuotaExceeded();
        } else {
          console.warn('submitTestSubmission Firestore backup warning:', fsErr);
        }
      });
    }

    return { success: true, application: { ...(consolidatedUpdated || updated), ...testFields } };
  },

  async updateGrade(
    id: string,
    nilaiOrObj: any,
    statusKelulusanArg?: string,
    remarkArg?: string
  ): Promise<any> {
    const isObj = nilaiOrObj && typeof nilaiOrObj === 'object';
    const gradeStr = isObj ? nilaiOrObj.grade ?? nilaiOrObj.nilai ?? '' : String(nilaiOrObj ?? '');
    const remarkStr = isObj ? nilaiOrObj.remark : remarkArg;
    const statusKelulusanStr = isObj ? nilaiOrObj.statusKelulusan : statusKelulusanArg;

    updateApiUrlFromStorage();
    if (IS_API_VALID) {
      try {
        await this.post({
          action: 'updateGrade',
          id,
          nilai: gradeStr,
          remark: remarkStr,
          statusKelulusan: statusKelulusanStr
        });
      } catch (e) {
        console.warn('updateGrade Sheets warning:', e);
      }
    }

    return this.updateAssignmentGrade(id, undefined, gradeStr, remarkStr, statusKelulusanStr);
  },

  async updateTrainingSchedule(
    id: string,
    lokasiPelatihan: string,
    tanggalPelatihan: string,
    pelatihanAkanDiikuti?: string
  ): Promise<any> {
    updateApiUrlFromStorage();
    if (IS_API_VALID) {
      try {
        await this.post({ action: 'updateTrainingSchedule', id, lokasiPelatihan, tanggalPelatihan, pelatihanAkanDiikuti });
      } catch (e) {
        console.warn('updateTrainingSchedule Sheets warning:', e);
      }
    }
    const payload: any = { id, lokasiPelatihan, tanggalPelatihan };
    if (pelatihanAkanDiikuti) payload.pelatihanAkanDiikuti = pelatihanAkanDiikuti;
    await this.createTrainingApplication(payload);
    return { success: true };
  },

  // --- CONTENTS / PLAYLIST / GALERI ---
  subscribeToContents(callback: (contents: Content[]) => void): () => void {
    this.getContents(undefined, true).then(callback).catch(() => callback([]));
    const handler = () => {
      try {
        const stored = localStorage.getItem('contents');
        if (stored) {
          callback(JSON.parse(stored));
          return;
        }
      } catch {}
      this.getContents(undefined, true).then(callback).catch(() => {});
    };
    let bc: BroadcastChannel | null = null;
    if (typeof window !== 'undefined') {
      window.addEventListener('contents_updated', handler);
      window.addEventListener('hw_contents_updated', handler);
      if (typeof BroadcastChannel !== 'undefined') {
        try {
          bc = new BroadcastChannel(REALTIME_CONTENT_CHANNEL);
          bc.onmessage = () => {
            this.getContents(undefined, true).then(callback).catch(() => {});
          };
        } catch {}
      }
    }
    return () => {
      if (typeof window !== 'undefined') {
        window.removeEventListener('contents_updated', handler);
        window.removeEventListener('hw_contents_updated', handler);
      }
      if (bc) {
        try { bc.close(); } catch {}
      }
    };
  },

  async getContents(section?: string, forceRefresh = false): Promise<Content[]> {
    if (forceRefresh) {
      clearSheetsCache('contents');
    }

    const isRunningTextSec = (s?: string) => {
      const clean = (s || '').trim().toLowerCase();
      return ['running-text', 'running_text', 'running text', 'runningtext', 'teks-berjalan', 'teks_berjalan'].includes(clean);
    };

    const isSectionMatch = (cSec: string | undefined, targetSec: string) => {
      const c = (cSec || '').trim().toLowerCase();
      const t = (targetSec || '').trim().toLowerCase();
      if (t === 'galeri' || t === 'video' || t === 'gallery') {
        return ['galeri', 'video', 'videos', 'galeri_video', 'galeri-video', 'gallery', 'youtube', 'media'].includes(c);
      }
      if (t === 'playlist' || t === 'lagu' || t === 'musik' || t === 'audio') {
        return ['playlist', 'lagu', 'musik', 'audio', 'songs', 'mars', 'song', 'music'].includes(c);
      }
      if (isRunningTextSec(t)) {
        return isRunningTextSec(c);
      }
      return c === t;
    };

    let deletedIds: string[] = [];
    try {
      const rawSettings = localStorage.getItem('hw_settings');
      if (rawSettings) {
        const p = JSON.parse(rawSettings);
        if (Array.isArray(p.deletedContentIds)) {
          deletedIds = p.deletedContentIds.map((x: any) => String(x));
        }
      }
    } catch {}

    const contentMap = new Map<string, Content>();
    const remoteSingletonSections = new Set<string>();
    const mockContents = this.getMockContents();
    mockContents.forEach((m: any) => {
      if (!m || m.section === 'playlist') return;
      if (m.id && deletedIds.includes(String(m.id))) return;
      const secLower = String(m.section || '').trim().toLowerCase();
      const isSingletonSeed = ['sosmed', 'kontak', 'running-text', 'profil'].includes(secLower);
      const key = isSingletonSeed
        ? `singleton:${secLower}`
        : (m.id || `${m.section}-${m.field2 || m.judul || m.field1 || ''}`).toString().trim().toLowerCase();
      if (key) contentMap.set(key, { ...m, _isMockSeed: true } as any);
    });

    const isMockProfilSeed = (rec: any) => {
      if (!rec) return false;
      const sec = String(rec.section || '').trim().toLowerCase();
      if (sec !== 'profil') return false;
      if ((rec as any)._isMockSeed) return true;
      return String(rec.id || '').trim() === 'content-profil-1' && !rec.updatedAt;
    };

    const mergeList = (arr: any[], defaultSection?: string, isRemote = false) => {
      if (!Array.isArray(arr)) return;
      arr.forEach((c: any) => {
        if (!c) return;
        if (c.id && deletedIds.includes(String(c.id))) return;
        const rawItem = defaultSection ? { ...c, section: c.section || defaultSection } : { ...c };
        const rawSecClean = String(rawItem.section || '').trim().toLowerCase();
        const secClean = isRunningTextSec(rawSecClean) ? 'running-text' : rawSecClean;
        const item = isRunningTextSec(rawSecClean) ? { ...rawItem, section: 'running-text' } : rawItem;
        const isSingletonSec = ['sosmed', 'kontak', 'running-text', 'profil'].includes(secClean);
        if (isRemote && isSingletonSec) {
          remoteSingletonSections.add(secClean);
        }
        const singletonKey = isSingletonSec ? `singleton:${secClean}` : '';
        const titleKey = String(item.field2 ?? item.judul ?? item.title ?? '').trim().toLowerCase();
        const urlKey = String(item.field1 ?? item.url ?? item.videoUrl ?? item.audioUrl ?? '').trim().toLowerCase();
        const idKey = String(item.id ?? '').trim().toLowerCase();
        let existingKey = '';
        if (isSingletonSec) {
          for (const [k, v] of contentMap.entries()) {
            if (isSectionMatch(item.section, v.section)) {
              existingKey = k;
              break;
            }
          }
        } else if (idKey && contentMap.has(idKey)) {
          existingKey = idKey;
        } else {
          for (const [k, v] of contentMap.entries()) {
            const vTitle = String(v.field2 ?? (v as any).judul ?? (v as any).title ?? '').trim().toLowerCase();
            const vUrl = String(v.field1 ?? (v as any).url ?? (v as any).videoUrl ?? (v as any).audioUrl ?? '').trim().toLowerCase();
            if (isSectionMatch(item.section, v.section) && ((titleKey && titleKey === vTitle) || (urlKey && urlKey === vUrl && isSectionMatch(item.section, 'galeri')))) {
              existingKey = k;
              break;
            }
          }
        }
        if (existingKey) {
          const prev: any = contentMap.get(existingKey) || {};
          const prevTime = prev.updatedAt ? new Date(prev.updatedAt).getTime() || 0 : 0;
          const itemTime = item.updatedAt ? new Date(item.updatedAt).getTime() || 0 : 0;
          const prevIsDefaultSosmed = String(prev.section || '').toLowerCase() === 'sosmed' && (String(prev.field4 || '').includes('L7r0U0u0U0u0U0u0U0u0') || String(prev.field1 || '') === '@hw_pusat' || String(prev.field1 || '') === 'HW Jateng') && !String(prev.field5 || '').trim().startsWith('[');
          const itemIsDefaultSosmed = String(item.section || '').toLowerCase() === 'sosmed' && (String(item.field4 || '').includes('L7r0U0u0U0u0U0u0U0u0') || String(item.field1 || '') === '@hw_pusat' || String(item.field1 || '') === 'HW Jateng') && !String(item.field5 || '').trim().startsWith('[');
          const prevIsDefaultKontak = String(prev.section || '').toLowerCase() === 'kontak' && String(prev.field2 || '') === 'Semarang, Jawa Tengah' && String(prev.field4 || '') === 'kwarwiljateng@gmail.com';
          const itemIsDefaultKontak = String(item.section || '').toLowerCase() === 'kontak' && String(item.field2 || '') === 'Semarang, Jawa Tengah' && String(item.field4 || '') === 'kwarwiljateng@gmail.com';
          const prevIsMock = Boolean(prev._isMockSeed) || isMockProfilSeed(prev) || prevIsDefaultSosmed || prevIsDefaultKontak;
          const itemIsMock = Boolean(item._isMockSeed) || isMockProfilSeed(item) || itemIsDefaultSosmed || itemIsDefaultKontak;

          if (prevIsMock && !itemIsMock) {
            const cleanItem = { ...item };
            delete cleanItem._isMockSeed;
            contentMap.set(existingKey, cleanItem);
          } else if (!prevIsMock && itemIsMock) {
            contentMap.set(existingKey, { ...prev });
          } else if (isSingletonSec) {
            if (isRemote) {
              // For remote singleton rows: newer timestamp wins; equal/un-timestamped later row replaces stale seed cleanly
              if (itemTime > prevTime || (prevTime === 0 && itemTime === 0)) {
                const cleanItem = { ...item };
                delete cleanItem._isMockSeed;
                if (!cleanItem.id && prev.id && !prev._isMockSeed) cleanItem.id = prev.id;
                contentMap.set(existingKey, cleanItem);
              }
            } else {
              // Merging local cache after remote: keep authoritative remote unless local has pending unsynced or strictly newer edit
              const isLocalPending = Boolean(item._pendingSync);
              const remotePresent = remoteSingletonSections.has(secClean);
              if (!remotePresent || isLocalPending || itemTime > prevTime) {
                if (itemTime >= prevTime || isLocalPending || !remotePresent) {
                  const cleanItem = { ...item };
                  delete cleanItem._isMockSeed;
                  contentMap.set(existingKey, cleanItem);
                }
              }
            }
          } else if (prevTime > 0 && itemTime > 0 && prevTime > itemTime && !item._pendingSync) {
            contentMap.set(existingKey, { ...item, ...prev });
          } else if (prevTime > 0 && itemTime === 0 && !item._pendingSync) {
            contentMap.set(existingKey, { ...prev });
          } else {
            const merged: any = { ...prev };
            delete merged._isMockSeed;
            const isItemNewer = Boolean(item._pendingSync) || (itemTime > 0 && itemTime >= prevTime);
            Object.entries(item).forEach(([k, v]) => {
              if (k === '_isMockSeed') return;
              if (v !== undefined && v !== null && (isItemNewer || String(v).trim() !== '')) {
                merged[k] = v;
              }
            });
            contentMap.set(existingKey, merged);
          }
        } else {
          const cleanItem = { ...item };
          if (!isRemote) delete cleanItem._isMockSeed;
          contentMap.set(singletonKey || idKey || `content-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`, cleanItem);
        }
      });
    };

    // Remote Google Spreadsheet first, then merge local caches (so newer/unsynced local edits stay intact while remote updates flow in)
    updateApiUrlFromStorage();
    if (IS_API_VALID) {
      const [remoteContents, remotePlaylist] = await Promise.all([
        fetchSheetsApi('getContents', section ? { section } : {}, 12000),
        !section || section === 'playlist' ? fetchSheetsApi('getPlaylist', {}, 12000) : Promise.resolve(null)
      ]);
      const apiContents: Content[] = Array.isArray(remoteContents)
        ? remoteContents
        : remoteContents?.contents || [];
      mergeList(apiContents, undefined, true);
      if (Array.isArray(remotePlaylist)) {
        mergeList(remotePlaylist, 'playlist', true);
      }
    }

    // Local caches (preserves unsynced/newer local edits cleanly)
    try {
      mergeList(JSON.parse(localStorage.getItem('contents') || '[]'));
    } catch {}
    try {
      mergeList(JSON.parse(localStorage.getItem('hw_playlist') || localStorage.getItem('playlist') || '[]'), 'playlist');
    } catch {}
    try {
      mergeList(JSON.parse(localStorage.getItem('hw_galeri') || localStorage.getItem('galeri') || '[]'), 'galeri');
    } catch {}

    let contents = Array.from(contentMap.values()).map((c: any) => {
      if (c && '_isMockSeed' in c) {
        const copy = { ...c };
        delete copy._isMockSeed;
        return copy;
      }
      return c;
    });
    if (deletedIds.length > 0) {
      contents = contents.filter(c => c && c.id && !deletedIds.includes(String(c.id)));
    }
    safeStorageSet('contents', contents);

    if (!section) return contents;
    const filtered = contents.filter((c: any) => isSectionMatch(c.section, section));
    if (['sosmed', 'kontak', 'running-text', 'profil'].includes(section.trim().toLowerCase()) && filtered.length > 1) {
      const latest = pickLatestSingletonContent(filtered, section);
      return latest ? [latest] : filtered.slice(0, 1);
    }
    return filtered;
  },

  async getGalleryVideos(): Promise<any[]> {
    const isVideoSection = (s: string | undefined) => {
      const clean = (s || '').trim().toLowerCase();
      return ['galeri', 'video', 'videos', 'galeri_video', 'galeri-video', 'gallery', 'youtube', 'media'].includes(clean);
    };

    const videoMap = new Map<string, any>();

    const upsertVideo = (rawItem: any, source: 'galeri' | 'kegiatan') => {
      if (!rawItem) return;
      const meta = resolveVideoMetadata(rawItem);
      const key = meta.videoId || meta.url || rawItem.id;
      if (!key) return;
      const existing = videoMap.get(key);
      const nextItem = {
        id: rawItem.id || (existing ? existing.id : (meta.videoId ? `video-${meta.videoId}` : `video-${key}`)),
        section: 'galeri',
        field1: meta.url || existing?.field1 || '',
        field2: (source === 'kegiatan' ? (rawItem.namaKegiatan || rawItem.judul || rawItem.nama || meta.title) : meta.title) || existing?.field2 || 'Video Hizbul Wathan',
        field3: (source === 'kegiatan' ? (rawItem.kategori || meta.category || 'Kegiatan HW') : meta.category) || existing?.field3 || 'Galeri HW',
        field4: rawItem.tanggal || meta.date || existing?.field4 || '',
        field5: (source === 'kegiatan' ? (rawItem.deskripsi || meta.description) : meta.description) || existing?.field5 || '',
        videoId: meta.videoId || existing?.videoId || '',
        title: (source === 'kegiatan' ? (rawItem.namaKegiatan || rawItem.judul || rawItem.nama || meta.title) : meta.title) || existing?.title || 'Video Hizbul Wathan',
        url: meta.url || existing?.url || '',
        category: (source === 'kegiatan' ? (rawItem.kategori || meta.category || 'Kegiatan HW') : meta.category) || existing?.category || 'Galeri HW',
        description: (source === 'kegiatan' ? (rawItem.deskripsi || meta.description) : meta.description) || existing?.description || '',
        date: rawItem.tanggal || meta.date || existing?.date || '',
        source: existing?.source === 'galeri' ? 'galeri' : source
      };
      videoMap.set(key, nextItem);
    };

    try {
      const galStored = localStorage.getItem('hw_galeri') || localStorage.getItem('galeri');
      if (galStored) {
        const parsedGal = JSON.parse(galStored);
        if (Array.isArray(parsedGal)) {
          parsedGal.forEach((c: any) => upsertVideo(c, 'galeri'));
        }
      }
    } catch {}

    try {
      const allContents = await this.getContents();
      allContents.forEach((c: any) => {
        if (!c || !isVideoSection(c.section)) return;
        upsertVideo(c, 'galeri');
      });
    } catch {}

    try {
      const activities = await this.getActivities();
      activities.forEach((act: any) => {
        if (!act || act.isPublished === false) return;
        const meta = resolveVideoMetadata(act);
        if (meta.videoId && !videoMap.has(meta.videoId)) {
          upsertVideo(act, 'kegiatan');
        }
      });
    } catch {}

    let deletedIds: string[] = [];
    try {
      const rawSettings = localStorage.getItem('hw_settings');
      if (rawSettings) {
        const p = JSON.parse(rawSettings);
        if (Array.isArray(p.deletedContentIds)) deletedIds = p.deletedContentIds.map((x: any) => String(x));
      }
    } catch {}

    return Array.from(videoMap.values()).filter(v => {
      const vId = (v.videoId || '').trim();
      const id = String(v.id || '').trim();
      if (deletedIds.includes(id) || (vId && deletedIds.includes(`video-${vId}`))) return false;
      return Boolean(vId || v.url);
    });
  },

  async saveContent(content: any): Promise<any> {
    clearSheetsCache('contents');
    clearSheetsCache('playlist');
    clearSheetsCache('galeri');
    updateApiUrlFromStorage();

    const rawSec = String(content.section || '').trim().toLowerCase();
    const isRunningText = ['running-text', 'running_text', 'running text', 'runningtext', 'teks-berjalan', 'teks_berjalan'].includes(rawSec);
    const sec = isRunningText ? 'running-text' : rawSec;
    const isPlaylist = ['playlist', 'lagu', 'musik', 'audio', 'songs', 'mars', 'song', 'music'].includes(sec);
    const isGallery = ['galeri', 'video', 'videos', 'gallery', 'youtube', 'media'].includes(sec);
    const isSingleton = ['sosmed', 'kontak', 'running-text', 'profil'].includes(sec);

    let f1 = String(content.field1 ?? content.audioUrl ?? content.videoUrl ?? content.url ?? '').trim();
    let f2 = String(content.field2 ?? content.judul ?? content.title ?? content.nama ?? '').trim();
    const f3 = String(content.field3 ?? content.pencipta ?? content.creator ?? content.category ?? content.kategori ?? '').trim();
    const f4 = String(content.field4 ?? content.date ?? content.tanggal ?? '').trim();
    const f5 = String(content.field5 ?? content.lyrics ?? content.lirik ?? content.description ?? content.deskripsi ?? '').trim();

    if (isPlaylist || isGallery) {
      const isUrl1 = f1.startsWith('http') || f1.includes('youtube.com') || f1.includes('youtu.be') || f1.endsWith('.mp3');
      const isUrl2 = f2.startsWith('http') || f2.includes('youtube.com') || f2.includes('youtu.be') || f2.endsWith('.mp3');
      if (!isUrl1 && isUrl2) {
        const temp = f1;
        f1 = f2;
        f2 = temp;
      }
    }

    const prevTitle = String(content.previousTitle || content.oldTitle || '').trim().toLowerCase();
    const prevUrl = String(content.previousUrl || content.oldUrl || '').trim().toLowerCase();
    const nowIso = new Date().toISOString();

    const resolvedTitle =
      sec === 'sosmed'
        ? 'Media Sosial Resmi'
        : sec === 'kontak'
        ? f1 || 'Kwartir Wilayah HW Jawa Tengah'
        : sec === 'running-text'
        ? 'Running Text'
        : f2;

    let resolvedId = String(content.id || '').trim();
    if (isSingleton && IS_API_VALID && (!resolvedId || resolvedId.startsWith('init-') || resolvedId === 'content-profil-1')) {
      try {
        const remoteRows = await fetchSheetsApi('getContents', { section: sec }, 8000);
        const rowsArr = Array.isArray(remoteRows) ? remoteRows : remoteRows?.contents || [];
        const matchedRemote = pickLatestSingletonContent(rowsArr, sec) || rowsArr.find((r: any) => String(r?.section || '').trim().toLowerCase() === sec);
        if (matchedRemote && String(matchedRemote.id || '').trim()) {
          resolvedId = String(matchedRemote.id).trim();
        }
      } catch {}
    }

    const normalized: any = cleanData({
      ...content,
      id: resolvedId || (isPlaylist ? `playlist-${Date.now()}` : isGallery ? `galeri-${Date.now()}` : isSingleton ? `${sec}-1` : `content-${Date.now()}`),
      section: isRunningText ? 'running-text' : (content.section || (isPlaylist ? 'playlist' : isGallery ? 'galeri' : 'konten')),
      field1: f1,
      field2: f2,
      field3: f3,
      field4: f4,
      field5: f5,
      judul: resolvedTitle,
      title: resolvedTitle,
      updatedAt: nowIso
    });

    if (isPlaylist) {
      const vokalisVal = (content as any).vokalis || (content as any).vocalist || (content as any).penyanyi || f4 || 'Paduan Suara HW';
      normalized.field4 = vokalisVal;
      normalized.vokalis = vokalisVal;
      normalized.vocalist = vokalisVal;
      normalized.audioUrl = f1;
      normalized.audiourl = f1;
      normalized.pencipta = f3 || 'Pandu Hizbul Wathan';
      normalized.creator = f3 || 'Pandu Hizbul Wathan';
      normalized.lirik = f5;
      normalized.lyrics = f5;

      try {
        let parsedPl = JSON.parse(localStorage.getItem('hw_playlist') || '[]');
        if (!Array.isArray(parsedPl)) parsedPl = [];
        const pIdx = parsedPl.findIndex(
          (c: any) =>
            String(c.id) === String(normalized.id) ||
            (prevTitle && String(c.field2 ?? c.judul ?? c.title ?? '').trim().toLowerCase() === prevTitle) ||
            (normalized.field2 && String(c.field2 ?? c.judul ?? c.title ?? '').trim().toLowerCase() === String(normalized.field2).toLowerCase())
        );
        if (pIdx >= 0) parsedPl[pIdx] = { ...parsedPl[pIdx], ...normalized };
        else parsedPl.unshift(normalized);
        safeStorageSet('hw_playlist', parsedPl);
        safeStorageSet('playlist', parsedPl);
      } catch {}
    }

    if (isGallery) {
      normalized.videoUrl = f1;
      normalized.url = f1;
      normalized.category = f3 || 'Galeri HW';
      normalized.kategori = f3 || 'Galeri HW';
      normalized.description = f5;
      normalized.deskripsi = f5;
      const vId = extractYoutubeId(f1) || extractYoutubeId(f2);
      if (vId) normalized.videoId = vId;

      try {
        let parsedGal = JSON.parse(localStorage.getItem('hw_galeri') || '[]');
        if (!Array.isArray(parsedGal)) parsedGal = [];
        const gIdx = parsedGal.findIndex(
          (c: any) =>
            String(c.id) === String(normalized.id) ||
            (prevUrl && String(c.field1 ?? c.url ?? c.videoUrl ?? '').trim().toLowerCase() === prevUrl) ||
            (prevTitle && String(c.field2 ?? c.judul ?? c.title ?? '').trim().toLowerCase() === prevTitle) ||
            (normalized.field1 && String(c.field1 ?? c.url ?? c.videoUrl ?? '').trim().toLowerCase() === String(normalized.field1).toLowerCase())
        );
        if (gIdx >= 0) parsedGal[gIdx] = { ...parsedGal[gIdx], ...normalized };
        else parsedGal.unshift(normalized);
        safeStorageSet('hw_galeri', parsedGal);
        safeStorageSet('galeri', parsedGal);
      } catch {}
    }

    try {
      const rawSettings = localStorage.getItem('hw_settings');
      if (rawSettings) {
        const p = JSON.parse(rawSettings);
        if (Array.isArray(p.deletedContentIds) && p.deletedContentIds.includes(String(normalized.id))) {
          p.deletedContentIds = p.deletedContentIds.filter((x: any) => String(x) !== String(normalized.id));
          safeStorageSet('hw_settings', p);
        }
      }
    } catch {}

    const persistContentsLocally = (itemToStore: any) => {
      try {
        let parsed = JSON.parse(localStorage.getItem('contents') || '[]');
        if (!Array.isArray(parsed)) parsed = [];
        const isSectionMatch = (secA?: string, secB?: string) => {
          const a = String(secA || '').toLowerCase().trim();
          const b = String(secB || '').toLowerCase().trim();
          if (a === b) return true;
          if (isRunningText && ['running-text', 'running_text', 'running text', 'runningtext', 'teks-berjalan', 'teks_berjalan'].includes(a)) return true;
          if (isPlaylist && ['playlist', 'lagu', 'musik', 'songs', 'mars', 'daftarlagu', 'dataplaylist'].includes(a)) return true;
          if (isGallery && ['galeri', 'gallery', 'video', 'videos'].includes(a)) return true;
          return false;
        };
        if (isSingleton) {
          parsed = parsed.filter((c: any) => !isSectionMatch(c?.section, itemToStore.section));
          parsed.unshift(itemToStore);
        } else {
          const idx = parsed.findIndex(
            (c: any) =>
              String(c.id) === String(itemToStore.id) ||
              (isSectionMatch(c.section, itemToStore.section) &&
                ((prevTitle && String(c.field2 ?? c.judul ?? c.title ?? '').trim().toLowerCase() === prevTitle) ||
                  (prevUrl && String(c.field1 ?? c.url ?? c.videoUrl ?? '').trim().toLowerCase() === prevUrl) ||
                  (itemToStore.field2 && String(c.field2 ?? c.judul ?? c.title ?? '').trim().toLowerCase() === String(itemToStore.field2).toLowerCase())))
          );
          if (idx >= 0) parsed[idx] = { ...parsed[idx], ...itemToStore };
          else parsed.unshift(itemToStore);
        }
        safeStorageSet('contents', parsed);
      } catch {}
    };

    let spreadsheetSynced = false;
    let syncError = '';
    updateApiUrlFromStorage();

    if (IS_API_VALID) {
      persistContentsLocally({ ...normalized, _pendingSync: true });
      emitEvent('contents_updated', { section: sec });
      emitEvent('hw_contents_updated', { section: sec });

      const primaryAction = isPlaylist ? 'savePlaylistItem' : isGallery ? 'saveGaleriItem' : 'saveContent';
      const postPayload = {
        action: primaryAction,
        ...normalized,
        previousTitle: content.previousTitle || content.oldTitle || '',
        previousUrl: content.previousUrl || content.oldUrl || ''
      };

      for (let attempt = 1; attempt <= 2; attempt++) {
        try {
          const res = await postSheetsApi(postPayload, 25000);
          if (res && res.status !== 'error' && res.success !== false && !res.error) {
            spreadsheetSynced = true;
            if (res.id) normalized.id = String(res.id);
            if (res.updatedAt) normalized.updatedAt = String(res.updatedAt);
            syncError = '';
            break;
          }
          syncError = String(res?.error || res?.message || 'Respons Apps Script tidak valid.');
        } catch (err: any) {
          syncError = err?.message || 'Gagal terhubung ke Google Spreadsheet.';
          console.warn(`[SHEETS] saveContent attempt ${attempt} warning:`, err);
          if (attempt < 2) {
            await new Promise((r) => setTimeout(r, 600));
          }
        }
      }

      if (spreadsheetSynced) {
        delete normalized._pendingSync;
        persistContentsLocally(normalized);
      } else {
        persistContentsLocally({ ...normalized, _pendingSync: true });
      }
      clearSheetsCache('contents');
      clearSheetsCache('playlist');
      clearSheetsCache('galeri');
    } else {
      persistContentsLocally(normalized);
    }

    emitEvent('contents_updated', { section: sec });
    emitEvent('hw_contents_updated', { section: sec });

    return { success: true, content: normalized, spreadsheetSynced, syncError };
  },

  async savePlaylistItem(item: any): Promise<any> {
    return this.saveContent({ ...item, section: 'playlist', type: 'list' });
  },

  async saveGaleriItem(item: any): Promise<any> {
    return this.saveContent({ ...item, section: 'galeri', type: 'list' });
  },

  async deletePlaylistItem(id: string, meta?: { title?: string; url?: string }): Promise<any> {
    return this.deleteContent(id, { ...meta, section: 'playlist' });
  },

  async deleteGaleriItem(id: string, meta?: { title?: string; url?: string }): Promise<any> {
    return this.deleteContent(id, { ...meta, section: 'galeri' });
  },

  async deleteContent(id: string, meta?: { title?: string; url?: string; section?: string }): Promise<any> {
    clearSheetsCache('contents');
    clearSheetsCache('playlist');
    clearSheetsCache('galeri');
    const cleanId = String(id || '').trim();
    const cleanTitle = String(meta?.title || '').trim().toLowerCase();
    const cleanUrl = String(meta?.url || '').trim().toLowerCase();

    ['hw_playlist', 'playlist', 'hw_galeri', 'galeri', 'contents'].forEach(key => {
      try {
        const stored = localStorage.getItem(key);
        if (stored) {
          const parsed = JSON.parse(stored);
          if (Array.isArray(parsed)) {
            safeStorageSet(
              key,
              parsed.filter((x: any) => {
                if (cleanId && String(x.id) === cleanId) return false;
                if (cleanTitle && String(x.field2 || x.judul || x.title || '').trim().toLowerCase() === cleanTitle) return false;
                if (cleanUrl && String(x.field1 || x.url || x.videoUrl || x.audioUrl || '').trim().toLowerCase() === cleanUrl) return false;
                return true;
              })
            );
          }
        }
      } catch {}
    });

    try {
      const rawSettings = localStorage.getItem('hw_settings');
      const p = rawSettings ? JSON.parse(rawSettings) : {};
      const deleted = Array.isArray(p.deletedContentIds) ? p.deletedContentIds : [];
      if (cleanId && !deleted.includes(cleanId)) {
        deleted.push(cleanId);
        p.deletedContentIds = deleted;
        safeStorageSet('hw_settings', p);
      }
    } catch {}

    emitEvent('contents_updated');
    emitEvent('hw_contents_updated');

    let spreadsheetSynced = false;
    updateApiUrlFromStorage();
    if (IS_API_VALID) {
      try {
        const sec = (meta?.section || '').toLowerCase();
        const delAction = sec === 'playlist' ? 'deletePlaylistItem' : sec === 'galeri' ? 'deleteGaleriItem' : 'deleteContent';
        const res = await this.post({
          action: delAction,
          id: cleanId,
          title: meta?.title || '',
          url: meta?.url || ''
        });
        spreadsheetSynced = Boolean(res && res.status !== 'error');
        clearSheetsCache('contents');
        clearSheetsCache('playlist');
        clearSheetsCache('galeri');
      } catch (err) {
        console.warn('[SHEETS] deleteContent warning:', err);
      }
    }

    return { success: true, spreadsheetSynced };
  },

  // --- SETTINGS ---
  async getSettings(): Promise<any> {
    const safeParse = (val: any, fallback: any) => {
      if (!val) return fallback;
      if (typeof val === 'string') {
        const trimmed = val.trim();
        if (trimmed.startsWith('[') && trimmed.endsWith(']')) {
          try {
            return JSON.parse(trimmed);
          } catch {}
        }
        if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
          try {
            return JSON.parse(trimmed);
          } catch {}
        }
        if (trimmed.includes(',')) return trimmed.split(',').map((x: string) => x.trim()).filter(Boolean);
        if (trimmed === '') return fallback;
        return [trimmed];
      }
      if (Array.isArray(val) || typeof val === 'object') return val;
      return fallback;
    };

    let localParsed: any = null;
    try {
      const localSettle = localStorage.getItem('hw_settings');
      if (localSettle) localParsed = JSON.parse(localSettle);
    } catch {}

    let remoteSettings: any = null;
    updateApiUrlFromStorage();
    const apiRes = IS_API_VALID
      ? await fetchSheetsApi('getSettings', {}, 10000).catch(() => null)
      : null;
    if (apiRes && typeof apiRes === 'object') {
      remoteSettings = apiRes;
    }

    const extractTestTs = (src: any): number => {
      if (!src || typeof src !== 'object') return 0;
      const tryTs = (val: any): number => {
        if (!val) return 0;
        if (typeof val === 'number') return Number.isFinite(val) ? val : 0;
        const ms = new Date(val).getTime();
        return Number.isFinite(ms) ? ms : 0;
      };
      const preObj = safeParse(src.preTestSettings, null);
      const postObj = safeParse(src.postTestSettings, null);
      return Math.max(
        tryTs(src.testSettingsUpdatedAt),
        tryTs(preObj?.updatedAt),
        tryTs(postObj?.updatedAt),
        tryTs(src.updatedAt)
      );
    };

    const parsed = {
      appName: 'HW App',
      orgName: 'HW Org',
      waConfirmation: '628',
      lastBackup: '-',
      trainingTypes: DEFAULT_TRAINING_TYPES,
      trainingActivities: [],
      trainingLocations: ['Gedung Dakwah Muhammadiyah Jateng', 'Kwarda Banyumas', 'Pusdiklat HW Jateng'],
      trainingDates: ['12-14 Juli 2026', '1-3 Agustus 2026', '15-17 September 2026'],
      upgradeFees: DEFAULT_UPGRADE_FEES,
      ...(localParsed || {}),
      ...(remoteSettings || {})
    };

    // Pick the strictly freshest test access state across Google Spreadsheet and recent localStorage
    const testCandidates = [
      { src: localParsed, ts: extractTestTs(localParsed), priority: 1 },
      { src: remoteSettings, ts: extractTestTs(remoteSettings), priority: 2 }
    ].filter((c) => c.src && typeof c.src === 'object' && (c.src.preTestSettings || c.src.postTestSettings || c.src.testAccessByTarget || c.src.testConfigsByTarget));

    testCandidates.sort((a, b) => (b.ts !== a.ts ? b.ts - a.ts : b.priority - a.priority));
    const freshestTestSource = testCandidates[0]?.src || parsed;

    const mergedTargetConfigs: Record<string, any> = {
      ...safeParse(parsed.testConfigsByTarget, {}),
    };
    const mergedAccessMap: Record<string, any> = {
      ...safeParse(parsed.testAccessByTarget, {}),
      ...safeParse(freshestTestSource?.testAccessByTarget, {})
    };
    for (const [tKey, accessEntry] of Object.entries(mergedAccessMap)) {
      if (accessEntry && typeof accessEntry === 'object') {
        mergedTargetConfigs[tKey] = {
          ...(mergedTargetConfigs[tKey] || { targetKey: tKey }),
          ...((accessEntry as any).preTest ? { preTest: parseTestScheduleSettings((accessEntry as any).preTest, DEFAULT_PRE_TEST_SETTINGS) } : {}),
          ...((accessEntry as any).postTest ? { postTest: parseTestScheduleSettings((accessEntry as any).postTest, DEFAULT_POST_TEST_SETTINGS) } : {})
        };
      }
    }

    const resolvedPreSettings = parseTestScheduleSettings(
      freshestTestSource?.preTestSettings ?? mergedAccessMap.global?.preTest ?? parsed.preTestSettings,
      DEFAULT_PRE_TEST_SETTINGS
    );
    const resolvedPostSettings = parseTestScheduleSettings(
      freshestTestSource?.postTestSettings ?? mergedAccessMap.global?.postTest ?? parsed.postTestSettings,
      DEFAULT_POST_TEST_SETTINGS
    );
    mergedTargetConfigs.global = {
      ...(mergedTargetConfigs.global || { targetKey: 'global' }),
      preTest: resolvedPreSettings,
      postTest: resolvedPostSettings
    };
    mergedAccessMap.global = {
      ...(mergedAccessMap.global || {}),
      preTest: resolvedPreSettings,
      postTest: resolvedPostSettings
    };
    const resolvedTestSettingsUpdatedAt = String(
      freshestTestSource?.testSettingsUpdatedAt ||
        resolvedPreSettings.updatedAt ||
        resolvedPostSettings.updatedAt ||
        parsed.testSettingsUpdatedAt ||
        ''
    );

    const localPanduTs = readLocalPanduAdminTs();
    const remotePanduTs = Number(remoteSettings?.panduAdminAccountsUpdatedAt || 0) || 0;
    const isFreshLocalPandu = localPanduTs > remotePanduTs && Date.now() - localPanduTs < 120000;
    let resolvedPanduAdmins: PanduAdminEntry[] = readLocalPanduAdminAccounts();
    let resolvedPanduTs = String(localPanduTs || remotePanduTs || '');
    if (!isFreshLocalPandu && remoteSettings && remoteSettings.panduAdminAccounts !== undefined) {
      resolvedPanduAdmins = normalizePanduAdminList(remoteSettings.panduAdminAccounts);
      resolvedPanduTs = String(remotePanduTs || Date.now());
      try {
        safeStorageSet(PANDU_ADMINS_LOCAL_KEY, resolvedPanduAdmins);
        localStorage.setItem(PANDU_ADMINS_TS_KEY, resolvedPanduTs);
      } catch {}
    }

    const localBendaharaTs = readLocalBendaharaAdminTs();
    const remoteBendaharaTs = Number(remoteSettings?.bendaharaAdminAccountsUpdatedAt || 0) || 0;
    const isFreshLocalBendahara = localBendaharaTs > remoteBendaharaTs && Date.now() - localBendaharaTs < 120000;
    let resolvedBendaharaAdmins: PanduAdminEntry[] = readLocalBendaharaAdminAccounts();
    let resolvedBendaharaTs = String(localBendaharaTs || remoteBendaharaTs || '');
    if (!isFreshLocalBendahara && remoteSettings && remoteSettings.bendaharaAdminAccounts !== undefined) {
      resolvedBendaharaAdmins = normalizePanduAdminList(remoteSettings.bendaharaAdminAccounts);
      resolvedBendaharaTs = String(remoteBendaharaTs || Date.now());
      try {
        safeStorageSet(BENDAHARA_ADMINS_LOCAL_KEY, resolvedBendaharaAdmins);
        localStorage.setItem(BENDAHARA_ADMINS_TS_KEY, resolvedBendaharaTs);
      } catch {}
    }

    const localPelatihTs = readLocalPelatihQabilahTs();
    const remotePelatihTs = Number(remoteSettings?.pelatihQabilahAccountsUpdatedAt || 0) || 0;
    const isFreshLocalPelatih = localPelatihTs > remotePelatihTs && Date.now() - localPelatihTs < 120000;
    let resolvedPelatihQabilah: PanduAdminEntry[] = readLocalPelatihQabilahAccounts();
    let resolvedPelatihTs = String(localPelatihTs || remotePelatihTs || '');
    if (!isFreshLocalPelatih && remoteSettings && remoteSettings.pelatihQabilahAccounts !== undefined) {
      resolvedPelatihQabilah = normalizePanduAdminList(remoteSettings.pelatihQabilahAccounts);
      resolvedPelatihTs = String(remotePelatihTs || Date.now());
      try {
        safeStorageSet(PELATIH_QABILAH_LOCAL_KEY, resolvedPelatihQabilah);
        localStorage.setItem(PELATIH_QABILAH_TS_KEY, resolvedPelatihTs);
      } catch {}
    }

    const localPaymentMapTs = readLocalTrainingPaymentMapTs();
    const remotePaymentMapTs = Number(remoteSettings?.trainingPaymentMapUpdatedAt || 0) || 0;
    const isFreshLocalPaymentMap =
      localPaymentMapTs > remotePaymentMapTs && Date.now() - localPaymentMapTs < 120000;
    let resolvedTrainingPaymentMap = readLocalTrainingPaymentMap();
    let resolvedTrainingPaymentMapTs = String(localPaymentMapTs || remotePaymentMapTs || '');
    if (!isFreshLocalPaymentMap && remoteSettings && remoteSettings.trainingPaymentMap !== undefined) {
      const remoteMap = parseTrainingPaymentMap(remoteSettings.trainingPaymentMap);
      const prevSerialized = serializeCompactTrainingPaymentMap(resolvedTrainingPaymentMap);
      resolvedTrainingPaymentMap = remoteMap;
      resolvedTrainingPaymentMapTs = String(remotePaymentMapTs || Date.now());
      writeLocalTrainingPaymentMap(remoteMap, Number(resolvedTrainingPaymentMapTs) || Date.now());
      if (serializeCompactTrainingPaymentMap(remoteMap) !== prevSerialized) {
        try {
          const cachedAppsRaw = localStorage.getItem('training_applications');
          if (cachedAppsRaw) {
            const cachedApps = JSON.parse(cachedAppsRaw);
            if (Array.isArray(cachedApps)) {
              const overlaid = applyTrainingPaymentMapToList(cachedApps, remoteMap);
              safeStorageSet('training_applications', overlaid);
              MEMORY_CACHE.set('trainingApplications', { data: overlaid, timestamp: Date.now() });
              emitEvent('training_applications_updated');
            }
          }
        } catch {}
      }
    }

    const rawResult = {
      ...parsed,
      trainingTypes: safeParse(parsed.trainingTypes, DEFAULT_TRAINING_TYPES),
      trainingActivities: safeParse(parsed.trainingActivities, []),
      trainingLocations: safeParse(parsed.trainingLocations, ['Gedung Dakwah Muhammadiyah Jateng', 'Kwarda Banyumas', 'Pusdiklat HW Jateng']),
      trainingDates: safeParse(parsed.trainingDates, ['12-14 Juli 2026', '1-3 Agustus 2026', '15-17 September 2026']),
      upgradeFees: safeParse(parsed.upgradeFees, DEFAULT_UPGRADE_FEES),
      preTestSettings: resolvedPreSettings,
      postTestSettings: resolvedPostSettings,
      testAccessByTarget: mergedAccessMap,
      testSettingsUpdatedAt: resolvedTestSettingsUpdatedAt,
      trainingQuestions: safeParse(parsed.trainingQuestions, DEFAULT_50_QUESTIONS),
      preTestQuestions: parsed.preTestQuestions ? safeParse(parsed.preTestQuestions, undefined) : undefined,
      postTestQuestions: parsed.postTestQuestions ? safeParse(parsed.postTestQuestions, undefined) : undefined,
      testConfigsByTarget: mergedTargetConfigs,
      trainingJenjangs: safeParse(parsed.trainingJenjangs, DEFAULT_JENJANG_CONFIGS),
      trainingCurricula: safeParse(parsed.trainingCurricula, {}),
      trainingTrainerConfigs: safeParse(parsed.trainingTrainerConfigs, {}),
      trainingPaymentConfigs: safeParse(parsed.trainingPaymentConfigs, {}),
      trainingPaymentMap: resolvedTrainingPaymentMap,
      trainingPaymentMapUpdatedAt: resolvedTrainingPaymentMapTs,
      assignedTasks: safeParse(parsed.assignedTasks, []),
      panduAdminAccounts: resolvedPanduAdmins,
      panduAdminAccountsUpdatedAt: resolvedPanduTs,
      bendaharaAdminAccounts: resolvedBendaharaAdmins,
      bendaharaAdminAccountsUpdatedAt: resolvedBendaharaTs,
      pelatihQabilahAccounts: resolvedPelatihQabilah,
      pelatihQabilahAccountsUpdatedAt: resolvedPelatihTs
    };
    const result = sanitizeTrainingSettingsObject(rawResult);

    safeStorageSet('hw_settings', result);
    return result;
  },

  subscribeToSettings(callback: (settings: any) => void): () => void {
    if (!sharedSettingsChannel) {
      sharedSettingsChannel = createSpreadsheetRealtimeChannel<any>({
        channelName: 'hw_settings_sync',
        intervalMs: 20000,
        minFocusGapMs: 6000,
        windowEventNames: ['hw_settings_updated'],
        storageKeys: ['hw_settings'],
        readLocal: () => {
          try {
            const stored = localStorage.getItem('hw_settings');
            return stored ? JSON.parse(stored) : null;
          } catch {
            return null;
          }
        },
        fetchRemote: () => this.getSettings(),
      });
    }
    return sharedSettingsChannel.subscribe(callback);
  },

  async saveSettings(settings: any): Promise<any> {
    if (settings?.gSheetApiUrl && typeof localStorage !== 'undefined') {
      localStorage.setItem('VITE_GSHEET_API_URL', String(settings.gSheetApiUrl).trim());
      updateApiUrlFromStorage();
    }

    const preservedPanduAdmins =
      settings?.panduAdminAccounts !== undefined
        ? normalizePanduAdminList(settings.panduAdminAccounts)
        : readLocalPanduAdminAccounts();
    const preservedPanduTs =
      settings?.panduAdminAccountsUpdatedAt || String(readLocalPanduAdminTs() || Date.now());
    const preservedBendaharaAdmins =
      settings?.bendaharaAdminAccounts !== undefined
        ? normalizePanduAdminList(settings.bendaharaAdminAccounts)
        : readLocalBendaharaAdminAccounts();
    const preservedBendaharaTs =
      settings?.bendaharaAdminAccountsUpdatedAt || String(readLocalBendaharaAdminTs() || Date.now());
    const preservedPelatihQabilah =
      settings?.pelatihQabilahAccounts !== undefined
        ? normalizePanduAdminList(settings.pelatihQabilahAccounts)
        : readLocalPelatihQabilahAccounts();
    const preservedPelatihQabilahTs =
      settings?.pelatihQabilahAccountsUpdatedAt || String(readLocalPelatihQabilahTs() || Date.now());
    const localPayMap = readLocalTrainingPaymentMap();
    const incomingPayMap =
      settings?.trainingPaymentMap !== undefined
        ? parseTrainingPaymentMap(settings.trainingPaymentMap)
        : {};
    const preservedTrainingPaymentMap =
      Object.keys(localPayMap).length > 0 || Object.keys(incomingPayMap).length > 0
        ? { ...incomingPayMap, ...localPayMap }
        : {};
    const preservedTrainingPaymentMapTs =
      String(Math.max(readLocalTrainingPaymentMapTs(), Number(settings?.trainingPaymentMapUpdatedAt || 0) || 0) || '');

    const nowIso = new Date().toISOString();
    const normalizedPre = parseTestScheduleSettings(settings.preTestSettings, DEFAULT_PRE_TEST_SETTINGS);
    const normalizedPost = parseTestScheduleSettings(settings.postTestSettings, DEFAULT_POST_TEST_SETTINGS);
    const testUpdatedAt = String(settings.testSettingsUpdatedAt || normalizedPre.updatedAt || normalizedPost.updatedAt || nowIso);

    const syncedTargets =
      settings?.testConfigsByTarget && typeof settings.testConfigsByTarget === 'object'
        ? { ...settings.testConfigsByTarget }
        : {};
    syncedTargets.global = {
      ...(syncedTargets.global || { targetKey: 'global' }),
      preTest: normalizedPre,
      postTest: normalizedPost
    };

    const compactAccess = buildCompactTestAccessPayload({
      ...settings,
      preTestSettings: normalizedPre,
      postTestSettings: normalizedPost,
      testConfigsByTarget: syncedTargets,
      testSettingsUpdatedAt: testUpdatedAt
    });

    const normalizedSettings = {
      ...settings,
      preTestSettings: normalizedPre,
      postTestSettings: normalizedPost,
      testConfigsByTarget: syncedTargets,
      testAccessByTarget: compactAccess.testAccessByTarget,
      testSettingsUpdatedAt: compactAccess.testSettingsUpdatedAt,
      panduAdminAccounts: preservedPanduAdmins,
      panduAdminAccountsUpdatedAt: preservedPanduTs,
      bendaharaAdminAccounts: preservedBendaharaAdmins,
      bendaharaAdminAccountsUpdatedAt: preservedBendaharaTs,
      pelatihQabilahAccounts: preservedPelatihQabilah,
      pelatihQabilahAccountsUpdatedAt: preservedPelatihQabilahTs,
      trainingPaymentMap: preservedTrainingPaymentMap,
      trainingPaymentMapUpdatedAt: preservedTrainingPaymentMapTs
    };
    safeStorageSet('hw_settings', normalizedSettings);
    emitEvent('hw_settings_updated', normalizedSettings);
    broadcastSpreadsheetSync('hw_settings_sync', { type: 'settings_saved' });

    updateApiUrlFromStorage();
    if (!IS_API_VALID) {
      return { success: true };
    }

    // Put compact, mission-critical keys FIRST and protect against Google Sheets 50,000-character cell limit
    const MAX_SHEET_CELL_CHARS = 48000;
    const serializedSettings: Record<string, any> = {
      testSettingsUpdatedAt: normalizedSettings.testSettingsUpdatedAt,
      preTestSettings: JSON.stringify(normalizedSettings.preTestSettings),
      postTestSettings: JSON.stringify(normalizedSettings.postTestSettings),
      testAccessByTarget: JSON.stringify(normalizedSettings.testAccessByTarget),
      ...(Object.keys(preservedTrainingPaymentMap).length > 0
        ? {
            trainingPaymentMap: serializeCompactTrainingPaymentMap(preservedTrainingPaymentMap),
            trainingPaymentMapUpdatedAt: preservedTrainingPaymentMapTs || String(Date.now())
          }
        : {})
    };

    for (const key in normalizedSettings) {
      if (key in serializedSettings) continue;
      const val = normalizedSettings[key];
      if (val === undefined) continue;
      if (Array.isArray(val) || (typeof val === 'object' && val !== null)) {
        let jsonStr = JSON.stringify(val);
        if (key === 'testConfigsByTarget' && jsonStr.length > MAX_SHEET_CELL_CHARS) {
          // Strip duplicated embedded question arrays from testConfigsByTarget for Sheet cell safety (questions live in preTestQuestions/postTestQuestions)
          const compactTargets: Record<string, any> = {};
          for (const [tKey, entry] of Object.entries(val as Record<string, any>)) {
            if (entry && typeof entry === 'object') {
              compactTargets[tKey] = {
                targetKey: (entry as any).targetKey || tKey,
                ...((entry as any).preTest ? { preTest: (entry as any).preTest } : {}),
                ...((entry as any).postTest ? { postTest: (entry as any).postTest } : {})
              };
            }
          }
          jsonStr = JSON.stringify(compactTargets);
        }
        if (jsonStr.length <= MAX_SHEET_CELL_CHARS) {
          serializedSettings[key] = jsonStr;
        }
      } else {
        const strVal = String(val);
        if (strVal.length <= MAX_SHEET_CELL_CHARS) {
          serializedSettings[key] = val;
        }
      }
    }

    try {
      const sheetsRes = await this.post({ action: 'saveSettings', settings: serializedSettings });
      return sheetsRes;
    } catch (e) {
      console.warn('saveSettings Sheets API error:', e);
      return { success: true };
    }
  },

  // --- SPREADSHEET SYNC & BACKUP ---
  async syncDatabase(): Promise<any> {
    updateApiUrlFromStorage();
    if (IS_API_VALID) {
      try {
        const actApps = await this.getActivityApplications();
        if (actApps && actApps.length > 0) {
          for (const a of actApps.slice(0, 50)) {
            await this.post({ action: 'registerActivity', ...a }).catch(() => {});
          }
        }
        await this.post({ action: 'syncDatabase' }).catch(e => console.warn('syncDatabase GAS warning:', e));
      } catch (e) {
        console.warn('syncDatabase error:', e);
      }
    }

    await Promise.allSettled([
      this.getMembers(true),
      this.getTrainingApplications(true),
      this.getMateri('semua'),
      this.getContents(),
      this.getActivities(),
      this.getSettings()
    ]);

    return { success: true, message: IS_API_VALID ? 'Database Google Spreadsheet berhasil disinkronkan.' : 'Database lokal berhasil disegarkan.' };
  },

  async initAndSyncWithSpreadsheet(): Promise<{ success: boolean; message: string }> {
    const res = await this.syncDatabase();
    return { success: !!res?.success, message: res?.message || 'Sinkronisasi Spreadsheet selesai.' };
  },

  async backupNow(): Promise<any> {
    updateApiUrlFromStorage();
    if (IS_API_VALID) {
      try {
        const actApps = await this.getActivityApplications();
        if (actApps && actApps.length > 0) {
          actApps.slice(0, 50).forEach(a => {
            this.post({ action: 'registerActivity', ...a }).catch(() => {});
          });
        }
        const res = await this.post({ action: 'backupNow' });
        if (res && res.success) return res;
      } catch (e) {
        console.warn('Sheets backupNow warning:', e);
      }
    }
    return this.syncDatabase();
  },

  async uploadAllToSpreadsheet(): Promise<{ success: boolean; message: string; uploaded: number }> {
    updateApiUrlFromStorage();
    if (!IS_API_VALID) {
      return {
        success: false,
        uploaded: 0,
        message: 'URL Google Spreadsheet (VITE_GSHEET_API_URL) belum diatur. Silakan isi URL Web App Apps Script pada Pengaturan.'
      };
    }

    let uploaded = 0;
    try {
      await this.post({ action: 'syncDatabase' }).catch(() => {});

      const settings = await this.getSettings();
      await this.saveSettings(settings).catch(() => {});
      uploaded++;

      const activities = await this.getActivities();
      for (const act of activities) {
        await this.post({ action: 'saveActivity', ...act }).catch(() => {});
        uploaded++;
      }

      const actApps = await this.getActivityApplications();
      for (const app of actApps) {
        await this.post({ action: 'registerActivity', ...app }).catch(() => {});
        uploaded++;
      }

      const trainings = JSON.parse(localStorage.getItem('training_applications') || '[]');
      if (Array.isArray(trainings)) {
        for (const t of trainings.slice(0, 100)) {
          await this.post({ action: 'saveTrainingApplication', ...t }).catch(() => {});
          uploaded++;
        }
      }

      return { success: true, uploaded, message: `Berhasil mengunggah ${uploaded} entri ke Google Spreadsheet.` };
    } catch (err: any) {
      return { success: false, uploaded, message: err?.message || 'Gagal mengunggah ke Google Spreadsheet.' };
    }
  },

  // --- ACTIVITY CATEGORIES ---
  async getActivityCategories(forceRefresh = false): Promise<string[]> {
    if (forceRefresh) clearSheetsCache('activity_categories');
    return cachedFetch('activity_categories', async () => {
      const defaults = ['Silaturahmi', 'Baitul Arqam', 'Latihan', 'Rapat', 'Lainnya'];
      let localCats: string[] = [];
      let deletedCats: string[] = [];
      try {
        const stored = localStorage.getItem('hw_activity_categories');
        if (stored) {
          const parsed = JSON.parse(stored);
          if (Array.isArray(parsed)) localCats = parsed;
        }
        const storedDel = localStorage.getItem('hw_deleted_activity_categories');
        if (storedDel) {
          const parsedDel = JSON.parse(storedDel);
          if (Array.isArray(parsedDel)) deletedCats = parsedDel.map((x: any) => String(x).trim().toLowerCase());
        }
      } catch {}

      updateApiUrlFromStorage();
      if (IS_API_VALID) {
        const response = await fetchSheetsApi('getActivityCategories', {}, 8000);
        if (Array.isArray(response)) {
          const cleanedRemote = Array.from(
            new Set(
              response
                .map((c: any) => String(c || '').trim())
                .filter((c: string) => Boolean(c) && !deletedCats.includes(c.toLowerCase()))
            )
          );
          // Clear tombstones that are already absent on Spreadsheet
          if (deletedCats.length > 0) {
            const remoteLower = response.map((c: any) => String(c || '').trim().toLowerCase());
            const remainingDel = deletedCats.filter((d) => remoteLower.includes(d));
            safeStorageSet('hw_deleted_activity_categories', remainingDel);
          }
          safeStorageSet('hw_activity_categories', cleanedRemote);
          return cleanedRemote;
        }
      }

      const fallback = localCats.length > 0 ? localCats : defaults.filter((d) => !deletedCats.includes(d.toLowerCase()));
      safeStorageSet('hw_activity_categories', fallback);
      return fallback;
    }, 15000);
  },

  async saveActivityCategory(categoryName: string, previousName?: string): Promise<string[]> {
    const clean = (categoryName || '').trim();
    const prevClean = (previousName || '').trim();
    if (!clean) return this.getActivityCategories();

    clearSheetsCache('activity_categories');
    let current: string[] = [];
    try {
      const stored = localStorage.getItem('hw_activity_categories');
      if (stored) {
        const parsed = JSON.parse(stored);
        if (Array.isArray(parsed)) current = [...parsed];
      }
    } catch {}
    if (current.length === 0) {
      current = await this.getActivityCategories();
    }

    // Remove from deleted tombstones if re-adding
    try {
      const storedDel = JSON.parse(localStorage.getItem('hw_deleted_activity_categories') || '[]');
      if (Array.isArray(storedDel)) {
        safeStorageSet(
          'hw_deleted_activity_categories',
          storedDel.filter((d: string) => String(d).toLowerCase() !== clean.toLowerCase())
        );
      }
    } catch {}

    let updatedList: string[];
    if (prevClean && prevClean.toLowerCase() !== clean.toLowerCase()) {
      const idx = current.findIndex((c) => c.toLowerCase() === prevClean.toLowerCase());
      if (idx >= 0) {
        updatedList = current.map((c, i) => (i === idx ? clean : c));
      } else {
        updatedList = [...current, clean];
      }
      // Dedupe case-insensitively while preserving order
      const seen = new Set<string>();
      updatedList = updatedList.filter((c) => {
        const key = c.toLowerCase();
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      });
    } else {
      const exists = current.some((c) => c.toLowerCase() === clean.toLowerCase());
      updatedList = exists ? current : [...current, clean];
    }

    safeStorageSet('hw_activity_categories', updatedList);
    emitEvent('hw_activity_categories_updated', updatedList);

    updateApiUrlFromStorage();
    if (IS_API_VALID) {
      try {
        await this.post({
          action: 'saveActivityCategory',
          name: clean,
          categoryName: clean,
          previousName: prevClean,
          oldName: prevClean
        });
        clearSheetsCache('activity_categories');
      } catch (e) {
        console.warn('saveActivityCategory Sheets warning:', e);
      }
    }
    return updatedList;
  },

  async deleteActivityCategory(categoryName: string): Promise<string[]> {
    const actor = useAuthStore.getState().user;
    if (actor && isPanduAdminUser(actor)) {
      throw new Error('Admin Pandu tidak memiliki hak akses untuk menghapus jenis kegiatan yang sudah ada.');
    }
    const cleanRaw = (categoryName || '').trim();
    const clean = cleanRaw.toLowerCase();
    clearSheetsCache('activity_categories');

    let current: string[] = [];
    try {
      const stored = localStorage.getItem('hw_activity_categories');
      if (stored) {
        const parsed = JSON.parse(stored);
        if (Array.isArray(parsed)) current = parsed;
      }
    } catch {}
    if (current.length === 0) {
      current = await this.getActivityCategories();
    }

    const filtered = current.filter((c) => c.toLowerCase() !== clean);
    try {
      const storedDel = JSON.parse(localStorage.getItem('hw_deleted_activity_categories') || '[]');
      const nextDel = Array.isArray(storedDel) ? storedDel : [];
      if (clean && !nextDel.includes(clean)) {
        nextDel.push(clean);
        safeStorageSet('hw_deleted_activity_categories', nextDel);
      }
    } catch {}

    safeStorageSet('hw_activity_categories', filtered);
    emitEvent('hw_activity_categories_updated', filtered);

    updateApiUrlFromStorage();
    if (IS_API_VALID) {
      try {
        await this.post({ action: 'deleteActivityCategory', name: cleanRaw, categoryName: cleanRaw });
        clearSheetsCache('activity_categories');
      } catch (e) {
        console.warn('deleteActivityCategory Sheets warning:', e);
      }
    }
    return filtered;
  },

  subscribeToActivityCategories(callback: (categories: string[]) => void): () => void {
    this.getActivityCategories().then(callback).catch(() => {});
    const handler = (e: Event) => {
      const detail = (e as CustomEvent)?.detail;
      if (Array.isArray(detail)) {
        callback(detail);
        return;
      }
      try {
        const stored = localStorage.getItem('hw_activity_categories');
        if (stored) callback(JSON.parse(stored));
      } catch {}
    };
    if (typeof window !== 'undefined') window.addEventListener('hw_activity_categories_updated', handler);
    return () => {
      if (typeof window !== 'undefined') window.removeEventListener('hw_activity_categories_updated', handler);
    };
  },

  // --- ACTIVITIES ---
  subscribeToActivities(callback: (activities: any[]) => void): () => void {
    if (!sharedActivitiesChannel) {
      sharedActivitiesChannel = createSpreadsheetRealtimeChannel<any[]>({
        channelName: 'hw_activities_sync',
        intervalMs: 30000,
        minFocusGapMs: 8000,
        windowEventNames: ['hw_activities_updated'],
        storageKeys: ['hw_activities', 'hw_deleted_activities', 'hw_activity_owners_map'],
        readLocal: () => {
          try {
            const stored = localStorage.getItem('hw_activities');
            if (stored) {
              const parsed = JSON.parse(stored);
              if (Array.isArray(parsed)) return sortActivitiesNewestFirst(parsed);
            }
          } catch {}
          return null;
        },
        fetchRemote: () => this.getActivities(true),
      });
    }
    return sharedActivitiesChannel.subscribe(callback);
  },

  async getActivities(forceRefresh = false): Promise<any[]> {
    if (forceRefresh) clearSheetsCache('activities');
    return cachedFetch('activities', async () => {
      let deletedIds: string[] = [];
      let deletedTitles: string[] = [];
      try {
        deletedIds = JSON.parse(localStorage.getItem('hw_deleted_activities') || '[]');
        deletedTitles = JSON.parse(localStorage.getItem('hw_deleted_activity_titles') || '[]');
      } catch {}

      let localActs: any[] = [];
      try {
        localActs = JSON.parse(localStorage.getItem('hw_activities') || '[]');
        if (!Array.isArray(localActs)) localActs = [];
      } catch {}

      const ownerMap = new Map<string, {
        ownerId: string;
        ownerEmail: string;
        ownerName: string;
        ownerOrgCode?: string;
        ownerOrgName?: string;
      }>();
      try {
        const storedOwners = JSON.parse(localStorage.getItem('hw_activity_owners_map') || '{}');
        if (storedOwners && typeof storedOwners === 'object') {
          Object.entries(storedOwners).forEach(([evId, rec]: [string, any]) => {
            if (evId && rec && typeof rec === 'object') {
              ownerMap.set(String(evId).trim(), {
                ownerId: String(rec.ownerId || '').trim(),
                ownerEmail: String(rec.ownerEmail || '').trim().toLowerCase(),
                ownerName: String(rec.ownerName || '').trim(),
                ownerOrgCode: rec.ownerOrgCode ? String(rec.ownerOrgCode).trim() : '',
                ownerOrgName: rec.ownerOrgName ? String(rec.ownerOrgName).trim() : ''
              });
            }
          });
        }
      } catch {}

      const localMap = new Map<string, any>();
      localActs.forEach(a => {
        if (a && a.id && !isActivityDeleted(a, deletedIds, deletedTitles) && !isLegacySoloOrPlainJayaMelati1Activity(a)) {
          localMap.set(String(a.id).trim(), a);
        }
      });

      const map = new Map<string, any>();
      let usedRemoteSheet = false;

      updateApiUrlFromStorage();
      const [sheetData, serverOwners] = await Promise.all([
        IS_API_VALID ? fetchSheetsApi('getActivities', {}, 10000).catch(() => null) : Promise.resolve(null),
        qrAttendanceService.getActivityOwners(forceRefresh).catch(() => [])
      ]);

      if (Array.isArray(serverOwners) && serverOwners.length > 0) {
        const mergedLocalOwners: Record<string, any> = {};
        ownerMap.forEach((v, k) => {
          mergedLocalOwners[k] = v;
        });
        serverOwners.forEach((rec) => {
          const evId = String(rec?.eventId || '').trim();
          if (!evId) return;
          const normalized = {
            ownerId: String(rec.ownerId || '').trim(),
            ownerEmail: String(rec.ownerEmail || '').trim().toLowerCase(),
            ownerName: String(rec.ownerName || '').trim(),
            ownerOrgCode: rec.ownerOrgCode ? String(rec.ownerOrgCode).trim() : '',
            ownerOrgName: rec.ownerOrgName ? String(rec.ownerOrgName).trim() : ''
          };
          ownerMap.set(evId, normalized);
          mergedLocalOwners[evId] = normalized;
        });
        safeStorageSet('hw_activity_owners_map', mergedLocalOwners);
      }

      if (Array.isArray(sheetData)) {
        usedRemoteSheet = true;
        const nowMs = Date.now();

        sheetData.forEach((sheetAct: any, idx: number) => {
          if (!sheetAct) return;
          const sheetTitle = sheetAct.namakegiatan || sheetAct.namaKegiatan || sheetAct.title || sheetAct.jenispelatihan || sheetAct.jenisPelatihan || sheetAct.judul || '';
          const sheetLoc = sheetAct.lokasipelatihan || sheetAct.lokasiPelatihan || sheetAct.lokasi || sheetAct.location || '';
          const sheetDate = sheetAct.tanggalpelatihan || sheetAct.tanggalPelatihan || sheetAct.tanggal || sheetAct.startDate || '';
          const sheetBiaya = sheetAct.biayapelatihan || sheetAct.biayaPelatihan || sheetAct.biaya || 'Gratis';
          const sheetDesc = sheetAct.deskripsi !== undefined ? sheetAct.deskripsi : (sheetAct.description || '');
          const sheetCat = sheetAct.kategori || sheetAct.category || 'Silaturahmi';
          const sheetImg = sheetAct.gambarurl || sheetAct.gambarUrl || sheetAct.imageurl || sheetAct.imageUrl || sheetAct.gambar || sheetAct.posterurl || sheetAct.posterUrl || sheetAct.coverimage || sheetAct.coverImage || sheetAct.banner || '';
          const sheetSongUrl = sheetAct.themesongurl || sheetAct.themeSongUrl || sheetAct.themesong || sheetAct.themeSong || '';
          const sheetSongTitle = sheetAct.themesongtitle || sheetAct.themeSongTitle || sheetAct.themesongname || sheetAct.themeSongName || '';
          const sheetProposal = String(sheetAct.proposalurl || sheetAct.proposalUrl || sheetAct.proposal || sheetAct.linkproposal || sheetAct.linkProposal || sheetAct.silabusurl || sheetAct.silabusUrl || '').trim();
          const sheetJadwal = String(sheetAct.jadwalurl || sheetAct.jadwalUrl || sheetAct.jadwalpelatihanurl || sheetAct.jadwalPelatihanUrl || sheetAct.linkjadwal || sheetAct.linkJadwal || '').trim();
          const sheetNomorPiagam = String(sheetAct.nomorsuratpiagam || sheetAct.nomorSuratPiagam || sheetAct.nomorpiagam || sheetAct.nomorPiagam || sheetAct.nosuratpiagam || sheetAct.noSuratPiagam || '').trim();
          const sheetPiagamTemplate = String(sheetAct.piagamtemplateurl || sheetAct.piagamTemplateUrl || sheetAct.templatepiagamurl || sheetAct.templatePiagamUrl || sheetAct.linktemplatepiagam || sheetAct.linkTemplatePiagam || '').trim();
          const sheetRekening = sheetAct.rekeningpembayaran || sheetAct.rekeningPembayaran || sheetAct.rekeningpembiayaan || sheetAct.rekeningPembiayaan || sheetAct.nomorrekening || sheetAct.nomorRekening || sheetAct.rekening || '';
          const sheetKonfirmasi = sheetAct.nowhatsapppanitia || sheetAct.noWhatsappPanitia || sheetAct.konfirmasipembayaran || sheetAct.konfirmasiPembayaran || sheetAct.nowakonfirmasi || sheetAct.noWaKonfirmasi || sheetAct.nowa || '';
          const sheetYoutube = sheetAct.youtubeurl || sheetAct.youtubeUrl || sheetAct.videourl || sheetAct.videoUrl || sheetAct.youtube || sheetAct.linkyoutube || sheetAct.linkYoutube || sheetAct.video || '';
          const sheetKuota = sheetAct.kuota || sheetAct.quota || sheetAct.kapasitas || 'Terbuka';
          const sheetPenyelenggara = sheetAct.penyelenggara || sheetAct.panitia || 'Kwartir Wilayah HW Jawa Tengah';

          const rawSheetRegType = (sheetAct.registrationtype || sheetAct.registrationType || sheetAct.jenispendaftaran || sheetAct.jenisPendaftaran || '').toString().toLowerCase().trim();
          const rawSheetExtLinks = sheetAct.externallinks || sheetAct.externalLinks || sheetAct.linkeksternal || sheetAct.linkEksternal || sheetAct.externalurl || sheetAct.externalUrl || sheetAct.linkpendaftaran || sheetAct.linkPendaftaran || '';

          let parsedSheetLinks: any[] = [];
          if (Array.isArray(rawSheetExtLinks)) {
            parsedSheetLinks = rawSheetExtLinks;
          } else if (typeof rawSheetExtLinks === 'string' && rawSheetExtLinks.trim()) {
            try {
              const p = JSON.parse(rawSheetExtLinks);
              if (Array.isArray(p)) parsedSheetLinks = p;
              else if (rawSheetExtLinks.startsWith('http')) parsedSheetLinks = [{ id: '1', label: 'Formulir Pendaftaran', url: rawSheetExtLinks.trim() }];
            } catch {
              if (rawSheetExtLinks.startsWith('http')) parsedSheetLinks = [{ id: '1', label: 'Formulir Pendaftaran', url: rawSheetExtLinks.trim() }];
            }
          }

          if (!sheetTitle && !sheetLoc && !sheetDate) return;

          const actId = (sheetAct.id || sheetAct.Id || sheetAct.activityId || `keg-sheet-${idx}`).toString().trim();
          const localAct = localMap.get(actId);
          const bestOverlay = localAct || null;

          const rawReg =
            rawSheetRegType === 'external' || rawSheetRegType === 'eksternal'
              ? 'external'
              : rawSheetRegType === 'internal'
              ? 'internal'
              : parsedSheetLinks.length > 0
              ? 'external'
              : bestOverlay?.registrationType || 'internal';
          const extL = rawReg === 'external' ? (parsedSheetLinks.length > 0 ? parsedSheetLinks : bestOverlay?.externalLinks || []) : [];

          const overlayTime = bestOverlay?.updatedAt ? new Date(bestOverlay.updatedAt).getTime() : 0;
          const sheetTime = sheetAct.updatedAt || sheetAct.updatedat ? new Date(sheetAct.updatedAt || sheetAct.updatedat).getTime() : 0;
          const preferOverlay = Boolean(
            bestOverlay &&
            overlayTime > 0 &&
            ((sheetTime > 0 && overlayTime > sheetTime + 1000) || (sheetTime === 0 && nowMs - overlayTime < 30000))
          );

          const localProposal = String(localAct?.proposalUrl ?? localAct?.linkProposal ?? localAct?.proposal ?? localAct?.silabusUrl ?? '').trim();
          const localJadwal = String(localAct?.jadwalUrl ?? localAct?.jadwalPelatihanUrl ?? localAct?.linkJadwal ?? '').trim();
          const localNomorPiagam = String(localAct?.nomorSuratPiagam ?? localAct?.nomorPiagam ?? localAct?.noSuratPiagam ?? '').trim();
          const localPiagamTemplate = String(localAct?.piagamTemplateUrl ?? localAct?.templatePiagamUrl ?? localAct?.linkTemplatePiagam ?? '').trim();

          const resolvedProposal = preferOverlay
            ? String(bestOverlay?.proposalUrl ?? bestOverlay?.linkProposal ?? bestOverlay?.proposal ?? '').trim()
            : (sheetProposal || localProposal || '');
          const resolvedJadwal = preferOverlay
            ? String(bestOverlay?.jadwalUrl ?? bestOverlay?.jadwalPelatihanUrl ?? bestOverlay?.linkJadwal ?? '').trim()
            : (sheetJadwal || localJadwal || '');
          const resolvedNomorPiagam = preferOverlay
            ? String(bestOverlay?.nomorSuratPiagam ?? '').trim()
            : (sheetNomorPiagam || localNomorPiagam || '');
          const resolvedPiagamTemplate = preferOverlay
            ? String(bestOverlay?.piagamTemplateUrl ?? '').trim()
            : (sheetPiagamTemplate || localPiagamTemplate || '');

          const ownerEntry = ownerMap.get(actId);
          const resolvedCreatedById = String(
            ownerEntry?.ownerId ||
            sheetAct.createdbyid ||
            sheetAct.createdById ||
            bestOverlay?.createdById ||
            ''
          ).trim();
          const resolvedCreatedByEmail = String(
            ownerEntry?.ownerEmail ||
            sheetAct.createdbyemail ||
            sheetAct.createdByEmail ||
            sheetAct.createdby ||
            sheetAct.createdBy ||
            bestOverlay?.createdByEmail ||
            bestOverlay?.createdBy ||
            ''
          ).trim().toLowerCase();
          const resolvedCreatedBy = String(
            ownerEntry?.ownerEmail ||
            ownerEntry?.ownerId ||
            sheetAct.createdby ||
            sheetAct.createdBy ||
            bestOverlay?.createdBy ||
            resolvedCreatedByEmail ||
            resolvedCreatedById ||
            ''
          ).trim();
          const resolvedCreatorName = String(
            ownerEntry?.ownerName ||
            sheetAct.creatorname ||
            sheetAct.creatorName ||
            bestOverlay?.creatorName ||
            ''
          ).trim();
          const resolvedCreatorOrgCode = String(
            ownerEntry?.ownerOrgCode ||
            sheetAct.createdbyorgcode ||
            sheetAct.createdByOrgCode ||
            bestOverlay?.createdByOrgCode ||
            ''
          ).trim();
          const resolvedCreatorOrgName = String(
            ownerEntry?.ownerOrgName ||
            sheetAct.createdbyorgname ||
            sheetAct.createdByOrgName ||
            bestOverlay?.createdByOrgName ||
            ''
          ).trim();

          const normalizedSheetAct = {
            ...(bestOverlay || {}),
            ...sheetAct,
            ...(preferOverlay ? bestOverlay : {}),
            id: actId,
            namaKegiatan: (preferOverlay ? bestOverlay?.namaKegiatan : sheetTitle) || sheetTitle || bestOverlay?.namaKegiatan || '',
            title: (preferOverlay ? bestOverlay?.title : sheetTitle) || sheetTitle || bestOverlay?.title || '',
            lokasi: (preferOverlay ? bestOverlay?.lokasi : sheetLoc) ?? '',
            location: (preferOverlay ? bestOverlay?.location : sheetLoc) ?? '',
            lokasiPelatihan: (preferOverlay ? bestOverlay?.lokasiPelatihan : sheetLoc) ?? '',
            tanggal: (preferOverlay ? bestOverlay?.tanggal : sheetDate) ?? '',
            startDate: (preferOverlay ? bestOverlay?.startDate : sheetDate) ?? '',
            tanggalPelatihan: (preferOverlay ? bestOverlay?.tanggalPelatihan : sheetDate) ?? '',
            biaya: (preferOverlay ? bestOverlay?.biaya : sheetBiaya) || 'Gratis',
            biayaPelatihan: (preferOverlay ? bestOverlay?.biayaPelatihan : sheetBiaya) || 'Gratis',
            kuota: (preferOverlay ? bestOverlay?.kuota : sheetKuota) || 'Terbuka',
            penyelenggara: (preferOverlay ? bestOverlay?.penyelenggara : sheetPenyelenggara) || 'Kwartir Wilayah HW Jawa Tengah',
            deskripsi: preferOverlay ? (bestOverlay?.deskripsi ?? '') : sheetDesc,
            description: preferOverlay ? (bestOverlay?.description ?? '') : sheetDesc,
            kategori: (preferOverlay ? bestOverlay?.kategori : sheetCat) || 'Silaturahmi',
            category: (preferOverlay ? bestOverlay?.category : sheetCat) || 'Silaturahmi',
            gambarUrl: pickValidImageUrl(preferOverlay ? bestOverlay?.gambarUrl : sheetImg, preferOverlay ? sheetImg : bestOverlay?.gambarUrl),
            imageUrl: pickValidImageUrl(preferOverlay ? bestOverlay?.imageUrl : sheetImg, preferOverlay ? sheetImg : bestOverlay?.imageUrl),
            youtubeUrl: preferOverlay ? (bestOverlay?.youtubeUrl ?? '') : sheetYoutube,
            videoUrl: preferOverlay ? (bestOverlay?.videoUrl ?? '') : sheetYoutube,
            themeSongUrl: preferOverlay ? (bestOverlay?.themeSongUrl ?? '') : sheetSongUrl,
            themeSongTitle: preferOverlay ? (bestOverlay?.themeSongTitle ?? '') : sheetSongTitle,
            proposalUrl: resolvedProposal,
            proposal: resolvedProposal,
            linkProposal: resolvedProposal,
            jadwalUrl: resolvedJadwal,
            jadwalPelatihanUrl: resolvedJadwal,
            linkJadwal: resolvedJadwal,
            nomorSuratPiagam: resolvedNomorPiagam,
            nomorPiagam: resolvedNomorPiagam,
            noSuratPiagam: resolvedNomorPiagam,
            piagamTemplateUrl: resolvedPiagamTemplate,
            templatePiagamUrl: resolvedPiagamTemplate,
            linkTemplatePiagam: resolvedPiagamTemplate,
            rekeningPembayaran: (preferOverlay ? bestOverlay?.rekeningPembayaran : sheetRekening) || 'Bank Syariah Indonesia (BSI) 7307427448 a.n. Kwarwil HW Jateng',
            rekeningPembiayaan: (preferOverlay ? bestOverlay?.rekeningPembiayaan : sheetRekening) || 'Bank Syariah Indonesia (BSI) 7307427448 a.n. Kwarwil HW Jateng',
            noWhatsappPanitia: (preferOverlay ? bestOverlay?.noWhatsappPanitia : sheetKonfirmasi) || '089688754000',
            konfirmasiPembayaran: (preferOverlay ? bestOverlay?.konfirmasiPembayaran : sheetKonfirmasi) || '089688754000',
            registrationType: preferOverlay ? (bestOverlay?.registrationType || rawReg) : rawReg,
            jenisPendaftaran: (preferOverlay ? (bestOverlay?.registrationType || rawReg) : rawReg) === 'external' ? 'eksternal' : 'internal',
            externalLinks: preferOverlay && Array.isArray(bestOverlay?.externalLinks) ? bestOverlay.externalLinks : extL,
            linkEksternal: preferOverlay && Array.isArray(bestOverlay?.externalLinks) ? bestOverlay.externalLinks : extL,
            externalUrl: (preferOverlay && Array.isArray(bestOverlay?.externalLinks) ? bestOverlay.externalLinks : extL)[0]?.url || '',
            linkPendaftaran: (preferOverlay && Array.isArray(bestOverlay?.externalLinks) ? bestOverlay.externalLinks : extL)[0]?.url || '',
            status: preferOverlay ? (bestOverlay?.status || sheetAct.status || 'Buka') : (sheetAct.status || 'Buka'),
            createdBy: resolvedCreatedBy,
            createdById: resolvedCreatedById,
            createdByEmail: resolvedCreatedByEmail,
            creatorName: resolvedCreatorName,
            createdByOrgCode: resolvedCreatorOrgCode,
            createdByOrgName: resolvedCreatorOrgName,
            updatedAt: preferOverlay ? (bestOverlay?.updatedAt || sheetAct.updatedAt || '') : (sheetAct.updatedAt || sheetAct.updatedat || bestOverlay?.updatedAt || '')
          };

          if (!isActivityDeleted(normalizedSheetAct, deletedIds, deletedTitles) && !isLegacySoloOrPlainJayaMelati1Activity(normalizedSheetAct)) {
            map.set(actId, normalizedSheetAct);
          }
        });

        // Preserve brand-new local writes saved within the last 15 seconds while in-flight to Spreadsheet
        localMap.forEach((locItem, locId) => {
          if (!map.has(locId)) {
            const locTs = locItem?.updatedAt ? new Date(locItem.updatedAt).getTime() : 0;
            if (locTs > 0 && nowMs - locTs < 15000) {
              map.set(locId, locItem);
            }
          }
        });
      }

      if (!usedRemoteSheet) {
        if (localMap.size > 0) {
          localMap.forEach((val, key) => {
            if (!map.has(key)) map.set(key, val);
          });
        }
        if (map.size === 0) {
          DEFAULT_ACTIVITIES.forEach(a => {
            if (!isActivityDeleted(a, deletedIds, deletedTitles)) map.set(a.id, a);
          });
        }
      }

      const deduped: any[] = [];
      for (const item of Array.from(map.values())) {
        const existingIdx = deduped.findIndex(e => isSameActivity(e, item));
        if (existingIdx >= 0) {
          const itemTime = new Date(item.updatedAt || item.createdAt || 0).getTime();
          const exTime = new Date(deduped[existingIdx].updatedAt || deduped[existingIdx].createdAt || 0).getTime();
          const mergedItem = itemTime >= exTime ? { ...deduped[existingIdx], ...item } : { ...item, ...deduped[existingIdx] };
          if (!mergedItem.nomorSuratPiagam) {
            mergedItem.nomorSuratPiagam = item.nomorSuratPiagam || deduped[existingIdx].nomorSuratPiagam || '';
            mergedItem.nomorPiagam = mergedItem.nomorSuratPiagam;
            mergedItem.noSuratPiagam = mergedItem.nomorSuratPiagam;
          }
          if (!mergedItem.piagamTemplateUrl) {
            mergedItem.piagamTemplateUrl = item.piagamTemplateUrl || deduped[existingIdx].piagamTemplateUrl || '';
          }
          if (!mergedItem.createdBy) {
            mergedItem.createdBy = item.createdBy || deduped[existingIdx].createdBy || '';
          }
          if (!mergedItem.createdById) {
            mergedItem.createdById = item.createdById || deduped[existingIdx].createdById || '';
          }
          if (!mergedItem.createdByEmail) {
            mergedItem.createdByEmail = item.createdByEmail || deduped[existingIdx].createdByEmail || '';
          }
          if (!mergedItem.creatorName) {
            mergedItem.creatorName = item.creatorName || deduped[existingIdx].creatorName || '';
          }
          if (!mergedItem.createdByOrgCode) {
            mergedItem.createdByOrgCode = item.createdByOrgCode || deduped[existingIdx].createdByOrgCode || '';
          }
          if (!mergedItem.createdByOrgName) {
            mergedItem.createdByOrgName = item.createdByOrgName || deduped[existingIdx].createdByOrgName || '';
          }
          deduped[existingIdx] = mergedItem;
        } else {
          const itemOwner = ownerMap.get(String(item.id || '').trim());
          if (itemOwner) {
            deduped.push({
              ...item,
              createdBy: item.createdBy || itemOwner.ownerEmail || itemOwner.ownerId,
              createdById: item.createdById || itemOwner.ownerId,
              createdByEmail: item.createdByEmail || itemOwner.ownerEmail,
              creatorName: item.creatorName || itemOwner.ownerName,
              createdByOrgCode: item.createdByOrgCode || itemOwner.ownerOrgCode || '',
              createdByOrgName: item.createdByOrgName || itemOwner.ownerOrgName || ''
            });
          } else {
            deduped.push(item);
          }
        }
      }

      safeStorageSet('hw_activities', deduped);
      return sortActivitiesNewestFirst(deduped);
    }, 20000);
  },

  async saveActivity(activityData: any): Promise<any> {
    const actor = useAuthStore.getState().user;
    const actId = activityData.id || `keg-${Date.now()}`;
    let existingLocalActivity: any = null;
    try {
      const localActs = JSON.parse(localStorage.getItem('hw_activities') || '[]');
      if (Array.isArray(localActs)) {
        existingLocalActivity = localActs.find((a: any) => a && String(a.id || '').trim() === String(actId).trim()) || null;
      }
      const storedOwners = JSON.parse(localStorage.getItem('hw_activity_owners_map') || '{}');
      const ownerRec = storedOwners?.[String(actId).trim()];
      if (ownerRec && existingLocalActivity) {
        existingLocalActivity = {
          ...existingLocalActivity,
          createdBy: existingLocalActivity.createdBy || ownerRec.ownerEmail || ownerRec.ownerId,
          createdById: existingLocalActivity.createdById || ownerRec.ownerId,
          createdByEmail: existingLocalActivity.createdByEmail || ownerRec.ownerEmail
        };
      }
    } catch {}

    if (actor) {
      if (existingLocalActivity) {
        if (!canManageActivity(actor, existingLocalActivity)) {
          throw new Error('Anda tidak memiliki hak akses untuk mengubah kegiatan yang dibuat oleh anggota lain.');
        }
      } else if (!canCreateActivity(actor)) {
        throw new Error('Anda tidak memiliki hak akses untuk membuat kegiatan baru.');
      }
    }

    clearSheetsCache('activities');
    const nowIso = new Date().toISOString();
    const titleVal = activityData.namaKegiatan || activityData.title || activityData.jenisPelatihan || '';
    const prevTitleVal = (activityData.previousTitle || activityData.oldTitle || '').toString().trim();
    const descVal = activityData.deskripsi !== undefined ? activityData.deskripsi : (activityData.description || '');
    const locVal = activityData.lokasi !== undefined ? activityData.lokasi : (activityData.lokasiPelatihan || activityData.location || '');
    const dateVal = activityData.tanggal !== undefined ? activityData.tanggal : (activityData.tanggalPelatihan || activityData.startDate || '');
    const biayaVal = activityData.biaya || activityData.biayaPelatihan || 'Gratis';
    const catVal = activityData.kategori || activityData.category || 'Silaturahmi';
    const kuotaVal = activityData.kuota || 'Terbuka';
    let imgVal =
      activityData.gambarUrl ||
      activityData.imageUrl ||
      'https://images.unsplash.com/photo-1510312305653-8ed496efae75?auto=format&fit=crop&q=80&w=800';
    if (isBase64Image(imgVal)) {
      const uploaded = await uploadBase64ImageToDrive(imgVal, {
        prefix: 'Kegiatan',
        folder: 'Kegiatan',
        nameHint: titleVal || actId
      });
      imgVal = uploaded.url || imgVal;
    }
    const youtubeUrlVal = activityData.youtubeUrl !== undefined ? activityData.youtubeUrl : (activityData.videoUrl || activityData.youtube || activityData.linkYoutube || '');
    const songUrlVal = activityData.themeSongUrl !== undefined ? activityData.themeSongUrl : (activityData.themeSong || '');
    const songTitleVal = activityData.themeSongTitle !== undefined ? activityData.themeSongTitle : (activityData.themeSongName || '');
    const proposalVal = String(activityData.proposalUrl !== undefined ? activityData.proposalUrl : (activityData.proposal || activityData.linkProposal || activityData.silabusUrl || '')).trim();
    const jadwalVal = String(activityData.jadwalUrl !== undefined ? activityData.jadwalUrl : (activityData.jadwalPelatihanUrl || activityData.linkJadwal || '')).trim();
    const nomorPiagamVal = activityData.nomorSuratPiagam !== undefined ? activityData.nomorSuratPiagam : (activityData.nomorPiagam || activityData.noSuratPiagam || '');
    const piagamTemplateVal = activityData.piagamTemplateUrl !== undefined ? activityData.piagamTemplateUrl : (activityData.templatePiagamUrl || activityData.linkTemplatePiagam || '');
    const rekeningVal =
      activityData.rekeningPembayaran ||
      activityData.rekeningPembiayaan ||
      'Bank Syariah Indonesia (BSI) 7307427448 a.n. Kwarwil HW Jateng';
    const konfirmasiVal = activityData.noWhatsappPanitia || activityData.konfirmasiPembayaran || '089688754000';

    const regTypeInput = (activityData.registrationType || activityData.jenisPendaftaran || '').toString().toLowerCase().trim();
    const finalRegType = regTypeInput === 'external' || regTypeInput === 'eksternal' ? 'external' : 'internal';
    const cleanedLinks =
      finalRegType === 'external'
        ? Array.isArray(activityData.externalLinks)
          ? activityData.externalLinks.filter((l: any) => l && (l.url?.trim() || l.label?.trim()))
          : Array.isArray(activityData.linkEksternal)
          ? activityData.linkEksternal.filter((l: any) => l && (l.url?.trim() || l.label?.trim()))
          : activityData.externalUrl || activityData.linkPendaftaran
          ? [{ id: '1', label: 'Formulir Pendaftaran', url: (activityData.externalUrl || activityData.linkPendaftaran).trim() }]
          : []
        : [];

    const isPel =
      activityData.isPelatihan === true ||
      (activityData.isPelatihan !== false &&
        isOnlyTrainingActivity({
          kategori: catVal,
          category: catVal,
          namaKegiatan: titleVal,
          title: titleVal,
          jenisPelatihan: activityData.jenisPelatihan
        }));

    const actorId = String(actor?.id || (actor as any)?.uid || '').trim();
    const actorEmail = String(actor?.email || '').trim().toLowerCase();
    const actorName = String(actor?.namaLengkap || (actor as any)?.nama || '').trim();

    const finalCreatedById = String(
      existingLocalActivity?.createdById || activityData.createdById || actorId || ''
    ).trim();
    const finalCreatedByEmail = String(
      existingLocalActivity?.createdByEmail || activityData.createdByEmail || actorEmail || ''
    ).trim().toLowerCase();
    const finalCreatedBy = String(
      existingLocalActivity?.createdBy || activityData.createdBy || finalCreatedByEmail || finalCreatedById || ''
    ).trim();
    const finalCreatorName = String(
      existingLocalActivity?.creatorName || activityData.creatorName || actorName || 'Panitia HW Jateng'
    ).trim();
    const finalCreatorOrgCode = String(
      existingLocalActivity?.createdByOrgCode || activityData.createdByOrgCode || ''
    ).trim();
    const finalCreatorOrgName = String(
      existingLocalActivity?.createdByOrgName || activityData.createdByOrgName || ''
    ).trim();

    const normalizedPayload = cleanData({
      ...activityData,
      id: actId,
      namaKegiatan: titleVal,
      title: titleVal,
      deskripsi: descVal,
      description: descVal,
      lokasi: locVal,
      location: locVal,
      lokasiPelatihan: locVal,
      tanggal: dateVal,
      startDate: dateVal,
      tanggalPelatihan: dateVal,
      isPelatihan: isPel,
      biaya: biayaVal,
      biayaPelatihan: biayaVal,
      kuota: kuotaVal,
      kategori: catVal,
      category: catVal,
      gambarUrl: imgVal,
      imageUrl: imgVal,
      youtubeUrl: youtubeUrlVal,
      videoUrl: youtubeUrlVal,
      themeSongUrl: songUrlVal,
      themeSong: songUrlVal,
      themeSongTitle: songTitleVal,
      themeSongName: songTitleVal,
      proposalUrl: proposalVal,
      proposal: proposalVal,
      linkProposal: proposalVal,
      silabusUrl: proposalVal,
      jadwalUrl: jadwalVal,
      jadwalPelatihanUrl: jadwalVal,
      linkJadwal: jadwalVal,
      nomorSuratPiagam: nomorPiagamVal,
      nomorPiagam: nomorPiagamVal,
      noSuratPiagam: nomorPiagamVal,
      piagamTemplateUrl: piagamTemplateVal,
      templatePiagamUrl: piagamTemplateVal,
      linkTemplatePiagam: piagamTemplateVal,
      rekeningPembayaran: rekeningVal,
      rekeningPembiayaan: rekeningVal,
      noWhatsappPanitia: konfirmasiVal,
      konfirmasiPembayaran: konfirmasiVal,
      registrationType: finalRegType,
      jenisPendaftaran: finalRegType === 'external' ? 'eksternal' : 'internal',
      externalLinks: cleanedLinks,
      linkEksternal: cleanedLinks,
      externalUrl: cleanedLinks[0]?.url || '',
      linkPendaftaran: cleanedLinks[0]?.url || '',
      status: activityData.status || 'Buka',
      createdBy: finalCreatedBy,
      createdById: finalCreatedById,
      createdByEmail: finalCreatedByEmail,
      creatorName: finalCreatorName,
      createdByOrgCode: finalCreatorOrgCode,
      createdByOrgName: finalCreatorOrgName,
      updatedAt: nowIso
    });

    try {
      const delIds = JSON.parse(localStorage.getItem('hw_deleted_activities') || '[]').filter((dId: string) => String(dId) !== String(actId));
      safeStorageSet('hw_deleted_activities', delIds);
      if (titleVal) {
        const delTitles = JSON.parse(localStorage.getItem('hw_deleted_activity_titles') || '[]').filter(
          (dT: string) => String(dT).toLowerCase() !== titleVal.toLowerCase()
        );
        safeStorageSet('hw_deleted_activity_titles', delTitles);
      }
      const localActs = JSON.parse(localStorage.getItem('hw_activities') || '[]');
      const arr = Array.isArray(localActs) ? localActs : [];
      const idx = arr.findIndex(
        (a: any) =>
          a &&
          (String(a.id) === String(actId) ||
            (prevTitleVal && String(a.namaKegiatan || a.title || '').trim().toLowerCase() === prevTitleVal.toLowerCase()))
      );
      if (idx >= 0) arr[idx] = { ...arr[idx], ...normalizedPayload };
      else arr.unshift(normalizedPayload);
      safeStorageSet('hw_activities', arr);

      if (finalCreatedById || finalCreatedByEmail) {
        const storedOwners = JSON.parse(localStorage.getItem('hw_activity_owners_map') || '{}');
        const nextOwners = storedOwners && typeof storedOwners === 'object' ? { ...storedOwners } : {};
        if (!nextOwners[actId]) {
          nextOwners[actId] = {
            ownerId: finalCreatedById,
            ownerEmail: finalCreatedByEmail,
            ownerName: finalCreatorName,
            ownerOrgCode: finalCreatorOrgCode,
            ownerOrgName: finalCreatorOrgName
          };
          safeStorageSet('hw_activity_owners_map', nextOwners);
        }
      }
    } catch {}

    // Register ownership on the server so QR Scan Presensi & Rekap Presensi verify owner strictly
    if (!existingLocalActivity && actor) {
      await qrAttendanceService.registerActivityOwner({
        eventId: actId,
        ownerOrgCode: finalCreatorOrgCode || undefined,
        ownerOrgName: finalCreatorOrgName || undefined
      });
    }

    emitEvent('hw_activities_updated');
    broadcastSpreadsheetSync('hw_activities_sync', { type: 'activity_saved', id: actId });

    updateApiUrlFromStorage();
    if (IS_API_VALID) {
      const sheetPayload = {
        ...normalizedPayload,
        previousTitle: prevTitleVal,
        oldTitle: prevTitleVal,
        externalLinks: JSON.stringify(cleanedLinks),
        linkEksternal: JSON.stringify(cleanedLinks)
      };
      try {
        await this.post({ action: 'saveActivity', ...sheetPayload });
        clearSheetsCache('activities');
        emitEvent('hw_activities_updated');
        broadcastSpreadsheetSync('hw_activities_sync', { type: 'activity_saved_confirmed', id: actId });
      } catch (e) {
        console.warn('saveActivity Sheets warning:', e);
      }
    }

    return normalizedPayload;
  },

  async deleteActivity(id: string, title?: string): Promise<boolean> {
    const actor = useAuthStore.getState().user;
    const cleanId = String(id || '').trim();
    if (actor && isPanduAdminUser(actor)) {
      throw new Error('Admin Pandu tidak memiliki hak akses untuk menghapus kegiatan yang sudah ada.');
    }

    let matchedActivity: any = null;
    try {
      const localActs = JSON.parse(localStorage.getItem('hw_activities') || '[]');
      if (Array.isArray(localActs)) {
        matchedActivity = localActs.find((a: any) => a && String(a.id || '').trim() === cleanId) || null;
      }
      const storedOwners = JSON.parse(localStorage.getItem('hw_activity_owners_map') || '{}');
      const ownerRec = storedOwners?.[cleanId];
      if (ownerRec) {
        matchedActivity = {
          ...(matchedActivity || { id: cleanId }),
          createdBy: matchedActivity?.createdBy || ownerRec.ownerEmail || ownerRec.ownerId,
          createdById: matchedActivity?.createdById || ownerRec.ownerId,
          createdByEmail: matchedActivity?.createdByEmail || ownerRec.ownerEmail
        };
      }
    } catch {}

    if (actor && !canDeleteSpecificActivity(actor, matchedActivity || { id: cleanId })) {
      throw new Error('Anda hanya dapat menghapus kegiatan yang Anda buat sendiri.');
    }

    clearSheetsCache('activities');
    let resolvedTitle = String(title || '').trim();

    try {
      const localActs = JSON.parse(localStorage.getItem('hw_activities') || '[]');
      if (Array.isArray(localActs)) {
        if (!resolvedTitle) {
          const matched = localActs.find((a: any) => String(a?.id || '').trim() === cleanId);
          if (matched) {
            resolvedTitle = String(matched.namaKegiatan || matched.title || matched.jenisPelatihan || '').trim();
          }
        }
        const remaining = localActs.filter((a: any) => {
          if (!a) return false;
          if (cleanId && String(a.id || '').trim() === cleanId) return false;
          if (
            resolvedTitle &&
            String(a.namaKegiatan || a.title || '').trim().toLowerCase() === resolvedTitle.toLowerCase()
          ) {
            return false;
          }
          return true;
        });
        safeStorageSet('hw_activities', remaining);
      }

      const delIds = JSON.parse(localStorage.getItem('hw_deleted_activities') || '[]');
      if (cleanId && !delIds.includes(cleanId)) {
        delIds.push(cleanId);
        safeStorageSet('hw_deleted_activities', delIds);
      }
      if (resolvedTitle) {
        const delTitles = JSON.parse(localStorage.getItem('hw_deleted_activity_titles') || '[]');
        if (!delTitles.some((t: string) => String(t).toLowerCase() === resolvedTitle.toLowerCase())) {
          delTitles.push(resolvedTitle);
          safeStorageSet('hw_deleted_activity_titles', delTitles);
        }
      }
    } catch {}

    try {
      const storedOwners = JSON.parse(localStorage.getItem('hw_activity_owners_map') || '{}');
      if (storedOwners && typeof storedOwners === 'object' && cleanId in storedOwners) {
        delete storedOwners[cleanId];
        safeStorageSet('hw_activity_owners_map', storedOwners);
      }
    } catch {}

    await qrAttendanceService.removeActivityOwner(cleanId);

    emitEvent('hw_activities_updated');
    broadcastSpreadsheetSync('hw_activities_sync', { type: 'activity_deleted', id: cleanId });

    updateApiUrlFromStorage();
    if (IS_API_VALID) {
      try {
        await this.post({
          action: 'deleteActivity',
          id: cleanId,
          title: resolvedTitle,
          namaKegiatan: resolvedTitle
        });
        clearSheetsCache('activities');
        emitEvent('hw_activities_updated');
        broadcastSpreadsheetSync('hw_activities_sync', { type: 'activity_deleted_confirmed', id: cleanId });
      } catch (e) {
        console.warn('deleteActivity Sheets warning:', e);
      }
    }
    return true;
  },

  // --- ACTIVITY APPLICATIONS ---
  getDefaultActivityApplications(): any[] {
    return [
      {
        id: 'actreg-dzikron',
        activityId: 'keg-silaturahmi-pelatih',
        namaKegiatan: 'Pertemuan Silaturahmi Pelatih Nasional, Pandu Senior HW Jateng dan Alumni Jaya Melati 2',
        userId: 'user-dzikron',
        namaLengkap: 'Muhammad Dzikron',
        unsur: 'Kwarwil HW Jateng',
        utusan: 'Kwarwil HW Jateng',
        jabatan: 'Sekretaris',
        kategoriUndangan: 'Pelatih Nasional HW Jateng',
        noHp: '081226854000',
        status: 'approved',
        tanggalDaftar: '2026-08-01T08:00:00.000Z'
      },
      {
        id: 'actreg-burhan',
        activityId: 'keg-silaturahmi-pelatih',
        namaKegiatan: 'Pertemuan Silaturahmi Pelatih Nasional, Pandu Senior HW Jateng dan Alumni Jaya Melati 2',
        userId: 'user-burhan',
        namaLengkap: 'BURHAN UTAMSI',
        unsur: 'Kwarda HW',
        utusan: 'Kwarda HW Kabupaten Purworejo',
        asalKwarda: 'Kabupaten Purworejo',
        jabatan: 'Ketua',
        kategoriUndangan: 'Alumni Jati 2 HW Jateng di Klaten',
        noHp: '08562737944',
        status: 'approved',
        tanggalDaftar: '2026-08-02T08:00:00.000Z'
      },
      {
        id: 'actreg-jalu',
        activityId: 'keg-silaturahmi-pelatih',
        namaKegiatan: 'Pertemuan Silaturahmi Pelatih Nasional, Pandu Senior HW Jateng dan Alumni Jaya Melati 2',
        userId: 'user-jalu',
        namaLengkap: 'JALU SURONO',
        unsur: 'Kwarda HW',
        utusan: 'Kwarda HW Kabupaten Klaten',
        asalKwarda: 'Kabupaten Klaten',
        jabatan: 'Anggota',
        kategoriUndangan: 'Alumni Jati 2 HW Jateng di Klaten',
        noHp: '081548754225',
        status: 'approved',
        tanggalDaftar: '2026-08-03T08:00:00.000Z'
      },
      {
        id: 'actreg-retiana',
        activityId: 'keg-silaturahmi-pelatih',
        namaKegiatan: 'Pertemuan Silaturahmi Pelatih Nasional, Pandu Senior HW Jateng dan Alumni Jaya Melati 2',
        userId: 'user-retiana',
        namaLengkap: 'Retiana Maharani',
        unsur: 'Kwarda HW',
        utusan: 'Kwarda HW Kabupaten Kebumen',
        asalKwarda: 'Kabupaten Kebumen',
        jabatan: 'Anggota',
        kategoriUndangan: 'Pelatih Nasional HW Jateng',
        noHp: '085799354000',
        status: 'approved',
        tanggalDaftar: '2026-08-04T08:00:00.000Z'
      },
      {
        id: 'actreg-taufiq',
        activityId: 'keg-silaturahmi-pelatih',
        namaKegiatan: 'Pertemuan Silaturahmi Pelatih Nasional, Pandu Senior HW Jateng dan Alumni Jaya Melati 2',
        userId: 'user-taufiq',
        namaLengkap: 'TAUFIQ',
        unsur: 'Kwarwil HW Jateng',
        utusan: 'Kwarwil HW Jateng',
        jabatan: 'Ketua Kwarwil',
        kategoriUndangan: 'Pelatih Nasional HW Jateng',
        noHp: '081234567890',
        status: 'approved',
        tanggalDaftar: '2026-08-06T08:00:00.000Z'
      }
    ];
  },

  deduplicateActivityApps(rawApps: any[], deletedAppIds: string[] = []): any[] {
    if (!Array.isArray(rawApps)) return [];

    let deletedIds: string[] = [...deletedAppIds];
    try {
      const localDel = JSON.parse(localStorage.getItem('deleted_activity_app_ids') || '[]');
      if (Array.isArray(localDel)) {
        localDel.forEach((d: string) => {
          if (d && !deletedIds.includes(String(d))) deletedIds.push(String(d));
        });
      }
    } catch {}

    const validApps = rawApps.filter(a => a && a.id && !deletedIds.includes(String(a.id)));
    const normPhone = (p: any) => {
      if (!p) return '';
      let str = String(p).replace(/\D/g, '');
      if (str.startsWith('0')) str = str.substring(1);
      else if (str.startsWith('62')) str = str.substring(2);
      return str;
    };

    const deduped: any[] = [];
    const byId = new Map<string, number>();
    const byActPhone = new Map<string, number>();
    const byActName = new Map<string, number>();

    for (const rawItem of validApps) {
      let actId = rawItem.activityId || rawItem.activity_id || rawItem.kegiatanId || rawItem.idKegiatan || '';
      if (actId === 'keg-1') actId = 'keg-silaturahmi-pelatih';
      const itemNama = (rawItem.namaLengkap || rawItem.nama || 'Anggota HW').trim();
      const actTitle =
        rawItem.namaKegiatan ||
        rawItem.activityTitle ||
        rawItem.title ||
        (actId === 'keg-silaturahmi-pelatih'
          ? 'Pertemuan Silaturahmi Pelatih Nasional, Pandu Senior HW Jateng dan Alumni Jaya Melati 2'
          : 'Kegiatan HW Jateng');

      if (!actId) {
        actId =
          actTitle.toLowerCase().includes('silaturahmi') || actTitle.toLowerCase().includes('pelatih nasional')
            ? 'keg-silaturahmi-pelatih'
            : `keg-${actTitle.toLowerCase().replace(/[^a-z0-9]/g, '-')}`;
      }

      const rawUnsur = String(rawItem.unsur || '').trim();
      const rawPtma =
        rawUnsur && rawUnsur !== 'Qabilah PTMA'
          ? ''
          : String(rawItem.qabilahPtma !== undefined ? rawItem.qabilahPtma : rawItem.qabilah || '').trim();
      const rawKta = String(rawItem.noKta || rawItem.nomorKta || '').trim();

      const normalizedItem = {
        ...rawItem,
        id: String(rawItem.id),
        activityId: actId,
        namaKegiatan: actTitle,
        nama: itemNama,
        namaLengkap: itemNama,
        noKta: rawKta,
        nomorKta: rawKta,
        email: (rawItem.email || '').trim().toLowerCase(),
        noHp: String(rawItem.noHp || rawItem.noWa || '').trim(),
        noWa: String(rawItem.noWa || rawItem.noHp || '').trim(),
        unsur: rawUnsur,
        utusan: String(rawItem.utusan || '').trim(),
        qabilahPtma: rawPtma,
        qabilah: rawPtma,
        asalKwarda: String(rawItem.asalKwarda || rawItem.utusan || '').trim(),
        jabatan: rawItem.jabatan || 'Peserta',
        kategoriUndangan: rawItem.kategoriUndangan || 'Tidak Ada / Umum',
        status: rawItem.status || 'approved',
        tanggalDaftar: rawItem.tanggalDaftar || new Date().toISOString(),
        updatedAt: rawItem.updatedAt || ''
      };

      const itemPhone = normPhone(normalizedItem.noHp || normalizedItem.noWa);
      const itemNameClean = normalizeParticipantName(normalizedItem.namaLengkap);

      let existingIdx = -1;
      if (byId.has(normalizedItem.id)) existingIdx = byId.get(normalizedItem.id)!;
      else if (itemPhone && itemPhone.length >= 7 && byActPhone.has(`${actId}:${itemPhone}`)) {
        existingIdx = byActPhone.get(`${actId}:${itemPhone}`)!;
      } else if (itemNameClean && itemNameClean.length >= 3 && byActName.has(`${actId}:${itemNameClean}`)) {
        existingIdx = byActName.get(`${actId}:${itemNameClean}`)!;
      }

      if (existingIdx >= 0) {
        const prevItem = deduped[existingIdx];
        const prevTs = Date.parse(String(prevItem?.updatedAt || '')) || 0;
        const nextTs = Date.parse(String(normalizedItem.updatedAt || '')) || 0;
        // Preserve newer timestamped edit if incoming item is strictly older/un-timestamped
        if (prevTs > 0 && nextTs > 0 && prevTs > nextTs) {
          deduped[existingIdx] = { ...normalizedItem, ...prevItem };
        } else {
          deduped[existingIdx] = { ...prevItem, ...normalizedItem };
        }
        // Keep lookup maps updated with latest id/phone/name
        byId.set(deduped[existingIdx].id, existingIdx);
        const mergedPhone = normPhone(deduped[existingIdx].noHp || deduped[existingIdx].noWa);
        const mergedName = normalizeParticipantName(deduped[existingIdx].namaLengkap);
        if (mergedPhone && mergedPhone.length >= 7) byActPhone.set(`${actId}:${mergedPhone}`, existingIdx);
        if (mergedName && mergedName.length >= 3) byActName.set(`${actId}:${mergedName}`, existingIdx);
      } else {
        const newIdx = deduped.length;
        deduped.push(normalizedItem);
        byId.set(normalizedItem.id, newIdx);
        if (itemPhone && itemPhone.length >= 7) byActPhone.set(`${actId}:${itemPhone}`, newIdx);
        if (itemNameClean && itemNameClean.length >= 3) byActName.set(`${actId}:${itemNameClean}`, newIdx);
      }
    }

    return sortActivityAppsByDate(deduped, true);
  },

  subscribeToActivityApplications(callback: (apps: any[]) => void): () => void {
    let lastRemoteFetch = 0;

    const emitCurrent = () => {
      try {
        const defaultApps = this.getDefaultActivityApplications();
        const localApps = JSON.parse(localStorage.getItem('activity_applications') || '[]');
        callback(this.deduplicateActivityApps([...defaultApps, ...(Array.isArray(localApps) ? localApps : [])]));
      } catch {}
    };

    emitCurrent();
    this.getActivityApplications(true)
      .then((fresh) => {
        lastRemoteFetch = Date.now();
        callback(fresh);
      })
      .catch(() => {});

    const handler = () => emitCurrent();

    const handleFocus = () => {
      if (Date.now() - lastRemoteFetch > 25000) {
        lastRemoteFetch = Date.now();
        this.getActivityApplications(true).then(callback).catch(() => {});
      }
    };

    const pollInterval =
      typeof window !== 'undefined'
        ? window.setInterval(() => {
            if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
              lastRemoteFetch = Date.now();
              this.getActivityApplications(true).then(callback).catch(() => {});
            }
          }, 60000)
        : null;

    if (typeof window !== 'undefined') {
      window.addEventListener('activity_applications_updated', handler);
      window.addEventListener('focus', handleFocus);
    }
    return () => {
      if (typeof window !== 'undefined') {
        window.removeEventListener('activity_applications_updated', handler);
        window.removeEventListener('focus', handleFocus);
      }
      if (pollInterval !== null) window.clearInterval(pollInterval);
    };
  },

  async getActivityApplications(forceRefresh = false): Promise<any[]> {
    const fetcher = async () => {
      updateApiUrlFromStorage();
      const defaultApps = this.getDefaultActivityApplications();
      let localApps: any[] = [];
      try {
        localApps = JSON.parse(localStorage.getItem('activity_applications') || '[]');
        if (!Array.isArray(localApps)) localApps = [];
      } catch {}

      let customEdits: Record<string, any> = {};
      try {
        const rawEdits = localStorage.getItem('activity_app_custom_edits');
        if (rawEdits) customEdits = JSON.parse(rawEdits) || {};
      } catch {}

      let apiApps: any[] = [];
      let fetchedFromApi = false;
      if (IS_API_VALID) {
        const responseData = await fetchSheetsApi('getActivityApplications', {}, 20000);
        if (Array.isArray(responseData)) {
          fetchedFromApi = true;
          apiApps = responseData
            .map((item: any, idx: number) => {
              const noKtaVal = String(
                item.noKta || item.nokta || item.nomorKta || item.nomorkta || item.nomorKtaHwJateng || ''
              ).trim();
              const unsurVal = String(item.unsur || item.Unsur || '').trim();
              const ptmaVal =
                unsurVal && unsurVal !== 'Qabilah PTMA'
                  ? ''
                  : String(item.qabilahPtma || item.qabilahptma || item.qabilah || item.Qabilah || '').trim();
              const phoneVal = String(item.noHp || item.nohp || item.noWa || item.nowa || '').trim();
              const nameVal = String(item.namaLengkap || item.namalengkap || item.nama || '').trim();
              return {
                id: String(item.id || item.Id || `actreg-api-${idx}`),
                activityId: item.activityId || item.activityid || item.kegiatanId || 'keg-silaturahmi-pelatih',
                namaKegiatan: item.namaKegiatan || item.namakegiatan || item.title || '',
                userId: item.userId || item.userid || '',
                nama: nameVal,
                namaLengkap: nameVal,
                noKta: noKtaVal,
                nomorKta: noKtaVal,
                email: String(item.email || item.Email || '').trim(),
                unsur: unsurVal,
                utusan: String(item.utusan || item.Utusan || '').trim(),
                qabilahPtma: ptmaVal,
                jabatan: String(item.jabatan || item.Jabatan || '').trim(),
                kategoriUndangan: String(item.kategoriUndangan || item.kategoriundangan || '').trim(),
                noHp: phoneVal,
                noWa: phoneVal,
                asalKwarda: String(item.asalKwarda || item.asalkwarda || '').trim(),
                qabilah: ptmaVal,
                status: item.status || 'approved',
                tanggalDaftar: item.tanggalDaftar || item.tanggaldaftar || new Date().toISOString(),
                updatedAt: item.updatedAt || item.updatedat || ''
              };
            })
            .filter((item: any) => {
              const name = (item.namaLengkap || item.nama || '').trim();
              return name && name !== '-' && name.toLowerCase() !== 'tanpa nama' && item.status !== 'deleted';
            });
        }
      }

      // Apply & prune local custom edit overrides once Spreadsheet reflects them
      let editsChanged = false;
      const nowMs = Date.now();
      const pendingOverrides: any[] = [];

      if (Object.keys(customEdits).length > 0) {
        const apiById = new Map<string, any>();
        apiApps.forEach((a) => apiById.set(String(a.id), a));

        Object.entries(customEdits).forEach(([editKey, editRecord]) => {
          if (!editRecord || !editRecord.id) {
            delete customEdits[editKey];
            editsChanged = true;
            return;
          }
          const savedAt = Date.parse(String(editRecord.updatedAt || '')) || 0;
          const matchedRemote = apiById.get(String(editRecord.id));

          if (matchedRemote) {
            const remoteMatchesEdit =
              String(matchedRemote.namaLengkap || '').trim() === String(editRecord.namaLengkap || '').trim() &&
              String(matchedRemote.noKta || '').trim() === String(editRecord.noKta || '').trim() &&
              String(matchedRemote.noHp || '').trim() === String(editRecord.noHp || '').trim() &&
              String(matchedRemote.unsur || '').trim() === String(editRecord.unsur || '').trim() &&
              String(matchedRemote.utusan || '').trim() === String(editRecord.utusan || '').trim() &&
              String(matchedRemote.jabatan || '').trim() === String(editRecord.jabatan || '').trim() &&
              String(matchedRemote.kategoriUndangan || '').trim() === String(editRecord.kategoriUndangan || '').trim() &&
              String(matchedRemote.email || '').trim().toLowerCase() === String(editRecord.email || '').trim().toLowerCase() &&
              String(matchedRemote.activityId || '').trim() === String(editRecord.activityId || '').trim();

            const remoteTs = Date.parse(String(matchedRemote.updatedAt || '')) || 0;
            if (remoteMatchesEdit || (remoteTs > 0 && savedAt > 0 && remoteTs >= savedAt)) {
              delete customEdits[editKey];
              editsChanged = true;
              return;
            }
          }

          // Expire stale overrides after 10 minutes if remote is reachable
          if (fetchedFromApi && savedAt > 0 && nowMs - savedAt > 10 * 60 * 1000) {
            delete customEdits[editKey];
            editsChanged = true;
            return;
          }

          pendingOverrides.push(editRecord);
        });

        if (editsChanged) {
          safeStorageSet('activity_app_custom_edits', customEdits);
        }
      }

      // When live Spreadsheet data arrived, prefer Spreadsheet rows + any pending unpropagated edits (drop stale old local copies)
      const baseList = fetchedFromApi
        ? [...defaultApps, ...apiApps, ...pendingOverrides]
        : [...defaultApps, ...localApps, ...pendingOverrides];

      const merged = this.deduplicateActivityApps(baseList);
      safeStorageSet('activity_applications', merged);
      return merged;
    };

    if (forceRefresh) {
      clearSheetsCache('activityApplications');
      const existingInFlight = IN_FLIGHT_PROMISES.get('activityApplications');
      if (existingInFlight) return existingInFlight;
      const p = fetcher()
        .then((data) => {
          MEMORY_CACHE.set('activityApplications', { data, timestamp: Date.now() });
          IN_FLIGHT_PROMISES.delete('activityApplications');
          return data;
        })
        .catch((err) => {
          IN_FLIGHT_PROMISES.delete('activityApplications');
          throw err;
        });
      IN_FLIGHT_PROMISES.set('activityApplications', p);
      return p;
    }

    return cachedFetch('activityApplications', fetcher, 15000);
  },

  async registerActivity(appData: any): Promise<any> {
    clearSheetsCache('activityApplications');
    const actId = appData.activityId === 'keg-1' ? 'keg-silaturahmi-pelatih' : appData.activityId || 'keg-silaturahmi-pelatih';
    const cleanNoKta = String(appData.noKta || appData.nomorKta || '').trim();
    const cleanName = String(appData.namaLengkap || appData.nama || 'Peserta Kegiatan').trim();
    const cleanPhone = String(appData.noHp || appData.noWa || '').trim();
    const cleanUnsur = String(appData.unsur || '').trim();
    const cleanPtma =
      cleanUnsur && cleanUnsur !== 'Qabilah PTMA'
        ? ''
        : String(appData.qabilahPtma || appData.qabilah || '').trim();
    const nowIso = new Date().toISOString();

    const originalId = String(appData._originalId || appData.originalId || appData.id || '').trim();
    const originalNama = String(appData._originalNama || appData.originalNama || '').trim();
    const originalNoHp = String(appData._originalNoHp || appData.originalNoHp || '').trim();
    const originalActivityId = String(appData._originalActivityId || appData.originalActivityId || '').trim();

    // Strip internal helper keys from stored record
    const {
      _originalId: _dropId,
      _originalNama: _dropNama,
      _originalNoHp: _dropHp,
      _originalActivityId: _dropActId,
      originalId: _dropOId,
      originalNama: _dropONama,
      originalNoHp: _dropOHp,
      originalActivityId: _dropOActId,
      ...restData
    } = appData || {};

    const newApp = cleanData({
      ...restData,
      id: String(restData.id || originalId || `actreg-${Date.now()}`),
      activityId: actId,
      nama: cleanName,
      namaLengkap: cleanName,
      noKta: cleanNoKta,
      nomorKta: cleanNoKta,
      noHp: cleanPhone,
      noWa: cleanPhone,
      email: String(restData.email || '').trim().toLowerCase(),
      unsur: cleanUnsur,
      utusan: String(restData.utusan || '').trim(),
      qabilahPtma: cleanPtma,
      qabilah: cleanPtma,
      asalKwarda: String(restData.asalKwarda || restData.utusan || '').trim(),
      jabatan: String(restData.jabatan || 'Peserta').trim(),
      kategoriUndangan: String(restData.kategoriUndangan || 'Tidak Ada / Umum').trim(),
      status: restData.status || 'approved',
      tanggalDaftar: restData.tanggalDaftar || nowIso,
      updatedAt: nowIso
    });

    // 1. Persist locally with NEW record placed LAST so it ALWAYS overwrites any old local copy
    try {
      const localApps = JSON.parse(localStorage.getItem('activity_applications') || '[]');
      const existingArr = Array.isArray(localApps) ? localApps : [];
      const normOrigName = normalizeParticipantName(originalNama);
      const normOrigPhone = originalNoHp.replace(/\D/g, '').replace(/^(0|62)/, '');

      const filteredLocal = existingArr.filter((item: any) => {
        if (!item) return false;
        const itemId = String(item.id || '').trim();
        if (itemId === newApp.id || (originalId && itemId === originalId)) return false;
        if (originalActivityId && String(item.activityId || '').trim() === originalActivityId) {
          const itemNameNorm = normalizeParticipantName(item.namaLengkap || item.nama || '');
          const itemPhoneNorm = String(item.noHp || item.noWa || '').replace(/\D/g, '').replace(/^(0|62)/, '');
          if (normOrigName && itemNameNorm === normOrigName) return false;
          if (normOrigPhone && normOrigPhone.length >= 7 && itemPhoneNorm === normOrigPhone) return false;
        }
        return true;
      });

      const merged = this.deduplicateActivityApps([...filteredLocal, newApp]);
      safeStorageSet('activity_applications', merged);

      // Save edit override so rapid/concurrent GETs cannot revert edits before Spreadsheet propagation
      const rawEdits = localStorage.getItem('activity_app_custom_edits');
      const editsMap = rawEdits ? JSON.parse(rawEdits) || {} : {};
      editsMap[newApp.id] = newApp;
      safeStorageSet('activity_app_custom_edits', editsMap);
    } catch {}

    emitEvent('activity_applications_updated');

    // 2. Sync realtime to Google Spreadsheet (with automatic retry & strict error reporting)
    updateApiUrlFromStorage();
    if (IS_API_VALID) {
      const sheetsPayload = {
        action: 'registerActivity',
        ...newApp,
        ...(originalId ? { originalId } : {}),
        ...(originalNama ? { originalNama } : {}),
        ...(originalNoHp ? { originalNoHp } : {}),
        ...(originalActivityId ? { originalActivityId } : {})
      };

      let lastErr: any = null;
      for (let attempt = 1; attempt <= 2; attempt++) {
        try {
          const res = await postSheetsApi(sheetsPayload, 25000);
          if (res && res.error) {
            throw new Error(String(res.error));
          }
          clearSheetsCache('activityApplications');
          lastErr = null;
          break;
        } catch (e: any) {
          lastErr = e;
          console.warn(`registerActivity Sheets attempt ${attempt} failed:`, e?.message || e);
          if (attempt < 2) {
            await new Promise((r) => setTimeout(r, 700));
          }
        }
      }

      if (lastErr) {
        throw new Error(
          `Perubahan belum tersimpan ke Google Spreadsheet (${lastErr?.message || 'koneksi terputus'}). Silakan coba simpan ulang.`
        );
      }
    }

    return newApp;
  },

  async deleteActivityApplication(id: string): Promise<boolean> {
    clearSheetsCache('activityApplications');
    const cleanId = String(id || '').trim();
    try {
      const delIds = JSON.parse(localStorage.getItem('deleted_activity_app_ids') || '[]');
      if (!delIds.includes(cleanId)) {
        delIds.push(cleanId);
        safeStorageSet('deleted_activity_app_ids', delIds);
      }
      const localApps = JSON.parse(localStorage.getItem('activity_applications') || '[]');
      if (Array.isArray(localApps)) {
        safeStorageSet('activity_applications', localApps.filter((a: any) => String(a.id) !== cleanId));
      }
      const rawEdits = localStorage.getItem('activity_app_custom_edits');
      if (rawEdits) {
        const editsMap = JSON.parse(rawEdits) || {};
        if (editsMap[cleanId]) {
          delete editsMap[cleanId];
          safeStorageSet('activity_app_custom_edits', editsMap);
        }
      }
    } catch {}

    emitEvent('activity_applications_updated');

    updateApiUrlFromStorage();
    if (IS_API_VALID) {
      let lastErr: any = null;
      for (let attempt = 1; attempt <= 2; attempt++) {
        try {
          const res = await postSheetsApi({ action: 'deleteActivityApplication', id: cleanId }, 20000);
          if (res && res.error) throw new Error(String(res.error));
          clearSheetsCache('activityApplications');
          lastErr = null;
          break;
        } catch (e: any) {
          lastErr = e;
          console.warn(`deleteActivityApplication Sheets attempt ${attempt} failed:`, e?.message || e);
          if (attempt < 2) await new Promise((r) => setTimeout(r, 600));
        }
      }
      if (lastErr) {
        console.warn('deleteActivityApplication Sheets error:', lastErr);
      }
    }
    return true;
  },

  async purgeLegacySoloAndPlainJm1TrainingData(forceRun = false): Promise<{
    purgedParticipants: number;
    purgedActivities: number;
  }> {
    let purgedParticipants = 0;
    let purgedActivities = 0;

    // 1. Always sanitize localStorage caches immediately
    let nonLegacyActs: any[] = [];
    try {
      const rawSettings = localStorage.getItem('hw_settings');
      const parsedSettings = rawSettings ? JSON.parse(rawSettings) : null;
      const rawActs = localStorage.getItem('hw_activities');
      const parsedActs = rawActs ? JSON.parse(rawActs) : [];

      nonLegacyActs = [
        ...(Array.isArray(parsedSettings?.trainingActivities) ? parsedSettings.trainingActivities : []),
        ...(Array.isArray(parsedActs) ? parsedActs : [])
      ].filter((a: any) => a && !isLegacySoloOrPlainJayaMelati1Activity(a));

      if (parsedSettings && typeof parsedSettings === 'object') {
        const cleanedSettings = sanitizeTrainingSettingsObject(parsedSettings);
        if (JSON.stringify(cleanedSettings) !== JSON.stringify(parsedSettings)) {
          purgedActivities++;
          safeStorageSet('hw_settings', cleanedSettings);
          emitEvent('hw_settings_updated', cleanedSettings);
        }
      }

      if (Array.isArray(parsedActs)) {
        const cleanedActs = parsedActs.filter((a: any) => a && !isLegacySoloOrPlainJayaMelati1Activity(a));
        if (cleanedActs.length !== parsedActs.length) {
          purgedActivities += parsedActs.length - cleanedActs.length;
          safeStorageSet('hw_activities', cleanedActs);
          emitEvent('hw_activities_updated');
        }
      }

      const prevDelActIds: string[] = (() => {
        try { return JSON.parse(localStorage.getItem('hw_deleted_activities') || '[]').map(String); } catch { return []; }
      })();
      safeStorageSet('hw_deleted_activities', Array.from(new Set([...prevDelActIds, 'act-jm1-solo', 'act-jati1-default'])));

      const prevDelActTitles: string[] = (() => {
        try { return JSON.parse(localStorage.getItem('hw_deleted_activity_titles') || '[]').map(String); } catch { return []; }
      })();
      safeStorageSet(
        'hw_deleted_activity_titles',
        Array.from(new Set([...prevDelActTitles, 'Pelatihan Jaya Melati 1 Solo', 'Jaya Melati 1']))
      );

      const rawApps = localStorage.getItem('training_applications');
      if (rawApps) {
        const parsedApps = JSON.parse(rawApps);
        if (Array.isArray(parsedApps)) {
          const victims = parsedApps.filter(
            (t: any) => isLegacySoloTrainingParticipant(t) || isPlainJayaMelati1OrphanParticipant(t, nonLegacyActs)
          );
          if (victims.length > 0) {
            purgedParticipants += victims.length;
            const prevDelIds: string[] = (() => {
              try { return JSON.parse(localStorage.getItem('hw_deleted_training_ids') || '[]').map(String); } catch { return []; }
            })();
            const victimIds = victims.map((v: any) => String(v?.id || '').trim()).filter(Boolean);
            safeStorageSet('hw_deleted_training_ids', Array.from(new Set([...prevDelIds, ...victimIds])));
            purgeDeletedTrainingLocalCaches(victims);
          }
          const nextApps = parsedApps
            .filter(
              (t: any) => t && !isLegacySoloTrainingParticipant(t) && !isPlainJayaMelati1OrphanParticipant(t, nonLegacyActs)
            )
            .map((t: any) => normalizeParticipantProgramWithActivities(t, nonLegacyActs));
          safeStorageSet('training_applications', nextApps);
          MEMORY_CACHE.set('trainingApplications', { data: nextApps, timestamp: Date.now() });
        }
      }

      // Clean current auth user if linked to deleted Solo training
      const authState = useAuthStore.getState();
      if (authState.user) {
        const u: any = authState.user;
        const uPel: string[] = Array.isArray(u.pelatihan) ? u.pelatihan : [];
        const hasSoloPel = uPel.some((p: string) => isLegacySoloTrainingActivity(p));
        const hasSoloAppId = String(u.trainingAppId || '').toLowerCase().startsWith('train-jm1-solo');
        if (hasSoloPel || hasSoloAppId) {
          const currentApps = (() => {
            try { return JSON.parse(localStorage.getItem('training_applications') || '[]'); } catch { return []; }
          })();
          const cleanedMember = computeMemberAfterTrainingDeletion(
            u,
            [{ pelatihanAkanDiikuti: 'Pelatihan Jaya Melati 1 Solo', activityId: 'act-jm1-solo', id: u.trainingAppId || 'act-jm1-solo' }],
            Array.isArray(currentApps) ? currentApps : []
          );
          authState.updateUser({
            pelatihan: cleanedMember.pelatihan,
            role: cleanedMember.role as any,
            roles: cleanedMember.roles as any,
            activeRole: cleanedMember.activeRole as any,
            trainingAppId: cleanedMember.trainingAppId
          } as any);
        }
      }
    } catch {}

    const PURGE_SENTINEL = 'hw_purged_solo_jm1_v1';
    let alreadyPurgedRemote = false;
    try {
      alreadyPurgedRemote = Boolean(localStorage.getItem(PURGE_SENTINEL));
    } catch {}

    if (alreadyPurgedRemote && !forceRun) {
      return { purgedParticipants, purgedActivities };
    }

    // 2. Purge legacy Solo rows & activities directly in Google Sheets
    try {
      updateApiUrlFromStorage();
      if (IS_API_VALID) {
        await Promise.allSettled([
          this.post({ action: 'deleteTrainingApplication', id: 'BULK_SOLO_PURGE', bulkPurgeSolo: true }),
          this.post({ action: 'deleteActivity', id: 'act-jm1-solo', title: 'Pelatihan Jaya Melati 1 Solo', namaKegiatan: 'Pelatihan Jaya Melati 1 Solo' }),
          this.post({ action: 'deleteActivity', id: 'act-jati1-default', title: 'Jaya Melati 1', namaKegiatan: 'Jaya Melati 1' })
        ]);
        const latestSettings = await this.getSettings().catch(() => null);
        if (latestSettings) {
          const cleaned = sanitizeTrainingSettingsObject(latestSettings);
          if (JSON.stringify(cleaned) !== JSON.stringify(latestSettings)) {
            await this.saveSettings(cleaned).catch(() => {});
          }
        }
      }

      clearSheetsCache('trainingApplications');
      clearSheetsCache('activities');
      emitEvent('training_applications_updated');
      emitEvent('hw_activities_updated');
      emitEvent('hw_settings_updated');
      try {
        localStorage.setItem(PURGE_SENTINEL, new Date().toISOString());
      } catch {}
    } catch (err) {
      console.warn('purgeLegacySoloAndPlainJm1TrainingData warning:', err);
    }

    return { purgedParticipants, purgedActivities };
  },

  getMockContents(): Content[] {
    return [
      {
        id: 'content-profil-1',
        section: 'profil',
        field1: 'https://images.unsplash.com/photo-1544027993-37dbfe43562a?w=800',
        field2:
          'Gerakan Kepanduan Hizbul Wathan (HW) merupakan organisasi otonom Muhammadiyah yang bergerak di bidang pendidikan kepanduan. Hizbul Wathan didirikan untuk membina anak, remaja, dan pemuda agar memiliki akidah yang kuat, berakhlak mulia, berjiwa kepemimpinan, mandiri, disiplin, serta siap menjadi kader persyarikatan, umat, dan bangsa.\n\nNama “Hizbul Wathan” berasal dari bahasa Arab yang berarti “Pembela Tanah Air” atau “Golongan Pecinta Tanah Air”. Organisasi ini berakar dari gerakan kepanduan yang dirintis oleh KH Ahmad Dahlan pada tahun 1918. Awalnya bernama Padvinder Muhammadiyah, kemudian pada 30 Januari 1920 resmi menggunakan nama Hizbul Wathan.'
      },
      {
        id: 'sosmed-1',
        section: 'sosmed',
        field1: '@hw_pusat',
        field2: '@hw_pusat',
        field3: 'UCHW-TV',
        field4: 'https://chat.whatsapp.com/L7r0U0u0U0u0U0u0U0u0'
      },
      {
        id: 'doa-1',
        section: 'doa',
        field1: 'رَبِّ زِدْنِي عِلْمًا وَارْزُقْنِي فَهْمًا',
        field2: 'Doa Sebelum Belajar',
        field3: 'Rabbi zidni ‘ilman warzuqni fahman.',
        field4: 'Ya Allah, tambahkanlah kepadaku ilmu dan berikanlah aku pemahaman yang baik.'
      }
    ];
  }
};

// Warm full live member list from Google Spreadsheet immediately on browser startup
if (typeof window !== 'undefined') {
  setTimeout(() => {
    updateApiUrlFromStorage();
    if (IS_API_VALID) {
      sheetsService.getMembers(true).catch(() => {});
    }
  }, 50);
}
