export type UserRole = 'umum' | 'umum_pandu' | 'kwarda' | 'sugli' | 'sugli_daerah' | 'sugli_wilayah' | 'admin_kwarda' | 'jati1' | 'jayamelati1' | 'jati2' | 'jayamelati2' | 'jari1' | 'jayamatahari1' | 'jari2' | 'jayamatahari2' | 'jawi' | 'jayapertiwi' | 'admin' | 'admin_pandu' | 'admin_bendahara' | 'superadmin' | 'admin_diklat' | 'diklat' | 'pelatih' | 'pelatih_qabilah';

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
  silabusUrl?: string;
  jadwalUrl?: string;
  jadwalPelatihanUrl?: string;
  linkJadwal?: string;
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

export interface ProfilOrgItem {
  id: string;
  orgCode: string; // '01'..'58'
  tahunBerdiri?: string;
  tanggalBerdiri?: string;
  tokohPendiri?: string;
  lokasiAwal?: string;
  nomorSk?: string;
  sejarahSingkat?: string;
  sejarahLengkap: string;
  tonggakSejarah?: string;
  updatedBy?: string;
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

export type ArticleStatus = 'draft' | 'pending_review' | 'published' | 'archived';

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
  action: 'SCAN_CHECKIN' | 'DIRECT_CHECKIN' | 'CANCEL_CHECKIN' | 'QR_GENERATED' | 'QR_ACTIVATED' | 'QR_DEACTIVATED' | 'QR_REGENERATED';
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
  ktaNumber?: string;
  nomorSuratPiagam?: string;
  piagamTemplateUrl?: string;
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

// ============================================================
// MODUL KEUANGAN KWARDA / QABILAH PTMA (ADDITIVE)
// ============================================================

export type FinanceEntityStatus = 'aktif' | 'tidak_aktif';
export type FinancePaymentStatus = 'lunas' | 'kurang' | 'belum_bayar';
export type FinanceTargetScope = 'all' | 'kwarda' | 'ptma' | 'custom';
export type FinancePaymentMethod = 'Transfer Bank' | 'Tunai' | 'Metode Lainnya';
export type FinanceTransactionStatus = 'aktif' | 'dibatalkan';
export type FinanceAuditEntityType = 'fee_type' | 'bill' | 'payment' | 'treasurer';

export interface FinanceFeeType {
  id: string;
  namaIuran: string;
  nominalDefault: number; // Integer Rupiah
  periode: string; // e.g. '2026', '2026/2027', 'Triwulan I 2026'
  tanggalMulai: string; // YYYY-MM-DD
  batasAkhir: string; // YYYY-MM-DD
  keterangan: string;
  status: FinanceEntityStatus;
  targetScope: FinanceTargetScope;
  targetOrgCodes: string[]; // ['01', '02', ...]
  createdBy?: string;
  createdAt: string;
  updatedAt: string;
}

export interface FinanceBillAdjustment {
  oldNominal: number;
  newNominal: number;
  reason: string;
  adjustedBy: string;
  adjustedAt: string;
}

export interface FinanceBill {
  id: string;
  feeTypeId: string;
  orgCode: string; // '01'..'58'
  orgName: string;
  orgType: OrganizationEntityType;
  namaIuran: string;
  periode: string;
  nominalTagihan: number; // Integer Rupiah
  tanggalMulai: string;
  batasAkhir: string;
  keterangan: string;
  statusIuran: FinanceEntityStatus;
  isCustomNominal?: boolean;
  adjustmentHistory?: FinanceBillAdjustment[];
  createdBy?: string;
  createdAt: string;
  updatedAt: string;
}

export interface FinancePayment {
  id: string;
  billId: string;
  feeTypeId: string;
  orgCode: string; // '01'..'58'
  orgName: string;
  namaIuran: string;
  periode: string;
  nominal: number; // Positive integer Rupiah
  tanggalBayar: string; // YYYY-MM-DD
  metodePembayaran: FinancePaymentMethod | string;
  noReferensi?: string;
  buktiUrl?: string;
  keterangan?: string;
  status: FinanceTransactionStatus;
  allowOverpayment?: boolean;
  cancelReason?: string;
  cancelledBy?: string;
  cancelledAt?: string;
  clientRequestId?: string;
  recordedBy: string;
  recordedById?: string;
  recordedByEmail?: string;
  createdAt: string;
  updatedAt: string;
}

export interface FinanceTreasurerContact {
  id: string;
  namaBendahara: string;
  jabatan: string;
  noWhatsapp: string; // Normalized digits starting with 62...
  email?: string;
  fotoUrl?: string;
  keterangan?: string;
  status: FinanceEntityStatus;
  updatedBy?: string;
  updatedAt: string;
}

export interface FinanceAuditLog {
  id: string;
  entityType: FinanceAuditEntityType;
  entityId: string;
  orgCode?: string;
  action: string;
  summary: string;
  reason?: string;
  beforeJson?: string;
  afterJson?: string;
  actorId?: string;
  actorName: string;
  actorEmail?: string;
  actorRole?: string;
  createdAt: string;
}

export interface ComputedBillSummary {
  bill: FinanceBill;
  feeType?: FinanceFeeType;
  totalTagihan: number;
  totalDibayar: number;
  kekurangan: number;
  kelebihanBayar: number;
  status: FinancePaymentStatus;
  payments: FinancePayment[]; // Chronological (all, including cancelled for history)
  activePayments: FinancePayment[];
}

export interface OrgFinanceRecap {
  orgCode: string;
  orgName: string;
  orgType: OrganizationEntityType;
  kodeWilayah: string;
  order: number;
  totalTagihan: number;
  totalDibayar: number;
  totalKekurangan: number;
  jumlahTagihan: number;
  jumlahLunas: number;
  jumlahKurang: number;
  jumlahBelumBayar: number;
  status: FinancePaymentStatus;
  bills: ComputedBillSummary[];
}

export interface FinanceBundleData {
  feeTypes: FinanceFeeType[];
  bills: FinanceBill[];
  payments: FinancePayment[];
  treasurer: FinanceTreasurerContact | null;
  auditLogs: FinanceAuditLog[];
}

// ============================================================================
// MODUL SKT HW – SISTEM UJIAN KENAIKAN TINGKAT HIZBUL WATHAN (ADDITIVE MODULE)
// ============================================================================

export type SktJenjangId = 'athfal' | 'pengenal' | 'penghela' | 'penuntun';

export type SktTingkatId =
  | 'melati_1'
  | 'melati_2'
  | 'melati_3'
  | 'purwa'
  | 'madya'
  | 'utama'
  | 'taruna_melati_1'
  | 'taruna_melati_2'
  | 'penuntun';

export type SktExamStatus = 'belum_dimulai' | 'sedang_diuji' | 'belum_tuntas' | 'lulus';

export type SktPelatihStatus = 'aktif' | 'nonaktif';

export interface SktPelatihAssignment {
  id: string;
  memberId: string;
  namaLengkap: string;
  email: string;
  noWhatsapp: string;
  noKta?: string;
  orgCode: string;
  orgName: string;
  orgType: OrganizationEntityType;
  qabilahId?: string;
  qabilahName: string;
  status: SktPelatihStatus;
  assignedBy?: string;
  assignedAt: string;
  updatedAt: string;
}

export interface SktQuestion {
  id: string;
  jenjang: SktJenjangId;
  tingkat: SktTingkatId;
  nomorUrut: number;
  pertanyaan: string;
  statusAktif: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface SktQuestionSnapshotItem {
  questionId: string;
  nomorUrut: number;
  pertanyaan: string;
}

export interface SktParticipant {
  id: string;
  memberId: string;
  namaLengkap: string;
  email?: string;
  noKta?: string;
  orgCode: string;
  orgName: string;
  orgType: OrganizationEntityType;
  qabilahId?: string;
  qabilahName: string;
  jenjang: SktJenjangId;
  tingkat: SktTingkatId;
  pelatihId: string;
  pelatihName: string;
  examId: string;
  status: SktExamStatus;
  createdAt: string;
  updatedAt: string;
}

export interface SktScoreHistoryEntry {
  attemptNo: number;
  nilai: 1 | 2 | 3 | 4 | 5;
  tuntas: boolean;
  persentase: number;
  assessedById: string;
  assessedByName: string;
  assessedAt: string;
  catatan?: string;
}

export interface SktScoreItem {
  id: string;
  examId: string;
  participantId: string;
  memberId: string;
  questionId: string;
  nomorUrut: number;
  pertanyaan: string;
  nilai: 1 | 2 | 3 | 4 | 5;
  tuntas: boolean;
  persentase: number;
  attemptNo: number;
  assessedById: string;
  assessedByName: string;
  assessedAt: string;
  catatan?: string;
  history: SktScoreHistoryEntry[];
}

export interface SktExamAttemptLog {
  attemptNo: number;
  date: string;
  pelatihId: string;
  pelatihName: string;
  totalQuestions: number;
  tuntasCount: number;
  progressPercent: number;
  status: SktExamStatus;
  catatan?: string;
}

export interface SktExamSession {
  id: string;
  participantId: string;
  memberId: string;
  namaLengkap: string;
  email?: string;
  noKta?: string;
  orgCode: string;
  orgName: string;
  orgType: OrganizationEntityType;
  qabilahId?: string;
  qabilahName: string;
  jenjang: SktJenjangId;
  tingkat: SktTingkatId;
  pelatihId: string;
  pelatihName: string;
  status: SktExamStatus;
  totalQuestions: number;
  tuntasCount: number;
  scorePercent: number;
  progressPercent: number;
  attemptCount: number;
  questionSnapshot: SktQuestionSnapshotItem[];
  attemptHistory: SktExamAttemptLog[];
  startedAt?: string;
  completedAt?: string;
  lulusAt?: string;
  stlId?: string;
  stlNumber?: string;
  adminUnlockedReason?: string;
  createdAt: string;
  updatedAt: string;
}

export interface SktStlRecord {
  id: string;
  stlNumber: string;
  examId: string;
  participantId: string;
  memberId: string;
  namaLengkap: string;
  noKta: string;
  orgCode: string;
  orgName: string;
  orgType: OrganizationEntityType;
  qabilahId?: string;
  qabilahName: string;
  jenjang: SktJenjangId;
  tingkat: SktTingkatId;
  tingkatStlLabel: string;
  tanggalPelantikan: string;
  tanggalPenerbitan: string;
  tempatPenerbitan: string;
  pemimpinQabilah: string;
  jabatanPenandatangan: string;
  issuedById: string;
  issuedByName: string;
  createdAt: string;
  updatedAt: string;
}

export interface SktAuditLog {
  id: string;
  action: string;
  entityType: 'pelatih' | 'bank_soal' | 'peserta' | 'ujian' | 'penilaian' | 'stl';
  entityId: string;
  orgCode?: string;
  qabilahName?: string;
  summary: string;
  detailJson?: string;
  actorId?: string;
  actorName: string;
  actorEmail?: string;
  actorRole?: string;
  createdAt: string;
}

export interface SktBundleData {
  pelatihList: SktPelatihAssignment[];
  bankSoal: SktQuestion[];
  peserta: SktParticipant[];
  ujian: SktExamSession[];
  penilaian: SktScoreItem[];
  stlList: SktStlRecord[];
  logs: SktAuditLog[];
}

// === DIREKTORI PROFIL PENGURUS & PELATIH HW (ADDITIVE) ===

export type ProfilPengurusStatus = 'aktif' | 'nonaktif';

export interface ProfilPengurus {
  id: string;
  nama: string;
  foto: string;
  jabatan: string;
  whatsapp: string;
  instagram?: string;
  facebook?: string;
  tiktok?: string;
  youtube?: string;
  website?: string;
  sosial_media_lain?: string;
  jenjang_pelatihan: string[];
  status: ProfilPengurusStatus;
  urutan: number;
  created_at: string;
  updated_at: string;
}

// === KIRIM MATERI ANGGOTA & REVIEW ADMIN (ADDITIVE) ===

export type MaterialSubmissionStatus = 'PENDING' | 'APPROVED' | 'NEEDS_REVISION' | 'REJECTED';

export interface MaterialSubmissionAuditEntry {
  status: MaterialSubmissionStatus;
  actorId: string;
  actorName: string;
  actorRole: 'member' | 'admin';
  note?: string;
  timestamp: string;
}

export interface MaterialSubmission {
  id: string;
  judul: string;
  kategori: string;
  driveUrl?: string;
  uploadedFileUrl?: string;
  uploadedFileName?: string;
  uploadedFileMime?: string;
  konten: string;
  coverImage: string;
  linkExternal?: string;
  status: MaterialSubmissionStatus;
  submittedById: string;
  submittedByName: string;
  submittedByEmail: string;
  submittedByNoKta?: string;
  submittedByKwarda?: string;
  submittedByQabilah?: string;
  submittedAt: string;
  updatedAt: string;
  reviewedById?: string;
  reviewedByName?: string;
  reviewedAt?: string;
  adminNotes?: string;
  publishedMateriId?: string;
  clientRequestId?: string;
  statusHistory: MaterialSubmissionAuditEntry[];
}

// === E-MAJALAH DIGITAL LIBRARY & FLIPBOOK (ADDITIVE) ===

export interface EMagazine {
  id: string;
  title: string;
  google_drive_url: string;
  google_drive_file_id: string;
  resource_key?: string;
  cover_url: string;
  cover_aspect_ratio?: number;
  total_pages: number;
  is_published: boolean;
  view_count: number;
  created_by?: string;
  created_by_name?: string;
  created_at: string;
  updated_at: string;
  published_at?: string;
}
