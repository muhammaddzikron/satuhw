export type EsuratKlasifikasiCode =
  | 'A'
  | 'B'
  | 'C'
  | 'D'
  | 'E'
  | 'F'
  | 'G'
  | 'H'
  | 'I'
  | 'K';

export type EsuratKodeKhusus =
  | 'SK'
  | 'INS'
  | 'EDR'
  | 'MLM/PENG'
  | 'TGS'
  | 'KET'
  | 'REK'
  | 'UND'
  | 'PRM'
  | 'LPR'
  | 'UMUM';

export type EsuratKeluarStatus = 'draft' | 'terbit' | 'arsip';

export type EsuratPengajuanStatus =
  | 'Menunggu Verifikasi'
  | 'Sedang Diproses'
  | 'Perlu Perbaikan'
  | 'Disetujui'
  | 'Ditolak'
  | 'Surat Terbit'
  | 'Selesai';

export type EsuratJenisPengajuan =
  | 'Surat Keputusan'
  | 'Surat Tugas'
  | 'Surat Keterangan'
  | 'Surat Rekomendasi'
  | 'Surat Permohonan'
  | 'Surat Undangan'
  | 'Surat lainnya';

export type EsuratTargetScope = 'all' | 'kwarda' | 'ptma' | 'selected';

export type EsuratOrgType = 'Kwarda' | 'Qabilah PTMA';

export type EsuratLogAction =
  | 'CREATE'
  | 'UPDATE'
  | 'DELETE'
  | 'PUBLISH'
  | 'ARCHIVE'
  | 'APPROVE'
  | 'REJECT'
  | 'REQUEST_REVISION'
  | 'RESUBMIT'
  | 'ISSUE_NUMBER'
  | 'COMPLETE'
  | 'DISTRIBUTE'
  | 'READ'
  | 'CONFIG_UPDATE'
  | 'EXPORT';

export interface EsuratHistoryEntry {
  timestamp: string;
  actor_id: string;
  actor_name: string;
  actor_role: string;
  action: string;
  status?: string;
  note?: string;
}

export interface EsuratMasuk {
  id: string;
  nomor_surat: string;
  tanggal_surat: string;
  tanggal_diterima: string;
  pengirim: string;
  perihal: string;
  jenis_surat: string;
  klasifikasi: EsuratKlasifikasiCode;
  tahun: number;
  org_code_terkait: string;
  org_name_terkait: string;
  ringkasan: string;
  catatan: string;
  drive_url: string;
  drive_file_name: string;
  status_arsip: 'aktif' | 'arsip';
  created_by_id: string;
  created_by_name: string;
  created_at: string;
  updated_at: string;
  updated_by: string;
}

export interface EsuratKeluar {
  id: string;
  nomor_surat: string;
  nomor_urut: number;
  kode_surat: EsuratKodeKhusus;
  kode_wilayah: string;
  klasifikasi: EsuratKlasifikasiCode;
  bulan_romawi: string;
  tahun: number;
  tanggal_surat: string;
  tujuan: string;
  org_code_terkait: string;
  org_name_terkait: string;
  perihal: string;
  jenis_surat: string;
  ringkasan: string;
  catatan: string;
  drive_url: string;
  drive_file_name: string;
  status: EsuratKeluarStatus;
  pengajuan_id: string;
  nomor_terkunci: boolean;
  history: EsuratHistoryEntry[];
  created_by_id: string;
  created_by_name: string;
  published_at: string;
  published_by: string;
  created_at: string;
  updated_at: string;
  updated_by: string;
}

export interface EsuratPengajuan {
  id: string;
  nomor_pengajuan: string;
  org_code: string;
  org_name: string;
  org_type: EsuratOrgType;
  pemohon_id: string;
  pemohon_nama: string;
  pemohon_jabatan: string;
  pemohon_whatsapp: string;
  pemohon_email: string;
  jenis_surat: EsuratJenisPengajuan;
  klasifikasi: EsuratKlasifikasiCode;
  perihal: string;
  tujuan: string;
  alasan: string;
  tanggal_kebutuhan: string;
  dokumen_pendukung_catatan: string;
  dokumen_pendukung_url: string;
  status: EsuratPengajuanStatus;
  catatan_admin: string;
  alasan_penolakan: string;
  nomor_surat_terbit: string;
  tanggal_surat_terbit: string;
  surat_keluar_id: string;
  file_hasil_drive_url: string;
  tahun: number;
  history: EsuratHistoryEntry[];
  created_at: string;
  updated_at: string;
  updated_by: string;
}

