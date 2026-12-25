import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  runTransaction,
  setDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  db,
  isFirestoreQuotaError,
  isFirestoreQuotaPaused,
  markFirestoreQuotaExceeded,
} from '../lib/firebase';
import { KwardaPtmaEntity, User } from '../types';
import { getKwardaPtmaMasterList } from '../utils/kwardaPtmaUtils';
import { safeStorageSet } from '../utils/safeStorage';
import {
  fetchSheetsApi,
  IS_API_VALID,
  postSheetsApi,
  updateApiUrlFromStorage,
} from '../utils/sheetsClient';
import { postTrainingSheetMutationReliable } from './trainingSpreadsheetSync';
import { broadcastSpreadsheetSync } from './trainingRealtimeService';
import {
  createDefaultEsuratKonfigurasi,
  ESURAT_FIELD_LIMITS,
  EsuratBundle,
  EsuratDistribusi,
  EsuratHistoryEntry,
  EsuratJenisPengajuan,
  EsuratKeluar,
  EsuratKeluarStatus,
  EsuratKlasifikasiCode,
  EsuratKodeKhusus,
  EsuratKonfigurasi,
  EsuratLog,
  EsuratLogAction,
  EsuratMasuk,
  EsuratOrgType,
  EsuratPenerima,
  EsuratPengajuan,
  EsuratPengajuanStatus,
  EsuratTargetScope,
  extractGoogleDriveFolderId,
  formatEsuratOrgCodes,
  formatOfficialLetterNumber,
  generatePengajuanNumber,
  getEsuratOrgCodeVariants,
  getGoogleDriveDownloadUrl,
  getTodayIsoDate,
  isValidSafeHttpUrl,
  monthToRoman,
  normalizeEsuratOrgCode,
  parseDateParts,
  parseEsuratOrgCodes,
} from '../types/esurat';

const COL_MASUK = 'esurat_masuk';
const COL_KELUAR = 'esurat_keluar';
const COL_PENGAJUAN = 'esurat_pengajuan';
const COL_DISTRIBUSI = 'esurat_distribusi';
const COL_PENERIMA = 'esurat_penerima';
const COL_KONFIG = 'esurat_konfigurasi';
const COL_LOG = 'esurat_log';

export const ESURAT_SYNC_CHANNEL = 'hw_esurat_sync';
export const AUTO_DIST_PREFIX = 'esd_auto_';
const CACHE_KEY_BUNDLE = 'hw_esurat_bundle_cache_v1';
const CACHE_KEY_DELETED = 'hw_esurat_deleted_ids_v1';

export const isAutoDistribusiId = (id?: string): boolean => Boolean(id && id.startsWith(AUTO_DIST_PREFIX));

type EsuratDeletableEntity = 'masuk' | 'keluar' | 'pengajuan' | 'distribusi' | 'penerima';

const readDeletedMap = (): Record<EsuratDeletableEntity, string[]> => {
  const empty: Record<EsuratDeletableEntity, string[]> = {
    masuk: [],
    keluar: [],
    pengajuan: [],
    distribusi: [],
    penerima: [],
  };
  if (typeof window === 'undefined') return empty;
  try {
    const raw = window.localStorage.getItem(CACHE_KEY_DELETED);
    if (!raw) return empty;
    const parsed = JSON.parse(raw) as Partial<Record<EsuratDeletableEntity, string[]>>;
    return {
      masuk: Array.isArray(parsed.masuk) ? parsed.masuk : [],
      keluar: Array.isArray(parsed.keluar) ? parsed.keluar : [],
      pengajuan: Array.isArray(parsed.pengajuan) ? parsed.pengajuan : [],
      distribusi: Array.isArray(parsed.distribusi) ? parsed.distribusi : [],
      penerima: Array.isArray(parsed.penerima) ? parsed.penerima : [],
    };
  } catch {
    return empty;
  }
};

const addDeletedIds = (entity: EsuratDeletableEntity, ids: string[]): void => {
  if (typeof window === 'undefined' || ids.length === 0) return;
  try {
    const map = readDeletedMap();
    const next = Array.from(new Set([...ids.filter(Boolean), ...map[entity]])).slice(0, 500);
    map[entity] = next;
    safeStorageSet(CACHE_KEY_DELETED, JSON.stringify(map));
  } catch {
    // ignore storage errors
  }
};

const filterOutDeleted = <T extends { id: string }>(entity: EsuratDeletableEntity, items: T[]): T[] => {
  const deleted = new Set(readDeletedMap()[entity]);
  if (deleted.size === 0) return items;
  return items.filter((item) => !deleted.has(item.id));
};

const commitDeleteRefsInChunks = async (refs: Array<ReturnType<typeof doc>>): Promise<void> => {
  const CHUNK_SIZE = 400;
  for (let i = 0; i < refs.length; i += CHUNK_SIZE) {
    const batch = writeBatch(db);
    refs.slice(i, i + CHUNK_SIZE).forEach((ref) => batch.delete(ref));
    await batch.commit();
  }
};

const sanitizeText = (val: unknown, maxLen: number): string =>
  String(val ?? '').replace(/\u0000/g, '').trim().slice(0, maxLen);

const sanitizeUrl = (val: unknown): string => {
  const s = sanitizeText(val, ESURAT_FIELD_LIMITS.URL_MAX);
  return s && isValidSafeHttpUrl(s) ? s : '';
};

const generateId = (prefix: string): string => {
  const rand = Math.random().toString(36).slice(2, 8);
  const ts = Date.now().toString(36);
  return `${prefix}_${ts}_${rand}`.replace(/[^a-zA-Z0-9_\-]/g, '');
};

const nowIso = (): string => new Date().toISOString();

const getActorInfo = (user?: User | null) => ({
  id: sanitizeText(user?.id || user?.uid || '', 128),
  name: sanitizeText(user?.namaLengkap || user?.email || 'Pengguna SATU HW', ESURAT_FIELD_LIMITS.NAME_MAX),
  role: sanitizeText(user?.activeRole || user?.role || 'user', 60),
});

const parseKlasifikasi = (val: unknown): EsuratKlasifikasiCode => {
  const upper = String(val || 'K').trim().toUpperCase();
  const valid: EsuratKlasifikasiCode[] = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'K'];
  return valid.includes(upper as EsuratKlasifikasiCode) ? (upper as EsuratKlasifikasiCode) : 'K';
};

const parseHistory = (val: unknown): EsuratHistoryEntry[] => {
  if (Array.isArray(val)) return val.slice(-ESURAT_FIELD_LIMITS.HISTORY_MAX) as EsuratHistoryEntry[];
  if (typeof val === 'string' && val.trim()) {
    try {
      const parsed = JSON.parse(val);
      return Array.isArray(parsed) ? parsed.slice(-ESURAT_FIELD_LIMITS.HISTORY_MAX) : [];
    } catch {
      return [];
    }
  }
  return [];
};

const parseStringArray = (val: unknown): string[] => {
  if (Array.isArray(val)) return val.map((v) => String(v || '').trim()).filter(Boolean).slice(0, ESURAT_FIELD_LIMITS.RECIPIENTS_MAX);
  if (typeof val === 'string' && val.trim()) {
    try {
      const parsed = JSON.parse(val);
      if (Array.isArray(parsed)) {
        return parsed.map((v) => String(v || '').trim()).filter(Boolean).slice(0, ESURAT_FIELD_LIMITS.RECIPIENTS_MAX);
      }
    } catch {
      return val.split(',').map((s) => s.trim()).filter(Boolean).slice(0, ESURAT_FIELD_LIMITS.RECIPIENTS_MAX);
    }
  }
  return [];
};

const emptyBundle = (): EsuratBundle => ({
  masuk: [],
  keluar: [],
  pengajuan: [],
  distribusi: [],
  penerima: [],
  konfigurasi: createDefaultEsuratKonfigurasi(),
  logs: [],
});

function isCorruptRawDistribusi(raw: Record<string, any> | null | undefined): boolean {
  if (!raw || typeof raw !== 'object') return true;
  const id = String(raw.id || '').trim();
  const suratKeluarId = String(raw.surat_keluar_id || '').trim();
  const nomor = String(raw.nomor_surat || '').trim();
  const judul = String(raw.judul_surat || '').trim();
  const kategori = String(raw.kategori || '').trim();
  const klasRaw = String(raw.klasifikasi || '').trim();
  const tanggalRaw = String(raw.tanggal_surat || '').trim();

  if (!id) return true;
  // Classic 1-column left shift in ESURAT_DISTRIBUSI:
  // - id received surat_keluar_id (esk_*)
  // - surat_keluar_id received nomor_surat (contains '/')
  // - klasifikasi received tanggal_surat (YYYY-MM-DD)
  // - tanggal_surat received tahun (bare 4 digits, renders as 01 Jan YYYY)
  // - kategori received single klasifikasi letter (A-K) while nomor_surat == judul_surat
  if (id.startsWith('esk_')) return true;
  if (suratKeluarId.includes('/') && !nomor.includes('/')) return true;
  if (/^\d{4}-\d{2}-\d{2}/.test(klasRaw)) return true;
  if (/^\d{4}$/.test(tanggalRaw)) return true;
  if (/^[A-K]$/i.test(kategori) && judul && nomor === judul && !nomor.includes('/')) return true;
  return false;
}

function isMalformedNormalizedDistribusi(d: EsuratDistribusi | null | undefined): boolean {
  if (!d || !d.id) return true;
  if (d.id.startsWith('esk_')) return true;
  if (d.surat_keluar_id && d.surat_keluar_id.includes('/') && !d.nomor_surat.includes('/')) return true;
  const tanggal = String(d.tanggal_surat || '').trim();
  const kategori = String(d.kategori || '').trim();
  const nomor = String(d.nomor_surat || '').trim();
  const judul = String(d.judul_surat || '').trim();
  if (/^\d{4}$/.test(tanggal)) return true;
  if (/^[A-K]$/i.test(kategori) && judul && nomor === judul && !nomor.includes('/')) return true;
  return false;
}

function isCorruptRawMasuk(raw: Record<string, any> | null | undefined): boolean {
  if (!raw || typeof raw !== 'object') return true;
  const id = String(raw.id || '').trim();
  if (!id || id.includes('/')) return true;
  const nomor = String(raw.nomor_surat || '').trim();
  const klas = String(raw.klasifikasi || '').trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(nomor) && /^\d{4}$/.test(klas)) return true;
  return false;
}

function isCorruptRawKeluar(raw: Record<string, any> | null | undefined): boolean {
  if (!raw || typeof raw !== 'object') return true;
  const id = String(raw.id || '').trim();
  if (!id || id.includes('/')) return true;
  const urutRaw = String(raw.nomor_urut ?? '').trim();
  const tahunRaw = String(raw.tahun ?? '').trim();
  if (urutRaw && /^[A-Za-z]+$/.test(urutRaw)) return true;
  if (/^\d{4}-\d{2}-\d{2}/.test(tahunRaw)) return true;
  return false;
}

function isCorruptRawPengajuan(raw: Record<string, any> | null | undefined): boolean {
  if (!raw || typeof raw !== 'object') return true;
  const id = String(raw.id || '').trim();
  if (!id || id.startsWith('REQ-') || id.includes('/')) return true;
  const orgName = String(raw.org_name || '').trim();
  const orgCode = String(raw.org_code || '').trim();
  if ((orgName === 'Kwarda' || orgName === 'Qabilah PTMA') && orgCode.length > 10) return true;
  return false;
}

function isCorruptRawPenerima(raw: Record<string, any> | null | undefined): boolean {
  if (!raw || typeof raw !== 'object') return true;
  const id = String(raw.id || '').trim();
  if (!id) return true;
  const distId = String(raw.distribusi_id || '').trim();
  const keluarId = String(raw.surat_keluar_id || '').trim();
  const orgName = String(raw.org_name || '').trim();
  const orgCode = String(raw.org_code || '').trim();
  if (distId.startsWith('esk_')) return true;
  if (keluarId.includes('/')) return true;
  if ((orgName === 'Kwarda' || orgName === 'Qabilah PTMA') && orgCode.length > 6) return true;
  return false;
}

function isCorruptRawLog(raw: Record<string, any> | null | undefined): boolean {
  if (!raw || typeof raw !== 'object') return true;
  const id = String(raw.id || '').trim();
  if (!id) return true;
  if (['masuk', 'keluar', 'pengajuan', 'distribusi', 'konfigurasi'].includes(id.toLowerCase())) return true;
  return false;
}

export function getCachedEsuratBundle(): EsuratBundle {
  if (typeof window === 'undefined') return emptyBundle();
  try {
    const raw = window.localStorage.getItem(CACHE_KEY_BUNDLE);
    if (!raw) return emptyBundle();
    const parsed = JSON.parse(raw) as Partial<EsuratBundle>;
    return {
      masuk: Array.isArray(parsed.masuk) ? parsed.masuk.filter((m) => !isCorruptRawMasuk(m)) : [],
      keluar: Array.isArray(parsed.keluar) ? parsed.keluar.filter((k) => !isCorruptRawKeluar(k)) : [],
      pengajuan: Array.isArray(parsed.pengajuan) ? parsed.pengajuan.filter((p) => !isCorruptRawPengajuan(p)) : [],
      distribusi: Array.isArray(parsed.distribusi)
        ? parsed.distribusi.filter((d) => !isMalformedNormalizedDistribusi(d))
        : [],
      penerima: Array.isArray(parsed.penerima) ? parsed.penerima.filter((r) => !isCorruptRawPenerima(r)) : [],
      konfigurasi: parsed.konfigurasi && parsed.konfigurasi.kode_wilayah
        ? { ...createDefaultEsuratKonfigurasi(), ...parsed.konfigurasi }
        : createDefaultEsuratKonfigurasi(),
      logs: Array.isArray(parsed.logs) ? parsed.logs.filter((l) => !isCorruptRawLog(l)) : [],
    };
  } catch {
    return emptyBundle();
  }
}

