import { DEFAULT_MEDKOM_WA, normalizeWhatsAppPhone } from '../utils/roleUpgradeConfig';

export type SongGenre = 'Pop Rock' | 'Pop Slow' | 'Lagu Anak';

export type VocalistType = 'Perempuan' | 'Laki-laki' | 'Duet';

export type SongOrderStatus =
  | 'pesanan_baru'
  | 'menunggu_donasi'
  | 'donasi_dikonfirmasi'
  | 'sedang_diproses'
  | 'selesai'
  | 'ditolak_dibatalkan';

export type SongPaymentStatus =
  | 'menunggu_donasi'
  | 'donasi_dikonfirmasi'
  | 'belum_tersedia'
  | 'dibatalkan';

export interface SongStatusHistoryEntry {
  order_status: SongOrderStatus;
  payment_status: SongPaymentStatus;
  note: string;
  changed_by: string;
  changed_at: string;
}

export interface SongRequestRecord {
  id: string;
  order_number: string;
  user_id: string;
  member_name: string;
  member_number: string;
  member_email: string;
  member_phone: string;
  kwarda_qabilah: string;
  song_genre: SongGenre;
  vocalist_type: VocalistType;
  song_title: string;
  song_description: string;
  additional_notes: string;
  donation_amount: number | null;
  bank_name_snapshot: string;
  account_number_snapshot: string;
  account_holder_snapshot: string;
  payment_instruction_snapshot: string;
  donation_available_snapshot: boolean;
  payment_status: SongPaymentStatus;
  order_status: SongOrderStatus;
  admin_notes: string;
  status_history: SongStatusHistoryEntry[];
  created_at: string;
  updated_at: string;
  updated_by: string;
}

export interface SongDonationSetting {
  id: string;
  bank_name: string;
  account_number: string;
  account_holder: string;
  donation_amount: number | null;
  payment_instruction: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
  updated_by: string;
}

export interface CreateSongRequestInput {
  song_genre: SongGenre;
  vocalist_type: VocalistType;
  song_title?: string;
  song_description?: string;
  additional_notes?: string;
  donation_amount?: number | null;
}

export interface UpdateSongRequestAdminInput {
  order_status: SongOrderStatus;
  payment_status: SongPaymentStatus;
  admin_notes: string;
}

export interface SaveDonationSettingInput {
  id?: string;
  bank_name: string;
  account_number: string;
  account_holder: string;
  donation_amount: number | null;
  payment_instruction: string;
  is_active: boolean;
}

export const SONG_GENRE_OPTIONS: Array<{
  value: SongGenre;
  title: string;
  subtitle: string;
  hint: string;
}> = [
  {
    value: 'Pop Rock',
    title: 'Pop Rock',
    subtitle: 'Energik, gagah & penuh semangat',
    hint: 'Cocok untuk mars kegiatan, kemah akbar, semangat kepanduan, atau anthem Qabilah.',
  },
  {
    value: 'Pop Slow',
    title: 'Pop Slow',
    subtitle: 'Hangat, menyentuh & reflektif',
    hint: 'Cocok untuk lagu perpisahan, renungan api unggun, kisah persahabatan, dan syiar dakwah.',
  },
  {
    value: 'Lagu Anak',
    title: 'Lagu Anak',
    subtitle: 'Ceria, ringan & mudah dinyanyikan',
    hint: 'Cocok untuk pandu Athfal, permainan ceria, edukasi akhlak, dan yel-yel ramah anak.',
  },
];

export const VOCALIST_TYPE_OPTIONS: Array<{
  value: VocalistType;
  title: string;
  subtitle: string;
}> = [
  {
    value: 'Perempuan',
    title: 'Perempuan',
    subtitle: 'Vokal solo perempuan jernih & ekspresif',
  },
  {
    value: 'Laki-laki',
    title: 'Laki-laki',
    subtitle: 'Vokal solo laki-laki tegas & hangat',
  },
  {
    value: 'Duet',
    title: 'Duet',
    subtitle: 'Harmoni vokal laki-laki & perempuan',
  },
];

export const SONG_ORDER_STATUS_META: Record<
  SongOrderStatus,
  { label: string; badgeClass: string; dotClass: string }
> = {
  pesanan_baru: {
    label: 'Pesanan Baru',
    badgeClass: 'bg-sky-50 text-sky-800 border-sky-200',
    dotClass: 'bg-sky-500',
  },
  menunggu_donasi: {
    label: 'Menunggu Donasi',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
    dotClass: 'bg-amber-500',
  },
  donasi_dikonfirmasi: {
    label: 'Donasi Dikonfirmasi',
    badgeClass: 'bg-teal-50 text-teal-800 border-teal-200',
    dotClass: 'bg-teal-600',
  },
  sedang_diproses: {
    label: 'Sedang Diproses',
    badgeClass: 'bg-indigo-50 text-indigo-800 border-indigo-200',
    dotClass: 'bg-indigo-600',
  },
  selesai: {
    label: 'Selesai',
    badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    dotClass: 'bg-emerald-600',
  },
  ditolak_dibatalkan: {
    label: 'Ditolak / Dibatalkan',
    badgeClass: 'bg-rose-50 text-rose-800 border-rose-200',
    dotClass: 'bg-rose-600',
  },
};