export interface EsuratDistribusi {
  id: string;
  surat_keluar_id: string;
  nomor_surat: string;
  judul_surat: string;
  perihal: string;
  kategori: string;
  klasifikasi: EsuratKlasifikasiCode;
  tanggal_surat: string;
  tahun: number;
  catatan: string;
  drive_url: string;
  drive_file_name: string;
  target_scope: EsuratTargetScope;
  target_org_codes: string[];
  target_org_names: string[];
  total_penerima: number;
  distributed_by_id: string;
  distributed_by_name: string;
  distributed_at: string;
  created_at: string;
  updated_at: string;
}

export interface EsuratPenerima {
  id: string;
  distribusi_id: string;
  surat_keluar_id: string;
  nomor_surat: string;
  org_code: string;
  org_name: string;
  org_type: EsuratOrgType;
  is_read: boolean;
  read_at: string;
  read_by_id: string;
  read_by_name: string;
  created_at: string;
  updated_at: string;
}

export interface EsuratKonfigurasi {
  id: string;
  nama_instansi: string;
  kode_wilayah: string;
  format_nomor: string;
  tahun_aktif: number;
  nomor_urut_terakhir: number;
  nomor_urut_per_tahun: Record<string, number>;
  nomor_urut_pengajuan_terakhir: number;
  folder_drive_utama_url: string;
  folder_drive_masuk_url: string;
  folder_drive_keluar_url: string;
  folder_drive_pengajuan_url: string;
  catatan_konfigurasi: string;
  updated_at: string;
  updated_by: string;
}

export interface EsuratLog {
  id: string;
  entity_type: 'masuk' | 'keluar' | 'pengajuan' | 'distribusi' | 'penerima' | 'konfigurasi' | 'laporan';
  entity_id: string;
  nomor_referensi: string;
  org_code: string;
  action: EsuratLogAction;
  summary: string;
  detail: string;
  actor_id: string;
  actor_name: string;
  actor_role: string;
  created_at: string;
}

export interface EsuratBundle {
  masuk: EsuratMasuk[];
  keluar: EsuratKeluar[];
  pengajuan: EsuratPengajuan[];
  distribusi: EsuratDistribusi[];
  penerima: EsuratPenerima[];
  konfigurasi: EsuratKonfigurasi;
  logs: EsuratLog[];
}

export const ESURAT_FIELD_LIMITS = {
  ID_MAX: 160,
  NOMOR_MAX: 100,
  TITLE_MAX: 240,
  NAME_MAX: 160,
  URL_MAX: 1000,
  SHORT_MAX: 120,
  TEXT_MAX: 2000,
  NOTE_MAX: 1500,
  EMAIL_MAX: 160,
  PHONE_MAX: 40,
  DATE_MAX: 64,
  HISTORY_MAX: 50,
  RECIPIENTS_MAX: 100,
} as const;

export const ESURAT_KLASIFIKASI_LIST: Array<{
  code: EsuratKlasifikasiCode;
  label: string;
  description: string;
}> = [
  { code: 'A', label: 'A – Organisasi', description: 'Pengesahan, Organisasi, Pimpinan' },
  { code: 'B', label: 'B – Personalia', description: 'Personalia, Kepengurusan, Pengangkatan' },
  { code: 'C', label: 'C – Permusyawaratan', description: 'Permusyawaratan, undangan, utusan, sidang' },
  { code: 'D', label: 'D – Laporan', description: 'Laporan kegiatan dan pelaporan organisasi' },
  { code: 'E', label: 'E – Instruksi & Pedoman', description: 'Instruksi, maklumat, pengumuman, tuntunan, pedoman, seruan' },
  { code: 'F', label: 'F – Inventaris', description: 'Inventaris & perlengkapan' },
  { code: 'G', label: 'G – Keuangan', description: 'Keuangan & harta milik' },
  { code: 'H', label: 'H – Hubungan Keluar', description: 'Hubungan keluar/pemerintah/organisasi lain' },
  { code: 'I', label: 'I – Muhammadiyah & Ortom', description: 'Keluarga besar Muhammadiyah & Ortom' },
  { code: 'K', label: 'K – Lain-lain', description: 'Surat lain-lain di luar kategori A–I' },
];