function writeCachedEsuratBundle(bundle: EsuratBundle): void {
  if (typeof window === 'undefined') return;
  try {
    const sanitized: EsuratBundle = {
      ...bundle,
      distribusi: Array.isArray(bundle.distribusi)
        ? bundle.distribusi.filter((d) => !isMalformedNormalizedDistribusi(d))
        : [],
    };
    safeStorageSet(CACHE_KEY_BUNDLE, JSON.stringify(sanitized));
  } catch {
    // ignore quota errors
  }
}

export function broadcastEsuratSync(detail?: Record<string, unknown>): void {
  if (typeof window === 'undefined') return;
  try {
    window.dispatchEvent(new CustomEvent(ESURAT_SYNC_CHANNEL, { detail: { ts: Date.now(), ...(detail || {}) } }));
    broadcastSpreadsheetSync(ESURAT_SYNC_CHANNEL);
  } catch {
    // ignore
  }
}

function mergeById<T extends { id: string; updated_at?: string; created_at?: string }>(
  primary: T[],
  secondary: T[],
): T[] {
  const map = new Map<string, T>();
  for (const item of secondary) {
    if (item && item.id) map.set(item.id, item);
  }
  for (const item of primary) {
    if (!item || !item.id) continue;
    const prev = map.get(item.id);
    if (!prev) {
      map.set(item.id, item);
    } else {
      const prevTs = Date.parse(prev.updated_at || prev.created_at || '') || 0;
      const nextTs = Date.parse(item.updated_at || item.created_at || '') || 0;
      map.set(item.id, nextTs >= prevTs ? item : prev);
    }
  }
  return Array.from(map.values()).sort((a, b) => {
    const ta = Date.parse(a.updated_at || a.created_at || '') || 0;
    const tb = Date.parse(b.updated_at || b.created_at || '') || 0;
    return tb - ta;
  });
}

function normalizeMasuk(r: Record<string, any>): EsuratMasuk {
  const tgl = sanitizeText(r.tanggal_surat || getTodayIsoDate(), ESURAT_FIELD_LIMITS.DATE_MAX);
  return {
    id: sanitizeText(r.id, ESURAT_FIELD_LIMITS.ID_MAX),
    nomor_surat: sanitizeText(r.nomor_surat, ESURAT_FIELD_LIMITS.NOMOR_MAX),
    tanggal_surat: tgl,
    tanggal_diterima: sanitizeText(r.tanggal_diterima || tgl, ESURAT_FIELD_LIMITS.DATE_MAX),
    pengirim: sanitizeText(r.pengirim, ESURAT_FIELD_LIMITS.TITLE_MAX),
    perihal: sanitizeText(r.perihal, ESURAT_FIELD_LIMITS.TITLE_MAX),
    jenis_surat: sanitizeText(r.jenis_surat || 'Surat Umum', ESURAT_FIELD_LIMITS.SHORT_MAX),
    klasifikasi: parseKlasifikasi(r.klasifikasi),
    tahun: Number(r.tahun) || parseDateParts(tgl).year,
    org_code_terkait: formatEsuratOrgCodes(sanitizeText(r.org_code_terkait, 1500)),
    org_name_terkait: sanitizeText(r.org_name_terkait, 5000),
    ringkasan: sanitizeText(r.ringkasan, ESURAT_FIELD_LIMITS.TEXT_MAX),
    catatan: sanitizeText(r.catatan, ESURAT_FIELD_LIMITS.NOTE_MAX),
    drive_url: sanitizeUrl(r.drive_url),
    drive_file_name: sanitizeText(r.drive_file_name, 200),
    status_arsip: r.status_arsip === 'arsip' ? 'arsip' : 'aktif',
    created_by_id: sanitizeText(r.created_by_id, 128),
    created_by_name: sanitizeText(r.created_by_name || 'Admin', ESURAT_FIELD_LIMITS.NAME_MAX),
    created_at: sanitizeText(r.created_at || nowIso(), ESURAT_FIELD_LIMITS.DATE_MAX),
    updated_at: sanitizeText(r.updated_at || r.created_at || nowIso(), ESURAT_FIELD_LIMITS.DATE_MAX),
    updated_by: sanitizeText(r.updated_by || r.created_by_name || 'Admin', ESURAT_FIELD_LIMITS.NAME_MAX),
  };
}

function normalizeKeluar(r: Record<string, any>): EsuratKeluar {
  const tgl = sanitizeText(r.tanggal_surat || getTodayIsoDate(), ESURAT_FIELD_LIMITS.DATE_MAX);
  const parts = parseDateParts(tgl);
  const statusRaw = String(r.status || 'draft').trim();
  const status: EsuratKeluarStatus =
    statusRaw === 'terbit' || statusRaw === 'arsip' ? statusRaw : 'draft';
  return {
    id: sanitizeText(r.id, ESURAT_FIELD_LIMITS.ID_MAX),
    nomor_surat: sanitizeText(r.nomor_surat, ESURAT_FIELD_LIMITS.NOMOR_MAX),
    nomor_urut: Math.max(0, Math.floor(Number(r.nomor_urut) || 0)),
    kode_surat: (sanitizeText(r.kode_surat || 'SK', 24).toUpperCase() || 'SK') as EsuratKodeKhusus,
    kode_wilayah: sanitizeText(r.kode_wilayah || 'JTG', 40),
    klasifikasi: parseKlasifikasi(r.klasifikasi),
    bulan_romawi: sanitizeText(r.bulan_romawi || monthToRoman(parts.month), 8),
    tahun: Number(r.tahun) || parts.year,
    tanggal_surat: tgl,
    tujuan: sanitizeText(r.tujuan, ESURAT_FIELD_LIMITS.TITLE_MAX),
    org_code_terkait: formatEsuratOrgCodes(sanitizeText(r.org_code_terkait, 1500)),
    org_name_terkait: sanitizeText(r.org_name_terkait, 5000),
    perihal: sanitizeText(r.perihal, ESURAT_FIELD_LIMITS.TITLE_MAX),
    jenis_surat: sanitizeText(r.jenis_surat || '', ESURAT_FIELD_LIMITS.SHORT_MAX),
    ringkasan: sanitizeText(r.ringkasan, ESURAT_FIELD_LIMITS.TEXT_MAX),
    catatan: sanitizeText(r.catatan, ESURAT_FIELD_LIMITS.NOTE_MAX),
    drive_url: sanitizeUrl(r.drive_url),
    drive_file_name: sanitizeText(r.drive_file_name, 200),
    status,
    pengajuan_id: sanitizeText(r.pengajuan_id, ESURAT_FIELD_LIMITS.ID_MAX),
    nomor_terkunci: Boolean(r.nomor_terkunci === true || r.nomor_terkunci === 'true' || (status !== 'draft' && sanitizeText(r.nomor_surat, ESURAT_FIELD_LIMITS.NOMOR_MAX).length > 0)),
    history: parseHistory(r.history),
    created_by_id: sanitizeText(r.created_by_id, 128),
    created_by_name: sanitizeText(r.created_by_name || 'Admin', ESURAT_FIELD_LIMITS.NAME_MAX),
    published_at: sanitizeText(r.published_at, ESURAT_FIELD_LIMITS.DATE_MAX),
    published_by: sanitizeText(r.published_by, ESURAT_FIELD_LIMITS.NAME_MAX),
    created_at: sanitizeText(r.created_at || nowIso(), ESURAT_FIELD_LIMITS.DATE_MAX),
    updated_at: sanitizeText(r.updated_at || r.created_at || nowIso(), ESURAT_FIELD_LIMITS.DATE_MAX),
    updated_by: sanitizeText(r.updated_by || r.created_by_name || 'Admin', ESURAT_FIELD_LIMITS.NAME_MAX),
  };
}

function normalizePengajuan(r: Record<string, any>): EsuratPengajuan {
  const validStatuses: EsuratPengajuanStatus[] = [
    'Menunggu Verifikasi',
    'Sedang Diproses',
    'Perlu Perbaikan',
    'Disetujui',
    'Ditolak',
    'Surat Terbit',
    'Selesai',
  ];
  const rawStatus = String(r.status || 'Menunggu Verifikasi').trim() as EsuratPengajuanStatus;
  const status = validStatuses.includes(rawStatus) ? rawStatus : 'Menunggu Verifikasi';
  const orgType: EsuratOrgType = String(r.org_type || '').toLowerCase().includes('ptma')
    ? 'Qabilah PTMA'
    : 'Kwarda';
  return {
    id: sanitizeText(r.id, ESURAT_FIELD_LIMITS.ID_MAX),
    nomor_pengajuan: sanitizeText(r.nomor_pengajuan, ESURAT_FIELD_LIMITS.NOMOR_MAX),
    org_code: normalizeEsuratOrgCode(sanitizeText(r.org_code, 40)),
    org_name: sanitizeText(r.org_name, 200),
    org_type: orgType,
    pemohon_id: sanitizeText(r.pemohon_id, 128),
    pemohon_nama: sanitizeText(r.pemohon_nama, ESURAT_FIELD_LIMITS.NAME_MAX),
    pemohon_jabatan: sanitizeText(r.pemohon_jabatan, ESURAT_FIELD_LIMITS.NAME_MAX),
    pemohon_whatsapp: sanitizeText(r.pemohon_whatsapp, ESURAT_FIELD_LIMITS.PHONE_MAX),
    pemohon_email: sanitizeText(r.pemohon_email, ESURAT_FIELD_LIMITS.EMAIL_MAX),
    jenis_surat: (sanitizeText(r.jenis_surat || 'Surat lainnya', 100) || 'Surat lainnya') as EsuratJenisPengajuan,
    klasifikasi: parseKlasifikasi(r.klasifikasi),
    perihal: sanitizeText(r.perihal, ESURAT_FIELD_LIMITS.TITLE_MAX),
    tujuan: sanitizeText(r.tujuan, ESURAT_FIELD_LIMITS.TITLE_MAX),
    alasan: sanitizeText(r.alasan, ESURAT_FIELD_LIMITS.TEXT_MAX),
    tanggal_kebutuhan: sanitizeText(r.tanggal_kebutuhan, ESURAT_FIELD_LIMITS.DATE_MAX),
    dokumen_pendukung_catatan: sanitizeText(r.dokumen_pendukung_catatan, ESURAT_FIELD_LIMITS.NOTE_MAX),
    dokumen_pendukung_url: sanitizeUrl(r.dokumen_pendukung_url),
    status,
    catatan_admin: sanitizeText(r.catatan_admin, ESURAT_FIELD_LIMITS.NOTE_MAX),
    alasan_penolakan: sanitizeText(r.alasan_penolakan, ESURAT_FIELD_LIMITS.NOTE_MAX),
    nomor_surat_terbit: sanitizeText(r.nomor_surat_terbit, ESURAT_FIELD_LIMITS.NOMOR_MAX),
    tanggal_surat_terbit: sanitizeText(r.tanggal_surat_terbit, ESURAT_FIELD_LIMITS.DATE_MAX),
    surat_keluar_id: sanitizeText(r.surat_keluar_id, ESURAT_FIELD_LIMITS.ID_MAX),
    file_hasil_drive_url: sanitizeUrl(r.file_hasil_drive_url),
    tahun: Number(r.tahun) || new Date().getFullYear(),
    history: parseHistory(r.history),
    created_at: sanitizeText(r.created_at || nowIso(), ESURAT_FIELD_LIMITS.DATE_MAX),
    updated_at: sanitizeText(r.updated_at || r.created_at || nowIso(), ESURAT_FIELD_LIMITS.DATE_MAX),
    updated_by: sanitizeText(r.updated_by || r.pemohon_nama || 'Sistem', ESURAT_FIELD_LIMITS.NAME_MAX),
  };
}

function normalizeDistribusi(r: Record<string, any>): EsuratDistribusi {
  const scopeRaw = String(r.target_scope || 'all').toLowerCase();
  const target_scope: EsuratTargetScope =
    scopeRaw === 'kwarda' || scopeRaw === 'ptma' || scopeRaw === 'selected' ? scopeRaw : 'all';
  return {
    id: sanitizeText(r.id, ESURAT_FIELD_LIMITS.ID_MAX),
    surat_keluar_id: sanitizeText(r.surat_keluar_id, ESURAT_FIELD_LIMITS.ID_MAX),
    nomor_surat: sanitizeText(r.nomor_surat, ESURAT_FIELD_LIMITS.NOMOR_MAX),
    judul_surat: sanitizeText(r.judul_surat || r.perihal, ESURAT_FIELD_LIMITS.TITLE_MAX),
    perihal: sanitizeText(r.perihal, ESURAT_FIELD_LIMITS.TITLE_MAX),
    kategori: sanitizeText(r.kategori, ESURAT_FIELD_LIMITS.SHORT_MAX),
    klasifikasi: parseKlasifikasi(r.klasifikasi),
    tanggal_surat: sanitizeText(r.tanggal_surat, ESURAT_FIELD_LIMITS.DATE_MAX),
    tahun: Number(r.tahun) || new Date().getFullYear(),
    catatan: sanitizeText(r.catatan, ESURAT_FIELD_LIMITS.NOTE_MAX),
    drive_url: sanitizeUrl(r.drive_url),
    drive_file_name: sanitizeText(r.drive_file_name, 200),
    target_scope,
    target_org_codes: parseStringArray(r.target_org_codes).map((c) => normalizeEsuratOrgCode(c)).filter(Boolean),
    target_org_names: parseStringArray(r.target_org_names),
    total_penerima: Math.max(0, Math.floor(Number(r.total_penerima) || 0)),
    distributed_by_id: sanitizeText(r.distributed_by_id, 128),
    distributed_by_name: sanitizeText(r.distributed_by_name || 'Admin', ESURAT_FIELD_LIMITS.NAME_MAX),
    distributed_at: sanitizeText(r.distributed_at || r.created_at || nowIso(), ESURAT_FIELD_LIMITS.DATE_MAX),
    created_at: sanitizeText(r.created_at || nowIso(), ESURAT_FIELD_LIMITS.DATE_MAX),
    updated_at: sanitizeText(r.updated_at || r.created_at || nowIso(), ESURAT_FIELD_LIMITS.DATE_MAX),
  };
}

