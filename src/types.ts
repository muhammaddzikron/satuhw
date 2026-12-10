export type UserRole = 'umum' | 'umum_pandu' | 'kwarda' | 'sugli' | 'sugli_daerah' | 'sugli_wilayah' | 'admin_kwarda' | 'jati1' | 'jayamelati1' | 'jati2' | 'jayamelati2' | 'jari1' | 'jayamatahari1' | 'jari2' | 'jayamatahari2' | 'jawi' | 'jayapertiwi' | 'admin' | 'admin_pandu' | 'superadmin' | 'admin_diklat' | 'diklat' | 'pelatih';

export interface RoleUpgradeRequestDetail {
  role: string;
  roleLabel?: string;
  noKta: string;
  documentUrl: string;
  documentLabel?: string;
  fee?: string;
  status?: 'pending' | 'approved' | 'rejected';
  requestedAt: string;
  updatedAt?: string;
}

export interface User {
  id: string;
  uid?: string;
  email: string;
  namaLengkap: string;
  nama?: string;
  jenisKelamin: 'L' | 'P';
  golongan: string;
  golonganPelatih?: string;
  pelatihan: string[];
  pendidikan: string;
  asalKwarda: string;
  qabilah: string;
  asalQabilah?: string;
  alamat: string;
  noHp: string;
  sosmed: string;
  role: UserRole;
  roles?: UserRole[];
  activeRole?: UserRole;
  adminType?: string;
  isVerified?: boolean;
  upgradeRequests?: string[]; // Array of categories requested for upgrade
  upgradeRequestDetails?: Record<string, RoleUpgradeRequestDetail>;
  photo?: string;
  nbm?: string;
  noKta?: string;
  nomorKta?: string;
  tanggalDaftar?: string;
  status?: string;
  tanggalAjuan?: string;
  aktif?: boolean;
  statusAktivasi?: string;
  statusPembayaran?: string;
  verifiedAt?: string;
  password?: string;
  tempatLahir?: string;
  tanggalLahir?: string;
  updatedAt?: string;
}

export type MateriApprovalStatus = 'pending' | 'approved' | 'rejected';

export interface Materi {
  id: string;
  judul: string;
  konten: string;
  kategori: string; // umum, umum_pandu, kwarda, sugli, jati1, jati2, jari1, jari2, jawi, ptma
  tanggal: string;
  coverImage?: string;
  linkExternal?: string;
  driveUrl?: string;
  pemateri?: string;
  orgCode?: string;
  kategoriMateri?: string;
  source?: string;
  approvalStatus?: MateriApprovalStatus;
  approvedAt?: string;
  approvedBy?: string;
  rejectionNote?: string;
}

export interface PrayerTimes {
  shubuh: string;
  dzuhur: string;
  ashar: string;
  maghrib: string;
  isya: string;
  date: string;
  hijri?: {
    day: string;
    month: string;
    year: string;
  };
}

export interface QuranSurah {
  nomor: number;
  nama: string;
  namaLatin: string;
  jumlahAyat: number;
}

export interface Content {
  id: string;
  section: string;
  type?: 'single' | 'list';
  field1?: string;
  field2?: string;
  field3?: string;
  field4?: string;
  field5?: string;
  field6?: string;
  lyrics?: string;
  lirik?: string;
  pencipta?: string;
  creator?: string;
  vokalis?: string;
  vocalist?: string;
  penyanyi?: string;
  audioUrl?: string;
  audiourl?: string;
  videoUrl?: string;
  title?: string;
  judul?: string;
  body?: string;
  image?: string;
  [key: string]: any;
}

export interface ExternalRegistrationLink {
  id?: string;
  label: string;
  url: string;
}