export const ESURAT_KODE_KHUSUS_LIST: Array<{
  code: EsuratKodeKhusus;
  label: string;
  defaultKlasifikasi: EsuratKlasifikasiCode;
}> = [
  { code: 'SK', label: 'SK – Surat Keputusan', defaultKlasifikasi: 'A' },
  { code: 'INS', label: 'INS – Surat Instruksi', defaultKlasifikasi: 'E' },
  { code: 'EDR', label: 'EDR – Surat Edaran', defaultKlasifikasi: 'E' },
  { code: 'MLM/PENG', label: 'MLM/PENG – Maklumat / Pengumuman', defaultKlasifikasi: 'E' },
  { code: 'TGS', label: 'TGS – Surat Tugas', defaultKlasifikasi: 'B' },
  { code: 'KET', label: 'KET – Surat Keterangan', defaultKlasifikasi: 'B' },
  { code: 'REK', label: 'REK – Surat Rekomendasi', defaultKlasifikasi: 'H' },
  { code: 'UND', label: 'UND – Surat Undangan', defaultKlasifikasi: 'C' },
  { code: 'PRM', label: 'PRM – Surat Permohonan', defaultKlasifikasi: 'H' },
  { code: 'LPR', label: 'LPR – Surat Laporan', defaultKlasifikasi: 'D' },
  { code: 'UMUM', label: 'UMUM – Surat Umum', defaultKlasifikasi: 'K' },
];

export const ESURAT_JENIS_PENGAJUAN_LIST: EsuratJenisPengajuan[] = [
  'Surat Keputusan',
  'Surat Tugas',
  'Surat Keterangan',
  'Surat Rekomendasi',
  'Surat Permohonan',
  'Surat Undangan',
  'Surat lainnya',
];

export const ESURAT_PENGAJUAN_STATUS_LIST: EsuratPengajuanStatus[] = [
  'Menunggu Verifikasi',
  'Sedang Diproses',
  'Perlu Perbaikan',
  'Disetujui',
  'Ditolak',
  'Surat Terbit',
  'Selesai',
];

export const ESURAT_PENGAJUAN_STATUS_META: Record<
  EsuratPengajuanStatus,
  { badgeClass: string; dotClass: string; description: string }
> = {
  'Menunggu Verifikasi': {
    badgeClass: 'bg-slate-100 text-slate-700 border-slate-200',
    dotClass: 'bg-slate-500',
    description: 'Menunggu pemeriksaan awal admin Kwarwil.',
  },
  'Sedang Diproses': {
    badgeClass: 'bg-sky-50 text-sky-700 border-sky-200',
    dotClass: 'bg-sky-500',
    description: 'Sedang diproses oleh kesekretariatan Kwarwil.',
  },
  'Perlu Perbaikan': {
    badgeClass: 'bg-orange-50 text-orange-700 border-orange-200',
    dotClass: 'bg-orange-500',
    description: 'Perlu revisi sesuai catatan admin sebelum diproses kembali.',
  },
  Disetujui: {
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    dotClass: 'bg-emerald-500',
    description: 'Pengajuan disetujui, menunggu penerbitan surat resmi.',
  },
  Ditolak: {
    badgeClass: 'bg-rose-50 text-rose-700 border-rose-200',
    dotClass: 'bg-rose-500',
    description: 'Pengajuan ditolak sesuai alasan yang tertera.',
  },
  'Surat Terbit': {
    badgeClass: 'bg-teal-50 text-teal-800 border-teal-200',
    dotClass: 'bg-teal-600',
    description: 'Surat resmi telah terbit dan siap diunduh.',
  },
  Selesai: {
    badgeClass: 'bg-emerald-100 text-emerald-800 border-emerald-300',
    dotClass: 'bg-emerald-600',
    description: 'Proses pengajuan surat telah selesai.',
  },
};

export const ESURAT_TARGET_SCOPE_LABELS: Record<EsuratTargetScope, string> = {
  all: 'Semua Kwarda & Qabilah PTMA',
  kwarda: 'Semua Kwarda',
  ptma: 'Semua Qabilah PTMA',
  selected: 'Organisasi Terpilih',
};

export const ESURAT_ROMAN_MONTHS = [
  'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII',
] as const;

export const DEFAULT_ESURAT_FORMAT = '{NO}/{KODE}.Kwarwil-{WILAYAH}/{KLAS}/{BLN}/{THN}';