function normalizePenerima(r: Record<string, any>): EsuratPenerima {
  const orgType: EsuratOrgType = String(r.org_type || '').toLowerCase().includes('ptma')
    ? 'Qabilah PTMA'
    : 'Kwarda';
  return {
    id: sanitizeText(r.id, ESURAT_FIELD_LIMITS.ID_MAX),
    distribusi_id: sanitizeText(r.distribusi_id, ESURAT_FIELD_LIMITS.ID_MAX),
    surat_keluar_id: sanitizeText(r.surat_keluar_id, ESURAT_FIELD_LIMITS.ID_MAX),
    nomor_surat: sanitizeText(r.nomor_surat, ESURAT_FIELD_LIMITS.NOMOR_MAX),
    org_code: normalizeEsuratOrgCode(sanitizeText(r.org_code, 40)),
    org_name: sanitizeText(r.org_name, 200),
    org_type: orgType,
    is_read: Boolean(r.is_read === true || r.is_read === 'true' || r.is_read === 1),
    read_at: sanitizeText(r.read_at, ESURAT_FIELD_LIMITS.DATE_MAX),
    read_by_id: sanitizeText(r.read_by_id, 128),
    read_by_name: sanitizeText(r.read_by_name, ESURAT_FIELD_LIMITS.NAME_MAX),
    created_at: sanitizeText(r.created_at || nowIso(), ESURAT_FIELD_LIMITS.DATE_MAX),
    updated_at: sanitizeText(r.updated_at || r.created_at || nowIso(), ESURAT_FIELD_LIMITS.DATE_MAX),
  };
}

function normalizeKonfigurasi(r?: Record<string, any> | null): EsuratKonfigurasi {
  const def = createDefaultEsuratKonfigurasi();
  if (!r) return def;
  let perTahun: Record<string, number> = {};
  if (r.nomor_urut_per_tahun && typeof r.nomor_urut_per_tahun === 'object') {
    Object.entries(r.nomor_urut_per_tahun).forEach(([k, v]) => {
      perTahun[String(k)] = Math.max(0, Math.floor(Number(v) || 0));
    });
  } else if (typeof r.nomor_urut_per_tahun === 'string' && r.nomor_urut_per_tahun.trim()) {
    try {
      const parsed = JSON.parse(r.nomor_urut_per_tahun);
      if (parsed && typeof parsed === 'object') {
        Object.entries(parsed).forEach(([k, v]) => {
          perTahun[String(k)] = Math.max(0, Math.floor(Number(v) || 0));
        });
      }
    } catch {
      perTahun = {};
    }
  }
  return {
    id: 'default',
    nama_instansi: sanitizeText(r.nama_instansi || def.nama_instansi, ESURAT_FIELD_LIMITS.TITLE_MAX),
    kode_wilayah: sanitizeText(r.kode_wilayah || def.kode_wilayah, 40) || def.kode_wilayah,
    format_nomor: sanitizeText(r.format_nomor || def.format_nomor, 200) || def.format_nomor,
    tahun_aktif: Number(r.tahun_aktif) || def.tahun_aktif,
    nomor_urut_terakhir: Math.max(0, Math.floor(Number(r.nomor_urut_terakhir) || 0)),
    nomor_urut_per_tahun: perTahun,
    nomor_urut_pengajuan_terakhir: Math.max(0, Math.floor(Number(r.nomor_urut_pengajuan_terakhir) || 0)),
    folder_drive_utama_url: sanitizeUrl(r.folder_drive_utama_url),
    folder_drive_masuk_url: sanitizeUrl(r.folder_drive_masuk_url),
    folder_drive_keluar_url: sanitizeUrl(r.folder_drive_keluar_url),
    folder_drive_pengajuan_url: sanitizeUrl(r.folder_drive_pengajuan_url),
    catatan_konfigurasi: sanitizeText(r.catatan_konfigurasi ?? def.catatan_konfigurasi, ESURAT_FIELD_LIMITS.NOTE_MAX),
    updated_at: sanitizeText(r.updated_at || def.updated_at, ESURAT_FIELD_LIMITS.DATE_MAX),
    updated_by: sanitizeText(r.updated_by || def.updated_by, ESURAT_FIELD_LIMITS.NAME_MAX),
  };
}

function normalizeLog(r: Record<string, any>): EsuratLog {
  return {
    id: sanitizeText(r.id, ESURAT_FIELD_LIMITS.ID_MAX),
    entity_type: (sanitizeText(r.entity_type || 'keluar', 40) || 'keluar') as EsuratLog['entity_type'],
    entity_id: sanitizeText(r.entity_id, ESURAT_FIELD_LIMITS.ID_MAX),
    nomor_referensi: sanitizeText(r.nomor_referensi, ESURAT_FIELD_LIMITS.NOMOR_MAX),
    org_code: sanitizeText(r.org_code, 40),
    action: (sanitizeText(r.action || 'UPDATE', 40) || 'UPDATE') as EsuratLogAction,
    summary: sanitizeText(r.summary, 300),
    detail: sanitizeText(r.detail, ESURAT_FIELD_LIMITS.NOTE_MAX),
    actor_id: sanitizeText(r.actor_id, 128),
    actor_name: sanitizeText(r.actor_name || 'Sistem', ESURAT_FIELD_LIMITS.NAME_MAX),
    actor_role: sanitizeText(r.actor_role || 'system', 60),
    created_at: sanitizeText(r.created_at || nowIso(), ESURAT_FIELD_LIMITS.DATE_MAX),
  };
}

export function matchesOrgTarget(dist: EsuratDistribusi, orgCode: string, orgType?: string): boolean {
  const cleanCode = normalizeEsuratOrgCode(orgCode);
  if (!cleanCode) return false;
  const scope = String(dist.target_scope || 'all').toLowerCase().trim();
  if (scope === 'all' || scope === 'semua' || scope === 'seluruh') return true;
  const normType = String(orgType || '').toLowerCase();
  if (scope === 'kwarda' && normType.includes('kwarda')) return true;
  if (scope === 'ptma' && normType.includes('ptma')) return true;
  const normalizedTargets = Array.isArray(dist.target_org_codes)
    ? dist.target_org_codes.map((c) => normalizeEsuratOrgCode(c))
    : [];
  return normalizedTargets.includes(cleanCode);
}

export function inferKeluarTargetScope(
  k: EsuratKeluar,
): { scope: EsuratTargetScope; orgCodes: string[]; orgNames: string[] } | null {
  if (!k || k.status !== 'terbit') return null;
  const linkedCodes = parseEsuratOrgCodes(k.org_code_terkait);
  if (linkedCodes.length > 0) {
    const masterOrgs = getKwardaPtmaMasterList();
    const linkedNames = linkedCodes.map((code) => {
      const matched = masterOrgs.find((o) => normalizeEsuratOrgCode(o.code) === code);
      if (matched) return matched.name;
      if (linkedCodes.length === 1 && k.org_name_terkait) return k.org_name_terkait;
      return `Organisasi [${code}]`;
    });
    return {
      scope: 'selected',
      orgCodes: linkedCodes,
      orgNames: linkedNames,
    };
  }
  const t = String(k.tujuan || '').toLowerCase().replace(/[–—]/g, '-');
  const hasKwarda = t.includes('kwarda') || t.includes('kwartir daerah');
  const hasPtma = t.includes('ptma') || t.includes('perguruan tinggi');
  if (hasKwarda && hasPtma) {
    return { scope: 'all', orgCodes: [], orgNames: [] };
  }
  if (hasPtma) {
    return { scope: 'ptma', orgCodes: [], orgNames: [] };
  }
  if (hasKwarda) {
    return { scope: 'kwarda', orgCodes: [], orgNames: [] };
  }
  if (/(se\s*-?\s*(jawa tengah|jateng)|seluruh|semua)/.test(t) && /(hw|hizbul wathan|qabilah)/.test(t)) {
    return { scope: 'all', orgCodes: [], orgNames: [] };
  }
  return null;
}

function dedupeDistribusiList(list: EsuratDistribusi[]): EsuratDistribusi[] {
  const clean = list.filter((d) => !isMalformedNormalizedDistribusi(d));
  const realKeluarIds = new Set(
    clean
      .filter((d) => !isAutoDistribusiId(d.id) && d.surat_keluar_id)
      .map((d) => d.surat_keluar_id),
  );
  const realNomorSet = new Set(
    clean
      .filter((d) => !isAutoDistribusiId(d.id) && d.nomor_surat && d.nomor_surat !== '(Tanpa Nomor)')
      .map((d) => d.nomor_surat.trim().toLowerCase()),
  );
  return clean.filter((d) => {
    if (!isAutoDistribusiId(d.id)) return true;
    if (d.surat_keluar_id && realKeluarIds.has(d.surat_keluar_id)) return false;
    const normNomor = String(d.nomor_surat || '').trim().toLowerCase();
    if (normNomor && normNomor !== '(tanpa nomor)' && realNomorSet.has(normNomor)) return false;
    return true;
  });
}

function buildAutoDistribusiFromKeluar(
  keluarList: EsuratKeluar[],
  existingDist: EsuratDistribusi[],
): EsuratDistribusi[] {
  const realKeluarIds = new Set(
    existingDist
      .filter((d) => !isAutoDistribusiId(d.id) && d.surat_keluar_id)
      .map((d) => d.surat_keluar_id),
  );
  const masterOrgs = getKwardaPtmaMasterList();
  const autoItems: EsuratDistribusi[] = [];
  for (const k of keluarList) {
    if (!k || !k.id || k.status !== 'terbit') continue;
    if (realKeluarIds.has(k.id)) continue;
    const inferred = inferKeluarTargetScope(k);
    if (!inferred) continue;
    let total = inferred.orgCodes.length;
    if (inferred.scope === 'all') total = masterOrgs.length;
    else if (inferred.scope === 'kwarda') total = masterOrgs.filter((o) => o.type === 'Kwarda').length;
    else if (inferred.scope === 'ptma') total = masterOrgs.filter((o) => o.type === 'Qabilah PTMA').length;
    const ts = k.published_at || k.updated_at || k.created_at || nowIso();
    autoItems.push(
      normalizeDistribusi({
        id: `${AUTO_DIST_PREFIX}${k.id}`,
        surat_keluar_id: k.id,
        nomor_surat: k.nomor_surat || '(Tanpa Nomor)',
        judul_surat: k.perihal,
        perihal: k.perihal,
        kategori: k.jenis_surat || k.kode_surat,
        klasifikasi: k.klasifikasi,
        tanggal_surat: k.tanggal_surat,
        tahun: k.tahun,
        catatan: k.ringkasan || k.catatan || '',
        drive_url: k.drive_url || '',
        drive_file_name: k.drive_file_name || '',
        target_scope: inferred.scope,
        target_org_codes: inferred.orgCodes,
        target_org_names: inferred.orgNames,
        total_penerima: total,
        distributed_by_id: k.created_by_id || '',
        distributed_by_name: k.published_by || k.created_by_name || 'Kwarwil HW Jateng',
        distributed_at: ts,
        created_at: ts,
        updated_at: ts,
      }),
    );
  }
  return autoItems;
}

export function filterDistribusiForOrg(distribusi: EsuratDistribusi[], orgCode: string, orgType?: string): EsuratDistribusi[] {
  return dedupeDistribusiList(distribusi).filter((d) => matchesOrgTarget(d, orgCode, orgType));
}

function buildLinkedOrgLookup(keluarList: EsuratKeluar[]): {
  byId: Map<string, { codes: string[]; names: string[] }>;
  byNomor: Map<string, { codes: string[]; names: string[] }>;
} {
  const byId = new Map<string, { codes: string[]; names: string[] }>();
  const byNomor = new Map<string, { codes: string[]; names: string[] }>();
  const masterOrgs = getKwardaPtmaMasterList();
  for (const k of keluarList) {
    if (!k) continue;
    const codes = parseEsuratOrgCodes(k.org_code_terkait);
    if (codes.length === 0) continue;
    const names = codes.map((code) => {
      const matchedOrg = masterOrgs.find((o) => normalizeEsuratOrgCode(o.code) === code);
      if (matchedOrg) return matchedOrg.name;
      if (codes.length === 1 && k.org_name_terkait) return String(k.org_name_terkait).trim();
      return `Organisasi [${code}]`;
    });
    const entry = { codes, names };
    if (k.id) byId.set(String(k.id).trim(), entry);
    const normNomor = String(k.nomor_surat || '').trim().toLowerCase();
    if (normNomor && normNomor !== '(tanpa nomor)') {
      byNomor.set(normNomor, entry);
    }
  }
  return { byId, byNomor };
}

export function applyLinkedOrgRestrictions(
  distribusi: EsuratDistribusi[],
  keluarList: EsuratKeluar[],
): EsuratDistribusi[] {
  if (!Array.isArray(distribusi) || distribusi.length === 0) return [];
  if (!Array.isArray(keluarList) || keluarList.length === 0) return distribusi;
  const { byId, byNomor } = buildLinkedOrgLookup(keluarList);
  if (byId.size === 0 && byNomor.size === 0) return distribusi;
  return distribusi.map((d) => {
    const linked =
      (d.surat_keluar_id ? byId.get(String(d.surat_keluar_id).trim()) : undefined) ||
      (d.nomor_surat ? byNomor.get(String(d.nomor_surat).trim().toLowerCase()) : undefined);
    if (!linked || linked.codes.length === 0) return d;
    const currentCodes = Array.isArray(d.target_org_codes)
      ? d.target_org_codes.map((c) => normalizeEsuratOrgCode(c)).filter(Boolean)
      : [];
    const linkedSet = new Set(linked.codes);
    const alreadyStrict =
      d.target_scope === 'selected' &&
      currentCodes.length === linked.codes.length &&
      currentCodes.every((c) => linkedSet.has(c));
    if (alreadyStrict) return d;
    return {
      ...d,
      target_scope: 'selected',
      target_org_codes: linked.codes,
      target_org_names: linked.names,
      total_penerima: linked.codes.length,
    };
  });
}