export const SONG_PAYMENT_STATUS_META: Record<
  SongPaymentStatus,
  { label: string; badgeClass: string }
> = {
  menunggu_donasi: {
    label: 'Menunggu Donasi',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
  },
  donasi_dikonfirmasi: {
    label: 'Donasi Dikonfirmasi',
    badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  },
  belum_tersedia: {
    label: 'Info Donasi Belum Tersedia',
    badgeClass: 'bg-slate-100 text-slate-700 border-slate-200',
  },
  dibatalkan: {
    label: 'Dibatalkan',
    badgeClass: 'bg-rose-50 text-rose-800 border-rose-200',
  },
};

export const SONG_ORDER_STATUS_LIST: SongOrderStatus[] = [
  'pesanan_baru',
  'menunggu_donasi',
  'donasi_dikonfirmasi',
  'sedang_diproses',
  'selesai',
  'ditolak_dibatalkan',
];

export const SONG_PAYMENT_STATUS_LIST: SongPaymentStatus[] = [
  'menunggu_donasi',
  'donasi_dikonfirmasi',
  'belum_tersedia',
  'dibatalkan',
];

export const SONG_FIELD_LIMITS = {
  TITLE_MAX: 200,
  DESCRIPTION_MAX: 2000,
  NOTES_MAX: 1000,
  ADMIN_NOTES_MAX: 2000,
  BANK_NAME_MAX: 120,
  ACCOUNT_NUMBER_MAX: 60,
  ACCOUNT_HOLDER_MAX: 160,
  PAYMENT_INSTRUCTION_MAX: 2000,
  DONATION_AMOUNT_MAX: 1_000_000_000,
} as const;

export const SONG_DONATION_PRESETS = [100_000, 200_000] as const;
export const SONG_DONATION_CUSTOM_MIN = 100_000;

export const formatRupiah = (amount: number | null | undefined): string => {
  if (amount === null || amount === undefined || !Number.isFinite(amount) || amount <= 0) {
    return 'Sukarela / Sesuai Kemampuan';
  }
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(amount);
};

export const formatSongDateTime = (iso?: string | null): string => {
  if (!iso) return '-';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso);
  return d.toLocaleString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
};

export const formatSongDateOnly = (iso?: string | null): string => {
  if (!iso) return '-';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso);
  return d.toLocaleDateString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
};

export const buildSongOrderMedkomWaUrl = (
  order: Pick<
    SongRequestRecord,
    | 'order_number'
    | 'member_name'
    | 'member_number'
    | 'kwarda_qabilah'
    | 'song_genre'
    | 'vocalist_type'
    | 'song_title'
    | 'additional_notes'
    | 'donation_amount'
    | 'donation_available_snapshot'
    | 'bank_name_snapshot'
    | 'account_number_snapshot'
    | 'account_holder_snapshot'
  >,
  waNumber?: string
): string => {
  const normalizedPhone = normalizeWhatsAppPhone(waNumber || DEFAULT_MEDKOM_WA);
  const bankSummary =
    order.donation_available_snapshot &&
    order.bank_name_snapshot &&
    order.account_number_snapshot
      ? `${order.bank_name_snapshot} - ${order.account_number_snapshot} (a.n. ${order.account_holder_snapshot || '-'})`
      : 'Menunggu informasi rekening aktif dari Admin';

  const lines = [
    `Assalamu'alaikum Medkom HW Jateng,`,
    `Saya ingin mengonfirmasi *Pesanan Lagu & Donasi Produksi* pada aplikasi SATU HW:`,
    ``,
    `• Nomor Pesanan: ${order.order_number}`,
    `• Nama Pemesan: ${order.member_name || '-'}`,
    order.member_number ? `• Nomor KTA HW: ${order.member_number}` : '',
    `• Asal Kwarda/Qabilah: ${order.kwarda_qabilah || '-'}`,
    `• Jenis Lagu: ${order.song_genre}`,
    `• Vokalis: ${order.vocalist_type}`,
    `• Judul / Tema Lagu: ${order.song_title?.trim() || 'Belum ditentukan'}`,
    order.additional_notes?.trim() ? `• Catatan Tambahan: ${order.additional_notes.trim()}` : '',
    `• Jumlah Donasi: *${formatRupiah(order.donation_amount)}*`,
    `• Rekening Tujuan: ${bankSummary}`,
    ``,
    `Mohon arahan dan verifikasi untuk tindak lanjut produksi lagu. Terima kasih.`,
  ].filter((line, idx, arr) => line !== '' || (idx > 0 && arr[idx - 1] !== ''));

  return `https://wa.me/${normalizedPhone}?text=${encodeURIComponent(lines.join('\n'))}`;
};