export function createDefaultEsuratKonfigurasi(): EsuratKonfigurasi {
  const year = new Date().getFullYear();
  return {
    id: 'default',
    nama_instansi: 'Kwartir Wilayah Gerakan Kepanduan Hizbul Wathan Jawa Tengah',
    kode_wilayah: 'JTG',
    format_nomor: DEFAULT_ESURAT_FORMAT,
    tahun_aktif: year,
    nomor_urut_terakhir: 0,
    nomor_urut_per_tahun: {},
    nomor_urut_pengajuan_terakhir: 0,
    folder_drive_utama_url: '',
    folder_drive_masuk_url: '',
    folder_drive_keluar_url: '',
    folder_drive_pengajuan_url: '',
    catatan_konfigurasi: 'Sistem penomoran menggunakan input manual oleh Admin Kwarwil. Kode wilayah bersifat dinamis dan dapat diubah oleh Super Admin sesuai ketetapan resmi.',
    updated_at: new Date().toISOString(),
    updated_by: 'Sistem SATU HW',
  };
}

export function normalizeEsuratOrgCode(code?: string | number | null): string {
  const raw = String(code ?? '').trim();
  if (!raw) return '';
  if (/^\d+$/.test(raw)) return raw.padStart(2, '0');
  return raw.toUpperCase();
}

export function getEsuratOrgCodeVariants(code?: string | number | null): string[] {
  const raw = String(code ?? '').trim();
  if (!raw) return [];
  const norm = normalizeEsuratOrgCode(raw);
  const set = new Set<string>([raw, norm]);
  if (/^\d+$/.test(raw)) {
    set.add(String(parseInt(raw, 10)));
  }
  return Array.from(set).filter(Boolean);
}

/**
 * Parses single or comma/semicolon/pipe-separated organization codes (or string array)
 * into a deduplicated list of normalized org codes.
 * Fully backward-compatible with legacy single-code strings like "02" or "36".
 */