export function filterPengajuanForOrg(pengajuan: EsuratPengajuan[], orgCode: string): EsuratPengajuan[] {
  const cleanCode = normalizeEsuratOrgCode(orgCode);
  if (!cleanCode) return [];
  return pengajuan.filter((p) => normalizeEsuratOrgCode(p.org_code) === cleanCode);
}

export function countUnreadDistribusiForOrg(
  distribusi: EsuratDistribusi[],
  penerima: EsuratPenerima[],
  orgCode: string,
  orgType?: string,
): number {
  const cleanCode = normalizeEsuratOrgCode(orgCode);
  const targeted = filterDistribusiForOrg(distribusi, cleanCode, orgType);
  const readSet = new Set(
    penerima.filter((p) => normalizeEsuratOrgCode(p.org_code) === cleanCode && p.is_read).map((p) => p.distribusi_id),
  );
  return targeted.filter((d) => !readSet.has(d.id)).length;
}

export function countAdminPendingPengajuan(pengajuan: EsuratPengajuan[]): number {
  return pengajuan.filter((p) => p.status === 'Menunggu Verifikasi').length;
}

export function getOrgUnreadEsuratBadge(orgCode: string, orgType?: string): number {
  const cache = getCachedEsuratBundle();
  const restrictedDist = applyLinkedOrgRestrictions(cache.distribusi, cache.keluar);
  const unreadDist = countUnreadDistribusiForOrg(restrictedDist, cache.penerima, orgCode, orgType);
  const needsRev = filterPengajuanForOrg(cache.pengajuan, orgCode).filter((p) => p.status === 'Perlu Perbaikan').length;
  return unreadDist + needsRev;
}

export function getAdminPendingEsuratBadge(): number {
  const cache = getCachedEsuratBundle();
  return countAdminPendingPengajuan(cache.pengajuan);
}

export async function appendEsuratLog(entry: {
  entity_type: EsuratLog['entity_type'];
  entity_id: string;
  nomor_referensi?: string;
  org_code?: string;
  action: EsuratLogAction;
  summary: string;
  detail?: string;
  user?: User | null;
}): Promise<void> {
  const actor = getActorInfo(entry.user);
  const logRec: EsuratLog = {
    id: generateId('eslog'),
    entity_type: entry.entity_type,
    entity_id: sanitizeText(entry.entity_id, ESURAT_FIELD_LIMITS.ID_MAX),
    nomor_referensi: sanitizeText(entry.nomor_referensi || '', ESURAT_FIELD_LIMITS.NOMOR_MAX),
    org_code: sanitizeText(entry.org_code || '', 40),
    action: entry.action,
    summary: sanitizeText(entry.summary, 300),
    detail: sanitizeText(entry.detail || '', ESURAT_FIELD_LIMITS.NOTE_MAX),
    actor_id: actor.id,
    actor_name: actor.name,
    actor_role: actor.role,
    created_at: nowIso(),
  };

  if (!isFirestoreQuotaPaused()) {
    try {
      await setDoc(doc(db, COL_LOG, logRec.id), logRec);
    } catch (err) {
      if (isFirestoreQuotaError(err)) markFirestoreQuotaExceeded();
    }
  }
  postTrainingSheetMutationReliable(
    `esurat_log_${logRec.id}`,
    { action: 'appendEsuratLog', record: logRec },
    ESURAT_SYNC_CHANNEL,
  ).catch(() => {});
}

export async function fetchEsuratBundle(options?: {
  orgCode?: string;
  orgType?: string;
  skipCache?: boolean;
}): Promise<EsuratBundle> {
  updateApiUrlFromStorage();
  const orgCode = normalizeEsuratOrgCode(sanitizeText(options?.orgCode || '', 40));
  const orgCodeVariants = getEsuratOrgCodeVariants(options?.orgCode || '');
  const orgType = sanitizeText(options?.orgType || '', 40);
  const cached = getCachedEsuratBundle();

  let fsMasuk: EsuratMasuk[] = [];
  let fsKeluar: EsuratKeluar[] = [];
  let fsPengajuan: EsuratPengajuan[] = [];
  let fsDistribusi: EsuratDistribusi[] = [];
  let fsPenerima: EsuratPenerima[] = [];
  let fsKonfig: EsuratKonfigurasi | null = null;
  let fsLogs: EsuratLog[] = [];

  if (!isFirestoreQuotaPaused()) {
    try {
      if (orgCode) {
        const results = await Promise.allSettled([
          orgCodeVariants.length > 1
            ? getDocs(query(collection(db, COL_PENGAJUAN), where('org_code', 'in', orgCodeVariants)))
            : getDocs(query(collection(db, COL_PENGAJUAN), where('org_code', '==', orgCode))),
          getDocs(query(collection(db, COL_DISTRIBUSI), limit(200))),
          orgCodeVariants.length > 1
            ? getDocs(query(collection(db, COL_PENERIMA), where('org_code', 'in', orgCodeVariants)))
            : getDocs(query(collection(db, COL_PENERIMA), where('org_code', '==', orgCode))),
          getDoc(doc(db, COL_KONFIG, 'default')),
          getDocs(query(collection(db, COL_KELUAR), where('status', '==', 'terbit'), limit(100))),
        ]);
        const [pengRes, distRes, penRes, cfgRes, kelRes] = results;
        if (pengRes.status === 'fulfilled') {
          fsPengajuan = pengRes.value.docs
            .map((d) => ({ id: d.id, ...d.data() }))
            .filter((raw) => !isCorruptRawPengajuan(raw))
            .map((raw) => normalizePengajuan(raw));
        } else if (isFirestoreQuotaError(pengRes.reason)) {
          markFirestoreQuotaExceeded();
        }
        if (distRes.status === 'fulfilled') {
          fsDistribusi = distRes.value.docs
            .map((d) => ({ id: d.id, ...d.data() }))
            .filter((raw) => !isCorruptRawDistribusi(raw))
            .map((raw) => normalizeDistribusi(raw));
        } else if (isFirestoreQuotaError(distRes.reason)) {
          markFirestoreQuotaExceeded();
        }
        if (penRes.status === 'fulfilled') {
          fsPenerima = penRes.value.docs
            .map((d) => ({ id: d.id, ...d.data() }))
            .filter((raw) => !isCorruptRawPenerima(raw))
            .map((raw) => normalizePenerima(raw));
        } else if (isFirestoreQuotaError(penRes.reason)) {
          markFirestoreQuotaExceeded();
        }
        if (cfgRes.status === 'fulfilled' && cfgRes.value.exists()) {
          fsKonfig = normalizeKonfigurasi(cfgRes.value.data());
        } else if (cfgRes.status === 'rejected' && isFirestoreQuotaError(cfgRes.reason)) {
          markFirestoreQuotaExceeded();
        }
        if (kelRes.status === 'fulfilled') {
          fsKeluar = kelRes.value.docs
            .map((d) => ({ id: d.id, ...d.data() }))
            .filter((raw) => !isCorruptRawKeluar(raw))
            .map((raw) => normalizeKeluar(raw));
        } else if (isFirestoreQuotaError(kelRes.reason)) {
          markFirestoreQuotaExceeded();
        }
      } else {
        const results = await Promise.allSettled([
          getDocs(collection(db, COL_MASUK)),
          getDocs(collection(db, COL_KELUAR)),
          getDocs(collection(db, COL_PENGAJUAN)),
          getDocs(collection(db, COL_DISTRIBUSI)),
          getDocs(collection(db, COL_PENERIMA)),
          getDoc(doc(db, COL_KONFIG, 'default')),
          getDocs(collection(db, COL_LOG)),
        ]);
        const [mRes, kRes, pRes, dRes, rRes, cRes, lRes] = results;
        if (mRes.status === 'fulfilled') fsMasuk = mRes.value.docs.map((d) => normalizeMasuk({ id: d.id, ...d.data() }));
        if (kRes.status === 'fulfilled') fsKeluar = kRes.value.docs.map((d) => normalizeKeluar({ id: d.id, ...d.data() }));
        if (pRes.status === 'fulfilled') fsPengajuan = pRes.value.docs.map((d) => normalizePengajuan({ id: d.id, ...d.data() }));
        if (dRes.status === 'fulfilled') {
          fsDistribusi = dRes.value.docs
            .map((d) => ({ id: d.id, ...d.data() }))
            .filter((raw) => !isCorruptRawDistribusi(raw))
            .map((raw) => normalizeDistribusi(raw));
        }
        if (rRes.status === 'fulfilled') fsPenerima = rRes.value.docs.map((d) => normalizePenerima({ id: d.id, ...d.data() }));
        if (cRes.status === 'fulfilled' && cRes.value.exists()) fsKonfig = normalizeKonfigurasi(cRes.value.data());
        if (lRes.status === 'fulfilled') fsLogs = lRes.value.docs.map((d) => normalizeLog({ id: d.id, ...d.data() }));
        for (const res of results) {
          if (res.status === 'rejected' && isFirestoreQuotaError(res.reason)) {
            markFirestoreQuotaExceeded();
            break;
          }
        }
      }
    } catch (err) {
      if (isFirestoreQuotaError(err)) markFirestoreQuotaExceeded();
    }
  }

  let shMasuk: EsuratMasuk[] = [];
  let shKeluar: EsuratKeluar[] = [];
  let shPengajuan: EsuratPengajuan[] = [];
  let shDistribusi: EsuratDistribusi[] = [];
  let shPenerima: EsuratPenerima[] = [];
  let shKonfig: EsuratKonfigurasi | null = null;
  let shLogs: EsuratLog[] = [];

  if (IS_API_VALID) {
    try {
      const resp = await fetchSheetsApi('getEsuratBundle', {}, 15000);
      const data = resp?.data || resp;
      if (data && typeof data === 'object' && !resp?.error) {
        if (Array.isArray(data.masuk)) {
          shMasuk = data.masuk.filter((x: any) => !isCorruptRawMasuk(x)).map((x: any) => normalizeMasuk(x));
        }
        if (Array.isArray(data.keluar)) {
          shKeluar = data.keluar.filter((x: any) => !isCorruptRawKeluar(x)).map((x: any) => normalizeKeluar(x));
        }
        if (Array.isArray(data.pengajuan)) {
          shPengajuan = data.pengajuan.filter((x: any) => !isCorruptRawPengajuan(x)).map((x: any) => normalizePengajuan(x));
        }
        if (Array.isArray(data.distribusi)) {
          shDistribusi = data.distribusi
            .filter((x: any) => !isCorruptRawDistribusi(x))
            .map((x: any) => normalizeDistribusi(x));
        }
        if (Array.isArray(data.penerima)) {
          shPenerima = data.penerima.filter((x: any) => !isCorruptRawPenerima(x)).map((x: any) => normalizePenerima(x));
        }
        if (data.konfigurasi && typeof data.konfigurasi === 'object' && String(data.konfigurasi.kode_wilayah || '').trim()) {
          shKonfig = normalizeKonfigurasi(data.konfigurasi);
        }
        if (Array.isArray(data.logs)) {
          shLogs = data.logs.filter((x: any) => !isCorruptRawLog(x)).map((x: any) => normalizeLog(x));
        }
      }
    } catch {
      // fallback gracefully
    }
  }

  const pickKonfig = (): EsuratKonfigurasi => {
    if (fsKonfig && shKonfig) {
      const fTs = Date.parse(fsKonfig.updated_at || '') || 0;
      const sTs = Date.parse(shKonfig.updated_at || '') || 0;
      return fTs >= sTs ? fsKonfig : shKonfig;
    }
    return fsKonfig || shKonfig || cached.konfigurasi || createDefaultEsuratKonfigurasi();
  };

  if (orgCode) {
    const mergedPengajuan = filterOutDeleted(
      'pengajuan',
      filterPengajuanForOrg(
        mergeById(fsPengajuan, mergeById(shPengajuan, options?.skipCache ? [] : cached.pengajuan)),
        orgCode,
      ),
    );
    const mergedKeluarForAuto = filterOutDeleted(
      'keluar',
      mergeById(fsKeluar, mergeById(shKeluar, options?.skipCache ? [] : cached.keluar)),
    );
    const realDistAll = filterOutDeleted(
      'distribusi',
      mergeById(
        fsDistribusi,
        mergeById(
          shDistribusi,
          (options?.skipCache ? [] : cached.distribusi).filter((d) => !isAutoDistribusiId(d.id)),
        ),
      ),
    );
    const autoDist = filterOutDeleted(
      'distribusi',
      buildAutoDistribusiFromKeluar(mergedKeluarForAuto, realDistAll),
    );
    const combinedDistAll = applyLinkedOrgRestrictions(
      dedupeDistribusiList(mergeById(realDistAll, autoDist)),
      mergedKeluarForAuto,
    );
    const mergedDist = filterDistribusiForOrg(combinedDistAll, orgCode, orgType);
    const allowedDistIds = new Set(mergedDist.map((d) => d.id));
    const mergedPenerima = filterOutDeleted(
      'penerima',
      mergeById(
        fsPenerima,
        mergeById(
          shPenerima.filter((p) => normalizeEsuratOrgCode(p.org_code) === orgCode),
          options?.skipCache ? [] : cached.penerima.filter((p) => normalizeEsuratOrgCode(p.org_code) === orgCode),
        ),
      ),
    ).filter((p) => allowedDistIds.has(p.distribusi_id));
    const partialBundle: EsuratBundle = {
      masuk: [],
      keluar: [],
      pengajuan: mergedPengajuan,
      distribusi: mergedDist,
      penerima: mergedPenerima,
      konfigurasi: pickKonfig(),
      logs: [],
    };
    writeCachedEsuratBundle({
      ...cached,
      pengajuan: filterOutDeleted('pengajuan', mergeById(mergedPengajuan, cached.pengajuan)),
      distribusi: dedupeDistribusiList(
        filterOutDeleted('distribusi', mergeById(combinedDistAll, applyLinkedOrgRestrictions(cached.distribusi, mergedKeluarForAuto))),
      ),
      penerima: filterOutDeleted('penerima', mergeById(mergedPenerima, cached.penerima.filter((p) => normalizeEsuratOrgCode(p.org_code) !== orgCode || allowedDistIds.has(p.distribusi_id)))),
      konfigurasi: partialBundle.konfigurasi,
    });
    return partialBundle;
  }

  const adminKeluar = filterOutDeleted('keluar', mergeById(fsKeluar, mergeById(shKeluar, options?.skipCache ? [] : cached.keluar)));
  const adminDistribusi = applyLinkedOrgRestrictions(
    filterOutDeleted(
      'distribusi',
      mergeById(
        fsDistribusi,
        mergeById(shDistribusi, options?.skipCache ? [] : cached.distribusi),
      ).filter((d) => !isAutoDistribusiId(d.id)),
    ),
    adminKeluar,
  );
  const bundle: EsuratBundle = {
    masuk: filterOutDeleted('masuk', mergeById(fsMasuk, mergeById(shMasuk, options?.skipCache ? [] : cached.masuk))),
    keluar: adminKeluar,
    pengajuan: filterOutDeleted('pengajuan', mergeById(fsPengajuan, mergeById(shPengajuan, options?.skipCache ? [] : cached.pengajuan))),
    distribusi: adminDistribusi,
    penerima: filterOutDeleted('penerima', mergeById(fsPenerima, mergeById(shPenerima, options?.skipCache ? [] : cached.penerima))),
    konfigurasi: pickKonfig(),
    logs: mergeById(fsLogs, mergeById(shLogs, options?.skipCache ? [] : cached.logs)).slice(0, 400),
  };

  writeCachedEsuratBundle(bundle);
  return bundle;
}

