import { safeStorageGet, safeStorageSet } from '../utils/safeStorage';
import {
  PengurusOrgItem,
  DewanSugliOrgItem,
  QabilahOrgItem,
  KegiatanOrgItem,
  MateriOrgItem,
  MateriApprovalStatus,
  ProfilOrgItem,
  KwardaPtmaSummaryItem
} from '../types';
import { getKwardaPtmaMasterList } from '../utils/kwardaPtmaUtils';
import { IS_API_VALID, fetchSheetsApi, postSheetsApi, updateApiUrlFromStorage } from '../utils/sheetsClient';

export type KwardaPtmaCollectionType = 'profil' | 'pengurus' | 'sugli' | 'qabilah' | 'kegiatan' | 'materi';

const STORAGE_KEYS: Record<KwardaPtmaCollectionType, string> = {
  profil: 'hw_kwarda_ptma_profil',
  pengurus: 'hw_kwarda_ptma_pengurus',
  sugli: 'hw_kwarda_ptma_sugli',
  qabilah: 'hw_kwarda_ptma_qabilah',
  kegiatan: 'hw_kwarda_ptma_kegiatan',
  materi: 'hw_kwarda_ptma_materi'
};

const DELETED_STORAGE_KEY = 'hw_kwarda_ptma_deleted_v1';
const SYNCED_TYPES_STORAGE_KEY = 'hw_kwarda_ptma_synced_types_v1';
const MATERI_APPROVAL_OVERLAY_KEY = 'hw_kwarda_materi_approval_overlay_v1';
const BROADCAST_CHANNEL_NAME = 'satuhw_realtime_kwarda_ptma';

interface MateriApprovalMeta {
  approvalStatus: MateriApprovalStatus;
  approvedAt?: string;
  approvedBy?: string;
  rejectionNote?: string;
  updatedAt: string;
}

export const normalizeMateriApprovalStatus = (
  val?: unknown,
  fallback: MateriApprovalStatus = 'approved'
): MateriApprovalStatus => {
  const s = String(val ?? '').trim().toLowerCase();
  if (s === 'pending' || s === 'approved' || s === 'rejected') return s;
  return fallback;
};

const getMateriApprovalOverlay = (): Record<string, MateriApprovalMeta> => {
  try {
    const raw = safeStorageGet<Record<string, MateriApprovalMeta>>(MATERI_APPROVAL_OVERLAY_KEY, {});
    return raw && typeof raw === 'object' ? raw : {};
  } catch {
    return {};
  }
};

const setMateriApprovalOverlay = (id: string, meta: MateriApprovalMeta) => {
  if (!id) return;
  try {
    const map = getMateriApprovalOverlay();
    map[String(id)] = meta;
    safeStorageSet(MATERI_APPROVAL_OVERLAY_KEY, map);
  } catch {}
};

const clearMateriApprovalOverlay = (id: string) => {
  if (!id) return;
  try {
    const map = getMateriApprovalOverlay();
    if (map[String(id)]) {
      delete map[String(id)];
      safeStorageSet(MATERI_APPROVAL_OVERLAY_KEY, map);
    }
  } catch {}
};

export const resolveEffectiveMateriApproval = (raw: any): {
  approvalStatus: MateriApprovalStatus;
  approvedAt?: string;
  approvedBy?: string;
  rejectionNote?: string;
} => {
  const id = String(raw?.id || '').trim();
  const explicitRaw = String(raw?.approvalStatus ?? raw?.approvalstatus ?? '').trim().toLowerCase();
  const hasExplicit = explicitRaw === 'pending' || explicitRaw === 'approved' || explicitRaw === 'rejected';
  const overlay = id ? getMateriApprovalOverlay()[id] : undefined;

  if (hasExplicit) {
    // If local overlay was written within the last 15s (optimistic window) and is newer than remote, keep overlay briefly
    if (overlay) {
      const overlayTs = Date.parse(overlay.updatedAt || '') || 0;
      const remoteTs = Date.parse(String(raw?.updatedAt || raw?.updatedat || '')) || 0;
      if (Date.now() - overlayTs <= 15000 && overlayTs > remoteTs) {
        return {
          approvalStatus: overlay.approvalStatus,
          approvedAt: overlay.approvedAt || undefined,
          approvedBy: overlay.approvedBy || undefined,
          rejectionNote: overlay.rejectionNote || undefined
        };
      }
    }
    return {
      approvalStatus: explicitRaw as MateriApprovalStatus,
      approvedAt: raw?.approvedAt || raw?.approvedat ? String(raw.approvedAt || raw.approvedat).trim() : undefined,
      approvedBy: raw?.approvedBy || raw?.approvedby ? String(raw.approvedBy || raw.approvedby).trim() : undefined,
      rejectionNote: raw?.rejectionNote || raw?.rejectionnote ? String(raw.rejectionNote || raw.rejectionnote).trim() : undefined
    };
  }

  if (overlay) {
    return {
      approvalStatus: overlay.approvalStatus,
      approvedAt: overlay.approvedAt || undefined,
      approvedBy: overlay.approvedBy || undefined,
      rejectionNote: overlay.rejectionNote || undefined
    };
  }

  // Legacy rows without approvalStatus column default to 'approved' so previously published items remain visible
  return {
    approvalStatus: 'approved',
    approvedAt: raw?.approvedAt || raw?.approvedat ? String(raw.approvedAt || raw.approvedat).trim() : undefined,
    approvedBy: raw?.approvedBy || raw?.approvedby ? String(raw.approvedBy || raw.approvedby).trim() : undefined,
    rejectionNote: raw?.rejectionNote || raw?.rejectionnote ? String(raw.rejectionNote || raw.rejectionnote).trim() : undefined
  };
};

const INITIAL_SEED_PENGURUS: PengurusOrgItem[] = [
  { id: 'peng-01-1', orgCode: '01', jabatan: 'Ketua Kwarda', nama: 'Sugeng Riyadi, M.Pd.', sortOrder: 1, createdAt: '2025-01-10T08:00:00.000Z' },
  { id: 'peng-01-2', orgCode: '01', jabatan: 'Sekretaris', nama: 'Ahmad Fauzi, S.Pd.I.', sortOrder: 2, createdAt: '2025-01-10T08:00:00.000Z' },
  { id: 'peng-01-3', orgCode: '01', jabatan: 'Bendahara', nama: 'Nur Hidayati, S.E.', sortOrder: 3, createdAt: '2025-01-10T08:00:00.000Z' },
  { id: 'peng-14-1', orgCode: '14', jabatan: 'Ketua Kwarda', nama: 'Drs. H. Sri Nugroho, M.Hum.', sortOrder: 1, createdAt: '2025-01-12T08:00:00.000Z' },
  { id: 'peng-14-2', orgCode: '14', jabatan: 'Wakil Ketua', nama: 'Muhammad Ridwan, S.Ag.', sortOrder: 2, createdAt: '2025-01-12T08:00:00.000Z' },
  { id: 'peng-14-3', orgCode: '14', jabatan: 'Sekretaris', nama: 'Bambang Triyono, S.Kom.', sortOrder: 3, createdAt: '2025-01-12T08:00:00.000Z' },
  { id: 'peng-14-4', orgCode: '14', jabatan: 'Bendahara', nama: 'Endang Kusparwati, S.Pd.', sortOrder: 4, createdAt: '2025-01-12T08:00:00.000Z' },
  { id: 'peng-36-1', orgCode: '36', jabatan: 'Ketua Qabilah PTMA', nama: 'Dr. Ihsan Maulana, M.Si.', sortOrder: 1, createdAt: '2025-01-15T08:00:00.000Z' },
  { id: 'peng-36-2', orgCode: '36', jabatan: 'Sekretaris Qabilah', nama: 'Rahmat Hidayat, S.Kom.', sortOrder: 2, createdAt: '2025-01-15T08:00:00.000Z' },
  { id: 'peng-36-3', orgCode: '36', jabatan: 'Bendahara Qabilah', nama: 'Dewi Lestari, S.Pd.', sortOrder: 3, createdAt: '2025-01-15T08:00:00.000Z' },
  { id: 'peng-40-1', orgCode: '40', jabatan: 'Ketua Qabilah PTMA', nama: 'Dr. Arif Wibowo, M.Kes.', sortOrder: 1, createdAt: '2025-01-18T08:00:00.000Z' },
  { id: 'peng-40-2', orgCode: '40', jabatan: 'Sekretaris Qabilah', nama: 'Fajar Nugroho, S.Pd.', sortOrder: 2, createdAt: '2025-01-18T08:00:00.000Z' }
];