export interface TrainingActivity {
  id: string;
  namaKegiatan: string;
  jenisPelatihan?: string;
  lokasiPelatihan?: string;
  tanggalPelatihan?: string;
  status: 'Buka' | 'Tutup';
  deskripsi?: string;
  registrationType?: 'internal' | 'external';
  jenisPendaftaran?: 'internal' | 'eksternal';
  externalLinks?: ExternalRegistrationLink[];
  linkEksternal?: ExternalRegistrationLink[];
  fee?: string;
  biaya?: string;
  biayaPelatihan?: string;
  proposalUrl?: string;
  proposal?: string;
  linkProposal?: string;
  rekeningPembayaran?: string;
  rekeningPembiayaan?: string;
  konfirmasiPembayaran?: string;
  noWhatsappPanitia?: string;
  themeSongUrl?: string;
  themeSongTitle?: string;
  youtubeUrl?: string;
  videoUrl?: string;
  gambarUrl?: string;
  imageUrl?: string;
  gambar?: string;
  posterUrl?: string;
  thumbnailUrl?: string;
  coverImage?: string;
  penyelenggara?: string;
  kuota?: string;
  kategori?: string;
  createdBy?: string;
  creatorName?: string;
  createdAt?: string;
  updatedAt?: string;
}

export type QuestionType = 'multiple_choice' | 'true_false';
export type TestLifecycleStatus = 'Draft' | 'Scheduled' | 'Open' | 'Closed';

export interface TrainingJenjangConfig {
  id: string;
  code: string;
  name: string;
  description?: string;
  minAttendancePercent?: number;
  defaultKkm?: number;
  defaultFee?: string;
}

export interface TrainingCurriculumItem {
  id: string;
  code?: string;
  title: string;
  description: string;
  materiUrl?: string;
  durationMinutes?: number;
  required?: boolean;
}

export interface TrainingTrainerConfig {
  targetKey: string;
  pelatih: string[];
  asistenPelatih: string[];
}

export interface TrainingPaymentConfig {
  targetKey: string;
  biayaPelatihan: string;
  rekeningPembayaran: string;
  noWhatsappPanitia: string;
  catatanPembayaran?: string;
}

export interface StructuredAttendanceRecord {
  memberId: string;
  registrationId: string;
  trainingId: string;
  curriculumId: string;
  sessionId: string;
  date: string;
  time: string;
  status: 'hadir' | 'izin' | 'absen';
  note?: string;
}

export interface TestTargetConfig {
  targetKey: string;
  preTest?: any;
  postTest?: any;
  preTestQuestions?: any[];
  postTestQuestions?: any[];
}

export interface ParticipantSafeQuestion {
  id: number;
  type: QuestionType;
  question: string;
  options: { key: 'a' | 'b' | 'c' | 'd'; label: string }[];
  weight: number;
}

export interface SystemSettings {
  [key: string]: any;
}

export type OrganizationEntityType = 'Kwarda' | 'Qabilah PTMA';

export interface KwardaPtmaEntity {
  code: string; // '01'..'58'
  kodeWilayah: string; // '11.01'..'11.58'
  name: string; // e.g. 'Kabupaten Klaten' or 'Universitas Muhammadiyah Surakarta (UMS)'
  type: OrganizationEntityType;
  order: number; // 1..58
}