export function subscribeToOrgEsuratRealtime(
  orgCodeRaw: string,
  orgType: string,
  onUpdate: (bundle: EsuratBundle) => void,
): () => void {
  const orgCode = normalizeEsuratOrgCode(orgCodeRaw);
  const variants = getEsuratOrgCodeVariants(orgCodeRaw);
  if (!orgCode || isFirestoreQuotaPaused()) return () => {};

  let liveKeluarSnapshot: EsuratKeluar[] = getCachedEsuratBundle().keluar;

  const emitFromCache = () => {
    const cached = getCachedEsuratBundle();
    const effectiveKeluar = liveKeluarSnapshot.length > 0 ? liveKeluarSnapshot : cached.keluar;
    const restrictedDist = applyLinkedOrgRestrictions(cached.distribusi, effectiveKeluar);
    const orgDist = filterDistribusiForOrg(restrictedDist, orgCode, orgType);
    const allowedDistIds = new Set(orgDist.map((d) => d.id));
    onUpdate({
      masuk: [],
      keluar: [],
      pengajuan: filterPengajuanForOrg(cached.pengajuan, orgCode),
      distribusi: orgDist,
      penerima: cached.penerima.filter(
        (p) => normalizeEsuratOrgCode(p.org_code) === orgCode && allowedDistIds.has(p.distribusi_id),
      ),
      konfigurasi: cached.konfigurasi,
      logs: [],
    });
  };

  const unsubs: Array<() => void> = [];

  try {
    const distUnsub = onSnapshot(
      query(collection(db, COL_DISTRIBUSI), limit(200)),
      (snap) => {
        const upserts: EsuratDistribusi[] = [];
        const removedIds = new Set<string>();
        snap.docChanges().forEach((change) => {
          if (change.type === 'removed') {
            removedIds.add(change.doc.id);
          } else {
            const rawDist = { id: change.doc.id, ...change.doc.data() };
            if (!isCorruptRawDistribusi(rawDist)) {
              upserts.push(normalizeDistribusi(rawDist));
            }
          }
        });
        if (upserts.length === 0 && removedIds.size === 0) return;
        const filteredUpserts = filterOutDeleted('distribusi', upserts);
        const cached = getCachedEsuratBundle();
        const remaining = cached.distribusi.filter((d) => !removedIds.has(d.id));
        const effectiveKeluar = liveKeluarSnapshot.length > 0 ? liveKeluarSnapshot : cached.keluar;
        writeCachedEsuratBundle({
          ...cached,
          distribusi: applyLinkedOrgRestrictions(
            dedupeDistribusiList(filterOutDeleted('distribusi', mergeById(filteredUpserts, remaining))),
            effectiveKeluar,
          ),
        });
        emitFromCache();
      },
      (err) => {
        if (isFirestoreQuotaError(err)) markFirestoreQuotaExceeded();
      },
    );
    unsubs.push(distUnsub);

    const penQuery = variants.length > 1
      ? query(collection(db, COL_PENERIMA), where('org_code', 'in', variants), limit(200))
      : query(collection(db, COL_PENERIMA), where('org_code', '==', orgCode), limit(200));
    const penUnsub = onSnapshot(
      penQuery,
      (snap) => {
        const upserts: EsuratPenerima[] = [];
        const removedIds = new Set<string>();
        snap.docChanges().forEach((change) => {
          if (change.type === 'removed') {
            removedIds.add(change.doc.id);
          } else {
            upserts.push(normalizePenerima({ id: change.doc.id, ...change.doc.data() }));
          }
        });
        if (upserts.length === 0 && removedIds.size === 0) return;
        const filteredUpserts = filterOutDeleted('penerima', upserts);
        const cached = getCachedEsuratBundle();
        const remaining = cached.penerima.filter((p) => !removedIds.has(p.id));
        writeCachedEsuratBundle({
          ...cached,
          penerima: filterOutDeleted('penerima', mergeById(filteredUpserts, remaining)),
        });
        emitFromCache();
      },
      (err) => {
        if (isFirestoreQuotaError(err)) markFirestoreQuotaExceeded();
      },
    );
    unsubs.push(penUnsub);

    const pengQuery = variants.length > 1
      ? query(collection(db, COL_PENGAJUAN), where('org_code', 'in', variants), limit(150))
      : query(collection(db, COL_PENGAJUAN), where('org_code', '==', orgCode), limit(150));
    const pengUnsub = onSnapshot(
      pengQuery,
      (snap) => {
        const upserts: EsuratPengajuan[] = [];
        const removedIds = new Set<string>();
        snap.docChanges().forEach((change) => {
          if (change.type === 'removed') {
            removedIds.add(change.doc.id);
          } else {
            upserts.push(normalizePengajuan({ id: change.doc.id, ...change.doc.data() }));
          }
        });
        if (upserts.length === 0 && removedIds.size === 0) return;
        const filteredUpserts = filterOutDeleted('pengajuan', upserts);
        const cached = getCachedEsuratBundle();
        const remaining = cached.pengajuan.filter((p) => !removedIds.has(p.id));
        writeCachedEsuratBundle({
          ...cached,
          pengajuan: filterOutDeleted('pengajuan', mergeById(filteredUpserts, remaining)),
        });
        emitFromCache();
      },
      (err) => {
        if (isFirestoreQuotaError(err)) markFirestoreQuotaExceeded();
      },
    );
    unsubs.push(pengUnsub);

    const kelUnsub = onSnapshot(
      query(collection(db, COL_KELUAR), where('status', '==', 'terbit'), limit(100)),
      (snap) => {
        const upserts: EsuratKeluar[] = [];
        const removedAutoIds = new Set<string>();
        snap.docChanges().forEach((change) => {
          if (change.type === 'removed') {
            removedAutoIds.add(`${AUTO_DIST_PREFIX}${change.doc.id}`);
          } else {
            upserts.push(normalizeKeluar({ id: change.doc.id, ...change.doc.data() }));
          }
        });
        if (upserts.length === 0 && removedAutoIds.size === 0) return;
        const cached = getCachedEsuratBundle();
        const remaining = cached.distribusi.filter((d) => !removedAutoIds.has(d.id));
        const activeKeluar = filterOutDeleted('keluar', upserts);
        liveKeluarSnapshot = mergeById(
          activeKeluar,
          liveKeluarSnapshot.filter((k) => !removedAutoIds.has(`${AUTO_DIST_PREFIX}${k.id}`)),
        );
        const autoDist = filterOutDeleted(
          'distribusi',
          buildAutoDistribusiFromKeluar(activeKeluar, remaining),
        );
        writeCachedEsuratBundle({
          ...cached,
          distribusi: applyLinkedOrgRestrictions(
            dedupeDistribusiList(filterOutDeleted('distribusi', mergeById(autoDist, remaining))),
            liveKeluarSnapshot,
          ),
        });
        emitFromCache();
      },
      (err) => {
        if (isFirestoreQuotaError(err)) markFirestoreQuotaExceeded();
      },
    );
    unsubs.push(kelUnsub);
  } catch (err) {
    if (isFirestoreQuotaError(err)) markFirestoreQuotaExceeded();
  }

  return () => {
    unsubs.forEach((u) => {
      try { u(); } catch { /* ignore */ }
    });
  };
}

export async function saveEsuratKonfigurasi(
  input: Partial<EsuratKonfigurasi>,
  user?: User | null,
): Promise<EsuratKonfigurasi> {
  const actor = getActorInfo(user);
  const current = getCachedEsuratBundle().konfigurasi;
  const next: EsuratKonfigurasi = normalizeKonfigurasi({
    ...current,
    ...input,
    id: 'default',
    updated_at: nowIso(),
    updated_by: actor.name,
  });

  if (!isFirestoreQuotaPaused()) {
    try {
      await setDoc(doc(db, COL_KONFIG, 'default'), next);
    } catch (err) {
      if (isFirestoreQuotaError(err)) markFirestoreQuotaExceeded();
      else throw err;
    }
  }

  const cache = getCachedEsuratBundle();
  writeCachedEsuratBundle({ ...cache, konfigurasi: next });
  await postTrainingSheetMutationReliable(
    `esurat_konfig_${next.id}`,
    { action: 'saveEsuratKonfigurasi', record: next },
    ESURAT_SYNC_CHANNEL,
  );
  await appendEsuratLog({
    entity_type: 'konfigurasi',
    entity_id: 'default',
    action: 'CONFIG_UPDATE',
    summary: `Memperbarui konfigurasi E-Surat (Kode Wilayah: ${next.kode_wilayah}, Tahun: ${next.tahun_aktif})`,
    detail: `Format: ${next.format_nomor}, Nomor terakhir: ${next.nomor_urut_terakhir}`,
    user,
  });
  broadcastEsuratSync({ entity: 'konfigurasi' });
  return next;
}

export interface SaveEsuratMasukInput {
  id?: string;
  nomor_surat: string;
  tanggal_surat: string;
  tanggal_diterima: string;
  pengirim: string;
  perihal: string;
  jenis_surat: string;
  klasifikasi: EsuratKlasifikasiCode;
  org_code_terkait?: string;
  org_name_terkait?: string;
  ringkasan?: string;
  catatan?: string;
  drive_url?: string;
  drive_file_name?: string;
  status_arsip?: 'aktif' | 'arsip';
}

export async function saveEsuratMasuk(
  input: SaveEsuratMasukInput,
  user?: User | null,
): Promise<EsuratMasuk> {
  const actor = getActorInfo(user);
  const ts = nowIso();
  const cache = getCachedEsuratBundle();
  const existing = input.id ? cache.masuk.find((m) => m.id === input.id) : undefined;
  const parts = parseDateParts(input.tanggal_surat);

  const rec: EsuratMasuk = normalizeMasuk({
    id: existing?.id || input.id || generateId('esm'),
    nomor_surat: input.nomor_surat,
    tanggal_surat: input.tanggal_surat || getTodayIsoDate(),
    tanggal_diterima: input.tanggal_diterima || input.tanggal_surat || getTodayIsoDate(),
    pengirim: input.pengirim,
    perihal: input.perihal,
    jenis_surat: input.jenis_surat || 'Surat Umum',
    klasifikasi: input.klasifikasi,
    tahun: parts.year,
    org_code_terkait: input.org_code_terkait || '',
    org_name_terkait: input.org_name_terkait || '',
    ringkasan: input.ringkasan || '',
    catatan: input.catatan || '',
    drive_url: input.drive_url || '',
    drive_file_name: input.drive_file_name || '',
    status_arsip: input.status_arsip || existing?.status_arsip || 'aktif',
    created_by_id: existing?.created_by_id || actor.id,
    created_by_name: existing?.created_by_name || actor.name,
    created_at: existing?.created_at || ts,
    updated_at: ts,
    updated_by: actor.name,
  });

  if (!isFirestoreQuotaPaused()) {
    try {
      await setDoc(doc(db, COL_MASUK, rec.id), rec);
    } catch (err) {
      if (isFirestoreQuotaError(err)) markFirestoreQuotaExceeded();
      else throw err;
    }
  }

  writeCachedEsuratBundle({ ...cache, masuk: mergeById([rec], cache.masuk) });
  await postTrainingSheetMutationReliable(
    `esurat_masuk_${rec.id}`,
    { action: 'saveEsuratMasuk', record: rec },
    ESURAT_SYNC_CHANNEL,
  );
  await appendEsuratLog({
    entity_type: 'masuk',
    entity_id: rec.id,
    nomor_referensi: rec.nomor_surat,
    org_code: rec.org_code_terkait,
    action: existing ? 'UPDATE' : 'CREATE',
    summary: `${existing ? 'Memperbarui' : 'Mencatat'} surat masuk: ${rec.perihal}`,
    detail: `Pengirim: ${rec.pengirim}`,
    user,
  });
  broadcastEsuratSync({ entity: 'masuk', id: rec.id });
  return rec;
}