export function parseEsuratOrgCodes(raw?: string | string[] | null): string[] {
  if (!raw) return [];
  const parts: string[] = Array.isArray(raw)
    ? raw.map((item) => String(item ?? ''))
    : String(raw)
        .trim()
        .replace(/^\[|\]$/g, '')
        .split(/[,;|]+/);
  const seen = new Set<string>();
  const out: string[] = [];
  for (const part of parts) {
    const cleaned = part.replace(/^["'\s]+|["'\s]+$/g, '');
    const norm = normalizeEsuratOrgCode(cleaned);
    if (norm && !seen.has(norm)) {
      seen.add(norm);
      out.push(norm);
    }
  }
  return out;
}

/**
 * Joins normalized organization codes into a canonical storage string
 * ("" when empty, "02" for 1 org, "01,02,36" for multiple orgs).
 */
export function formatEsuratOrgCodes(codes?: string[] | string | null): string {
  return parseEsuratOrgCodes(codes).join(',');
}

export function monthToRoman(month1to12: number): string {
  const idx = Math.max(1, Math.min(12, Math.floor(month1to12 || 1))) - 1;
  return ESURAT_ROMAN_MONTHS[idx] || 'I';
}

export function parseDateParts(dateStr?: string): { year: number; month: number; day: number } {
  const fallback = new Date();
  if (!dateStr) {
    return { year: fallback.getFullYear(), month: fallback.getMonth() + 1, day: fallback.getDate() };
  }
  const isoMatch = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(dateStr).trim());
  if (isoMatch) {
    return {
      year: Number(isoMatch[1]) || fallback.getFullYear(),
      month: Math.max(1, Math.min(12, Number(isoMatch[2]) || 1)),
      day: Math.max(1, Math.min(31, Number(isoMatch[3]) || 1)),
    };
  }
  const parsed = new Date(dateStr);
  if (!Number.isNaN(parsed.getTime())) {
    return { year: parsed.getFullYear(), month: parsed.getMonth() + 1, day: parsed.getDate() };
  }
  return { year: fallback.getFullYear(), month: fallback.getMonth() + 1, day: fallback.getDate() };
}

export function formatOfficialLetterNumber(params: {
  seq: number;
  kodeSurat: string;
  kodeWilayah: string;
  klasifikasi: string;
  tanggalSurat?: string;
  tahun?: number;
  formatTemplate?: string;
}): string {
  const parts = parseDateParts(params.tanggalSurat);
  const year = params.tahun && params.tahun > 1900 ? params.tahun : parts.year;
  const romanMonth = monthToRoman(parts.month);
  const paddedNo = String(Math.max(0, Math.floor(params.seq || 0))).padStart(3, '0');
  const kode = String(params.kodeSurat || 'SK').trim().toUpperCase();
  const wilayah = String(params.kodeWilayah || 'JTG').trim();
  const klas = String(params.klasifikasi || 'A').trim().toUpperCase();
  const tpl = (params.formatTemplate || DEFAULT_ESURAT_FORMAT).trim() || DEFAULT_ESURAT_FORMAT;

  return tpl
    .replace(/\{NO\}/g, paddedNo)
    .replace(/\{KODE\}/g, kode)
    .replace(/\{WILAYAH\}/g, wilayah)
    .replace(/\{KLAS\}/g, klas)
    .replace(/\{BLN\}/g, romanMonth)
    .replace(/\{THN\}/g, String(year));
}

export function generatePengajuanNumber(seq: number, orgCode: string, date = new Date()): string {
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const cleanCode = String(orgCode || '00').replace(/[^a-zA-Z0-9]/g, '').toUpperCase().padStart(2, '0').slice(0, 6);
  const paddedSeq = String(Math.max(1, Math.floor(seq || 1))).padStart(4, '0');
  return `AJU-${yyyy}${mm}-${cleanCode}-${paddedSeq}`;
}

export function isValidSafeHttpUrl(url?: string): boolean {
  if (!url) return false;
  const trimmed = url.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function formatEsuratDate(dateStr?: string, includeTime = false): string {
  if (!dateStr) return '-';
  const clean = String(dateStr).trim();
  if (/^\d{4}$/.test(clean)) return clean;
  const d = new Date(clean);
  if (Number.isNaN(d.getTime())) return clean;
  const options: Intl.DateTimeFormatOptions = includeTime
    ? { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }
    : { day: '2-digit', month: 'short', year: 'numeric' };
  return d.toLocaleDateString('id-ID', options);
}

export function getTodayIsoDate(): string {
  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export function mapJenisPengajuanToKodeKhusus(jenis: EsuratJenisPengajuan): {
  kode: EsuratKodeKhusus;
  klasifikasi: EsuratKlasifikasiCode;
} {
  switch (jenis) {
    case 'Surat Keputusan':
      return { kode: 'SK', klasifikasi: 'A' };
    case 'Surat Tugas':
      return { kode: 'TGS', klasifikasi: 'B' };
    case 'Surat Keterangan':
      return { kode: 'KET', klasifikasi: 'B' };
    case 'Surat Rekomendasi':
      return { kode: 'REK', klasifikasi: 'H' };
    case 'Surat Permohonan':
      return { kode: 'PRM', klasifikasi: 'H' };
    case 'Surat Undangan':
      return { kode: 'UND', klasifikasi: 'C' };
    default:
      return { kode: 'UMUM', klasifikasi: 'K' };
  }
}

export function getGoogleDriveDownloadUrl(rawUrl?: string): string {
  if (!rawUrl || !isValidSafeHttpUrl(rawUrl)) return '';
  const trimmed = rawUrl.trim();
  const fileMatch = /drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/.exec(trimmed);
  if (fileMatch && fileMatch[1]) {
    return `https://drive.google.com/uc?export=download&id=${fileMatch[1]}`;
  }
  const idMatch = /[?&]id=([a-zA-Z0-9_-]+)/.exec(trimmed);
  if (trimmed.includes('drive.google.com') && idMatch && idMatch[1]) {
    return `https://drive.google.com/uc?export=download&id=${idMatch[1]}`;
  }
  return trimmed;
}

export function extractGoogleDriveFolderId(rawUrl?: string): string {
  if (!rawUrl) return '';
  const trimmed = String(rawUrl).trim();
  if (!trimmed) return '';
  const folderMatch = /drive\.google\.com\/(?:drive\/(?:u\/\d+\/)?)?folders\/([a-zA-Z0-9_-]+)/.exec(trimmed);
  if (folderMatch && folderMatch[1]) {
    return folderMatch[1];
  }
  const idMatch = /[?&]id=([a-zA-Z0-9_-]+)/.exec(trimmed);
  if (trimmed.includes('drive.google.com') && idMatch && idMatch[1]) {
    return idMatch[1];
  }
  return '';
}