const INITIAL_SEED_SUGLI: DewanSugliOrgItem[] = [
  { id: 'sugli-01-1', orgCode: '01', jabatan: 'Ketua Dewan Sugli', nama: 'Dimas Prasetyo', sortOrder: 1, createdAt: '2025-01-10T08:00:00.000Z' },
  { id: 'sugli-01-2', orgCode: '01', jabatan: 'Sekretaris Sugli', nama: 'Annisa Rahmawati', sortOrder: 2, createdAt: '2025-01-10T08:00:00.000Z' },
  { id: 'sugli-14-1', orgCode: '14', jabatan: 'Ketua Dewan Sugli', nama: 'Bagas Aditya Pratama', sortOrder: 1, createdAt: '2025-01-12T08:00:00.000Z' },
  { id: 'sugli-14-2', orgCode: '14', jabatan: 'Wakil Ketua Sugli', nama: 'Rizky Kurniawan', sortOrder: 2, createdAt: '2025-01-12T08:00:00.000Z' },
  { id: 'sugli-14-3', orgCode: '14', jabatan: 'Sekretaris Sugli', nama: 'Siti Nurjanah', sortOrder: 3, createdAt: '2025-01-12T08:00:00.000Z' },
  { id: 'sugli-36-1', orgCode: '36', jabatan: 'Ketua Kafilah HW UMS', nama: 'Muhammad Farhan Syahputra', sortOrder: 1, createdAt: '2025-01-15T08:00:00.000Z' },
  { id: 'sugli-36-2', orgCode: '36', jabatan: 'Sekretaris Kafilah', nama: 'Nabila Zahra', sortOrder: 2, createdAt: '2025-01-15T08:00:00.000Z' },
  { id: 'sugli-36-3', orgCode: '36', jabatan: 'Bendahara Kafilah', nama: 'Fadli Rahman', sortOrder: 3, createdAt: '2025-01-15T08:00:00.000Z' }
];

const INITIAL_SEED_QABILAH: QabilahOrgItem[] = [
  { id: 'qab-01-1', orgCode: '01', namaQabilah: 'Qabilah SMA Muhammadiyah 1 Banjarnegara', jumlahAnggota: 120, createdAt: '2025-01-10T08:00:00.000Z' },
  { id: 'qab-01-2', orgCode: '01', namaQabilah: 'Qabilah SMP Muhammadiyah 1 Banjarnegara', jumlahAnggota: 95, createdAt: '2025-01-10T08:00:00.000Z' },
  { id: 'qab-01-3', orgCode: '01', namaQabilah: 'Qabilah SD Muhammadiyah 1 Bawang', jumlahAnggota: 85, createdAt: '2025-01-10T08:00:00.000Z' },
  { id: 'qab-14-1', orgCode: '14', namaQabilah: 'Qabilah SMA Muhammadiyah 1 Klaten', jumlahAnggota: 245, createdAt: '2025-01-12T08:00:00.000Z' },
  { id: 'qab-14-2', orgCode: '14', namaQabilah: 'Qabilah SMK Muhammadiyah 1 Klaten Utara', jumlahAnggota: 380, createdAt: '2025-01-12T08:00:00.000Z' },
  { id: 'qab-14-3', orgCode: '14', namaQabilah: 'Qabilah SMP Muhammadiyah 1 Klaten', jumlahAnggota: 180, createdAt: '2025-01-12T08:00:00.000Z' },
  { id: 'qab-14-4', orgCode: '14', namaQabilah: 'Qabilah MIM PK Delanggu', jumlahAnggota: 140, createdAt: '2025-01-12T08:00:00.000Z' },
  { id: 'qab-14-5', orgCode: '14', namaQabilah: 'Qabilah Ponpes MBS Klaten', jumlahAnggota: 290, createdAt: '2025-01-12T08:00:00.000Z' }
];

const INITIAL_SEED_KEGIATAN: KegiatanOrgItem[] = [
  {
    id: 'keg-01-1',
    orgCode: '01',
    jenisKegiatan: 'Musyawarah Daerah Hizbul Wathan VII Banjarnegara',
    jadwal: '2025-06-20',
    keterangan: 'Musyawarah evaluasi periode dan pemilihan pimpinan Kwarda periode berikutnya.',
    linkProposal: 'https://drive.google.com/file/d/sample-musyda-banjarnegara/view',
    createdAt: '2025-01-10T08:00:00.000Z'
  },
  {
    id: 'keg-14-1',
    orgCode: '14',
    jenisKegiatan: 'Kemah Akbar Pandu Pengenal Se-Kabupaten Klaten',
    jadwal: '2025-08-15',
    keterangan: 'Perkemahan akbar di Bumi Perkemahan Kepurun diikuti 1.200 pandu HW.',
    linkProposal: 'https://drive.google.com/file/d/sample-kemah-akbar-klaten/view',
    createdAt: '2025-01-12T08:00:00.000Z'
  },
  {
    id: 'keg-14-2',
    orgCode: '14',
    jenisKegiatan: 'Pelatihan Pelatih Jaya Melati 1 (JM1) Kwarda Klaten',
    jadwal: '2025-10-24',
    keterangan: 'Peningkatan kapasitas dan standardisasi pelatih pandu HW se-Klaten.',
    linkProposal: 'https://drive.google.com/file/d/sample-diklat-jm1-klaten/view',
    createdAt: '2025-01-12T08:00:00.000Z'
  },
  {
    id: 'keg-36-1',
    orgCode: '36',
    jenisKegiatan: 'Penerimaan Anggota Baru (PAB) & Orientasi Pandu PTMA UMS',
    jadwal: '2025-09-05',
    keterangan: 'Orientasi calon anggota baru Kafilah Penuntun Hizbul Wathan UMS.',
    linkProposal: 'https://drive.google.com/file/d/sample-pab-ums/view',
    createdAt: '2025-01-15T08:00:00.000Z'
  }
];

const INITIAL_SEED_MATERI: MateriOrgItem[] = [
  {
    id: 'mat-01-1',
    orgCode: '01',
    namaMateri: 'Modul Pedoman & Administrasi Kwartir Daerah HW Banjarnegara',
    kategoriMateri: 'Administrasi & Keorganisasian',
    linkDrive: 'https://drive.google.com/drive/folders/sample-materi-kwarda-banjarnegara',
    keterangan: 'Format baku surat-menyurat, pengarsipan, dan tata laksana administrasi Kwarda.',
    pemateri: 'Kwarda HW Banjarnegara',
    approvalStatus: 'approved',
    createdAt: '2025-01-10T08:00:00.000Z'
  },
  {
    id: 'mat-14-1',
    orgCode: '14',
    namaMateri: 'Buku Saku Syarat Kenaikan Tingkat (SKT) Pandu Pengenal Klaten',
    kategoriMateri: 'Kepanduan HW',
    linkDrive: 'https://drive.google.com/drive/folders/sample-skt-klaten',
    keterangan: 'Panduan ujian syarat kenaikan tingkat pengenal purwa, madya, dan utama.',
    pemateri: 'Bidang Diklat Kwarda Klaten',
    approvalStatus: 'approved',
    createdAt: '2025-01-12T08:00:00.000Z'
  },
  {
    id: 'mat-14-2',
    orgCode: '14',
    namaMateri: 'Materi Pelatihan Jaya Melati 1 (JM1) - Sejarah & Anggaran Dasar HW',
    kategoriMateri: 'Kepelatihan',
    linkDrive: 'https://drive.google.com/file/d/sample-jm1-sejarah/view',
    keterangan: 'Slide presentasi sejarah kepanduan Hizbul Wathan dan AD/ART HW terkini.',
    pemateri: 'Kwarda Klaten / Kwarwil Jateng',
    approvalStatus: 'approved',
    createdAt: '2025-01-12T08:00:00.000Z'
  },
  {
    id: 'mat-36-1',
    orgCode: '36',
    namaMateri: 'Diktat Orientasi & Pengkaderan Pandu Penuntun Kafilah HW UMS',
    kategoriMateri: 'Pedoman & Petunjuk Teknis',
    linkDrive: 'https://drive.google.com/drive/folders/sample-diktat-ums',
    keterangan: 'Bahan kajian kepanduan dan Al-Islam Kemuhammadiyahan untuk kader mahasiswa PTMA.',
    pemateri: 'Kafilah HW UMS',
    approvalStatus: 'approved',
    createdAt: '2025-01-15T08:00:00.000Z'
  }
];

const SEED_BY_TYPE: Record<KwardaPtmaCollectionType, any[]> = {
  profil: [],
  pengurus: INITIAL_SEED_PENGURUS,
  sugli: INITIAL_SEED_SUGLI,
  qabilah: INITIAL_SEED_QABILAH,
  kegiatan: INITIAL_SEED_KEGIATAN,
  materi: INITIAL_SEED_MATERI
};