export async function deleteEsuratMasuk(id: string, user?: User | null): Promise<void> {
  const actor = getActorInfo(user);
  const cacheBefore = getCachedEsuratBundle();
  const target = cacheBefore.masuk.find((m) => m.id === id);
  if (!isFirestoreQuotaPaused()) {
    try {
      await deleteDoc(doc(db, COL_MASUK, id));
    } catch (err) {
      if (isFirestoreQuotaError(err)) markFirestoreQuotaExceeded();
      else throw err;
    }
  }
  addDeletedIds('masuk', [id]);
  const cache = getCachedEsuratBundle();
  writeCachedEsuratBundle({ ...cache, masuk: cache.masuk.filter((m) => m.id !== id) });
  if (IS_API_VALID) {
    try {
      await postSheetsApi({ action: 'deleteEsuratMasuk', id, actor_name: actor.name }, 18000);
    } catch {
      // ignore if offline
    }
  }
  await appendEsuratLog({
    entity_type: 'masuk',
    entity_id: id,
    nomor_referensi: target?.nomor_surat || '',
    action: 'DELETE',
    summary: `Menghapus surat masuk${target ? `: ${target.perihal}` : ` (${id})`}`,
    user,
  });
  broadcastEsuratSync({ entity: 'masuk', id });
}

export interface SaveEsuratKeluarInput {
  id?: string;
  nomor_surat?: string;
  kode_surat: EsuratKodeKhusus;
  klasifikasi: EsuratKlasifikasiCode;
  tanggal_surat: string;
  tujuan: string;
  org_code_terkait?: string;
  org_name_terkait?: string;
  perihal: string;
  jenis_surat?: string;
  ringkasan?: string;
  catatan?: string;
  drive_url?: string;
  drive_file_name?: string;
  pengajuan_id?: string;
  status?: EsuratKeluarStatus;
  publish?: boolean;
  manual_nomor?: boolean;
}

export async function saveEsuratKeluar(
  input: SaveEsuratKeluarInput,
  user?: User | null,
): Promise<EsuratKeluar> {
  const actor = getActorInfo(user);
  const ts = nowIso();
  const cache = getCachedEsuratBundle();
  const existing = input.id ? cache.keluar.find((k) => k.id === input.id) : undefined;
  const tgl = input.tanggal_surat || getTodayIsoDate();
  const parts = parseDateParts(tgl);
  const bulan_romawi = monthToRoman(parts.month);

  const alreadyLocked = Boolean(existing && (existing.nomor_terkunci || existing.status === 'terbit' || existing.status === 'arsip'));
  const wantsPublish = Boolean(input.publish || input.status === 'terbit');
  const manualNomor = sanitizeText(input.nomor_surat ?? existing?.nomor_surat ?? '', ESURAT_FIELD_LIMITS.NOMOR_MAX);

  let nomor_urut = existing?.nomor_urut || 0;
  let nomor_surat = existing?.nomor_surat || '';
  let kode_wilayah = existing?.kode_wilayah || cache.konfigurasi.kode_wilayah;
  let nomor_terkunci = alreadyLocked;
  let tahun = parts.year;
  let bulan = bulan_romawi;
  let status: EsuratKeluarStatus = input.status || existing?.status || 'draft';
  let published_at = existing?.published_at || '';
  let published_by = existing?.published_by || '';
  let actionLabel: EsuratLogAction = existing ? 'UPDATE' : 'CREATE';
  let historyNote = existing ? 'Data surat keluar diperbarui.' : 'Draft surat keluar dibuat.';

  if (alreadyLocked && existing) {
    nomor_urut = existing.nomor_urut;
    nomor_surat = existing.nomor_surat;
    kode_wilayah = existing.kode_wilayah;
    tahun = existing.tahun;
    bulan = existing.bulan_romawi;
    nomor_terkunci = true;
    if (status === 'draft') status = existing.status;
    if (input.status === 'arsip') {
      actionLabel = 'ARCHIVE';
      historyNote = 'Surat keluar diarsipkan.';
    }
  } else if (wantsPublish) {
    if (!manualNomor) {
      throw new Error('Nomor surat resmi wajib diisi secara manual sebelum menerbitkan surat.');
    }
    const lowerManual = manualNomor.toLowerCase();
    const duplicate = cache.keluar.find(
      (k) =>
        k.id !== existing?.id &&
        (k.status === 'terbit' || k.status === 'arsip') &&
        k.nomor_surat.trim().toLowerCase() === lowerManual,
    );
    if (duplicate) {
      throw new Error(`Nomor surat "${manualNomor}" sudah digunakan oleh surat "${duplicate.perihal}". Gunakan nomor lain.`);
    }
    nomor_urut = 0;
    nomor_surat = manualNomor;
    kode_wilayah = cache.konfigurasi.kode_wilayah;
    bulan = bulan_romawi;
    tahun = parts.year;
    nomor_terkunci = true;
    status = input.status === 'arsip' ? 'arsip' : 'terbit';
    published_at = ts;
    published_by = actor.name;
    actionLabel = 'PUBLISH';
    historyNote = `Surat diterbitkan dengan nomor manual resmi: ${nomor_surat}`;
  } else {
    nomor_urut = 0;
    nomor_surat = manualNomor;
    nomor_terkunci = false;
    status = 'draft';
  }

  const nextHistory: EsuratHistoryEntry[] = [
    ...(existing?.history || []),
    { timestamp: ts, actor_id: actor.id, actor_name: actor.name, actor_role: actor.role, action: actionLabel, status, note: historyNote },
  ].slice(-ESURAT_FIELD_LIMITS.HISTORY_MAX);

  const rec: EsuratKeluar = normalizeKeluar({
    id: existing?.id || input.id || generateId('esk'),
    nomor_surat,
    nomor_urut,
    kode_surat: input.kode_surat,
    kode_wilayah,
    klasifikasi: input.klasifikasi,
    bulan_romawi: bulan,
    tahun,
    tanggal_surat: tgl,
    tujuan: input.tujuan,
    org_code_terkait: formatEsuratOrgCodes(input.org_code_terkait || ''),
    org_name_terkait: input.org_name_terkait || '',
    perihal: input.perihal,
    jenis_surat: input.jenis_surat || '',
    ringkasan: input.ringkasan || '',
    catatan: input.catatan || '',
    drive_url: input.drive_url || '',
    drive_file_name: input.drive_file_name || '',
    status,
    pengajuan_id: input.pengajuan_id || existing?.pengajuan_id || '',
    nomor_terkunci,
    history: nextHistory,
    created_by_id: existing?.created_by_id || actor.id,
    created_by_name: existing?.created_by_name || actor.name,
    published_at,
    published_by,
    created_at: existing?.created_at || ts,
    updated_at: ts,
    updated_by: actor.name,
  });

  if (!isFirestoreQuotaPaused()) {
    try {
      await setDoc(doc(db, COL_KELUAR, rec.id), rec);
    } catch (err) {
      if (isFirestoreQuotaError(err)) markFirestoreQuotaExceeded();
      else throw err;
    }
  }

  const nextCache = getCachedEsuratBundle();
  writeCachedEsuratBundle({
    ...nextCache,
    keluar: mergeById([rec], nextCache.keluar),
  });

  try {
    await postTrainingSheetMutationReliable(
      `esurat_keluar_${rec.id}`,
      { action: 'saveEsuratKeluar', record: { ...rec, manual_nomor: true }, publish: false, manual_nomor: true },
      ESURAT_SYNC_CHANNEL,
    );
  } catch {
    // queued for retry
  }

  // Whenever Organisasi Terkait (single or multi-checklist) is selected on a letter,
  // strictly scope any existing distribution rows to those exact organizations
  // and remove stale recipients belonging to any non-selected organization.
  const linkedCodes = parseEsuratOrgCodes(rec.org_code_terkait);
  if (linkedCodes.length > 0) {
    const linkedCodeSet = new Set(linkedCodes);
    const masterOrgs = getKwardaPtmaMasterList();
    const linkedOrgs = linkedCodes.map((code) => {
      const matchedOrg = masterOrgs.find((o) => normalizeEsuratOrgCode(o.code) === code);
      return {
        code,
        name:
          matchedOrg?.name ||
          (linkedCodes.length === 1 && rec.org_name_terkait ? rec.org_name_terkait : `Organisasi [${code}]`),
        type: (matchedOrg?.type || 'Kwarda') as 'Kwarda' | 'Qabilah PTMA',
      };
    });
    const currentCache = getCachedEsuratBundle();
    const normNomor = String(rec.nomor_surat || '').trim().toLowerCase();

    let matchingDist = currentCache.distribusi.filter(
      (d) =>
        !isAutoDistribusiId(d.id) &&
        (d.surat_keluar_id === rec.id ||
          (normNomor && normNomor !== '(tanpa nomor)' && String(d.nomor_surat || '').trim().toLowerCase() === normNomor)),
    );

    if (!isFirestoreQuotaPaused()) {
      try {
        const distSnap = await getDocs(query(collection(db, COL_DISTRIBUSI), where('surat_keluar_id', '==', rec.id)));
        const fsMatchingDist = distSnap.docs.map((d) => normalizeDistribusi({ id: d.id, ...d.data() }));
        matchingDist = mergeById(fsMatchingDist, matchingDist).filter((d) => !isAutoDistribusiId(d.id));
      } catch (err) {
        if (isFirestoreQuotaError(err)) markFirestoreQuotaExceeded();
      }
    }

    if (matchingDist.length > 0) {
      const updatedDists: EsuratDistribusi[] = matchingDist.map((d) =>
        normalizeDistribusi({
          ...d,
          judul_surat: rec.perihal || d.judul_surat,
          perihal: rec.perihal || d.perihal,
          drive_url: rec.drive_url || d.drive_url,
          drive_file_name: rec.drive_file_name || d.drive_file_name,
          target_scope: 'selected',
          target_org_codes: linkedOrgs.map((o) => o.code).slice(0, ESURAT_FIELD_LIMITS.RECIPIENTS_MAX),
          target_org_names: linkedOrgs.map((o) => o.name).slice(0, ESURAT_FIELD_LIMITS.RECIPIENTS_MAX),
          total_penerima: linkedOrgs.length,
          updated_at: ts,
        }),
      );
      const distIdSet = new Set(updatedDists.map((d) => d.id));
      const existingPenById = new Map(currentCache.penerima.map((p) => [p.id, p]));
      const keptRecipients: EsuratPenerima[] = [];
      const stalePenIds = new Set<string>();
      const stalePenRefs: Array<ReturnType<typeof doc>> = [];

      currentCache.penerima.forEach((p) => {
        if (distIdSet.has(p.distribusi_id) || p.surat_keluar_id === rec.id) {
          if (!linkedCodeSet.has(normalizeEsuratOrgCode(p.org_code))) {
            stalePenIds.add(p.id);
          }
        }
      });

      updatedDists.forEach((d) => {
        linkedOrgs.forEach((linkedOrg) => {
          const penId = `${d.id}__${linkedOrg.code}`;
          const prev = existingPenById.get(penId);
          keptRecipients.push(
            normalizePenerima({
              ...(prev || {}),
              id: penId,
              distribusi_id: d.id,
              surat_keluar_id: rec.id,
              nomor_surat: d.nomor_surat || rec.nomor_surat || '(Tanpa Nomor)',
              org_code: linkedOrg.code,
              org_name: linkedOrg.name,
              org_type: linkedOrg.type,
              is_read: Boolean(prev?.is_read),
              read_at: prev?.read_at || '',
              read_by_id: prev?.read_by_id || '',
              read_by_name: prev?.read_by_name || '',
              created_at: prev?.created_at || ts,
              updated_at: ts,
            }),
          );
        });
      });

      if (!isFirestoreQuotaPaused()) {
        try {
          const penSnap = await getDocs(query(collection(db, COL_PENERIMA), where('surat_keluar_id', '==', rec.id)));
          penSnap.docs.forEach((pd) => {
            const pData = pd.data() as any;
            if (!linkedCodeSet.has(normalizeEsuratOrgCode(pData?.org_code || ''))) {
              stalePenIds.add(pd.id);
              stalePenRefs.push(pd.ref);
            }
          });
          const batch = writeBatch(db);
          updatedDists.forEach((d) => batch.set(doc(db, COL_DISTRIBUSI, d.id), d));
          keptRecipients.forEach((rp) => batch.set(doc(db, COL_PENERIMA, rp.id), rp));
          await batch.commit();
          if (stalePenRefs.length > 0) {
            await commitDeleteRefsInChunks(stalePenRefs);
          }
        } catch (err) {
          if (isFirestoreQuotaError(err)) markFirestoreQuotaExceeded();
        }
      }

      if (stalePenIds.size > 0) {
        addDeletedIds('penerima', Array.from(stalePenIds));
      }

      const refreshedCache = getCachedEsuratBundle();
      writeCachedEsuratBundle({
        ...refreshedCache,
        distribusi: mergeById(updatedDists, refreshedCache.distribusi),
        penerima: mergeById(
          keptRecipients,
          refreshedCache.penerima.filter((p) => !stalePenIds.has(p.id)),
        ),
      });

      for (const d of updatedDists) {
        const recipientsForDist = keptRecipients.filter((rp) => rp.distribusi_id === d.id);
        try {
          await postTrainingSheetMutationReliable(
            `esurat_distribusi_${d.id}`,
            { action: 'saveEsuratDistribusi', record: d, recipients: recipientsForDist },
            ESURAT_SYNC_CHANNEL,
          );
        } catch {
          // queued for retry
        }
      }
      broadcastEsuratSync({ entity: 'distribusi', id: updatedDists[0].id });
    }
  }

  await appendEsuratLog({
    entity_type: 'keluar',
    entity_id: rec.id,
    nomor_referensi: rec.nomor_surat,
    org_code: rec.org_code_terkait,
    action: actionLabel,
    summary: actionLabel === 'PUBLISH' ? `Menerbitkan surat keluar resmi (manual): ${rec.nomor_surat}` : `${existing ? 'Memperbarui' : 'Menyimpan draft'} surat keluar: ${rec.perihal}`,
    detail: `Tujuan: ${rec.tujuan}`,
    user,
  });
  broadcastEsuratSync({ entity: 'keluar', id: rec.id });
  return rec;
}