export interface PengurusOrgItem {
  id: string;
  orgCode: string; // '01'..'58'
  jabatan: string; // e.g. 'Ketua', 'Wakil Ketua', 'Sekretaris', 'Bendahara', 'Bidang Organisasi', etc.
  nama: string; // Nama Lengkap
  sortOrder: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface DewanSugliOrgItem {
  id: string;
  orgCode: string; // '01'..'58'
  jabatan: string; // e.g. 'Ketua', 'Wakil Ketua', 'Sekretaris', etc.
  nama: string; // Nama Lengkap
  sortOrder: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface QabilahOrgItem {
  id: string;
  orgCode: string; // '01'..'35' (only for Kwarda)
  namaQabilah: string;
  jumlahAnggota: number; // >= 0
  createdAt?: string;
  updatedAt?: string;
}

export interface KegiatanOrgItem {
  id: string;
  orgCode: string; // '01'..'58'
  jenisKegiatan: string; // e.g. 'Pelatihan', 'Perkemahan', 'Musyawarah', 'Rapat', 'Workshop', 'Lomba', 'Kegiatan Sosial', 'Kegiatan Kepanduan', etc.
  jadwal: string; // Date or datetime string
  keterangan?: string;
  linkProposal?: string; // Valid URL to Google Drive or document
  createdAt?: string;
  updatedAt?: string;
}

export interface MateriOrgItem {
  id: string;
  orgCode: string; // '01'..'58'
  namaMateri: string; // Nama Materi / Judul
  kategoriMateri?: string; // e.g. 'Kepanduan HW', 'Al-Islam & Kemuhammadiyahan', 'Administrasi & Keorganisasian', 'Kepelatihan', 'Pedoman & Petunjuk Teknis', 'Lainnya'
  linkDrive: string; // Link Google Drive (Folder / Dokumen / Slide / PDF)
  keterangan?: string; // Deskripsi singkat
  pemateri?: string; // Nama Pemateri / Narasumber (opsional)
  approvalStatus?: MateriApprovalStatus; // 'pending' | 'approved' | 'rejected'
  approvedAt?: string;
  approvedBy?: string;
  rejectionNote?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface KwardaPtmaSummaryItem {
  code: string;
  name: string;
  type: OrganizationEntityType;
  kodeWilayah: string;
  order: number;
  totalQabilah: number;
  totalAnggota: number;
  totalPengurus: number;
  totalDewanSugli: number;
  totalKegiatan: number;
  totalMateri: number;
}

export type ArticleStatus = 'draft' | 'published' | 'archived';

export interface Article {
  id: string;
  judul: string;
  slug: string;
  cuplikan: string;
  isi_artikel: string;
  thumbnail_url: string;
  thumbnail_drive_id?: string;
  status: ArticleStatus;
  tanggal_dibuat: string;
  tanggal_diperbarui: string;
  tanggal_publikasi: string;
  total_views: number;
  meta_title?: string;
  meta_description?: string;
  meta_image?: string;
  created_by?: string;
}

// ============================================================
// KARTU ANGGOTA DIGITAL & PRESENSI QR CODE HW JAWA TENGAH
// ============================================================

export type QrCardStatus = 'AKTIF' | 'BELUM_AKTIF' | 'NONAKTIF';

export type AttendanceStatusType = 'HADIR' | 'BELUM_HADIR' | 'IZIN';

export interface MemberQrRecord {
  memberId: string;
  memberEmail: string;
  memberName: string;
  ktaNumber: string;
  qrToken: string;
  qrStatus: QrCardStatus;
  membershipType: string;
  kwarda: string;
  qabilah: string;
  createdAt: string;
  updatedAt: string;
}

export interface EventAttendanceRecord {
  attendanceId: string;
  eventId: string;
  eventName: string;
  eventDate: string;
  eventLocation: string;
  memberId: string;
  memberEmail: string;
  memberName: string;
  ktaNumber: string;
  membershipType: string;
  kwarda: string;
  qabilah: string;
  attendanceStatus: AttendanceStatusType;
  checkInTime: string;
  scannerAdminId: string;
  scannerAdminName: string;
  scannerDevice: string;
  createdAt: string;
}

export interface AttendanceNotificationRecord {
  notificationId: string;
  memberId: string;
  memberEmail: string;
  eventId: string;
  eventName: string;
  eventDate: string;
  checkInTime: string;
  title: string;
  message: string;
  notificationStatus: 'unread' | 'read';
  createdAt: string;
}

export interface AttendanceScanLog {
  logId: string;
  eventId: string;
  eventName: string;
  memberId: string;
  memberName: string;
  ktaNumber: string;
  qrToken: string;
  action: 'SCAN_CHECKIN' | 'DIRECT_CHECKIN' | 'QR_GENERATED' | 'QR_ACTIVATED' | 'QR_DEACTIVATED' | 'QR_REGENERATED';
  result: 'SUCCESS' | 'REJECTED';
  reason: string;
  scannerAdminId: string;
  scannerAdminName: string;
  scannerDevice: string;
  createdAt: string;
}

export interface MemberAttendanceHistoryItem {
  eventId: string;
  eventName: string;
  eventDate: string;
  eventLocation: string;
  attendanceStatus: AttendanceStatusType;
  checkInTime: string;
  attendanceId?: string;
}

export interface AttendanceRecapRow {
  attendanceId: string;
  registrationId?: string;
  eventId: string;
  eventName: string;
  memberId: string;
  memberEmail: string;
  memberName: string;
  ktaNumber: string;
  membershipType: string;
  kwarda: string;
  qabilah: string;
  noHp?: string;
  checkInTime: string;
  attendanceStatus: AttendanceStatusType;
  scannerAdminName: string;
  scannerDevice: string;
  isRegistered: boolean;
  accountMatched?: boolean;
  matchedVia?: 'USER_ID' | 'EMAIL' | 'KTA' | 'NONE';
}