const normalizeOrgCode = (code?: string | number | null): string => {
  const s = String(code ?? '').trim().replace(/^'+/, '');
  if (!s) return '';
  if (/^\d+$/.test(s) && s.length < 2) return s.padStart(2, '0');
  return s;
};

const normalizeDateOnly = (val?: any): string => {
  if (!val) return '';
  const s = String(val).trim().replace(/^'+/, '');
  if (!s) return '';
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
  const parsed = Date.parse(s);
  if (!Number.isNaN(parsed)) {
    return new Date(parsed).toISOString().split('T')[0];
  }
  return s;
};

const normalizeItem = <T extends { id: string }>(type: KwardaPtmaCollectionType, raw: any): T => {
  const id = String(raw?.id || '').trim();
  const orgCode = normalizeOrgCode(raw?.orgCode ?? raw?.orgcode);
  const nowIso = new Date().toISOString();
  const createdAt = raw?.createdAt || raw?.createdat || raw?.updatedAt || raw?.updatedat || nowIso;
  const updatedAt = raw?.updatedAt || raw?.updatedat || createdAt;

  if (type === 'pengurus' || type === 'sugli') {
    return {
      ...raw,
      id,
      orgCode,
      jabatan: String(raw?.jabatan || '').trim(),
      nama: String(raw?.nama || raw?.namaLengkap || raw?.namalengkap || '').trim(),
      sortOrder: Number(raw?.sortOrder ?? raw?.sortorder ?? 0) || 0,
      createdAt,
      updatedAt
    } as T;
  }

  if (type === 'qabilah') {
    return {
      ...raw,
      id,
      orgCode,
      namaQabilah: String(raw?.namaQabilah || raw?.namaqabilah || '').trim(),
      jumlahAnggota: Math.max(0, Number(raw?.jumlahAnggota ?? raw?.jumlahanggota ?? 0) || 0),
      createdAt,
      updatedAt
    } as T;
  }

  if (type === 'kegiatan') {
    return {
      ...raw,
      id,
      orgCode,
      jenisKegiatan: String(raw?.jenisKegiatan || raw?.jeniskegiatan || raw?.namaKegiatan || raw?.namakegiatan || '').trim(),
      jadwal: normalizeDateOnly(raw?.jadwal || raw?.tanggal),
      keterangan: String(raw?.keterangan || '').trim(),
      linkProposal: String(raw?.linkProposal || raw?.linkproposal || '').trim(),
      createdAt,
      updatedAt
    } as T;
  }

  if (type === 'profil') {
    return {
      ...raw,
      id: id || (orgCode ? `profil-${orgCode}` : ''),
      orgCode,
      tahunBerdiri: String(raw?.tahunBerdiri ?? raw?.tahunberdiri ?? '').trim().replace(/^'+/, ''),
      tanggalBerdiri: String(raw?.tanggalBerdiri ?? raw?.tanggalberdiri ?? '').trim().replace(/^'+/, ''),
      tokohPendiri: String(raw?.tokohPendiri ?? raw?.tokohpendiri ?? '').trim(),
      lokasiAwal: String(raw?.lokasiAwal ?? raw?.lokasiawal ?? '').trim(),
      nomorSk: String(raw?.nomorSk ?? raw?.nomorsk ?? '').trim(),
      sejarahSingkat: String(raw?.sejarahSingkat ?? raw?.sejarahsingkat ?? '').trim(),
      sejarahLengkap: String(raw?.sejarahLengkap ?? raw?.sejarahlengkap ?? ''),
      tonggakSejarah: String(raw?.tonggakSejarah ?? raw?.tonggaksejarah ?? ''),
      updatedBy: String(raw?.updatedBy ?? raw?.updatedby ?? '').trim(),
      createdAt,
      updatedAt
    } as T;
  }

  const approval = resolveEffectiveMateriApproval(raw);
  return {
    ...raw,
    id,
    orgCode,
    namaMateri: String(raw?.namaMateri || raw?.namamateri || '').trim(),
    kategoriMateri: String(raw?.kategoriMateri || raw?.kategorimateri || 'Kepanduan HW').trim(),
    linkDrive: String(raw?.linkDrive || raw?.linkdrive || '').trim(),
    keterangan: raw?.keterangan ? String(raw.keterangan).trim() : undefined,
    pemateri: raw?.pemateri ? String(raw.pemateri).trim() : undefined,
    approvalStatus: approval.approvalStatus,
    approvedAt: approval.approvedAt,
    approvedBy: approval.approvedBy,
    rejectionNote: approval.rejectionNote,
    createdAt,
    updatedAt
  } as T;
};

const cleanData = <T extends Record<string, any>>(obj: T): T => {
  if (!obj || typeof obj !== 'object') return obj;
  const result: any = Array.isArray(obj) ? [] : {};
  for (const key in obj) {
    if (obj[key] !== undefined && typeof obj[key] !== 'function') {
      if (key === 'id' && obj[key] !== null && obj[key] !== undefined) {
        result[key] = String(obj[key]);
      } else if (typeof obj[key] === 'object' && obj[key] !== null && !((obj[key] as any) instanceof Date)) {
        result[key] = cleanData(obj[key]);
      } else {
        result[key] = obj[key];
      }
    }
  }
  return result;
};

// Track remote sync & deleted IDs so deleted items never resurrect and empty sheets don't lose visible seeds
const getDeletedMap = (): Record<string, number> => {
  try {
    const raw = safeStorageGet<Record<string, number>>(DELETED_STORAGE_KEY, {});
    return raw && typeof raw === 'object' ? raw : {};
  } catch {
    return {};
  }
};

const markItemDeletedLocally = (id: string) => {
  try {
    const map = getDeletedMap();
    map[String(id)] = Date.now();
    safeStorageSet(DELETED_STORAGE_KEY, map);
  } catch {}
};

const clearItemDeletedLocally = (id: string) => {
  try {
    const map = getDeletedMap();
    if (map[String(id)]) {
      delete map[String(id)];
      safeStorageSet(DELETED_STORAGE_KEY, map);
    }
  } catch {}
};

const getSyncedTypesMap = (): Partial<Record<KwardaPtmaCollectionType, boolean>> => {
  try {
    const raw = safeStorageGet<Partial<Record<KwardaPtmaCollectionType, boolean>>>(SYNCED_TYPES_STORAGE_KEY, {});
    return raw && typeof raw === 'object' ? raw : {};
  } catch {
    return {};
  }
};

const markTypeHasRemoteRows = (type: KwardaPtmaCollectionType) => {
  remoteHasRows[type] = true;
  try {
    const map = getSyncedTypesMap();
    if (!map[type]) {
      map[type] = true;
      safeStorageSet(SYNCED_TYPES_STORAGE_KEY, map);
    }
  } catch {}
};

const remoteHasRows: Partial<Record<KwardaPtmaCollectionType, boolean>> = {};

// Request coalescing & short-TTL cache to prevent duplicate parallel GETs when multiple panels reload together
const BATCH_TTL_MS = 2500;
let batchCacheData: Record<KwardaPtmaCollectionType, any[]> | null = null;
let batchCacheTs = 0;
let batchInFlight: Promise<Record<KwardaPtmaCollectionType, any[]> | null> | null = null;
const typeInFlight = new Map<KwardaPtmaCollectionType, Promise<any[] | null>>();
const typeCache = new Map<KwardaPtmaCollectionType, { ts: number; data: any[] }>();

function invalidateKwardaCache(type?: KwardaPtmaCollectionType) {
  batchCacheData = null;
  batchCacheTs = 0;
  if (type) {
    typeCache.delete(type);
  } else {
    typeCache.clear();
  }
}

function broadcastKwardaUpdate(type?: KwardaPtmaCollectionType, orgCode?: string) {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('kwarda_ptma_updated', { detail: { type, orgCode } }));
    if (type === 'materi') {
      try {
        localStorage.removeItem('sheets_cache_materi');
      } catch {}
      window.dispatchEvent(new CustomEvent('materi_updated', { detail: { source: 'kwarda_ptma', orgCode } }));
    }
    try {
      if (typeof BroadcastChannel !== 'undefined') {
        const bc = new BroadcastChannel(BROADCAST_CHANNEL_NAME);
        bc.postMessage({ type, orgCode, ts: Date.now() });
        bc.close();
      }
    } catch {}
  }
}

async function fetchRemoteAllTypes(forceRefresh = false): Promise<Record<KwardaPtmaCollectionType, any[]> | null> {
  updateApiUrlFromStorage();
  if (!IS_API_VALID) return null;

  if (!forceRefresh && batchCacheData && Date.now() - batchCacheTs < BATCH_TTL_MS) {
    return batchCacheData;
  }
  if (!forceRefresh && batchInFlight) {
    return batchInFlight;
  }

  const req = (async () => {
    try {
      const res = await fetchSheetsApi('getKwardaPtmaData', {}, 10000);
      if (res && typeof res === 'object' && !Array.isArray(res)) {
        const normalized: Record<KwardaPtmaCollectionType, any[]> = {
          profil: Array.isArray(res.profil) ? res.profil : [],
          pengurus: Array.isArray(res.pengurus) ? res.pengurus : [],
          sugli: Array.isArray(res.sugli) ? res.sugli : [],
          qabilah: Array.isArray(res.qabilah) ? res.qabilah : [],
          kegiatan: Array.isArray(res.kegiatan) ? res.kegiatan : [],
          materi: Array.isArray(res.materi) ? res.materi : []
        };
        batchCacheData = normalized;
        batchCacheTs = Date.now();
        (['profil', 'pengurus', 'sugli', 'qabilah', 'kegiatan', 'materi'] as KwardaPtmaCollectionType[]).forEach((t) => {
          typeCache.set(t, { ts: batchCacheTs, data: normalized[t] });
        });
        return normalized;
      }
      return null;
    } catch {
      return null;
    } finally {
      batchInFlight = null;
    }
  })();

  if (!forceRefresh) {
    batchInFlight = req;
  }
  return req;
}

async function fetchRemoteSingleType(type: KwardaPtmaCollectionType, forceRefresh = false): Promise<any[] | null> {
  updateApiUrlFromStorage();
  if (!IS_API_VALID) return null;

  if (!forceRefresh && batchCacheData && Date.now() - batchCacheTs < BATCH_TTL_MS) {
    return batchCacheData[type];
  }
  if (!forceRefresh && batchInFlight) {
    const batchRes = await batchInFlight;
    if (batchRes) return batchRes[type];
  }

  const cached = typeCache.get(type);
  if (!forceRefresh && cached && Date.now() - cached.ts < BATCH_TTL_MS) {
    return cached.data;
  }
  if (!forceRefresh && typeInFlight.has(type)) {
    return typeInFlight.get(type)!;
  }

  const req = (async () => {
    try {
      const remoteList = await fetchSheetsApi('getKwardaPtmaData', { type }, 9000);
      if (Array.isArray(remoteList)) {
        typeCache.set(type, { ts: Date.now(), data: remoteList });
        return remoteList;
      }
      return null;
    } catch (err) {
      console.warn(`[Sheets] Fallback cache untuk ${type}:`, err);
      return null;
    } finally {
      typeInFlight.delete(type);
    }
  })();

  if (!forceRefresh) {
    typeInFlight.set(type, req);
  }
  return req;
}

function resolveAuthoritativeList<T extends { id: string }>(
  type: KwardaPtmaCollectionType,
  remoteList: any[] | null
): T[] {
  const storageKey = STORAGE_KEYS[type];
  const seedData = (SEED_BY_TYPE[type] || []) as T[];
  const deletedMap = getDeletedMap();

  let localData: T[] = [];
  try {
    const raw = safeStorageGet<T[]>(storageKey, []);
    if (Array.isArray(raw)) {
      localData = raw.map((item) => normalizeItem<T>(type, item));
    }
  } catch {}

  if (Array.isArray(remoteList)) {
    if (remoteList.length > 0) {
      markTypeHasRemoteRows(type);
      const now = Date.now();
      const map = new Map<string, T>();

      remoteList.forEach((rawItem: any) => {
        if (!rawItem || !rawItem.id) return;
        const item = normalizeItem<T>(type, rawItem);
        const deletedAt = deletedMap[item.id] || 0;
        const remoteTs = Date.parse(String((item as any).updatedAt || '')) || 0;
        // Skip item only if it was deleted locally very recently after remote's updatedAt
        if (deletedAt > 0 && deletedAt > remoteTs && now - deletedAt < 45000) {
          return;
        }
        map.set(item.id, item);
      });

      // Only preserve local items updated within the last 15 seconds (in-flight optimistic window)
      localData.forEach((localItem) => {
        if (!localItem?.id) return;
        const localTs = Date.parse(String((localItem as any).updatedAt || '')) || 0;
        if (now - localTs <= 15000) {
          const remoteExisting = map.get(localItem.id);
          const remoteTs = remoteExisting ? Date.parse(String((remoteExisting as any).updatedAt || '')) || 0 : 0;
          if (!remoteExisting || localTs > remoteTs) {
            map.set(localItem.id, localItem);
          }
        }
      });

      const synced = Array.from(map.values());
      safeStorageSet(storageKey, synced);
      return synced;
    }

    // Remote sheet currently has 0 rows
    const syncedBefore = remoteHasRows[type] || Boolean(getSyncedTypesMap()[type]);
    if (syncedBefore) {
      // Sheet already existed and all rows were deliberately removed
      safeStorageSet(storageKey, []);
      return [];
    }
  }

  // Offline or untouched initial sheet: use local cache or initial seeds (respecting local deletions)
  if (!localData || localData.length === 0) {
    localData = seedData
      .filter((s) => !deletedMap[s.id])
      .map((s) => normalizeItem<T>(type, s));
    safeStorageSet(storageKey, localData);
  }
  return localData;
}

async function loadKwardaCollection<T extends { id: string }>(
  type: KwardaPtmaCollectionType,
  forceRefresh = false
): Promise<T[]> {
  const remoteList = await fetchRemoteSingleType(type, forceRefresh);
  return resolveAuthoritativeList<T>(type, remoteList);
}

/**
 * When the target KwardaPtma_* sheet tab is still completely empty (0 rows) and an admin
 * edits/adds/deletes/reorders items, materialize the visible seed rows into Google Sheets first
 * so the remaining items for that collection are preserved in Spreadsheet.
 */
async function ensureInitialSeedSyncedIfRemoteEmpty(
  type: KwardaPtmaCollectionType,
  excludingDeleteId?: string
): Promise<void> {
  updateApiUrlFromStorage();
  if (!IS_API_VALID) return;
  if (remoteHasRows[type] || getSyncedTypesMap()[type]) return;

  const remoteList = await fetchRemoteSingleType(type, true);
  if (Array.isArray(remoteList) && remoteList.length > 0) {
    markTypeHasRemoteRows(type);
    return;
  }

  const deletedMap = getDeletedMap();
  const seedItems = (SEED_BY_TYPE[type] || [])
    .filter((s) => s.id && s.id !== excludingDeleteId && !deletedMap[s.id])
    .map((s) => cleanData(normalizeItem<any>(type, s)));

  if (seedItems.length > 0) {
    await postSheetsApi({ action: 'saveKwardaPtmaBatch', type, items: seedItems });
  }
  markTypeHasRemoteRows(type);
}

function updateLocalCacheItem<T extends { id: string }>(type: KwardaPtmaCollectionType, cleanItem: T) {
  const storageKey = STORAGE_KEYS[type];
  let list: T[] = [];
  try {
    list = safeStorageGet<T[]>(storageKey, []);
    if (!Array.isArray(list)) list = [];
  } catch {
    list = [];
  }
  const existingIndex = list.findIndex((p) => p.id === cleanItem.id);
  if (existingIndex >= 0) {
    list[existingIndex] = cleanItem;
  } else {
    list.push(cleanItem);
  }
  safeStorageSet(storageKey, list);
  clearItemDeletedLocally(cleanItem.id);
}

function removeLocalCacheItem<T extends { id: string }>(type: KwardaPtmaCollectionType, id: string) {
  const storageKey = STORAGE_KEYS[type];
  let list: T[] = [];
  try {
    list = safeStorageGet<T[]>(storageKey, []);
    if (!Array.isArray(list)) list = [];
  } catch {
    list = [];
  }
  list = list.filter((item) => item.id !== id);
  safeStorageSet(storageKey, list);
  markItemDeletedLocally(id);
}

export const kwardaPtmaService = {
  /**
   * Subscribe to realtime Kwarda/PTMA updates across same tab, other browser tabs,
   * window focus, and periodic Spreadsheet polling.
   */
  subscribeToKwardaPtma(
    onUpdate: (info?: { type?: KwardaPtmaCollectionType; orgCode?: string; forceRefresh?: boolean }) => void,
    pollIntervalMs = 25000
  ): () => void {
    const handleLocalEvent = (e: Event) => {
      const custom = e as CustomEvent;
      onUpdate({ ...(custom?.detail || {}), forceRefresh: false });
    };

    window.addEventListener('kwarda_ptma_updated', handleLocalEvent);

    let bc: BroadcastChannel | null = null;
    try {
      if (typeof BroadcastChannel !== 'undefined') {
        bc = new BroadcastChannel(BROADCAST_CHANNEL_NAME);
        bc.onmessage = (msg) => {
          invalidateKwardaCache(msg?.data?.type);
          onUpdate({ ...(msg?.data || {}), forceRefresh: true });
        };
      }
    } catch {}

    let lastRemoteCheck = 0;
    const triggerRemoteRefresh = () => {
      if (typeof document !== 'undefined' && document.hidden) return;
      const now = Date.now();
      if (now - lastRemoteCheck < 5000) return;
      lastRemoteCheck = now;
      onUpdate({ forceRefresh: true });
    };

    const handleVisibility = () => {
      if (!document.hidden) triggerRemoteRefresh();
    };

    window.addEventListener('focus', triggerRemoteRefresh);
    document.addEventListener('visibilitychange', handleVisibility);

    const timer = window.setInterval(() => {
      if (typeof document === 'undefined' || !document.hidden) {
        lastRemoteCheck = Date.now();
        onUpdate({ forceRefresh: true });
      }
    }, pollIntervalMs);

    return () => {
      window.removeEventListener('kwarda_ptma_updated', handleLocalEvent);
      window.removeEventListener('focus', triggerRemoteRefresh);
      document.removeEventListener('visibilitychange', handleVisibility);
      window.clearInterval(timer);
      if (bc) {
        try { bc.close(); } catch {}
      }
    };
  },

  /**
   * Load all workspace data for an org in a SINGLE batch Spreadsheet request.
   */
  async getOrgWorkspaceData(
    orgCode: string,
    isKwarda: boolean,
    forceRefresh = false
  ): Promise<{
    profil: ProfilOrgItem | null;
    pengurus: PengurusOrgItem[];
    sugli: DewanSugliOrgItem[];
    qabilah: QabilahOrgItem[];
    kegiatan: KegiatanOrgItem[];
    materi: MateriOrgItem[];
    allMateri: MateriOrgItem[];
  }> {
    const normCode = normalizeOrgCode(orgCode);
    const batch = await fetchRemoteAllTypes(forceRefresh);

    const allProfil = batch
      ? resolveAuthoritativeList<ProfilOrgItem>('profil', batch.profil)
      : await loadKwardaCollection<ProfilOrgItem>('profil', forceRefresh);
    const allPengurus = batch
      ? resolveAuthoritativeList<PengurusOrgItem>('pengurus', batch.pengurus)
      : await loadKwardaCollection<PengurusOrgItem>('pengurus', forceRefresh);
    const allSugli = batch
      ? resolveAuthoritativeList<DewanSugliOrgItem>('sugli', batch.sugli)
      : await loadKwardaCollection<DewanSugliOrgItem>('sugli', forceRefresh);
    const allQabilah = isKwarda
      ? (batch
          ? resolveAuthoritativeList<QabilahOrgItem>('qabilah', batch.qabilah)
          : await loadKwardaCollection<QabilahOrgItem>('qabilah', forceRefresh))
      : [];
    const allKegiatan = batch
      ? resolveAuthoritativeList<KegiatanOrgItem>('kegiatan', batch.kegiatan)
      : await loadKwardaCollection<KegiatanOrgItem>('kegiatan', forceRefresh);
    const allMateriRaw = batch
      ? resolveAuthoritativeList<MateriOrgItem>('materi', batch.materi)
      : await loadKwardaCollection<MateriOrgItem>('materi', forceRefresh);

    const profil = allProfil.find((item) => normalizeOrgCode(item.orgCode) === normCode) || null;
    const pengurus = allPengurus
      .filter((item) => normalizeOrgCode(item.orgCode) === normCode)
      .sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0));
    const sugli = allSugli
      .filter((item) => normalizeOrgCode(item.orgCode) === normCode)
      .sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0));
    const qabilah = allQabilah.filter((item) => normalizeOrgCode(item.orgCode) === normCode);
    const kegiatan = allKegiatan
      .filter((item) => normalizeOrgCode(item.orgCode) === normCode)
      .sort((a, b) => new Date(b.jadwal || 0).getTime() - new Date(a.jadwal || 0).getTime());
    const allMateri = [...allMateriRaw].sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
    const materi = allMateri.filter((item) => normalizeOrgCode(item.orgCode) === normCode);

    return { profil, pengurus, sugli, qabilah, kegiatan, materi, allMateri };
  },

  // ---------------------------------------------------------------------------
  // PROFIL & SEJARAH BERDIRINYA HW (Kwarda & Qabilah PTMA)
  // ---------------------------------------------------------------------------
  async getProfilByOrg(orgCode: string, forceRefresh = false): Promise<ProfilOrgItem | null> {
    const normCode = normalizeOrgCode(orgCode);
    const list = await loadKwardaCollection<ProfilOrgItem>('profil', forceRefresh);
    let found = list.find((item) => normalizeOrgCode(item.orgCode) === normCode) || null;

    // Fallback check against Contents sheet ('kwarda-profil') if dedicated KwardaPtma_Profil is empty/un-deployed
    if (!found && IS_API_VALID) {
      try {
        const contentRows = await fetchSheetsApi('getContents', { section: 'kwarda-profil' }, 9000);
        if (Array.isArray(contentRows)) {
          const targetId = `kwarda-profil-${normCode}`;
          const matched = contentRows.find(
            (r: any) =>
              String(r?.id || '').trim() === targetId ||
              normalizeOrgCode(r?.field1 || '') === normCode
          );
          if (matched) {
            let parsedPayload: any = {};
            const rawJson = String(matched.field5 || matched.lirik || '').trim();
            if (rawJson.startsWith('{')) {
              try {
                parsedPayload = JSON.parse(rawJson);
              } catch {}
            }
            found = normalizeItem<ProfilOrgItem>('profil', {
              id: `profil-${normCode}`,
              orgCode: normCode,
              tahunBerdiri: parsedPayload.tahunBerdiri || matched.field2 || '',
              tanggalBerdiri: parsedPayload.tanggalBerdiri || '',
              tokohPendiri: parsedPayload.tokohPendiri || matched.field3 || '',
              lokasiAwal: parsedPayload.lokasiAwal || matched.field4 || '',
              nomorSk: parsedPayload.nomorSk || '',
              sejarahSingkat: parsedPayload.sejarahSingkat || '',
              sejarahLengkap: parsedPayload.sejarahLengkap || (!rawJson.startsWith('{') ? rawJson : ''),
              tonggakSejarah: parsedPayload.tonggakSejarah || '',
              updatedBy: parsedPayload.updatedBy || matched.field6 || '',
              createdAt: parsedPayload.createdAt || matched.updatedAt || new Date().toISOString(),
              updatedAt: parsedPayload.updatedAt || matched.updatedAt || new Date().toISOString()
            });
            updateLocalCacheItem('profil', found);
          }
        }
      } catch (err) {
        console.warn('[Sheets] Fallback getContents kwarda-profil dilewati:', err);
      }
    }

    return found;
  },

  async saveProfil(item: ProfilOrgItem): Promise<ProfilOrgItem> {
    const nowIso = new Date().toISOString();
    const normCode = normalizeOrgCode(item.orgCode);
    const cleanItem: ProfilOrgItem = normalizeItem<ProfilOrgItem>('profil', {
      ...item,
      id: item.id || `profil-${normCode}`,
      orgCode: normCode,
      updatedAt: nowIso,
      createdAt: item.createdAt || nowIso
    });

    updateApiUrlFromStorage();
    if (IS_API_VALID) {
      let saved: ProfilOrgItem = cleanItem;
      try {
        const res = await postSheetsApi({
          action: 'saveKwardaPtmaItem',
          type: 'profil',
          item: cleanData(cleanItem)
        });
        markTypeHasRemoteRows('profil');
        saved = res?.item ? normalizeItem<ProfilOrgItem>('profil', res.item) : cleanItem;
      } catch (err: any) {
        const msg = String(err?.message || '').toLowerCase();
        const isUnsupportedProfilType =
          msg.includes('tidak valid') ||
          msg.includes('invalid') ||
          msg.includes('belum tersedia') ||
          msg.includes('action not found');
        if (!isUnsupportedProfilType) {
          throw err;
        }
        // Fallback realtime save via Contents sheet ('kwarda-profil') for older deployed Apps Script
        await postSheetsApi({
          action: 'saveContent',
          id: `kwarda-profil-${normCode}`,
          section: 'kwarda-profil',
          type: 'list',
          judul: `Profil Sejarah HW ${normCode}`,
          field1: normCode,
          field2: cleanItem.tahunBerdiri || '',
          field3: cleanItem.tokohPendiri || '',
          field4: cleanItem.lokasiAwal || '',
          field5: JSON.stringify(cleanData(cleanItem)),
          field6: cleanItem.updatedBy || ''
        });
      }

      updateLocalCacheItem('profil', saved);
      invalidateKwardaCache('profil');
      broadcastKwardaUpdate('profil', saved.orgCode);
      return saved;
    }

    updateLocalCacheItem('profil', cleanItem);
    invalidateKwardaCache('profil');
    broadcastKwardaUpdate('profil', cleanItem.orgCode);
    return cleanItem;
  },

  // ---------------------------------------------------------------------------
  // PENGURUS
  // ---------------------------------------------------------------------------
  async getPengurusByOrg(orgCode: string, forceRefresh = false): Promise<PengurusOrgItem[]> {
    const normCode = normalizeOrgCode(orgCode);
    const all = await loadKwardaCollection<PengurusOrgItem>('pengurus', forceRefresh);
    return all
      .filter((item) => normalizeOrgCode(item.orgCode) === normCode)
      .sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0));
  },

  async savePengurus(item: PengurusOrgItem): Promise<PengurusOrgItem> {
    const nowIso = new Date().toISOString();
    const cleanItem: PengurusOrgItem = normalizeItem<PengurusOrgItem>('pengurus', {
      ...item,
      orgCode: normalizeOrgCode(item.orgCode),
      updatedAt: nowIso,
      createdAt: item.createdAt || nowIso
    });

    updateApiUrlFromStorage();
    if (IS_API_VALID) {
      await ensureInitialSeedSyncedIfRemoteEmpty('pengurus');
      const res = await postSheetsApi({
        action: 'saveKwardaPtmaItem',
        type: 'pengurus',
        item: cleanData(cleanItem)
      });
      markTypeHasRemoteRows('pengurus');
      const saved = res?.item ? normalizeItem<PengurusOrgItem>('pengurus', res.item) : cleanItem;
      updateLocalCacheItem('pengurus', saved);
      invalidateKwardaCache('pengurus');
      broadcastKwardaUpdate('pengurus', saved.orgCode);
      return saved;
    }

    updateLocalCacheItem('pengurus', cleanItem);
    invalidateKwardaCache('pengurus');
    broadcastKwardaUpdate('pengurus', cleanItem.orgCode);
    return cleanItem;
  },

  async saveAllPengurusOrder(orgCode: string, items: PengurusOrgItem[]): Promise<boolean> {
    const normCode = normalizeOrgCode(orgCode);
    const nowIso = new Date().toISOString();
    const batchPayload = items.map((item, index) =>
      cleanData(
        normalizeItem<PengurusOrgItem>('pengurus', {
          ...item,
          orgCode: normCode,
          sortOrder: index + 1,
          updatedAt: nowIso
        })
      )
    );

    updateApiUrlFromStorage();
    if (IS_API_VALID) {
      await ensureInitialSeedSyncedIfRemoteEmpty('pengurus');
      await postSheetsApi({
        action: 'saveKwardaPtmaBatch',
        type: 'pengurus',
        items: batchPayload
      });
      markTypeHasRemoteRows('pengurus');
    }

    let fullList: PengurusOrgItem[] = [];
    try {
      fullList = safeStorageGet<PengurusOrgItem[]>(STORAGE_KEYS.pengurus, []);
      if (!Array.isArray(fullList)) fullList = [];
    } catch {
      fullList = [];
    }

    const reorderedMap = new Map<string, PengurusOrgItem>();
    batchPayload.forEach((b) => reorderedMap.set(b.id, b));
    const updatedFullList = fullList.map((item) => reorderedMap.get(item.id) || item);
    batchPayload.forEach((b) => {
      if (!updatedFullList.some((x) => x.id === b.id)) updatedFullList.push(b);
    });

    safeStorageSet(STORAGE_KEYS.pengurus, updatedFullList);
    invalidateKwardaCache('pengurus');
    broadcastKwardaUpdate('pengurus', normCode);
    return true;
  },

  async deletePengurus(id: string, orgCode: string): Promise<boolean> {
    updateApiUrlFromStorage();
    if (IS_API_VALID) {
      await ensureInitialSeedSyncedIfRemoteEmpty('pengurus', id);
      await postSheetsApi({ action: 'deleteKwardaPtmaItem', type: 'pengurus', id });
      markTypeHasRemoteRows('pengurus');
    }

    removeLocalCacheItem('pengurus', id);
    invalidateKwardaCache('pengurus');
    broadcastKwardaUpdate('pengurus', normalizeOrgCode(orgCode));
    return true;
  },

  // ---------------------------------------------------------------------------
  // DEWAN SUGLI / KAFILAH
  // ---------------------------------------------------------------------------
  async getDewanSugliByOrg(orgCode: string, forceRefresh = false): Promise<DewanSugliOrgItem[]> {
    const normCode = normalizeOrgCode(orgCode);
    const all = await loadKwardaCollection<DewanSugliOrgItem>('sugli', forceRefresh);
    return all
      .filter((item) => normalizeOrgCode(item.orgCode) === normCode)
      .sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0));
  },

  async saveDewanSugli(item: DewanSugliOrgItem): Promise<DewanSugliOrgItem> {
    const nowIso = new Date().toISOString();
    const cleanItem: DewanSugliOrgItem = normalizeItem<DewanSugliOrgItem>('sugli', {
      ...item,
      orgCode: normalizeOrgCode(item.orgCode),
      updatedAt: nowIso,
      createdAt: item.createdAt || nowIso
    });

    updateApiUrlFromStorage();
    if (IS_API_VALID) {
      await ensureInitialSeedSyncedIfRemoteEmpty('sugli');
      const res = await postSheetsApi({
        action: 'saveKwardaPtmaItem',
        type: 'sugli',
        item: cleanData(cleanItem)
      });
      markTypeHasRemoteRows('sugli');
      const saved = res?.item ? normalizeItem<DewanSugliOrgItem>('sugli', res.item) : cleanItem;
      updateLocalCacheItem('sugli', saved);
      invalidateKwardaCache('sugli');
      broadcastKwardaUpdate('sugli', saved.orgCode);
      return saved;
    }

    updateLocalCacheItem('sugli', cleanItem);
    invalidateKwardaCache('sugli');
    broadcastKwardaUpdate('sugli', cleanItem.orgCode);
    return cleanItem;
  },

  async saveAllDewanSugliOrder(orgCode: string, items: DewanSugliOrgItem[]): Promise<boolean> {
    const normCode = normalizeOrgCode(orgCode);
    const nowIso = new Date().toISOString();
    const batchPayload = items.map((item, index) =>
      cleanData(
        normalizeItem<DewanSugliOrgItem>('sugli', {
          ...item,
          orgCode: normCode,
          sortOrder: index + 1,
          updatedAt: nowIso
        })
      )
    );

    updateApiUrlFromStorage();
    if (IS_API_VALID) {
      await ensureInitialSeedSyncedIfRemoteEmpty('sugli');
      await postSheetsApi({
        action: 'saveKwardaPtmaBatch',
        type: 'sugli',
        items: batchPayload
      });
      markTypeHasRemoteRows('sugli');
    }

    let fullList: DewanSugliOrgItem[] = [];
    try {
      fullList = safeStorageGet<DewanSugliOrgItem[]>(STORAGE_KEYS.sugli, []);
      if (!Array.isArray(fullList)) fullList = [];
    } catch {
      fullList = [];
    }

    const reorderedMap = new Map<string, DewanSugliOrgItem>();
    batchPayload.forEach((b) => reorderedMap.set(b.id, b));
    const updatedFullList = fullList.map((item) => reorderedMap.get(item.id) || item);
    batchPayload.forEach((b) => {
      if (!updatedFullList.some((x) => x.id === b.id)) updatedFullList.push(b);
    });

    safeStorageSet(STORAGE_KEYS.sugli, updatedFullList);
    invalidateKwardaCache('sugli');
    broadcastKwardaUpdate('sugli', normCode);
    return true;
  },

  async deleteDewanSugli(id: string, orgCode: string): Promise<boolean> {
    updateApiUrlFromStorage();
    if (IS_API_VALID) {
      await ensureInitialSeedSyncedIfRemoteEmpty('sugli', id);
      await postSheetsApi({ action: 'deleteKwardaPtmaItem', type: 'sugli', id });
      markTypeHasRemoteRows('sugli');
    }

    removeLocalCacheItem('sugli', id);
    invalidateKwardaCache('sugli');
    broadcastKwardaUpdate('sugli', normalizeOrgCode(orgCode));
    return true;
  },

  // ---------------------------------------------------------------------------
  // DATA QABILAH (Kwarda Only)
  // ---------------------------------------------------------------------------
  async getQabilahByOrg(orgCode: string, forceRefresh = false): Promise<QabilahOrgItem[]> {
    const normCode = normalizeOrgCode(orgCode);
    const all = await loadKwardaCollection<QabilahOrgItem>('qabilah', forceRefresh);
    return all.filter((item) => normalizeOrgCode(item.orgCode) === normCode);
  },

  async saveQabilah(item: QabilahOrgItem): Promise<QabilahOrgItem> {
    const nowIso = new Date().toISOString();
    const cleanItem: QabilahOrgItem = normalizeItem<QabilahOrgItem>('qabilah', {
      ...item,
      orgCode: normalizeOrgCode(item.orgCode),
      jumlahAnggota: Math.max(0, Number(item.jumlahAnggota) || 0),
      updatedAt: nowIso,
      createdAt: item.createdAt || nowIso
    });

    updateApiUrlFromStorage();
    if (IS_API_VALID) {
      await ensureInitialSeedSyncedIfRemoteEmpty('qabilah');
      const res = await postSheetsApi({
        action: 'saveKwardaPtmaItem',
        type: 'qabilah',
        item: cleanData(cleanItem)
      });
      markTypeHasRemoteRows('qabilah');
      const saved = res?.item ? normalizeItem<QabilahOrgItem>('qabilah', res.item) : cleanItem;
      updateLocalCacheItem('qabilah', saved);
      invalidateKwardaCache('qabilah');
      broadcastKwardaUpdate('qabilah', saved.orgCode);
      return saved;
    }

    updateLocalCacheItem('qabilah', cleanItem);
    invalidateKwardaCache('qabilah');
    broadcastKwardaUpdate('qabilah', cleanItem.orgCode);
    return cleanItem;
  },

  async saveQabilahBatch(orgCode: string, items: QabilahOrgItem[]): Promise<QabilahOrgItem[]> {
    const normCode = normalizeOrgCode(orgCode);
    if (!Array.isArray(items) || items.length === 0) return [];

    const nowIso = new Date().toISOString();
    const baseTs = Date.now();
    const batchPayload: QabilahOrgItem[] = items.map((item, idx) =>
      cleanData(
        normalizeItem<QabilahOrgItem>('qabilah', {
          ...item,
          id: item.id || `qab-${normCode}-${baseTs}-${idx}`,
          orgCode: normCode,
          jumlahAnggota: Math.max(0, Number(item.jumlahAnggota) || 0),
          createdAt: item.createdAt || nowIso,
          updatedAt: nowIso
        })
      )
    );

    let savedList: QabilahOrgItem[] = batchPayload;

    updateApiUrlFromStorage();
    if (IS_API_VALID) {
      await ensureInitialSeedSyncedIfRemoteEmpty('qabilah');
      const res = await postSheetsApi({
        action: 'saveKwardaPtmaBatch',
        type: 'qabilah',
        items: batchPayload
      });
      markTypeHasRemoteRows('qabilah');
      if (Array.isArray(res?.items) && res.items.length > 0) {
        savedList = res.items.map((raw: any) => normalizeItem<QabilahOrgItem>('qabilah', raw));
      }
    }

    let fullList: QabilahOrgItem[] = [];
    try {
      fullList = safeStorageGet<QabilahOrgItem[]>(STORAGE_KEYS.qabilah, []);
      if (!Array.isArray(fullList)) fullList = [];
    } catch {
      fullList = [];
    }

    const savedMap = new Map<string, QabilahOrgItem>();
    savedList.forEach((s) => {
      savedMap.set(s.id, s);
      clearItemDeletedLocally(s.id);
    });

    const updatedFullList = fullList.map((existing) => savedMap.get(existing.id) || existing);
    savedList.forEach((s) => {
      if (!updatedFullList.some((x) => x.id === s.id)) {
        updatedFullList.push(s);
      }
    });

    safeStorageSet(STORAGE_KEYS.qabilah, updatedFullList);
    invalidateKwardaCache('qabilah');
    broadcastKwardaUpdate('qabilah', normCode);
    return savedList;
  },

  async deleteQabilah(id: string, orgCode: string): Promise<boolean> {
    updateApiUrlFromStorage();
    if (IS_API_VALID) {
      await ensureInitialSeedSyncedIfRemoteEmpty('qabilah', id);
      await postSheetsApi({ action: 'deleteKwardaPtmaItem', type: 'qabilah', id });
      markTypeHasRemoteRows('qabilah');
    }

    removeLocalCacheItem('qabilah', id);
    invalidateKwardaCache('qabilah');
    broadcastKwardaUpdate('qabilah', normalizeOrgCode(orgCode));
    return true;
  },

  async deleteQabilahBatch(
    ids: string[],
    orgCode: string,
    onProgress?: (done: number, total: number) => void
  ): Promise<{ deletedCount: number }> {
    const cleanIds = Array.from(new Set(ids.map((id) => String(id || '').trim()).filter(Boolean)));
    if (cleanIds.length === 0) return { deletedCount: 0 };

    const normCode = normalizeOrgCode(orgCode);
    const idSet = new Set(cleanIds);

    const removeIdsFromLocalCache = (targetIds: string[]) => {
      const targetSet = new Set(targetIds);
      let list: QabilahOrgItem[] = [];
      try {
        list = safeStorageGet<QabilahOrgItem[]>(STORAGE_KEYS.qabilah, []);
        if (!Array.isArray(list)) list = [];
      } catch {
        list = [];
      }
      list = list.filter((item) => !targetSet.has(item.id));
      safeStorageSet(STORAGE_KEYS.qabilah, list);
      targetIds.forEach((id) => markItemDeletedLocally(id));
    };

    updateApiUrlFromStorage();
    if (IS_API_VALID) {
      await ensureInitialSeedSyncedIfRemoteEmpty('qabilah');
      try {
        // Fast single-request batch deletion (requires updated Code.gs with deleteKwardaPtmaBatch)
        await postSheetsApi(
          { action: 'deleteKwardaPtmaBatch', type: 'qabilah', ids: cleanIds },
          25000
        );
        markTypeHasRemoteRows('qabilah');
        removeIdsFromLocalCache(cleanIds);
        onProgress?.(cleanIds.length, cleanIds.length);
      } catch (batchErr: any) {
        const msg = String(batchErr?.message || '');
        const isMissingBatchAction =
          msg.includes('belum tersedia') ||
          msg.includes('Action not found') ||
          msg.includes('deleteKwardaPtmaBatch');
        if (!isMissingBatchAction) {
          throw batchErr;
        }
        // Seamless realtime fallback for existing deployed Apps Script using deleteKwardaPtmaItem
        for (let i = 0; i < cleanIds.length; i++) {
          const targetId = cleanIds[i];
          await postSheetsApi({ action: 'deleteKwardaPtmaItem', type: 'qabilah', id: targetId });
          markTypeHasRemoteRows('qabilah');
          removeIdsFromLocalCache([targetId]);
          onProgress?.(i + 1, cleanIds.length);
        }
      }
    } else {
      removeIdsFromLocalCache(cleanIds);
      onProgress?.(cleanIds.length, cleanIds.length);
    }

    // Ensure any deleted IDs are cleared from local state even if partial
    let remaining: QabilahOrgItem[] = [];
    try {
      remaining = safeStorageGet<QabilahOrgItem[]>(STORAGE_KEYS.qabilah, []);
      if (Array.isArray(remaining)) {
        safeStorageSet(
          STORAGE_KEYS.qabilah,
          remaining.filter((item) => !idSet.has(item.id))
        );
      }
    } catch {}

    invalidateKwardaCache('qabilah');
    broadcastKwardaUpdate('qabilah', normCode);
    return { deletedCount: cleanIds.length };
  },

  // ---------------------------------------------------------------------------
  // KEGIATAN ORGANISASI (Kwarda & Qabilah PTMA)
  // ---------------------------------------------------------------------------
  async getKegiatanByOrg(orgCode: string, forceRefresh = false): Promise<KegiatanOrgItem[]> {
    const normCode = normalizeOrgCode(orgCode);
    const all = await loadKwardaCollection<KegiatanOrgItem>('kegiatan', forceRefresh);
    return all
      .filter((item) => normalizeOrgCode(item.orgCode) === normCode)
      .sort((a, b) => new Date(b.jadwal || 0).getTime() - new Date(a.jadwal || 0).getTime());
  },

  async saveKegiatan(item: KegiatanOrgItem): Promise<KegiatanOrgItem> {
    const nowIso = new Date().toISOString();
    const cleanItem: KegiatanOrgItem = normalizeItem<KegiatanOrgItem>('kegiatan', {
      ...item,
      orgCode: normalizeOrgCode(item.orgCode),
      updatedAt: nowIso,
      createdAt: item.createdAt || nowIso
    });

    updateApiUrlFromStorage();
    if (IS_API_VALID) {
      await ensureInitialSeedSyncedIfRemoteEmpty('kegiatan');
      const res = await postSheetsApi({
        action: 'saveKwardaPtmaItem',
        type: 'kegiatan',
        item: cleanData(cleanItem)
      });
      markTypeHasRemoteRows('kegiatan');
      const saved = res?.item ? normalizeItem<KegiatanOrgItem>('kegiatan', res.item) : cleanItem;
      updateLocalCacheItem('kegiatan', saved);
      invalidateKwardaCache('kegiatan');
      broadcastKwardaUpdate('kegiatan', saved.orgCode);
      return saved;
    }

    updateLocalCacheItem('kegiatan', cleanItem);
    invalidateKwardaCache('kegiatan');
    broadcastKwardaUpdate('kegiatan', cleanItem.orgCode);
    return cleanItem;
  },

  async deleteKegiatan(id: string, orgCode: string): Promise<boolean> {
    updateApiUrlFromStorage();
    if (IS_API_VALID) {
      await ensureInitialSeedSyncedIfRemoteEmpty('kegiatan', id);
      await postSheetsApi({ action: 'deleteKwardaPtmaItem', type: 'kegiatan', id });
      markTypeHasRemoteRows('kegiatan');
    }

    removeLocalCacheItem('kegiatan', id);
    invalidateKwardaCache('kegiatan');
    broadcastKwardaUpdate('kegiatan', normalizeOrgCode(orgCode));
    return true;
  },

  // ---------------------------------------------------------------------------
  // MATERI KWARDA / PTMA
  // ---------------------------------------------------------------------------
  async getAllMateri(forceRefresh = false): Promise<MateriOrgItem[]> {
    const all = await loadKwardaCollection<MateriOrgItem>('materi', forceRefresh);
    return [...all].sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
  },

  async getMateriByOrg(orgCode: string, forceRefresh = false): Promise<MateriOrgItem[]> {
    const normCode = normalizeOrgCode(orgCode);
    const all = await loadKwardaCollection<MateriOrgItem>('materi', forceRefresh);
    return all
      .filter((item) => normalizeOrgCode(item.orgCode) === normCode)
      .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
  },

  async addOrUpdateMateri(item: MateriOrgItem): Promise<MateriOrgItem> {
    const nowIso = new Date().toISOString();
    const normOrgCode = normalizeOrgCode(item.orgCode);
    const resolvedId = item.id || `mat-${normOrgCode}-${Date.now()}`;
    const resolvedStatus: MateriApprovalStatus = normalizeMateriApprovalStatus(
      item.approvalStatus,
      item.id ? 'pending' : 'pending'
    );
    const cleanItem: MateriOrgItem = normalizeItem<MateriOrgItem>('materi', {
      ...item,
      id: resolvedId,
      orgCode: normOrgCode,
      approvalStatus: resolvedStatus,
      approvedAt: resolvedStatus === 'approved' ? (item.approvedAt || nowIso) : '',
      approvedBy: resolvedStatus === 'approved' ? (item.approvedBy || '') : '',
      rejectionNote: resolvedStatus === 'rejected' ? (item.rejectionNote || '') : '',
      updatedAt: nowIso,
      createdAt: item.createdAt || nowIso
    });

    // Save overlay so status is preserved immediately and even prior to Apps Script redeployment
    setMateriApprovalOverlay(cleanItem.id, {
      approvalStatus: cleanItem.approvalStatus || 'pending',
      approvedAt: cleanItem.approvedAt,
      approvedBy: cleanItem.approvedBy,
      rejectionNote: cleanItem.rejectionNote,
      updatedAt: nowIso
    });

    const payloadForSheets = cleanData({
      ...cleanItem,
      approvalStatus: cleanItem.approvalStatus || 'pending',
      approvedAt: cleanItem.approvedAt || '',
      approvedBy: cleanItem.approvedBy || '',
      rejectionNote: cleanItem.rejectionNote || ''
    });

    updateApiUrlFromStorage();
    if (IS_API_VALID) {
      await ensureInitialSeedSyncedIfRemoteEmpty('materi');
      const res = await postSheetsApi({
        action: 'saveKwardaPtmaItem',
        type: 'materi',
        item: payloadForSheets
      });
      markTypeHasRemoteRows('materi');
      const remoteItem = res?.item || {};
      const hasRemoteApproval =
        remoteItem.approvalStatus === 'pending' ||
        remoteItem.approvalStatus === 'approved' ||
        remoteItem.approvalStatus === 'rejected';
      const saved = res?.item
        ? normalizeItem<MateriOrgItem>('materi', {
            ...remoteItem,
            approvalStatus: hasRemoteApproval ? remoteItem.approvalStatus : cleanItem.approvalStatus,
            approvedAt: hasRemoteApproval ? remoteItem.approvedAt : cleanItem.approvedAt,
            approvedBy: hasRemoteApproval ? remoteItem.approvedBy : cleanItem.approvedBy,
            rejectionNote: hasRemoteApproval ? remoteItem.rejectionNote : cleanItem.rejectionNote
          })
        : cleanItem;
      updateLocalCacheItem('materi', saved);
      invalidateKwardaCache('materi');
      broadcastKwardaUpdate('materi', saved.orgCode);
      return saved;
    }

    updateLocalCacheItem('materi', cleanItem);
    invalidateKwardaCache('materi');
    broadcastKwardaUpdate('materi', cleanItem.orgCode);
    return cleanItem;
  },

  async updateMateriApprovalStatus(
    id: string,
    orgCode: string,
    status: MateriApprovalStatus,
    options?: { approvedBy?: string; rejectionNote?: string }
  ): Promise<MateriOrgItem | null> {
    const all = await this.getAllMateri(false);
    const existing = all.find((item) => item.id === id);
    if (!existing) return null;

    const nowIso = new Date().toISOString();
    const updated: MateriOrgItem = {
      ...existing,
      orgCode: normalizeOrgCode(existing.orgCode || orgCode),
      approvalStatus: status,
      approvedAt: status === 'approved' ? nowIso : '',
      approvedBy: status === 'approved' ? (options?.approvedBy || 'Admin SATU HW') : '',
      rejectionNote: status === 'rejected' ? String(options?.rejectionNote || '').trim() : '',
      updatedAt: nowIso
    };

    return this.addOrUpdateMateri(updated);
  },

  async deleteMateri(id: string, orgCode: string): Promise<boolean> {
    updateApiUrlFromStorage();
    if (IS_API_VALID) {
      await ensureInitialSeedSyncedIfRemoteEmpty('materi', id);
      await postSheetsApi({ action: 'deleteKwardaPtmaItem', type: 'materi', id });
      markTypeHasRemoteRows('materi');
    }

    clearMateriApprovalOverlay(id);
    removeLocalCacheItem('materi', id);
    invalidateKwardaCache('materi');
    broadcastKwardaUpdate('materi', normalizeOrgCode(orgCode));
    return true;
  },

  // ---------------------------------------------------------------------------
  // SUMMARY METRICS & MONITORING
  // ---------------------------------------------------------------------------
  async getAllSummaryStats(forceRefresh = false): Promise<{
    totalKwarda: number;
    totalQabilahPtma: number;
    totalQabilahCount: number;
    totalAnggotaCount: number;
    totalPengurusCount: number;
    totalDewanSugliCount: number;
    totalKegiatanCount: number;
    totalMateriCount: number;
    items: KwardaPtmaSummaryItem[];
  }> {
    const masterList = getKwardaPtmaMasterList();
    const batchRemote = await fetchRemoteAllTypes(forceRefresh);

    const resolveList = async <T extends { id: string }>(
      type: KwardaPtmaCollectionType
    ): Promise<T[]> => {
      if (batchRemote) {
        return resolveAuthoritativeList<T>(type, batchRemote[type]);
      }
      return loadKwardaCollection<T>(type, forceRefresh);
    };

    const [pengurusList, sugliList, qabilahList, kegiatanList, materiList] = await Promise.all([
      resolveList<PengurusOrgItem>('pengurus'),
      resolveList<DewanSugliOrgItem>('sugli'),
      resolveList<QabilahOrgItem>('qabilah'),
      resolveList<KegiatanOrgItem>('kegiatan'),
      resolveList<MateriOrgItem>('materi')
    ]);

    const pengurusMap = new Map<string, number>();
    pengurusList.forEach((p) => {
      const code = normalizeOrgCode(p.orgCode);
      pengurusMap.set(code, (pengurusMap.get(code) || 0) + 1);
    });

    const sugliMap = new Map<string, number>();
    sugliList.forEach((s) => {
      const code = normalizeOrgCode(s.orgCode);
      sugliMap.set(code, (sugliMap.get(code) || 0) + 1);
    });

    const qabilahCountMap = new Map<string, number>();
    const qabilahAnggotaMap = new Map<string, number>();
    qabilahList.forEach((q) => {
      const code = normalizeOrgCode(q.orgCode);
      qabilahCountMap.set(code, (qabilahCountMap.get(code) || 0) + 1);
      qabilahAnggotaMap.set(code, (qabilahAnggotaMap.get(code) || 0) + (Number(q.jumlahAnggota) || 0));
    });

    const kegiatanMap = new Map<string, number>();
    kegiatanList.forEach((k) => {
      const code = normalizeOrgCode(k.orgCode);
      kegiatanMap.set(code, (kegiatanMap.get(code) || 0) + 1);
    });

    const materiMap = new Map<string, number>();
    materiList.forEach((m) => {
      const code = normalizeOrgCode(m.orgCode);
      materiMap.set(code, (materiMap.get(code) || 0) + 1);
    });

    let totalQabilahCount = 0;
    let totalAnggotaCount = 0;
    let totalPengurusCount = 0;
    let totalDewanSugliCount = 0;
    let totalKegiatanCount = 0;
    let totalMateriCount = 0;

    const items: KwardaPtmaSummaryItem[] = masterList.map((entity) => {
      const code = normalizeOrgCode(entity.code);
      const tQabilah = entity.type === 'Kwarda' ? qabilahCountMap.get(code) || 0 : 0;
      const tAnggota = entity.type === 'Kwarda' ? qabilahAnggotaMap.get(code) || 0 : 0;
      const tPengurus = pengurusMap.get(code) || 0;
      const tSugli = sugliMap.get(code) || 0;
      const tKegiatan = kegiatanMap.get(code) || 0;
      const tMateri = materiMap.get(code) || 0;

      totalQabilahCount += tQabilah;
      totalAnggotaCount += tAnggota;
      totalPengurusCount += tPengurus;
      totalDewanSugliCount += tSugli;
      totalKegiatanCount += tKegiatan;
      totalMateriCount += tMateri;

      return {
        code: entity.code,
        name: entity.name,
        type: entity.type,
        kodeWilayah: entity.kodeWilayah,
        order: entity.order,
        totalQabilah: tQabilah,
        totalAnggota: tAnggota,
        totalPengurus: tPengurus,
        totalDewanSugli: tSugli,
        totalKegiatan: tKegiatan,
        totalMateri: tMateri
      };
    });

    return {
      totalKwarda: 35,
      totalQabilahPtma: 23,
      totalQabilahCount,
      totalAnggotaCount,
      totalPengurusCount,
      totalDewanSugliCount,
      totalKegiatanCount,
      totalMateriCount,
      items
    };
  },

  async exportAllCollections(forceRefresh = false): Promise<{
    profil: ProfilOrgItem[];
    pengurus: PengurusOrgItem[];
    sugli: DewanSugliOrgItem[];
    qabilah: QabilahOrgItem[];
    kegiatan: KegiatanOrgItem[];
    materi: MateriOrgItem[];
  }> {
    const batch = await fetchRemoteAllTypes(forceRefresh).catch(() => null);
    const [profil, pengurus, sugli, qabilah, kegiatan, materi] = await Promise.all([
      batch
        ? Promise.resolve(resolveAuthoritativeList<ProfilOrgItem>('profil', batch.profil))
        : loadKwardaCollection<ProfilOrgItem>('profil', forceRefresh),
      batch
        ? Promise.resolve(resolveAuthoritativeList<PengurusOrgItem>('pengurus', batch.pengurus))
        : loadKwardaCollection<PengurusOrgItem>('pengurus', forceRefresh),
      batch
        ? Promise.resolve(resolveAuthoritativeList<DewanSugliOrgItem>('sugli', batch.sugli))
        : loadKwardaCollection<DewanSugliOrgItem>('sugli', forceRefresh),
      batch
        ? Promise.resolve(resolveAuthoritativeList<QabilahOrgItem>('qabilah', batch.qabilah))
        : loadKwardaCollection<QabilahOrgItem>('qabilah', forceRefresh),
      batch
        ? Promise.resolve(resolveAuthoritativeList<KegiatanOrgItem>('kegiatan', batch.kegiatan))
        : loadKwardaCollection<KegiatanOrgItem>('kegiatan', forceRefresh),
      batch
        ? Promise.resolve(resolveAuthoritativeList<MateriOrgItem>('materi', batch.materi))
        : loadKwardaCollection<MateriOrgItem>('materi', forceRefresh),
    ]);
    return { profil, pengurus, sugli, qabilah, kegiatan, materi };
  },

  async restoreAllCollections(
    data: Partial<{
      profil: ProfilOrgItem[];
      pengurus: PengurusOrgItem[];
      sugli: DewanSugliOrgItem[];
      qabilah: QabilahOrgItem[];
      kegiatan: KegiatanOrgItem[];
      materi: MateriOrgItem[];
    }>,
    options: { syncToCloud?: boolean } = {}
  ): Promise<void> {
    const types: KwardaPtmaCollectionType[] = ['profil', 'pengurus', 'sugli', 'qabilah', 'kegiatan', 'materi'];
    safeStorageSet(DELETED_STORAGE_KEY, {});
    for (const type of types) {
      const rawList = Array.isArray((data as any)?.[type]) ? (data as any)[type] : [];
      const normalized = rawList
        .filter((item: any) => item && typeof item === 'object' && item.id)
        .map((item: any) => normalizeItem<any>(type, item));
      safeStorageSet(STORAGE_KEYS[type], normalized);
      invalidateKwardaCache(type);
      if (options.syncToCloud !== false && IS_API_VALID && normalized.length > 0) {
        try {
          await postSheetsApi({
            action: 'saveKwardaPtmaBatch',
            type,
            items: normalized.map((n: any) => cleanData(n)),
          });
          markTypeHasRemoteRows(type);
        } catch (err) {
          console.warn(`[KwardaPTMA] Restore sync warning for ${type}:`, err);
        }
      }
      broadcastKwardaUpdate(type);
    }
  }
};