export async function deleteEsuratKeluar(record: EsuratKeluar, user?: User | null): Promise<void> {
  const actor = getActorInfo(user);
  const removedDistIds: string[] = [];
  const removedPenerimaIds: string[] = [];

  if (!isFirestoreQuotaPaused()) {
    try {
      const [distSnap, penSnap] = await Promise.allSettled([
        getDocs(query(collection(db, COL_DISTRIBUSI), where('surat_keluar_id', '==', record.id))),
        getDocs(query(collection(db, COL_PENERIMA), where('surat_keluar_id', '==', record.id))),
      ]);
      const refs: Array<ReturnType<typeof doc>> = [doc(db, COL_KELUAR, record.id)];
      if (distSnap.status === 'fulfilled') {
        distSnap.value.docs.forEach((d) => {
          removedDistIds.push(d.id);
          refs.push(d.ref);
        });
      }
      if (penSnap.status === 'fulfilled') {
        penSnap.value.docs.forEach((d) => {
          removedPenerimaIds.push(d.id);
          refs.push(d.ref);
        });
      }
      await commitDeleteRefsInChunks(refs);
    } catch (err) {
      if (isFirestoreQuotaError(err)) markFirestoreQuotaExceeded();
      else throw err;
    }
  }

  const cache = getCachedEsuratBundle();
  const cachedDistIds = cache.distribusi.filter((d) => d.surat_keluar_id === record.id).map((d) => d.id);
  const cachedPenIds = cache.penerima.filter((p) => p.surat_keluar_id === record.id).map((p) => p.id);
  const allDistIds = Array.from(new Set([...removedDistIds, ...cachedDistIds]));
  const allPenIds = Array.from(new Set([...removedPenerimaIds, ...cachedPenIds]));
  addDeletedIds('keluar', [record.id]);
  if (allDistIds.length > 0) addDeletedIds('distribusi', allDistIds);
  if (allPenIds.length > 0) addDeletedIds('penerima', allPenIds);

  writeCachedEsuratBundle({
    ...cache,
    keluar: cache.keluar.filter((k) => k.id !== record.id),
    distribusi: cache.distribusi.filter((d) => d.surat_keluar_id !== record.id),
    penerima: cache.penerima.filter((p) => p.surat_keluar_id !== record.id),
  });

  if (IS_API_VALID) {
    try {
      await postSheetsApi({ action: 'deleteEsuratKeluar', id: record.id, actor_name: actor.name }, 18000);
    } catch {
      // ignore if offline
    }
  }
  await appendEsuratLog({
    entity_type: 'keluar',
    entity_id: record.id,
    nomor_referensi: record.nomor_surat || '',
    action: 'DELETE',
    summary: `Menghapus surat keluar (${record.status}): ${record.perihal}${allDistIds.length > 0 ? ` (+${allDistIds.length} distribusi terkait)` : ''}`,
    user,
  });
  broadcastEsuratSync({ entity: 'keluar', id: record.id });
}

export interface SubmitPengajuanInput {
  id?: string;
  org: KwardaPtmaEntity;
  pemohon_jabatan: string;
  pemohon_whatsapp: string;
  pemohon_email: string;
  jenis_surat: EsuratJenisPengajuan;
  klasifikasi: EsuratKlasifikasiCode;
  perihal: string;
  tujuan: string;
  alasan: string;
  tanggal_kebutuhan: string;
  dokumen_pendukung_catatan?: string;
  dokumen_pendukung_url?: string;
}

export async function submitEsuratPengajuan(input: SubmitPengajuanInput, user?: User | null): Promise<EsuratPengajuan> {
  const actor = getActorInfo(user);
  const ts = nowIso();
  const cache = getCachedEsuratBundle();
  const existing = input.id ? cache.pengajuan.find((p) => p.id === input.id) : undefined;
  const isResubmit = Boolean(existing && existing.status === 'Perlu Perbaikan');

  let nomor_pengajuan = existing?.nomor_pengajuan || '';
  if (!nomor_pengajuan) {
    let nextAju = Math.max(0, cache.konfigurasi.nomor_urut_pengajuan_terakhir || 0) + 1;
    if (!isFirestoreQuotaPaused()) {
      try {
        nextAju = await runTransaction(db, async (tx) => {
          const ref = doc(db, COL_KONFIG, 'default');
          const snap = await tx.get(ref);
          const cfg = snap.exists() ? normalizeKonfigurasi(snap.data()) : createDefaultEsuratKonfigurasi();
          const seq = Math.max(0, cfg.nomor_urut_pengajuan_terakhir || 0) + 1;
          tx.set(ref, { ...cfg, nomor_urut_pengajuan_terakhir: seq, updated_at: ts, updated_by: actor.name });
          return seq;
        });
      } catch (err) {
        if (isFirestoreQuotaError(err)) markFirestoreQuotaExceeded();
      }
    }
    nomor_pengajuan = generatePengajuanNumber(nextAju, input.org.code);
  }

  const nextHistory: EsuratHistoryEntry[] = [
    ...(existing?.history || []),
    {
      timestamp: ts,
      actor_id: actor.id,
      actor_name: actor.name,
      actor_role: actor.role,
      action: isResubmit ? 'RESUBMIT' : 'CREATE',
      status: 'Menunggu Verifikasi',
      note: isResubmit ? 'Pengajuan diperbaiki dan diajukan kembali oleh organisasi.' : 'Pengajuan surat baru dikirim untuk verifikasi Kwarwil.',
    },
  ].slice(-ESURAT_FIELD_LIMITS.HISTORY_MAX);

  const rec: EsuratPengajuan = normalizePengajuan({
    id: existing?.id || generateId('esp'),
    nomor_pengajuan,
    org_code: input.org.code,
    org_name: input.org.name,
    org_type: input.org.type,
    pemohon_id: existing?.pemohon_id || actor.id,
    pemohon_nama: existing?.pemohon_nama || actor.name,
    pemohon_jabatan: input.pemohon_jabatan,
    pemohon_whatsapp: input.pemohon_whatsapp,
    pemohon_email: input.pemohon_email,
    jenis_surat: input.jenis_surat,
    klasifikasi: input.klasifikasi,
    perihal: input.perihal,
    tujuan: input.tujuan,
    alasan: input.alasan,
    tanggal_kebutuhan: input.tanggal_kebutuhan,
    dokumen_pendukung_catatan: input.dokumen_pendukung_catatan || '',
    dokumen_pendukung_url: input.dokumen_pendukung_url || '',
    status: 'Menunggu Verifikasi',
    catatan_admin: isResubmit ? existing?.catatan_admin || '' : '',
    alasan_penolakan: '',
    nomor_surat_terbit: existing?.nomor_surat_terbit || '',
    tanggal_surat_terbit: existing?.tanggal_surat_terbit || '',
    surat_keluar_id: existing?.surat_keluar_id || '',
    file_hasil_drive_url: existing?.file_hasil_drive_url || '',
    tahun: existing?.tahun || new Date().getFullYear(),
    history: nextHistory,
    created_at: existing?.created_at || ts,
    updated_at: ts,
    updated_by: actor.name,
  });

  if (!isFirestoreQuotaPaused()) {
    try {
      await setDoc(doc(db, COL_PENGAJUAN, rec.id), rec);
    } catch (err) {
      if (isFirestoreQuotaError(err)) markFirestoreQuotaExceeded();
      else throw err;
    }
  }

  writeCachedEsuratBundle({ ...cache, pengajuan: mergeById([rec], cache.pengajuan) });
  await postTrainingSheetMutationReliable(
    `esurat_pengajuan_${rec.id}`,
    { action: 'saveEsuratPengajuan', record: rec },
    ESURAT_SYNC_CHANNEL,
  );
  await appendEsuratLog({
    entity_type: 'pengajuan',
    entity_id: rec.id,
    nomor_referensi: rec.nomor_pengajuan,
    org_code: rec.org_code,
    action: isResubmit ? 'RESUBMIT' : 'CREATE',
    summary: `${isResubmit ? 'Revisi pengajuan' : 'Pengajuan surat baru'}: ${rec.perihal}`,
    detail: `${rec.org_type} ${rec.org_name}`,
    user,
  });
  broadcastEsuratSync({ entity: 'pengajuan', id: rec.id });
  return rec;
}

export async function updatePengajuanByAdmin(
  current: EsuratPengajuan,
  patch: {
    status: EsuratPengajuanStatus;
    catatan_admin?: string;
    alasan_penolakan?: string;
    nomor_surat_terbit?: string;
    tanggal_surat_terbit?: string;
    surat_keluar_id?: string;
    file_hasil_drive_url?: string;
    action?: EsuratLogAction;
    note?: string;
  },
  user?: User | null,
): Promise<EsuratPengajuan> {
  const actor = getActorInfo(user);
  const ts = nowIso();
  const action: EsuratLogAction =
    patch.action ||
    (patch.status === 'Disetujui'
      ? 'APPROVE'
      : patch.status === 'Ditolak'
      ? 'REJECT'
      : patch.status === 'Perlu Perbaikan'
      ? 'REQUEST_REVISION'
      : patch.status === 'Surat Terbit'
      ? 'ISSUE_NUMBER'
      : patch.status === 'Selesai'
      ? 'COMPLETE'
      : 'UPDATE');

  const nextHistory: EsuratHistoryEntry[] = [
    ...(current.history || []),
    {
      timestamp: ts,
      actor_id: actor.id,
      actor_name: actor.name,
      actor_role: actor.role,
      action,
      status: patch.status,
      note: sanitizeText(patch.note || patch.alasan_penolakan || patch.catatan_admin || `Status diubah menjadi ${patch.status}.`, 400),
    },
  ].slice(-ESURAT_FIELD_LIMITS.HISTORY_MAX);

  const updated: EsuratPengajuan = normalizePengajuan({
    ...current,
    status: patch.status,
    catatan_admin: patch.catatan_admin !== undefined ? patch.catatan_admin : current.catatan_admin,
    alasan_penolakan: patch.alasan_penolakan !== undefined ? patch.alasan_penolakan : current.alasan_penolakan,
    nomor_surat_terbit: patch.nomor_surat_terbit !== undefined ? patch.nomor_surat_terbit : current.nomor_surat_terbit,
    tanggal_surat_terbit: patch.tanggal_surat_terbit !== undefined ? patch.tanggal_surat_terbit : current.tanggal_surat_terbit,
    surat_keluar_id: patch.surat_keluar_id !== undefined ? patch.surat_keluar_id : current.surat_keluar_id,
    file_hasil_drive_url: patch.file_hasil_drive_url !== undefined ? patch.file_hasil_drive_url : current.file_hasil_drive_url,
    history: nextHistory,
    updated_at: ts,
    updated_by: actor.name,
  });

  if (!isFirestoreQuotaPaused()) {
    try {
      await setDoc(doc(db, COL_PENGAJUAN, updated.id), updated);
    } catch (err) {
      if (isFirestoreQuotaError(err)) markFirestoreQuotaExceeded();
      else throw err;
    }
  }

  const cache = getCachedEsuratBundle();
  writeCachedEsuratBundle({ ...cache, pengajuan: mergeById([updated], cache.pengajuan) });
  await postTrainingSheetMutationReliable(
    `esurat_pengajuan_${updated.id}`,
    { action: 'saveEsuratPengajuan', record: updated },
    ESURAT_SYNC_CHANNEL,
  );
  await appendEsuratLog({
    entity_type: 'pengajuan',
    entity_id: updated.id,
    nomor_referensi: updated.nomor_surat_terbit || updated.nomor_pengajuan,
    org_code: updated.org_code,
    action,
    summary: `Status pengajuan ${updated.nomor_pengajuan} → ${updated.status}`,
    detail: patch.alasan_penolakan || patch.catatan_admin || '',
    user,
  });
  broadcastEsuratSync({ entity: 'pengajuan', id: updated.id });
  return updated;
}

export async function distributeEsurat(params: {
  surat: EsuratKeluar;
  target_scope: EsuratTargetScope;
  selected_org_codes?: string[];
  judul_surat?: string;
  kategori?: string;
  catatan?: string;
  drive_url?: string;
  user?: User | null;
}): Promise<{ distribusi: EsuratDistribusi; recipients: EsuratPenerima[] }> {
  const actor = getActorInfo(params.user);
  const ts = nowIso();
  const masterOrgs = getKwardaPtmaMasterList();

  const linkedOrgCodes = parseEsuratOrgCodes(params.surat.org_code_terkait);
  let effectiveScope: EsuratTargetScope = params.target_scope;
  let targetOrgs: KwardaPtmaEntity[] = [];
  if (linkedOrgCodes.length > 0) {
    // Strictly lock distribution to the selected Organisasi Terkait so other Kwarda/PTMA cannot view this letter
    effectiveScope = 'selected';
    targetOrgs = linkedOrgCodes.map((linkedCode) => {
      const matchedLinked = masterOrgs.find((o) => normalizeEsuratOrgCode(o.code) === linkedCode);
      if (matchedLinked) return matchedLinked;
      return {
        code: linkedCode,
        name:
          linkedOrgCodes.length === 1 && params.surat.org_name_terkait
            ? params.surat.org_name_terkait
            : `Organisasi [${linkedCode}]`,
        type: 'Kwarda',
      } as KwardaPtmaEntity;
    });
  } else if (params.target_scope === 'all') {
    targetOrgs = masterOrgs;
  } else if (params.target_scope === 'kwarda') {
    targetOrgs = masterOrgs.filter((o) => o.type === 'Kwarda');
  } else if (params.target_scope === 'ptma') {
    targetOrgs = masterOrgs.filter((o) => o.type === 'Qabilah PTMA');
  } else {
    const codeSet = new Set((params.selected_org_codes || []).map((c) => normalizeEsuratOrgCode(c)));
    targetOrgs = masterOrgs.filter((o) => codeSet.has(normalizeEsuratOrgCode(o.code)));
  }

  if (targetOrgs.length === 0) {
    throw new Error('Pilih minimal satu Kwarda atau Qabilah PTMA tujuan distribusi.');
  }

  const distId = generateId('esd');
  const distRec: EsuratDistribusi = normalizeDistribusi({
    id: distId,
    surat_keluar_id: params.surat.id,
    nomor_surat: params.surat.nomor_surat || '(Tanpa Nomor)',
    judul_surat: params.judul_surat || params.surat.perihal,
    perihal: params.surat.perihal,
    kategori: params.kategori || params.surat.jenis_surat || params.surat.kode_surat,
    klasifikasi: params.surat.klasifikasi,
    tanggal_surat: params.surat.tanggal_surat,
    tahun: params.surat.tahun,
    catatan: params.catatan || params.surat.catatan || '',
    drive_url: params.drive_url || params.surat.drive_url || '',
    drive_file_name: params.surat.drive_file_name || '',
    target_scope: effectiveScope,
    target_org_codes: targetOrgs.map((o) => o.code).slice(0, ESURAT_FIELD_LIMITS.RECIPIENTS_MAX),
    target_org_names: targetOrgs.map((o) => o.name).slice(0, ESURAT_FIELD_LIMITS.RECIPIENTS_MAX),
    total_penerima: targetOrgs.length,
    distributed_by_id: actor.id,
    distributed_by_name: actor.name,
    distributed_at: ts,
    created_at: ts,
    updated_at: ts,
  });

  const recipients: EsuratPenerima[] = targetOrgs.map((org) => {
    const normCode = normalizeEsuratOrgCode(org.code);
    return normalizePenerima({
      id: `${distId}__${normCode}`,
      distribusi_id: distId,
      surat_keluar_id: params.surat.id,
      nomor_surat: distRec.nomor_surat,
      org_code: normCode,
      org_name: org.name,
      org_type: org.type,
      is_read: false,
      read_at: '',
      read_by_id: '',
      read_by_name: '',
      created_at: ts,
      updated_at: ts,
    });
  });

  if (!isFirestoreQuotaPaused()) {
    try {
      const batch = writeBatch(db);
      batch.set(doc(db, COL_DISTRIBUSI, distRec.id), distRec);
      recipients.forEach((rp) => {
        batch.set(doc(db, COL_PENERIMA, rp.id), rp);
      });
      await batch.commit();
    } catch (err) {
      if (isFirestoreQuotaError(err)) markFirestoreQuotaExceeded();
      else throw err;
    }
  }

  const cache = getCachedEsuratBundle();
  writeCachedEsuratBundle({
    ...cache,
    distribusi: mergeById([distRec], cache.distribusi),
    penerima: mergeById(recipients, cache.penerima),
  });

  await postTrainingSheetMutationReliable(
    `esurat_distribusi_${distRec.id}`,
    { action: 'saveEsuratDistribusi', record: distRec, recipients },
    ESURAT_SYNC_CHANNEL,
  );
  await appendEsuratLog({
    entity_type: 'distribusi',
    entity_id: distRec.id,
    nomor_referensi: distRec.nomor_surat,
    action: 'DISTRIBUTE',
    summary: `Mendistribusikan surat ${distRec.nomor_surat} ke ${recipients.length} organisasi`,
    detail: `Cakupan: ${distRec.target_scope}`,
    user: params.user,
  });
  broadcastEsuratSync({ entity: 'distribusi', id: distRec.id });
  return { distribusi: distRec, recipients };
}

export async function markEsuratDistribusiRead(
  dist: EsuratDistribusi,
  org: KwardaPtmaEntity,
  user?: User | null,
): Promise<EsuratPenerima> {
  const actor = getActorInfo(user);
  const ts = nowIso();
  const normCode = normalizeEsuratOrgCode(org.code);
  const id = `${dist.id}__${normCode}`;
  const rec: EsuratPenerima = normalizePenerima({
    id,
    distribusi_id: dist.id,
    surat_keluar_id: dist.surat_keluar_id,
    nomor_surat: dist.nomor_surat,
    org_code: normCode,
    org_name: org.name,
    org_type: org.type,
    is_read: true,
    read_at: ts,
    read_by_id: actor.id,
    read_by_name: actor.name,
    created_at: ts,
    updated_at: ts,
  });

  if (!isFirestoreQuotaPaused()) {
    try {
      await setDoc(doc(db, COL_PENERIMA, rec.id), rec, { merge: true });
    } catch (err) {
      if (isFirestoreQuotaError(err)) markFirestoreQuotaExceeded();
    }
  }

  const cache = getCachedEsuratBundle();
  writeCachedEsuratBundle({ ...cache, penerima: mergeById([rec], cache.penerima) });
  postTrainingSheetMutationReliable(
    `esurat_read_${rec.id}`,
    {
      action: 'markEsuratRead',
      id: rec.id,
      distribusi_id: rec.distribusi_id,
      surat_keluar_id: rec.surat_keluar_id,
      nomor_surat: rec.nomor_surat,
      org_code: rec.org_code,
      org_name: rec.org_name,
      org_type: rec.org_type,
      read_by_id: rec.read_by_id,
      read_by_name: rec.read_by_name,
    },
    ESURAT_SYNC_CHANNEL,
  ).catch(() => {});
  broadcastEsuratSync({ entity: 'penerima', id: rec.id, org_code: normCode });
  return rec;
}

export async function deleteEsuratPengajuan(record: EsuratPengajuan, user?: User | null): Promise<void> {
  const actor = getActorInfo(user);
  if (!isFirestoreQuotaPaused()) {
    try {
      await deleteDoc(doc(db, COL_PENGAJUAN, record.id));
    } catch (err) {
      if (isFirestoreQuotaError(err)) markFirestoreQuotaExceeded();
      else throw err;
    }
  }
  addDeletedIds('pengajuan', [record.id]);
  const cache = getCachedEsuratBundle();
  writeCachedEsuratBundle({ ...cache, pengajuan: cache.pengajuan.filter((p) => p.id !== record.id) });
  if (IS_API_VALID) {
    try {
      await postSheetsApi({ action: 'deleteEsuratPengajuan', id: record.id, actor_name: actor.name }, 18000);
    } catch {
      // ignore if offline
    }
  }
  await appendEsuratLog({
    entity_type: 'pengajuan',
    entity_id: record.id,
    nomor_referensi: record.nomor_surat_terbit || record.nomor_pengajuan,
    org_code: record.org_code,
    action: 'DELETE',
    summary: `Menghapus pengajuan surat ${record.nomor_pengajuan}: ${record.perihal}`,
    detail: `${record.org_type} ${record.org_name}`,
    user,
  });
  broadcastEsuratSync({ entity: 'pengajuan', id: record.id });
}

export async function deleteEsuratDistribusi(record: EsuratDistribusi, user?: User | null): Promise<void> {
  const actor = getActorInfo(user);
  const removedPenerimaIds: string[] = [];

  if (!isFirestoreQuotaPaused()) {
    try {
      const penSnap = await getDocs(query(collection(db, COL_PENERIMA), where('distribusi_id', '==', record.id)));
      const refs: Array<ReturnType<typeof doc>> = [doc(db, COL_DISTRIBUSI, record.id)];
      penSnap.docs.forEach((d) => {
        removedPenerimaIds.push(d.id);
        refs.push(d.ref);
      });
      await commitDeleteRefsInChunks(refs);
    } catch (err) {
      if (isFirestoreQuotaError(err)) markFirestoreQuotaExceeded();
      else throw err;
    }
  }

  const cache = getCachedEsuratBundle();
  const cachedPenIds = cache.penerima.filter((p) => p.distribusi_id === record.id).map((p) => p.id);
  const allPenIds = Array.from(new Set([...removedPenerimaIds, ...cachedPenIds]));
  addDeletedIds('distribusi', [record.id]);
  if (allPenIds.length > 0) addDeletedIds('penerima', allPenIds);

  writeCachedEsuratBundle({
    ...cache,
    distribusi: cache.distribusi.filter((d) => d.id !== record.id),
    penerima: cache.penerima.filter((p) => p.distribusi_id !== record.id),
  });

  if (IS_API_VALID) {
    try {
      await postSheetsApi({ action: 'deleteEsuratDistribusi', id: record.id, actor_name: actor.name }, 18000);
    } catch {
      // ignore if offline
    }
  }
  await appendEsuratLog({
    entity_type: 'distribusi',
    entity_id: record.id,
    nomor_referensi: record.nomor_surat,
    action: 'DELETE',
    summary: `Menghapus distribusi surat ${record.nomor_surat}: ${record.judul_surat} (${allPenIds.length} data penerima)`,
    user,
  });
  broadcastEsuratSync({ entity: 'distribusi', id: record.id });
}

export type EsuratPdfUploadCategory = 'pengajuan' | 'masuk' | 'keluar' | 'hasil' | 'distribusi';

export const ESURAT_PDF_MAX_SIZE_MB = 10;

export interface EsuratPdfUploadResult {
  url: string;
  downloadUrl: string;
  fileId: string;
  fileName: string;
  folderId: string;
  sizeBytes: number;
}

const ESURAT_UPLOAD_FOLDER_MAP: Record<EsuratPdfUploadCategory, string> = {
  pengajuan: 'E-Surat/Pengajuan',
  masuk: 'E-Surat/Surat_Masuk',
  keluar: 'E-Surat/Surat_Keluar',
  hasil: 'E-Surat/Hasil_Pengajuan',
  distribusi: 'E-Surat/Distribusi',
};

const readFileAsPdfDataUrl = (file: File): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const raw = typeof reader.result === 'string' ? reader.result : '';
      if (!raw || !raw.includes(';base64,')) {
        reject(new Error('Gagal membaca berkas PDF. Silakan pilih ulang berkas.'));
        return;
      }
      const base64Body = raw.split(';base64,')[1] || '';
      if (!base64Body) {
        reject(new Error('Isi berkas PDF kosong atau tidak dapat dibaca.'));
        return;
      }
      resolve(`data:application/pdf;base64,${base64Body}`);
    };
    reader.onerror = () => {
      reject(new Error('Gagal membaca berkas PDF dari perangkat Anda.'));
    };
    reader.readAsDataURL(file);
  });

const buildSafeEsuratPdfFileName = (originalName: string, prefixHint?: string): string => {
  const cleanedOrig = String(originalName || '')
    .trim()
    .replace(/\.pdf$/i, '')
    .replace(/[^a-zA-Z0-9._-]+/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 72);

  const cleanedPrefix = String(prefixHint || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 32);

  const baseName = cleanedOrig || 'Dokumen_ESurat';
  const dateStamp = getTodayIsoDate().replace(/-/g, '');
  const composed = cleanedPrefix
    ? `${cleanedPrefix}_${baseName}_${dateStamp}.pdf`
    : `${baseName}_${dateStamp}.pdf`;

  return composed.slice(0, 120);
};

export async function uploadEsuratPdfToDrive(params: {
  file: File;
  category: EsuratPdfUploadCategory;
  folderUrl?: string;
  prefixHint?: string;
}): Promise<EsuratPdfUploadResult> {
  const { file, category, folderUrl, prefixHint } = params;
  if (!file) {
    throw new Error('Berkas PDF belum dipilih.');
  }

  const lowerName = String(file.name || '').toLowerCase();
  const isPdf = file.type === 'application/pdf' || lowerName.endsWith('.pdf');
  if (!isPdf) {
    throw new Error('Format berkas harus berupa PDF (.pdf).');
  }

  const maxBytes = ESURAT_PDF_MAX_SIZE_MB * 1024 * 1024;
  if (file.size <= 0) {
    throw new Error('Berkas PDF kosong (0 KB).');
  }
  if (file.size > maxBytes) {
    throw new Error(`Ukuran berkas PDF maksimal ${ESURAT_PDF_MAX_SIZE_MB} MB agar dapat diunggah stabil ke Google Drive.`);
  }

  updateApiUrlFromStorage();
  if (!IS_API_VALID) {
    throw new Error('Koneksi Google Drive / Apps Script belum dikonfigurasi. Anda tetap dapat menempel tautan Google Drive secara manual.');
  }

  const dataUrl = await readFileAsPdfDataUrl(file);
  const fileName = buildSafeEsuratPdfFileName(file.name, prefixHint);
  const subFolder = ESURAT_UPLOAD_FOLDER_MAP[category] || 'E-Surat';
  const explicitFolderId = extractGoogleDriveFolderId(folderUrl);

  let response: any = null;
  try {
    response = await postSheetsApi(
      {
        action: 'uploadEsuratPdf',
        fileData: dataUrl,
        fileName,
        mimeType: 'application/pdf',
        folder: subFolder,
        folderId: explicitFolderId,
      },
      75000
    );
  } catch (err: any) {
    const msg = String(err?.message || '');
    const isActionMissing =
      msg.includes('Action not found') ||
      msg.includes('belum tersedia di Apps Script');
    if (!isActionMissing) {
      throw new Error(msg || 'Gagal mengunggah PDF ke Google Drive. Silakan coba lagi.');
    }
    // Backward-compatible fallback for deployed Code.gs instances that already have uploadImage
    response = await postSheetsApi(
      {
        action: 'uploadImage',
        imageData: dataUrl,
        fileName,
        mimeType: 'application/pdf',
        folder: subFolder,
        folderId: explicitFolderId,
      },
      75000
    );
  }

  if (!response || response.status === 'local') {
    throw new Error('Gagal terhubung ke layanan penyimpanan Google Drive. Periksa koneksi internet Anda.');
  }

  const fileId = String(response.fileId || '').trim();
  const canonicalViewUrl = fileId
    ? `https://drive.google.com/file/d/${fileId}/view`
    : String(response.viewUrl || response.url || response.driveUrl || '').trim();

  if (!canonicalViewUrl || !isValidSafeHttpUrl(canonicalViewUrl)) {
    throw new Error('Upload selesai namun tautan Google Drive tidak ditemukan. Silakan coba ulang.');
  }

  const downloadUrl = fileId
    ? `https://drive.google.com/uc?export=download&id=${fileId}`
    : getGoogleDriveDownloadUrl(canonicalViewUrl);

  return {
    url: canonicalViewUrl,
    downloadUrl,
    fileId,
    fileName: String(response.fileName || fileName).trim(),
    folderId: String(response.folderId || explicitFolderId || '').trim(),
    sizeBytes: file.size,
  };
}


