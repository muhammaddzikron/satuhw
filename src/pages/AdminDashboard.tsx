import { safeStorageSet } from '../utils/safeStorage';
import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { AdminEmagazineManager } from '../components/emagazine/AdminEmagazineManager';
import { AdminSongRequestsManager } from '../components/songRequests/AdminSongRequestsManager';
import {
  countUnreadNewSongRequests,
  SONG_REQUESTS_READ_CHANNEL,
  SONG_REQUESTS_READ_IDS_KEY,
  SONG_REQUESTS_SYNC_CHANNEL,
  songRequestService,
} from '../services/songRequestService';
import { AdminEsuratManager } from '../components/esurat/AdminEsuratManager';
import { AdminHwGoManager } from '../components/hwGo/AdminHwGoManager';
import { Compass } from 'lucide-react';
import {
  countAdminPendingPengajuan,
  ESURAT_SYNC_CHANNEL,
  fetchEsuratBundle,
  getAdminPendingEsuratBadge,
} from '../services/esuratService';
import { motion, AnimatePresence } from 'motion/react';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { formatTempatTanggalLahir, cleanTempatLahir, normalizeDateForInput } from '../lib/utils';
import {
  isOnlyTrainingActivity,
  isParticipantOfActivity,
  sortActivityAppsByDate,
  extractYoutubeId,
  isExternalRegistration,
  getExternalLinks,
  sortActivitiesNewestFirst,
  resolveVideoMetadata,
  buildActivityDirectUrl,
  buildActivityShareWhatsAppUrl,
  buildActivityParticipantsRecapText,
  buildActivityParticipantsWhatsAppUrl,
  hasActivityFee
} from '../utils/activityUtils';
import { 
  syncRolesAndPelatihan, 
  PELATIHAN_OPTIONS, 
  isPelatihanSelected, 
  normalizeTrainingKey, 
  consolidateTrainingApplications, 
  isSameTrainingParticipant, 
  normalizeParticipantName, 
  generateSamplePreTestForParticipants, 
  generateSamplePostTestForParticipants, 
  generateSampleTestSubmissionsForParticipants,
  generateSampleTasksForParticipants,
  generateFullSampleTrainingData,
  getAppPreTestScore, 
  getAppPostTestScore, 
  getAppTasksList, 
  getAppAttendanceMap,
  isJayaMatahari1Member,
  isJayaMelati2Member,
  recordStructuredAttendance,
  getAttendanceStatsForApp,
  computeConsolidatedEvaluation,
  EVALUATION_WEIGHTS,
  extractAttendanceStatus,
  extractPenugasanWajib2,
  getAssignedTrainingActivitiesForUser,
  doesTrainingAppMatchActivity,
  buildTrainingMemberLookupMap,
  enrichTrainingAppWithMember,
  getUnifiedParticipantIdentity,
  UNIFIED_PARTICIPANT_EXCEL_HEADERS,
  buildUnifiedParticipantExcelRowValues,
  resolveTrainingRoleFromApp,
  mergeMemberWithTrainingRoles,
  isActiveRegisteredTrainingApp
} from '../utils/trainingUtils';
import { DEFAULT_50_QUESTIONS, getQuestionsForTarget, getTestConfigForTarget } from '../data/trainingQuestions';
import { 
  getReadNotificationIds, 
  markNotificationAsRead, 
  markAllNotificationsAsRead, 
  buildAllNotifications 
} from '../utils/notificationUtils';
import { isAdminPortalUser, isSuperAdminUser, isPanduAdminUser, isBendaharaAdminUser, canManageMemberRoles } from '../utils/authRoles';
import {
  ACTIVITY_UNSUR_OPTIONS,
  ACTIVITY_JABATAN_OPTIONS,
  ACTIVITY_KATEGORI_UNDANGAN_OPTIONS,
  ACTIVITY_KWARDA_OPTIONS,
  ACTIVITY_QABILAH_PTMA_OPTIONS,
  withCurrentOption,
  normalizeActivityParticipantOrigin,
  mapMemberToActivityFormFields
} from '../data/activityFormOptions';
import { PelatihanPiagamView } from '../components/training/PelatihanPiagamView';
import {
  buildDefaultPelatihanPiagamData,
  DEFAULT_PELATIHAN_PIAGAM_TEMPLATE_PATH
} from '../utils/pelatihanPiagamGenerator';


const getCurrentIndonesianDate = (): string => {
  const months = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
  const d = new Date();
  return `${d.getDate()} ${months[d.getMonth()]} ${d.getFullYear()}`;
};

const formatIndonesianDate = (dateStr?: string, fallbackToCurrent: boolean = false): string => {
  if (!dateStr || dateStr === '-' || dateStr === 'null' || dateStr === 'undefined') {
    return fallbackToCurrent ? getCurrentIndonesianDate() : '-';
  }

  if (dateStr.includes('T')) {
    const parsed = new Date(dateStr);
    if (!isNaN(parsed.getTime())) {
      try {
        return new Intl.DateTimeFormat('id-ID', {
          timeZone: 'Asia/Jakarta',
          day: 'numeric',
          month: 'long',
          year: 'numeric'
        }).format(parsed);
      } catch {
        // fallback
      }
    }
  }

  const cleanStr = dateStr.split('T')[0].split(' ')[0].trim();
  const months = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];

  if (cleanStr.match(/^\d{4}[-/]\d{1,2}[-/]\d{1,2}$/)) {
    const parts = cleanStr.split(/[-/]/);
    const year = parts[0];
    const month = parseInt(parts[1], 10) - 1;
    const day = parseInt(parts[2], 10);
    if (month >= 0 && month < 12 && !isNaN(day)) {
      return `${day} ${months[month]} ${year}`;
    }
  }

  if (cleanStr.match(/^\d{1,2}[-/]\d{1,2}[-/]\d{4}$/)) {
    const parts = cleanStr.split(/[-/]/);
    const day = parseInt(parts[0], 10);
    const month = parseInt(parts[1], 10) - 1;
    const year = parts[2];
    if (month >= 0 && month < 12 && !isNaN(day)) {
      return `${day} ${months[month]} ${year}`;
    }
  }

  const d = new Date(dateStr);
  if (!isNaN(d.getTime())) {
    return `${d.getDate()} ${months[d.getMonth()]} ${d.getFullYear()}`;
  }

  return cleanStr;
};
import {
  TRAINING_PROGRAMS,
  DEFAULT_JATI1_36_MATERI,
  DEFAULT_JENJANG_CONFIGS,
  resolveJenjangKey,
  resolveProgramAndCurriculum
} from '../data/trainingData';

const getNormalizedLevelKey = (str?: string): string => {
  return resolveJenjangKey(str);
};

const isApprovedParticipant = (app: any): boolean => {
  if (!app) return false;
  const st = (app.status || '').toLowerCase().trim();
  const kelulusan = (app.statusKelulusan || '').toLowerCase().trim();
  if (st === 'approved' || st === 'disetujui' || st === 'lulus' || st === 'lulus bersyarat' || st === 'aktif') return true;
  if (kelulusan === 'lulus' || kelulusan === 'lulus bersyarat') return true;
  return false;
};

const isMatchTrainingLevel = (app: any, targetLevel: string): boolean => {
  if (!app) return false;
  const appLevelKey = getNormalizedLevelKey(app.pelatihanAkanDiikuti || app.jenisPelatihan || app.namaKegiatan);
  const targetLevelKey = getNormalizedLevelKey(targetLevel);
  return appLevelKey === targetLevelKey;
};

const isSessionPresent = (attObj: any, sesId: string): boolean => {
  if (!attObj) return false;
  let val = attObj[sesId];
  if (val === undefined) {
    const numMatch = sesId.match(/\d+/);
    if (numMatch) {
      const num = numMatch[0];
      val = attObj[`Sesi ${num}`] ?? attObj[`sesi_${num}`] ?? attObj[`sesi-${num}`] ?? attObj[`Materi ${num}`] ?? attObj[`materi_${num}`] ?? attObj[`materi-${num}`] ?? attObj[num];
    }
  }
  if (val === undefined || val === null) return false;
  if (typeof val === 'boolean') return val;
  if (typeof val === 'string') {
    const s = val.toLowerCase().trim();
    return s === 'hadir' || s === 'true' || s === 'present' || s === 'h' || s.startsWith('hadir');
  }
  if (typeof val === 'object' && val !== null) {
    if (val.present === true) return true;
    const s = String(val.status || '').toLowerCase().trim();
    return s === 'hadir' || s === 'present' || s === 'h' || s.startsWith('hadir');
  }
  return false;
};

import { 
  Users, 
  QrCode,
  FileText,
  User as UserIcon,
  BookOpen, 
  Layout, 
  Settings, 
  BarChart3, 
  Search, 
  Filter, 
  ArrowUpDown,
  Plus, 
  MoreVertical,
  RefreshCw,
  CheckCircle,
  ArrowUpRight,
  Shield,
  Trash2,
  Edit2,
  Download,
  FileSpreadsheet,
  Eye,
  Database,
  Globe,
  Camera,
  Share2,
  Phone,
  Heart,
  MessageCircle,
  CreditCard,
  MapPin,
  LogOut,
  X,
  Youtube,
  Instagram,
  ArrowLeft,
  Award,
  GraduationCap,
  Check,
  Bell,
  Info,
  Music,
  Printer,
  UserPlus,
  UserCheck,
  CheckCircle2,
  Copy,
  Save,
  AlertTriangle,
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  Pencil,
  Loader2,
  Image as ImageIcon,
  Calendar,
  Edit,
  Upload,
  RotateCcw,
  Sparkles,
  Building2,
  ExternalLink,
  Link as LinkIcon,
  Tag,
  Mic,
  Volume2,
  Newspaper,
  Lock,
  Clock,
  ArrowRightLeft,
  AlignJustify,
  Bot,
  ClipboardList,
  ClipboardCheck,
  FileCheck2,
  Star,
  Headphones,
  Mail
} from 'lucide-react';
import { AdminQrScannerModal } from '../components/qr/AdminQrScannerModal';
import { AdminAttendanceRecapPanel } from '../components/qr/AdminAttendanceRecapPanel';
import { qrAttendanceService } from '../services/qrAttendanceService';
import type { AttendanceRecapRow } from '../types';
import { AdminArticleManager } from '../components/articles/AdminArticleManager';
import { RichTextEditor } from '../components/articles/RichTextEditor';
import { articleService } from '../services/articleService';
import {
  applyJustifyToHtml,
  generateArticleExcerpt,
  isSafeHttpUrl,
  plainTextToJustifiedHtml,
  sanitizeArticleHtml
} from '../utils/articleUtils';
import { GPTAdminSettings } from '../components/gptHw/GPTAdminSettings';
import { GPTCustomMateriManager } from '../components/gptHw/GPTCustomMateriManager';
import { GPTKnowledgeService } from '../services/gptHw/gptKnowledgeService';
import KwardaPtmaPage from './KwardaPtmaPage';
import { AdminSktWorkspace } from '../components/skt/AdminSktWorkspace';
import { AdminProfilPengurusManager } from '../components/profil/AdminProfilPengurusManager';
import { AdminRunningTextManager } from '../components/admin/AdminRunningTextManager';
import { SuperAdminJsonBackupCard } from '../components/admin/SuperAdminJsonBackupCard';
import ProfilePage from './ProfilePage';
import { useAuthStore } from '../store/useAuthStore';
import { Navigate, Link, useSearchParams, useNavigate } from 'react-router-dom';
import { sheetsService, isMatchedInPanduAdminList, readLocalPanduAdminAccounts, isMatchedInBendaharaAdminList, readLocalBendaharaAdminAccounts } from '../services/sheetsService';
import { kwardaPtmaService } from '../services/kwardaPtmaService';
import { AdminBankMateriKwardaSection } from '../components/kwarda/AdminBankMateriKwardaSection';
import { AdminMaterialReviewSection } from '../components/materi/AdminMaterialReviewSection';
import { materialSubmissionService } from '../services/materialSubmissionService';
import { parseRolesField } from '../utils/memberUtils';
import { invalidateMasterMembersCache } from '../services/masterMembersService';
import { User, Materi, Content, MateriOrgItem } from '../types';
import LoadingPage from './LoadingPage';
import { cn, safeJsonParse, getDriveDirectLink, getCorsSafeUrl, safeHtml2Canvas, safeCanvasToDataURL } from '../lib/utils';
import { formatAudioUrl, handleAudioFileUpload, isGoogleDriveUrl } from '../utils/audioUtils';
import { handleDocumentFileUpload, handleDownloadDocument } from '../utils/documentUtils';
import { ThemeSongPlayer } from '../components/ThemeSongPlayer';
import { CopyAccountButton } from '../components/CopyAccountButton';
import { resolveTrackMetadata } from '../data/playlistCatalog';
import { CODE_GS_CONTENT as codeGsText } from '../services/codeGsText';
import { KWARDA_QABILAH_JATENG, resolveSingleCode } from '../data/kwardaList';
import {
  isLegacySoloOrPlainJayaMelati1Activity,
  isLegacySoloTrainingParticipant
} from '../utils/trainingUtils';
import { uploadImageToDrive, PROFILE_DRIVE_FOLDER_ID } from '../utils/imageUploadUtils';
import { SmartAvatarImg } from '../components/common/SmartAvatarImg';
import { exportRowsToXlsx } from '../utils/trainingExcelUtils';
import { TestManagementPanel } from '../components/training/TestManagementPanel';
import { TestSubmissionViewerModal } from '../components/training/TestSubmissionViewerModal';
import { DataPesertaPelatihanPanel } from '../components/training/DataPesertaPelatihanPanel';
import { RekapPresensiPanel } from '../components/training/RekapPresensiPanel';
import { RekapEvaluasiPanel } from '../components/training/RekapEvaluasiPanel';
import { AdminPenugasanWajib2Panel } from '../components/training/AdminPenugasanWajib2Panel';
import { AdminTrainerEvaluationPanel } from '../components/training/AdminTrainerEvaluationPanel';
import { AdminTrainingEvaluationPanel } from '../components/training/AdminTrainingEvaluationPanel';
import { AdminPeerEvaluationPanel } from '../components/training/AdminPeerEvaluationPanel';
import { AdminTravelBookPanel } from '../components/training/AdminTravelBookPanel';
import { TrainingSupervisorFormPanel } from '../components/training/TrainingSupervisorFormPanel';
import { TrainerSelfEvaluationDashboard } from '../components/training/TrainerSelfEvaluationDashboard';
import { ManajemenPelatihanPanel } from '../components/training/ManajemenPelatihanPanel';
import {
  SOSMED_PLATFORM_OPTIONS,
  SosmedLinkItem,
  parseSosmedList,
  parseKontakData,
  buildWaDigits,
  formatPlatformLink,
  getSosmedDisplayName,
  isSingletonContentSection,
  pickLatestSingletonContent
} from '../utils/contentUtils';

const KABUPATEN_KOTA_JATENG = KWARDA_QABILAH_JATENG.map(item => item.name);

export const safeLower = (val: any): string => {
  if (val === null || val === undefined) return '';
  if (typeof val === 'string') return val.toLowerCase();
  if (typeof val === 'number' || typeof val === 'boolean') return String(val).toLowerCase();
  if (typeof val === 'object') {
    if (val.name) return String(val.name).toLowerCase();
    if (val.label) return String(val.label).toLowerCase();
    if (val.title) return String(val.title).toLowerCase();
    return '';
  }
  return String(val).toLowerCase();
};

const ROLE_LABELS: Record<string, string> = {
  superadmin: 'Super Admin',
  admin: 'Admin Petugas',
  admin_pandu: 'Admin Pandu',
  admin_bendahara: 'Admin Bendahara',
  diklat: 'Admin Pelatih',
  admin_diklat: 'Admin Pelatih',
  kwarda: 'Kwarda/ PTMA',
  admin_kwarda: 'Kwarda/ PTMA',
  sugli: 'Dewan Sugli',
  dewan_sugli: 'Dewan Sugli',
  sugli_daerah: 'Dewan Sugli',
  sugli_wilayah: 'Dewan Sugli',
  jati1: 'Jaya Melati 1',
  jaya_melati_1: 'Jaya Melati 1',
  jati2: 'Jaya Melati 2',
  jaya_melati_2: 'Jaya Melati 2',
  jari1: 'Jaya Matahari 1',
  jaya_matahari_1: 'Jaya Matahari 1',
  jari2: 'Jaya Matahari 2',
  jaya_matahari_2: 'Jaya Matahari 2',
  jawi: 'Jaya Pertiwi',
  jaya_pertiwi: 'Jaya Pertiwi',
  pelatih_qabilah: 'Pelatih Qabilah',
  umum: 'Umum'
};

const ROLE_OPTIONS: { key: string; value: string; label: string }[] = [
  { key: 'superadmin', value: 'superadmin', label: 'Super Admin' },
  { key: 'admin', value: 'admin', label: 'Admin Petugas' },
  { key: 'admin_pandu', value: 'admin_pandu', label: 'Admin Pandu' },
  { key: 'admin_bendahara', value: 'admin_bendahara', label: 'Admin Bendahara' },
  { key: 'diklat', value: 'diklat', label: 'Admin Pelatih' },
  { key: 'kwarda', value: 'kwarda', label: 'Kwarda/ PTMA' },
  { key: 'pelatih_qabilah', value: 'pelatih_qabilah', label: 'Pelatih Qabilah' },
  { key: 'umum', value: 'umum', label: 'Umum' },
  { key: 'sugli', value: 'sugli', label: 'Dewan Sugli' },
  { key: 'jati1', value: 'jati1', label: 'Jaya Melati 1' },
  { key: 'jati2', value: 'jati2', label: 'Jaya Melati 2' },
  { key: 'jari1', value: 'jari1', label: 'Jaya Matahari 1' },
  { key: 'jari2', value: 'jari2', label: 'Jaya Matahari 2' },
  { key: 'jawi', value: 'jawi', label: 'Jaya Pertiwi' }
];

const truncateText = (text: string, maxLen: number): string => {
  if (!text) return '';
  return text.length > maxLen ? text.substring(0, maxLen - 3) + '...' : text;
};

const isValidName = (name?: string): boolean => {
  if (!name) return false;
  const trimmed = name.trim().toLowerCase();
  return trimmed !== '' && trimmed !== 'tanpa nama' && trimmed !== '-' && trimmed !== 'null' && trimmed !== 'undefined';
};

export default function AdminDashboard() {
  const { user, isAuthenticated } = useAuthStore();
  const memberPhotoInputRef = React.useRef<HTMLInputElement>(null);

  const handleMemberPhotoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) {
      showToast('error', 'Ukuran foto maksimal 10MB');
      return;
    }
    try {
      setBackgroundProcessingText('Mengunggah pas foto anggota ke Google Drive...');
      const uploaded = await uploadImageToDrive(file, {
        prefix: 'Profil',
        folder: 'Profil',
        folderId: PROFILE_DRIVE_FOLDER_ID,
        nameHint: formData.namaLengkap || 'Anggota',
        maxDim: 400,
        quality: 0.78
      });
      const finalUrl = uploaded.isDriveUrl
        ? (getDriveDirectLink(uploaded.previewUrl || uploaded.url) || uploaded.previewUrl || uploaded.url)
        : (uploaded.previewUrl || uploaded.url);
      setFormData(prev => ({ ...prev, photo: finalUrl }));
      if (uploaded.isDriveUrl) {
        showToast('success', 'Foto anggota berhasil diunggah ke Google Drive! Klik Simpan untuk memperbarui Spreadsheet.');
      } else {
        showToast(
          'error',
          uploaded.error || 'Foto belum berhasil diunggah ke Google Drive (masih pratinjau lokal). Pastikan Code.gs terbaru sudah di-deploy dan izin Google Drive disetujui.'
        );
      }
    } catch (err: any) {
      showToast('error', 'Gagal mengunggah foto: ' + (err?.message || 'Error'));
    } finally {
      setBackgroundProcessingText(null);
      e.target.value = '';
    }
  };

  const handleAdminDriveImageUpload = async (
    file: File | undefined,
    opts: { prefix: string; folder: string; nameHint?: string; maxDim?: number },
    onSuccess: (url: string) => void
  ) => {
    if (!file) return;
    try {
      setBackgroundProcessingText(`Mengunggah ${opts.prefix} ke Google Drive...`);
      const uploaded = await uploadImageToDrive(file, {
        prefix: opts.prefix,
        folder: opts.folder,
        nameHint: opts.nameHint || opts.prefix,
        maxDim: opts.maxDim || 1000
      });
      const finalUrl = uploaded.previewUrl || uploaded.url;
      onSuccess(finalUrl);
      showToast('success', uploaded.isDriveUrl ? `Gambar ${opts.prefix} berhasil diunggah ke Google Drive!` : `Gambar ${opts.prefix} berhasil diproses.`);
    } catch (err: any) {
      showToast('error', `Gagal mengunggah gambar ${opts.prefix}: ` + (err?.message || 'Error'));
    } finally {
      setBackgroundProcessingText(null);
    }
  };

  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const isDiklatAdmin = (user as any)?.adminType === 'diklat' || user?.email === 'diklat' || user?.email === 'diklat@hwjateng.com' || user?.role === 'admin_diklat';
  const isBendaharaAdmin = !isDiklatAdmin && isBendaharaAdminUser(user);
  const isPanduAdmin = !isDiklatAdmin && !isBendaharaAdmin && isPanduAdminUser(user);

  const [settings, setSettings] = useState<any>(() => {
    const base = {
      appName: '',
      orgName: '',
      waConfirmation: '628',
      gSheetApiUrl: typeof window !== 'undefined' ? (localStorage.getItem('VITE_GSHEET_API_URL') || import.meta.env.VITE_GSHEET_API_URL || '') : '',
      lastBackup: '-',
      trainingTypes: ['Jaya Melati 1', 'Jaya Melati 2', 'Jaya Matahari 1', 'Jaya Matahari 2'] as string[],
      trainingActivities: [] as any[],
      trainingLocations: [] as string[],
      trainingDates: [] as string[],
      upgradeFees: [
        { id: 'sugli', label: 'Dewan Sugli', value: 'Rp 0', note: 'Ajuan + SK via WhatsApp' },
        { id: 'kwarda', label: 'Kwarda/ PTMA', value: 'Rp 0', note: 'Ajuan + SK via WhatsApp' },
        { id: 'jati1', label: 'Jaya Melati 1', value: 'Rp 50.000', note: 'Konfirmasi Bayar' },
        { id: 'jati2', label: 'Jaya Melati 2', value: 'Rp 50.000', note: 'Konfirmasi Bayar' },
        { id: 'jari1', label: 'Jaya Matahari 1', value: 'Rp 50.000', note: 'Konfirmasi Bayar' },
      ],
      assignedTasks: [] as any[]
    };
    try {
      const rawLs = typeof window !== 'undefined' ? localStorage.getItem('hw_settings') : null;
      const winSettings = typeof window !== 'undefined' ? (window as any)?.hw_settings : null;
      const parsedLs = rawLs ? JSON.parse(rawLs) : null;
      const cached = parsedLs || winSettings;
      if (cached && typeof cached === 'object') {
        return {
          ...base,
          ...cached,
          gSheetApiUrl: base.gSheetApiUrl,
          trainingTypes: Array.isArray(cached.trainingTypes) ? cached.trainingTypes : base.trainingTypes,
          trainingActivities: (Array.isArray(cached.trainingActivities) ? cached.trainingActivities : []).filter(
            (a: any) => isOnlyTrainingActivity(a) && !isLegacySoloOrPlainJayaMelati1Activity(a)
          ),
          trainingLocations: Array.isArray(cached.trainingLocations) ? cached.trainingLocations : base.trainingLocations,
          trainingDates: Array.isArray(cached.trainingDates) ? cached.trainingDates : base.trainingDates,
          assignedTasks: Array.isArray(cached.assignedTasks) ? cached.assignedTasks : base.assignedTasks
        };
      }
    } catch {}
    return base;
  });

  const [activitiesList, setActivitiesList] = useState<any[]>(() => {
    try {
      const raw = typeof window !== 'undefined' ? localStorage.getItem('hw_activities') : null;
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {}
    return [];
  });

  const isRealAdmin = isAdminPortalUser(user);
  const [isTrainerScopeReady, setIsTrainerScopeReady] = useState<boolean>(() => Boolean(isAdminPortalUser(user)));

  const assignedTrainingEntries = useMemo(
    () => getAssignedTrainingActivitiesForUser(user, settings, activitiesList),
    [user, settings, activitiesList]
  );

  const isAppointedJayaMatahariTrainer = !isRealAdmin && assignedTrainingEntries.length > 0;
  const isPelatihOnly = isAppointedJayaMatahariTrainer;
  const isPelatihUser = isRealAdmin || isAppointedJayaMatahariTrainer;

  const isSuperAdminAccount = isSuperAdminUser(user);
  const canManageRoles = canManageMemberRoles(user);

  const [activeTab, setActiveTabState] = useState(() => {
    const tabParam = searchParams.get('tab');
    if (tabParam === 'akun') return 'akun';
    if (isPelatihOnly) return 'pelatihan';
    if (isDiklatAdmin) {
      if (['pelatihan', 'skt-hw', 'akun'].includes(tabParam || '')) return tabParam!;
      return 'pelatihan';
    }
    if (isBendaharaAdmin) {
      if (['kwarda-ptma', 'akun'].includes(tabParam || '')) {
        return tabParam!;
      }
      return 'kwarda-ptma';
    }
    if (isPanduAdmin) {
      if (tabParam === 'tugas') return 'pelatihan';
      if (['kegiatan', 'pelatihan', 'konten', 'skt-hw', 'akun'].includes(tabParam || '')) {
        return tabParam!;
      }
      return 'kegiatan';
    }
    if (tabParam === 'tugas') return 'pelatihan';
    if ((tabParam === 'admin' || tabParam === 'pengaturan') && user?.role !== 'superadmin') {
      return 'anggota';
    }
    if (['anggota', 'materi', 'konten', 'artikel', 'gpt-hw', 'admin', 'pengaturan', 'pelatihan', 'kegiatan', 'kwarda-ptma', 'skt-hw'].includes(tabParam || '')) {
      return tabParam!;
    }
    return 'anggota';
  });

  const setActiveTab = (tab: string) => {
    if (isBendaharaAdmin && !['kwarda-ptma', 'akun'].includes(tab)) {
      setActiveTabState('kwarda-ptma');
      setSearchParams({ tab: 'kwarda-ptma', subtab: 'keuangan' });
      return;
    }
    if (isDiklatAdmin && !['pelatihan', 'skt-hw', 'akun'].includes(tab)) {
      setActiveTabState('pelatihan');
      setSearchParams({ tab: 'pelatihan' });
      return;
    }
    if (isPanduAdmin && !['kegiatan', 'pelatihan', 'konten', 'skt-hw', 'akun'].includes(tab)) {
      setActiveTabState('kegiatan');
      setSearchParams({ tab: 'kegiatan' });
      return;
    }
    if ((tab === 'admin' || tab === 'pengaturan') && !isSuperAdminAccount) {
      setActiveTabState('anggota');
      setSearchParams({ tab: 'anggota' });
      return;
    }
    setActiveTabState(tab);
    if (isBendaharaAdmin && tab === 'kwarda-ptma') {
      setSearchParams({ tab: 'kwarda-ptma', subtab: 'keuangan' });
    } else {
      setSearchParams({ tab });
    }
  };

  useEffect(() => {
    const tab = searchParams.get('tab');
    const search = searchParams.get('search');

    if (isPelatihOnly) {
      if (activeTab !== 'pelatihan' && activeTab !== 'akun') {
        setActiveTabState('pelatihan');
      }
      const subtabParam = searchParams.get('subtab');
      if (subtabParam && ['peserta', 'presensi', 'ujian', 'tugas2', 'penilaian_pelatih', 'evaluasi', 'form_supervisor'].includes(subtabParam)) {
        setTrainingSubTab(subtabParam as any);
      }
      if (search) setTrainingSearchQuery(search);
      return;
    }
    if (isDiklatAdmin && !['pelatihan', 'skt-hw', 'akun'].includes(activeTab)) {
      setActiveTabState('pelatihan');
      return;
    }
    if (isBendaharaAdmin && !['kwarda-ptma', 'akun'].includes(activeTab)) {
      setActiveTabState('kwarda-ptma');
      setSearchParams({ tab: 'kwarda-ptma', subtab: 'keuangan' }, { replace: true });
      return;
    }
    if (isPanduAdmin && !['kegiatan', 'pelatihan', 'konten', 'skt-hw', 'akun'].includes(activeTab)) {
      setActiveTabState('kegiatan');
      setSearchParams({ tab: 'kegiatan' }, { replace: true });
      return;
    }
    if (!isSuperAdminAccount && (activeTab === 'admin' || activeTab === 'pengaturan')) {
      setActiveTabState('anggota');
      setSearchParams({ tab: 'anggota' }, { replace: true });
      return;
    }

    if (!tab) return;

    if (isDiklatAdmin) {
      if (['pelatihan', 'skt-hw', 'akun'].includes(tab)) {
        if (activeTab !== tab) setActiveTabState(tab);
        if (tab === 'pelatihan') {
          const subtabParam = searchParams.get('subtab');
          if (subtabParam && ['peserta', 'presensi', 'ujian', 'tugas2', 'penilaian_pelatih', 'penilaian_pelatihan', 'evaluasi', 'form_supervisor'].includes(subtabParam)) {
            setTrainingSubTab(subtabParam as any);
          }
        }
      } else {
        setActiveTabState('pelatihan');
      }
      return;
    }

    if (isBendaharaAdmin) {
      if (['kwarda-ptma', 'akun'].includes(tab)) {
        if (activeTab !== tab) setActiveTabState(tab);
      } else {
        setActiveTabState('kwarda-ptma');
        setSearchParams({ tab: 'kwarda-ptma', subtab: 'keuangan' }, { replace: true });
      }
      return;
    }

    if (isPanduAdmin) {
      if (tab === 'pelatihan' || tab === 'tugas') {
        setActiveTabState('pelatihan');
        const subtabParam = searchParams.get('subtab');
        if (tab === 'tugas') {
          setTrainingSubTab('ujian');
        } else if (subtabParam && ['peserta', 'presensi', 'ujian', 'tugas2', 'penilaian_pelatih', 'penilaian_pelatihan', 'evaluasi', 'form_supervisor'].includes(subtabParam)) {
          setTrainingSubTab(subtabParam as any);
        }
        if (search) setTrainingSearchQuery(search);
      } else if (['kegiatan', 'konten', 'skt-hw', 'akun'].includes(tab)) {
        if (activeTab !== tab) setActiveTabState(tab);
      } else {
        setActiveTabState('kegiatan');
        setSearchParams({ tab: 'kegiatan' }, { replace: true });
      }
      return;
    }

    if (tab === 'anggota') {
      setActiveTabState('anggota');
      if (search) setMemberSearchQuery(search);
    } else if (tab === 'pelatihan' || tab === 'tugas') {
      setActiveTabState('pelatihan');
      const subtabParam = searchParams.get('subtab');
      if (tab === 'tugas') {
        setTrainingSubTab('ujian');
      } else if (subtabParam && ['peserta', 'presensi', 'ujian', 'tugas2', 'penilaian_pelatih', 'penilaian_pelatihan', 'evaluasi', 'form_supervisor'].includes(subtabParam)) {
        setTrainingSubTab(subtabParam as any);
      }
      if (search) setTrainingSearchQuery(search);
    } else if ((tab === 'admin' || tab === 'pengaturan') && !isSuperAdminAccount) {
      setActiveTabState('anggota');
    } else if (['materi', 'konten', 'artikel', 'e-majalah', 'pesan-lagu', 'e-surat', 'hw-go', 'gpt-hw', 'admin', 'pengaturan', 'kegiatan', 'kwarda-ptma', 'skt-hw', 'akun'].includes(tab)) {
      if (activeTab !== tab) {
        setActiveTabState(tab);
      }
    } else {
      setActiveTabState('anggota');
    }
  }, [searchParams, isDiklatAdmin, isBendaharaAdmin, isPanduAdmin, isPelatihOnly, isSuperAdminAccount, activeTab]);
  const [loading, setLoading] = useState(false);
  const [newSongRequestsCount, setNewSongRequestsCount] = useState(0);
  useEffect(() => {
    if (!isAuthenticated || !user || isDiklatAdmin || isPanduAdmin || isBendaharaAdmin || isPelatihOnly) {
      return;
    }
    let cancelled = false;
    let latestOrders: any[] = [];
    const refreshSongCount = async () => {
      try {
        const list = await songRequestService.listAllSongRequests(user);
        latestOrders = list;
        if (!cancelled) {
          setNewSongRequestsCount(countUnreadNewSongRequests(list));
        }
      } catch {
        // ignore background badge refresh errors
      }
    };
    const recomputeUnread = () => {
      if (!cancelled) {
        setNewSongRequestsCount(countUnreadNewSongRequests(latestOrders));
      }
    };
    refreshSongCount();
    const handleSync = () => {
      refreshSongCount();
    };
    const handleStorage = (e: StorageEvent) => {
      if (e.key === SONG_REQUESTS_READ_IDS_KEY) {
        recomputeUnread();
      }
    };
    window.addEventListener(SONG_REQUESTS_SYNC_CHANNEL, handleSync);
    window.addEventListener(SONG_REQUESTS_READ_CHANNEL, recomputeUnread);
    window.addEventListener('storage', handleStorage);
    const intervalId = window.setInterval(() => {
      if (typeof document === 'undefined' || document.visibilityState === 'visible') {
        refreshSongCount();
      }
    }, 20000);
    return () => {
      cancelled = true;
      window.removeEventListener(SONG_REQUESTS_SYNC_CHANNEL, handleSync);
      window.removeEventListener(SONG_REQUESTS_READ_CHANNEL, recomputeUnread);
      window.removeEventListener('storage', handleStorage);
      window.clearInterval(intervalId);
    };
  }, [isAuthenticated, user, isDiklatAdmin, isPanduAdmin, isBendaharaAdmin, isPelatihOnly]);
  const [pendingEsuratCount, setPendingEsuratCount] = useState<number>(() => getAdminPendingEsuratBadge());
  useEffect(() => {
    if (!isAuthenticated || !user || isDiklatAdmin || isPanduAdmin || isBendaharaAdmin || isPelatihOnly) {
      return;
    }
    let cancelled = false;
    const refreshEsuratCount = async () => {
      try {
        const bundle = await fetchEsuratBundle();
        if (!cancelled) {
          setPendingEsuratCount(countAdminPendingPengajuan(bundle.pengajuan));
        }
      } catch {
        // ignore background E-Surat badge refresh errors
      }
    };
    refreshEsuratCount();
    const handleEsuratSync = () => {
      refreshEsuratCount();
    };
    window.addEventListener(ESURAT_SYNC_CHANNEL, handleEsuratSync);
    const intervalId = window.setInterval(() => {
      if (typeof document === 'undefined' || document.visibilityState === 'visible') {
        refreshEsuratCount();
      }
    }, 20000);
    return () => {
      cancelled = true;
      window.removeEventListener(ESURAT_SYNC_CHANNEL, handleEsuratSync);
      window.clearInterval(intervalId);
    };
  }, [isAuthenticated, user, isDiklatAdmin, isPanduAdmin, isBendaharaAdmin, isPelatihOnly]);
  const [backgroundProcessingText, setBackgroundProcessingText] = useState<string | null>(null);
  const [toastNotification, setToastNotification] = useState<{
    id: string;
    type: 'success' | 'error' | 'info';
    message: string;
  } | null>(null);

  const showToast = useCallback((type: 'success' | 'error' | 'info', message: string, duration = 4000) => {
    const id = Date.now().toString();
    setToastNotification({ id, type, message });
    setTimeout(() => {
      setToastNotification(curr => curr?.id === id ? null : curr);
    }, duration);
  }, []);
  
  // State for CRUD
  const [members, setMembers] = useState<any[]>(() => sheetsService.getCachedMembersSync());
  const [isMembersSyncing, setIsMembersSyncing] = useState<boolean>(() => sheetsService.getCachedMembersSync().length === 0);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingMember, setEditingMember] = useState<any>(null);
  const [formData, setFormData] = useState({
    namaLengkap: '',
    email: '',
    role: 'umum',
    roles: ['umum'] as string[],
    jenisKelamin: 'L',
    golongan: 'Penghela',
    golonganPelatih: 'Penghela',
    pelatihan: [] as string[],
    pendidikan: 'SMA/SMK/MA',
    asalKwarda: '',
    qabilah: '',
    alamat: '',
    noHp: '',
    sosmed: '',
    password: '',
    isVerified: true,
    upgradeRequests: [] as string[],
    photo: '',
    tempatLahir: '',
    tanggalLahir: '',
    nbm: '',
    noKta: ''
  });

  // Appoint Staff Admin Modal State (Super Admin Only - Member Picker)
  const [isAppointAdminModalOpen, setIsAppointAdminModalOpen] = useState(false);
  const [appointAdminSearch, setAppointAdminSearch] = useState('');
  const [selectedMemberToAppoint, setSelectedMemberToAppoint] = useState<any>(null);
  const [appointAdminRole, setAppointAdminRole] = useState<'admin_pandu' | 'admin_bendahara' | 'admin' | 'superadmin'>('admin_pandu');
  const [isAppointingAdmin, setIsAppointingAdmin] = useState(false);

  const [materiList, setMateriList] = useState<Materi[]>([]);
  const [pendingMemberMateriCount, setPendingMemberMateriCount] = useState<number>(0);
  const [kwardaMateriBank, setKwardaMateriBank] = useState<MateriOrgItem[]>([]);
  const [loadingKwardaMateriBank, setLoadingKwardaMateriBank] = useState(false);
  const [materiFilter, setMateriFilter] = useState('semua');
  const [materiSearch, setMateriSearch] = useState('');
  const [isMateriModalOpen, setIsMateriModalOpen] = useState(false);
  const [editingMateri, setEditingMateri] = useState<Materi | null>(null);
  const [materiFormData, setMateriFormData] = useState({
    judul: '',
    konten: '',
    kategori: 'umum',
    coverImage: 'https://upload.wikimedia.org/wikipedia/id/b/ba/Logo_Hizbul_Wathan.png',
    driveUrl: '',
    linkExternal: ''
  });
  const [isRestoringMateri, setIsRestoringMateri] = useState(false);
  const [isScanningMateri, setIsScanningMateri] = useState(false);

  // Kegiatan HW Jateng State
  const [activityApplicationsList, setActivityApplicationsList] = useState<any[]>([]);
  const [activityCategoriesList, setActivityCategoriesList] = useState<string[]>(['Rapat HW', 'Silaturahmi', 'Perkemahan', 'Musyawarah']);
  const [newCategoryInput, setNewCategoryInput] = useState('');
  const [editingCategoryName, setEditingCategoryName] = useState<string | null>(null);
  const [editingCategoryValue, setEditingCategoryValue] = useState('');
  const [isSavingCategory, setIsSavingCategory] = useState(false);
  const [activitySubTab, setActivitySubTab] = useState<'kegiatan' | 'jenis' | 'peserta' | 'presensi'>('kegiatan');
  const [scannerActivity, setScannerActivity] = useState<any | null>(null);
  const [pendingDeleteActivity, setPendingDeleteActivity] = useState<{ id: string; title: string } | null>(null);
  const [activityAttendanceRows, setActivityAttendanceRows] = useState<AttendanceRecapRow[]>([]);
  const [directCheckInBusyId, setDirectCheckInBusyId] = useState<string | null>(null);
  const [isKegiatanModalOpen, setIsKegiatanModalOpen] = useState(false);
  const [editingKegiatan, setEditingKegiatan] = useState<any | null>(null);
  const [kegiatanFormData, setKegiatanFormData] = useState({
    namaKegiatan: '',
    kategori: 'Rapat HW',
    tanggal: '',
    lokasi: '',
    biaya: 'Gratis',
    status: 'Buka',
    kuota: '100 Peserta',
    deskripsi: '',
    gambarUrl: 'https://images.unsplash.com/photo-1510312305653-8ed496efae75?auto=format&fit=crop&q=80&w=800',
    youtubeUrl: '',
    themeSongUrl: '',
    themeSongTitle: '',
    penyelenggara: 'Kwartir Wilayah HW Jawa Tengah',
    rekeningPembiayaan: 'Bank Syariah Indonesia (BSI) 7307427448 a.n. Kwarwil HW Jateng',
    noWhatsappPanitia: '089688754000',
    proposalUrl: '',
    nomorSuratPiagam: '',
    piagamTemplateUrl: '',
    registrationType: 'internal' as 'internal' | 'external',
    externalLinks: [{ id: '1', label: 'Formulir Pendaftaran', url: '' }]
  });
  const [isSavingActivity, setIsSavingActivity] = useState(false);
  const [selectedActivityForParticipants, setSelectedActivityForParticipants] = useState<string>('semua');
  const [activityParticipantSearchQuery, setActivityParticipantSearchQuery] = useState<string>('');
  const [previewActivity, setPreviewActivity] = useState<any | null>(null);
  const [isPreviewActivityModalOpen, setIsPreviewActivityModalOpen] = useState(false);

  const handlePreviewActivity = (act: any) => {
    setPreviewActivity(act);
    setIsPreviewActivityModalOpen(true);
  };

  const nonTrainingActivities = useMemo(
    () => (activitiesList || []).filter((a: any) => !isOnlyTrainingActivity(a)),
    [activitiesList]
  );

  const validActivityApplications = useMemo(() => {
    if (!activityApplicationsList?.length || !nonTrainingActivities.length) return [];
    return activityApplicationsList.filter((app: any) =>
      nonTrainingActivities.some((act: any) => isParticipantOfActivity(app, act))
    );
  }, [activityApplicationsList, nonTrainingActivities]);

  const activityParticipantCountMap = useMemo(() => {
    const map: Record<string, number> = {};
    if (!activityApplicationsList?.length || !activitiesList?.length) return map;
    for (const act of activitiesList) {
      if (!act?.id) continue;
      map[act.id] = activityApplicationsList.filter((app: any) => isParticipantOfActivity(app, act)).length;
    }
    return map;
  }, [activityApplicationsList, activitiesList]);

  const displayedActivityApplications = useMemo(() => {
    if (!validActivityApplications?.length) return [];
    let list = validActivityApplications;
    if (selectedActivityForParticipants !== 'semua') {
      const targetAct =
        nonTrainingActivities.find(a => a.id === selectedActivityForParticipants) ||
        activitiesList.find(a => a.id === selectedActivityForParticipants) ||
        { id: selectedActivityForParticipants };
      list = list.filter(app => isParticipantOfActivity(app, targetAct));
    }
    const q = activityParticipantSearchQuery.toLowerCase().trim();
    if (q) {
      list = list.filter((app: any) => {
        const haystack = [
          app?.namaLengkap,
          app?.nama,
          app?.noKta,
          app?.nomorKta,
          app?.nbm,
          app?.unsur,
          app?.utusan,
          app?.asalKwarda,
          app?.asalDaerah,
          app?.qabilah,
          app?.qabilahPtma,
          app?.jabatan,
          app?.kategoriUndangan,
          app?.noHp,
          app?.noWa,
          app?.email,
          app?.namaKegiatan
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        return haystack.includes(q);
      });
    }
    return sortActivityAppsByDate(list, true);
  }, [validActivityApplications, selectedActivityForParticipants, activityParticipantSearchQuery, nonTrainingActivities, activitiesList]);

  // Registered Members Tab Filters & Pagination
  const [memberSearchQuery, setMemberSearchQuery] = useState('');
  const [memberFilterRole, setMemberFilterRole] = useState('semua');
  const [memberFilterStatus, setMemberFilterStatus] = useState<'semua' | 'aktif' | 'menunggu' | 'upgrade'>('semua');
  const [memberFilterGender, setMemberFilterGender] = useState<'semua' | 'L' | 'P'>('semua');
  const [memberFilterGolongan, setMemberFilterGolongan] = useState<string>('semua');
  const [memberPage, setMemberPage] = useState(1);
  const [memberPageSize] = useState(25);

  // Bulk Selection & Batch Actions State (Anggota & Peserta Kegiatan)
  const [selectedMemberIds, setSelectedMemberIds] = useState<string[]>([]);
  const [bulkMemberGolongan, setBulkMemberGolongan] = useState('');
  const [bulkMemberRole, setBulkMemberRole] = useState('');
  const [bulkMemberBusy, setBulkMemberBusy] = useState(false);
  const [syncingAnggotaHwNames, setSyncingAnggotaHwNames] = useState(false);

  const [selectedActivityParticipantIds, setSelectedActivityParticipantIds] = useState<string[]>([]);
  const [bulkTargetActivityId, setBulkTargetActivityId] = useState('');
  const [bulkActivityBusy, setBulkActivityBusy] = useState(false);

  const [bulkConfirmModal, setBulkConfirmModal] = useState<{
    title: string;
    description: string;
    confirmLabel: string;
    onConfirm: () => Promise<void>;
  } | null>(null);
  const [bulkConfirmRunning, setBulkConfirmRunning] = useState(false);

  const [selectedContentSection, setSelectedContentSection] = useState<string | null>(null);
  const [contents, setContents] = useState<Content[]>([]);
  const [contentList, setContentList] = useState<Content[]>([]);
  const [isContentModalOpen, setIsContentModalOpen] = useState(false);
  const [editingContent, setEditingContent] = useState<Content | null>(null);
  const [selectedLyricsTrack, setSelectedLyricsTrack] = useState<{ title: string; lyrics: string; creator?: string; vocalist?: string } | null>(null);
  const [playlistSearchQuery, setPlaylistSearchQuery] = useState('');
  const [sosmedRows, setSosmedRows] = useState<SosmedLinkItem[]>([]);
  const [uploadingProfilCover, setUploadingProfilCover] = useState(false);
  const [contentFormData, setContentFormData] = useState({
    field1: '',
    field2: '',
    field3: '',
    field4: '',
    field5: ''
  });

  // Aggregates playlist tracks strictly from database and local storage (NO mock / ghost songs)
  const getAllPlaylistTracks = useCallback((rawContents: Content[]): Content[] => {
    let deletedIds: string[] = [];
    try {
      const s = localStorage.getItem('hw_settings');
      if (s) {
        const parsedS = JSON.parse(s);
        if (Array.isArray(parsedS.deletedContentIds)) {
          deletedIds = parsedS.deletedContentIds.map((x: any) => String(x));
        }
      }
    } catch (e) {}

    const fromContents = (rawContents || []).filter(c => c && isContentSectionMatch(c.section, 'playlist') && !deletedIds.includes(String(c.id)));
    
    let fromLocal: any[] = [];
    try {
      const plStored = localStorage.getItem('hw_playlist') || localStorage.getItem('playlist');
      if (plStored) {
        const parsed = JSON.parse(plStored);
        if (Array.isArray(parsed)) {
          fromLocal = parsed.filter((c: any) => c && !deletedIds.includes(String(c.id)));
        }
      }
    } catch (e) {}

    const all = [...fromContents, ...fromLocal];
    const dedupMap = new Map<string, Content>();

    all.forEach((item: any) => {
      if (!item) return;
      if (item.id && deletedIds.includes(String(item.id))) return;

      const title = (item.field2 || item.judul || item.title || '').trim();
      if (!title || title.toLowerCase() === 'judul lagu' || title === '-') return;

      const normTitleKey = title.toLowerCase().replace(/[^a-z0-9]/g, '');
      const idKey = String(item.id || '').trim().toLowerCase();

      let targetKey = idKey || normTitleKey;
      for (const [k, v] of dedupMap.entries()) {
        const vTitle = (v.field2 || (v as any).judul || (v as any).title || '').trim().toLowerCase().replace(/[^a-z0-9]/g, '');
        if ((idKey && String(v.id).toLowerCase() === idKey) || (normTitleKey && vTitle === normTitleKey)) {
          targetKey = k;
          break;
        }
      }

      const existing = dedupMap.get(targetKey);
      const creator = (item.field3 || (item as any).pencipta || (item as any).creator || (existing ? (existing.field3 || (existing as any).pencipta) : '') || '').trim();
      const vocalist = (item.field4 || (item as any).vokalis || (item as any).vocalist || (existing ? (existing.field4 || (existing as any).vokalis) : '') || '').trim();
      const lyrics = (item.field5 || (item as any).lirik || (item as any).lyrics || (existing ? (existing.field5 || (existing as any).lirik) : '') || '').trim();
      const audioUrl = (item.field1 || (item as any).audioUrl || (item as any).audiourl || (existing ? (existing.field1 || (existing as any).audioUrl) : '') || '').trim();

      const merged: Content = {
        ...(existing || {}),
        ...item,
        id: item.id || (existing ? existing.id : `playlist-${targetKey}`),
        section: 'playlist',
        type: 'list',
        field1: audioUrl,
        field2: title,
        field3: creator || 'Muhammad Dzikron',
        field4: vocalist || 'HW Jateng',
        field5: lyrics,
        judul: title,
        title: title,
        pencipta: creator || 'Muhammad Dzikron',
        creator: creator || 'Muhammad Dzikron',
        vokalis: vocalist || 'HW Jateng',
        vocalist: vocalist || 'HW Jateng',
        audioUrl: audioUrl,
        audiourl: audioUrl,
        lirik: lyrics,
        lyrics: lyrics,
      };

      dedupMap.set(targetKey, merged);
    });

    const result = Array.from(dedupMap.values());
    return result;
  }, []);

  const filteredPlaylist = useMemo(() => {
    if (selectedContentSection !== 'playlist') return contentList;
    if (!playlistSearchQuery.trim()) return contentList;
    const q = playlistSearchQuery.toLowerCase();
    return contentList.filter(item => {
      const meta = resolveTrackMetadata(item);
      return (
        meta.title.toLowerCase().includes(q) ||
        meta.creator.toLowerCase().includes(q) ||
        meta.vocalist.toLowerCase().includes(q) ||
        meta.lyrics.toLowerCase().includes(q) ||
        (meta.category && meta.category.toLowerCase().includes(q))
      );
    });
  }, [selectedContentSection, contentList, playlistSearchQuery]);

  const [passwordFormData, setPasswordFormData] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: ''
  });
  const [passwordLoading, setPasswordLoading] = useState(false);
  const [passwordMessage, setPasswordMessage] = useState({ type: '', text: '' });
  
  const [isSavingSettings, setIsSavingSettings] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [showAppsScriptGuide, setShowAppsScriptGuide] = useState(false);
  const [copiedScript, setCopiedScript] = useState(false);

  // Training Management States & Deduplication
  const [trainingAppsRaw, setTrainingAppsRaw] = useState<any[]>([]);

  const deduplicateTrainingApps = useCallback((apps: any[]) => {
    if (!Array.isArray(apps)) return [];
    return consolidateTrainingApplications(apps);
  }, []);

  const setTrainingApps = useCallback((data: any | ((prev: any[]) => any[])) => {
    if (typeof data === 'function') {
      setTrainingAppsRaw(prev => deduplicateTrainingApps(data(prev)));
    } else {
      setTrainingAppsRaw(deduplicateTrainingApps(data));
    }
  }, [deduplicateTrainingApps]);

  const trainingApps = trainingAppsRaw;
  const [trainingSearchQuery, setTrainingSearchQuery] = useState('');
  const [trainingFilterStatus, setTrainingFilterStatus] = useState('Semua');
  const [trainingFilterActivity, setTrainingFilterActivity] = useState('Semua');
  const [trainingRejectId, setTrainingRejectId] = useState<string | null>(null);
  const [trainingRejectReason, setTrainingRejectReason] = useState('');
  const [isTrainingRejectModalOpen, setIsTrainingRejectModalOpen] = useState(false);
  const [trainingMainTab, setTrainingMainTab] = useState<'peserta_evaluasi' | 'manajemen_pelatihan'>('peserta_evaluasi');
  const [trainingSubTab, setTrainingSubTab] = useState<'peserta' | 'presensi' | 'ujian' | 'tugas2' | 'penilaian_pelatih' | 'penilaian_pelatihan' | 'penilaian_peserta' | 'evaluasi' | 'form_supervisor' | 'buku_bepergian'>(() => {
    const sub = searchParams.get('subtab');
    if (sub && ['peserta', 'presensi', 'ujian', 'tugas2', 'penilaian_pelatih', 'penilaian_pelatihan', 'penilaian_peserta', 'evaluasi', 'form_supervisor', 'buku_bepergian'].includes(sub)) {
      return sub as any;
    }
    return searchParams.get('tab') === 'tugas' ? 'ujian' : 'peserta';
  });

  useEffect(() => {
    if (isPelatihOnly && trainingMainTab !== 'peserta_evaluasi') {
      setTrainingMainTab('peserta_evaluasi');
    }
  }, [isPelatihOnly, trainingMainTab]);

  // Training Edit States
  const [editingTrainingApp, setEditingTrainingApp] = useState<any | null>(null);
  const [isEditTrainingModalOpen, setIsEditTrainingModalOpen] = useState(false);

  // Add participant states
  const [isAddParticipantModalOpen, setIsAddParticipantModalOpen] = useState(false);
  const [addParticipantMode, setAddParticipantMode] = useState<'select' | 'manual'>('select');
  const [addParticipantSelectedMemberId, setAddParticipantSelectedMemberId] = useState('');
  const [addParticipantLevel, setAddParticipantLevel] = useState<'Jati 1' | 'Jati 2' | 'Jari 1'>('Jati 1');
  const [addParticipantPelatihGolongan, setAddParticipantPelatihGolongan] = useState('Tunas Athfal');
  const [addParticipantLokasi, setAddParticipantLokasi] = useState('');
  const [addParticipantTanggal, setAddParticipantTanggal] = useState('');
  const [addParticipantSearchQuery, setAddParticipantSearchQuery] = useState('');
  const [isSubmittingAddParticipant, setIsSubmittingAddParticipant] = useState(false);
  const [addParticipantForm, setAddParticipantForm] = useState({
    nama: '',
    nbm: '',
    email: '',
    noWa: '',
    tempatLahir: '',
    tanggalLahir: '',
    jenisKelamin: 'L',
    asalDaerah: '',
    qabilah: '',
    pendidikan: '',
    photo: '',
    pelatihanAkanDiikuti: '',
    activityId: '',
    jenisPelatihan: '',
    pelatihGolongan: 'Tunas Athfal',
    golonganAnggota: 'Pengenal',
    lokasiPelatihan: '',
    tanggalPelatihan: '',
    biayaPelatihan: 'Rp 50.000',
    rekeningPembiayaan: 'Bank Syariah Indonesia (BSI) 7307427448 a.n. Kwarwil HW Jateng',
    status: 'approved',
    statusPembayaran: 'Lunas'
  });

  // Activity Participant Add & Edit States
  const [editingActivityParticipant, setEditingActivityParticipant] = useState<any | null>(null);
  const [isEditActivityParticipantModalOpen, setIsEditActivityParticipantModalOpen] = useState(false);
  const [isAddActivityParticipantModalOpen, setIsAddActivityParticipantModalOpen] = useState(false);
  const [isSavingActivityParticipant, setIsSavingActivityParticipant] = useState(false);
  const [addActivityParticipantMode, setAddActivityParticipantMode] = useState<'select' | 'manual'>('select');
  const [addActivityMemberSearchQuery, setAddActivityMemberSearchQuery] = useState('');
  const [selectedActivityMemberRefId, setSelectedActivityMemberRefId] = useState('');
  const [addActivityParticipantForm, setAddActivityParticipantForm] = useState({
    activityId: '',
    namaKegiatan: '',
    userId: '',
    namaLengkap: '',
    noKta: '',
    unsur: 'Kwarwil HW Jateng',
    utusan: ACTIVITY_KWARDA_OPTIONS[0] || '',
    qabilahPtma: ACTIVITY_QABILAH_PTMA_OPTIONS[0] || '',
    jabatan: 'Anggota',
    kategoriUndangan: 'Peserta',
    noHp: '',
    email: ''
  });

  // Super Admin WhatsApp Participant Recap Share Modal State
  const [isShareRecapModalOpen, setIsShareRecapModalOpen] = useState(false);
  const [shareRecapActivityId, setShareRecapActivityId] = useState<string>('');
  const [copiedRecapText, setCopiedRecapText] = useState(false);

  const handleOpenShareRecapModal = (preferredActivityId?: string) => {
    const nonTrainingActs = (activitiesList || []).filter((a: any) => !isOnlyTrainingActivity(a));
    const initialId =
      preferredActivityId ||
      (selectedActivityForParticipants && selectedActivityForParticipants !== 'semua'
        ? selectedActivityForParticipants
        : (nonTrainingActs[0]?.id || 'semua'));
    setShareRecapActivityId(initialId);
    setCopiedRecapText(false);
    setIsShareRecapModalOpen(true);
  };

  // Grading Modal States
  const [isGradingModalOpen, setIsGradingModalOpen] = useState(false);
  const [selectedTrainingApp, setSelectedTrainingApp] = useState<any>(null);
  const [gradeInput, setGradeInput] = useState('');
  const [remarkInput, setRemarkInput] = useState('');
  const [graduationStatusInput, setGraduationStatusInput] = useState('Lulus');
  const [viewingTestApp, setViewingTestApp] = useState<any | null>(null);
  
  // Inputs for training settings (Type, Activity, Location, Date)
  const [newTypeInput, setNewTypeInput] = useState('');
  const [newLocationInput, setNewLocationInput] = useState('');
  const [newDateInput, setNewDateInput] = useState('');
  
  // Pelatihan Modal State
  const [isPelatihanModalOpen, setIsPelatihanModalOpen] = useState(false);
  const [editingPelatihanId, setEditingPelatihanId] = useState<string | null>(null);
  const [isSavingPelatihan, setIsSavingPelatihan] = useState(false);
  const [pelatihanForm, setPelatihanForm] = useState({
    namaPelatihan: '',
    jenisPelatihan: 'Jaya Melati 1',
    jenjangGolongan: 'Pengenal',
    kualifikasiPelatih: 'Pelatih Pratama',
    lokasiPelatihan: '',
    tanggalPelatihan: '',
    status: 'Buka' as 'Buka' | 'Berjalan' | 'Selesai' | 'Tutup',
    kuota: '40 Peserta',
    deskripsi: '',
    pelatih: [] as string[],
    asistenPelatih: [] as string[],
    persyaratan: '',
    biayaPelatihan: 'Rp 50.000',
    rekeningPembiayaan: 'Bank Syariah Indonesia (BSI) 7307427448 a.n. Kwarwil HW Jateng',
    noWhatsappPanitia: '089688754000',
    proposalUrl: '',
    jadwalUrl: '',
    gambarUrl: '',
    nomorSuratPiagam: '',
    penyelenggaraPelatihan: '',
    piagamTemplateUrl: ''
  });

  // Deteksi otomatis anggota ber-role Jaya Matahari 1 (untuk Tim Pelatih) & Jaya Melati 2 tanpa role Jaya Matahari 1 (untuk Asisten Pelatih)
  const detectedJayaMatahari1Members = useMemo(() => {
    const seen = new Set<string>();
    return members.filter(m => {
      if (!isJayaMatahari1Member(m)) return false;
      const name = (m.namaLengkap || m.nama || '').trim();
      if (!name || seen.has(name.toLowerCase())) return false;
      seen.add(name.toLowerCase());
      return true;
    });
  }, [members]);

  const detectedJayaMelati2Members = useMemo(() => {
    const seen = new Set<string>();
    return members.filter(m => {
      if (!isJayaMelati2Member(m)) return false;
      if (isJayaMatahari1Member(m)) return false;
      const name = (m.namaLengkap || m.nama || '').trim();
      if (!name || seen.has(name.toLowerCase())) return false;
      seen.add(name.toLowerCase());
      return true;
    });
  }, [members]);

  // Trainer & Assistant filtering state
  const [trainerSearchQuery, setTrainerSearchQuery] = useState('');
  const [assistantSearchQuery, setAssistantSearchQuery] = useState('');

  // Schedule Editing States
  const [editingScheduleAppId, setEditingScheduleAppId] = useState<string | null>(null);
  const [editPelatihan, setEditPelatihan] = useState<string>('');
  const [editLokasi, setEditLokasi] = useState<string>('');
  const [editTanggal, setEditTanggal] = useState<string>('');

  // Program Level Selectors for sub-tabs
  const [selectedPresensiProg, setSelectedPresensiProg] = useState<'Jati 1' | 'Jati 2' | 'Jari 1'>('Jati 1');
  const [selectedTugasProg, setSelectedTugasProg] = useState<'Jati 1' | 'Jati 2' | 'Jari 1'>('Jati 1');
  const [selectedTugasMateriId, setSelectedTugasMateriId] = useState<string>('all');
  const [tugasFilterType, setTugasFilterType] = useState<'all' | 'pre_done' | 'post_done' | 'tugas_done' | 'incomplete'>('all');
  const [tugasSearchQuery, setTugasSearchQuery] = useState('');
  const [showAssignTaskModal, setShowAssignTaskModal] = useState(false);
  const [assigningMateri, setAssigningMateri] = useState<Materi | null>(null);
  const [assignTaskInstruksi, setAssignTaskInstruksi] = useState('');
  const [assignTaskDeadline, setAssignTaskDeadline] = useState('');
  const [selectedGradeProg, setSelectedGradeProg] = useState<'Jati 1' | 'Jati 2' | 'Jari 1'>('Jati 1');
  const [penilaianSearchQuery, setPenilaianSearchQuery] = useState('');
  const [penilaianStatusFilter, setPenilaianStatusFilter] = useState<'all' | 'Lulus' | 'Lulus Bersyarat' | 'Tidak Lulus' | 'belum'>('all');
  const [selectedPiagamProg, setSelectedPiagamProg] = useState<'Jati 1' | 'Jati 2' | 'Jari 1'>('Jati 1');

  // Piagam Certificate Preview Modal & WA Tagihan Modal
  const [isPiagamModalOpen, setIsPiagamModalOpen] = useState(false);
  const [piagamParticipant, setPiagamParticipant] = useState<any>(null);
  const [waTagihanApp, setWaTagihanApp] = useState<any | null>(null);

  const handleAssignTask = async (task: any) => {
    try {
      const currentTasks = Array.isArray(settings.assignedTasks) ? settings.assignedTasks : [];
      const filtered = currentTasks.filter(t => !(t.level === task.level && t.materiId === task.materiId));
      const updatedTasks = [...filtered, task];
      
      const payload = {
        ...settings,
        assignedTasks: updatedTasks
      };
      
      await sheetsService.saveSettings(payload);
      setSettings(prev => ({ ...prev, assignedTasks: updatedTasks }));
      showToast('success', 'Tugas berhasil diberikan!');
      setShowAssignTaskModal(false);
      setAssigningMateri(null);
      setAssignTaskInstruksi('');
      setAssignTaskDeadline('');
    } catch (error) {
      console.error('Gagal memberikan tugas:', error);
      showToast('error', 'Gagal memberikan tugas.');
    }
  };

  const handleUnassignTask = async (level: string, materiId: string) => {
    try {
      const currentTasks = Array.isArray(settings.assignedTasks) ? settings.assignedTasks : [];
      const updatedTasks = currentTasks.filter(t => !(t.level === level && t.materiId === materiId));
      
      const payload = {
        ...settings,
        assignedTasks: updatedTasks
      };
      
      await sheetsService.saveSettings(payload);
      setSettings(prev => ({ ...prev, assignedTasks: updatedTasks }));
      showToast('success', 'Penugasan berhasil ditarik.');
      setShowAssignTaskModal(false);
      setAssigningMateri(null);
      setAssignTaskInstruksi('');
      setAssignTaskDeadline('');
    } catch (error) {
      console.error('Gagal menarik tugas:', error);
      showToast('error', 'Gagal menarik tugas.');
    }
  };

  const allTrainingActivitiesList = useMemo(() => {
    const map = new Map<string, any>();
    (settings.trainingActivities || [])
      .filter((a: any) => isOnlyTrainingActivity(a) && !isLegacySoloOrPlainJayaMelati1Activity(a))
      .forEach((a: any) => {
        if (a && a.id) map.set(a.id, a);
      });
    (activitiesList || [])
      .filter((a: any) => isOnlyTrainingActivity(a) && !isLegacySoloOrPlainJayaMelati1Activity(a))
      .forEach((a: any) => {
        if (a && a.id) {
          if (map.has(a.id)) {
            map.set(a.id, { ...map.get(a.id), ...a });
          } else {
            map.set(a.id, a);
          }
        }
      });
    return Array.from(map.values()).filter(
      (a: any) => isOnlyTrainingActivity(a) && !isLegacySoloOrPlainJayaMelati1Activity(a)
    );
  }, [settings.trainingActivities, activitiesList]);

  const scopedTrainingActivities = useMemo(() => {
    if (!isPelatihOnly) return allTrainingActivitiesList;
    return assignedTrainingEntries.map((e) => e.activity).filter(Boolean);
  }, [isPelatihOnly, assignedTrainingEntries, allTrainingActivitiesList]);

  const trainingMemberLookupMap = useMemo(
    () => buildTrainingMemberLookupMap(members),
    [members]
  );

  const scopedTrainingApps = useMemo(() => {
    const baseApps = !isPelatihOnly
      ? trainingApps
      : scopedTrainingActivities.length === 0
        ? []
        : trainingApps.filter((app) =>
            scopedTrainingActivities.some((act) =>
              doesTrainingAppMatchActivity(app, act, allTrainingActivitiesList)
            )
          );
    return baseApps.map((app) => enrichTrainingAppWithMember(app, trainingMemberLookupMap));
  }, [isPelatihOnly, trainingApps, scopedTrainingActivities, allTrainingActivitiesList, trainingMemberLookupMap]);

  const scopedSettings = useMemo(() => {
    if (!isPelatihOnly) return settings;
    const assignedJenjangIds = new Set(
      scopedTrainingActivities.map((act: any) =>
        resolveJenjangKey(
          act?.jenisPelatihan || act?.tingkatan || act?.namaKegiatan,
          allTrainingActivitiesList
        )
      )
    );
    const baseJenjangs =
      Array.isArray((settings as any)?.trainingJenjangs) && (settings as any).trainingJenjangs.length > 0
        ? (settings as any).trainingJenjangs
        : DEFAULT_JENJANG_CONFIGS;
    const filteredJenjangs = baseJenjangs.filter((j: any) => assignedJenjangIds.has(j?.id));
    return {
      ...settings,
      trainingActivities: scopedTrainingActivities,
      trainingJenjangs: filteredJenjangs.length > 0 ? filteredJenjangs : baseJenjangs
    };
  }, [isPelatihOnly, settings, scopedTrainingActivities, allTrainingActivitiesList]);

  const getAvailableTrainingOptions = () => {
    const options: { id: string; name: string; label: string; act?: any; location?: string; date?: string; fee?: string }[] = [];
    const addedNames = new Set<string>();

    // 1. Registered training activities from settings & activitiesList (scoped for Pelatih/Asisten Pelatih)
    scopedTrainingActivities.forEach((act: any) => {
      const name = act.namaKegiatan || act.jenisPelatihan;
      if (name && !addedNames.has(name)) {
        addedNames.add(name);
        const loc = act.lokasiPelatihan || act.lokasi || '';
        const dt = act.tanggalPelatihan || act.tanggal || '';
        const fee = act.biayaPelatihan || act.biaya || '';
        options.push({
          id: act.id || name,
          name: name,
          label: `${name}${loc ? ` • 📍 ${loc}` : ''}${dt ? ` • 📅 ${dt}` : ''}`,
          act,
          location: loc,
          date: dt,
          fee: fee
        });
      }
    });

    if (!isPelatihOnly) {
      // 2. Additional training types from settings or defaults
      const types = settings.trainingTypes || ['Jaya Melati 1', 'Jaya Melati 2', 'Jaya Matahari 1', 'Jaya Matahari 2', 'Jati 1', 'Jati 2', 'Jari 1', 'Jari 2'];
      types.forEach((t: string) => {
        if (!addedNames.has(t)) {
          addedNames.add(t);
          options.push({ id: t, name: t, label: t });
        }
      });
    }

    return options;
  };

  // Strictly returns ONLY actual created Program Pelatihan (scoped to assigned trainings for Pelatih/Asisten Pelatih)
  const getCreatedTrainingProgramOptions = () => {
    const options: {
      id: string;
      name: string;
      label: string;
      act: any;
      jenisPelatihan: string;
      location: string;
      date: string;
      fee: string;
      rekening: string;
    }[] = [];
    const seenKeys = new Set<string>();

    (scopedTrainingActivities || []).forEach((act: any) => {
      if (!act) return;
      const name = String(act.namaKegiatan || '').trim();
      if (!name) return;
      const dedupKey = `${String(act.id || '').trim()}::${name.toLowerCase()}`;
      if (seenKeys.has(dedupKey)) return;
      seenKeys.add(dedupKey);

      const loc = String(act.lokasiPelatihan || act.lokasi || '').trim();
      const dt = String(act.tanggalPelatihan || act.tanggal || '').trim();
      const fee = String(act.biayaPelatihan || act.biaya || '').trim();
      const rekening = String(act.rekeningPembiayaan || act.rekeningPembayaran || '').trim();
      const jenis = String(act.jenisPelatihan || act.tingkatan || '').trim();

      options.push({
        id: String(act.id || name),
        name,
        label: `${name}${loc ? ` • ${loc}` : ''}${dt ? ` • ${dt}` : ''}`,
        act,
        jenisPelatihan: jenis,
        location: loc,
        date: dt,
        fee,
        rekening
      });
    });

    return options;
  };

  const handleAddParticipantTrainingChange = (val: string) => {
    const createdOptions = getCreatedTrainingProgramOptions();
    const matchedOpt = createdOptions.find(
      (opt) => opt.name === val || opt.id === val || opt.name.toLowerCase().trim() === val.toLowerCase().trim()
    );
    const matchingAct = matchedOpt?.act;

    if (matchingAct) {
      setAddParticipantForm(prev => ({
        ...prev,
        activityId: String(matchingAct.id || ''),
        jenisPelatihan: matchingAct.jenisPelatihan || matchingAct.tingkatan || '',
        pelatihanAkanDiikuti: matchingAct.namaKegiatan || val,
        lokasiPelatihan: matchingAct.lokasiPelatihan || matchingAct.lokasi || (settings.trainingLocations || [])[0] || 'Pusdiklat HW Jateng',
        tanggalPelatihan: matchingAct.tanggalPelatihan || matchingAct.tanggal || (settings.trainingDates || [])[0] || 'Jadwal Reguler',
        biayaPelatihan: matchingAct.biayaPelatihan || matchingAct.biaya || 'Rp 50.000',
        rekeningPembiayaan: matchingAct.rekeningPembiayaan || matchingAct.rekeningPembayaran || 'Bank Syariah Indonesia (BSI) 7307427448 a.n. Kwarwil HW Jateng'
      }));
    } else {
      setAddParticipantForm(prev => ({
        ...prev,
        activityId: '',
        pelatihanAkanDiikuti: val,
        lokasiPelatihan: prev.lokasiPelatihan || (settings.trainingLocations || [])[0] || 'Pusdiklat HW Jateng',
        tanggalPelatihan: prev.tanggalPelatihan || (settings.trainingDates || [])[0] || 'Jadwal Reguler',
        biayaPelatihan: prev.biayaPelatihan || 'Rp 50.000'
      }));
    }
  };

  const handleEditParticipantTrainingChange = (val: string) => {
    const createdOptions = getCreatedTrainingProgramOptions();
    const matchedOpt = createdOptions.find(
      (opt) => opt.name === val || opt.id === val || opt.name.toLowerCase().trim() === val.toLowerCase().trim()
    );
    const matchingAct = matchedOpt?.act;

    if (matchingAct) {
      setEditingTrainingApp((prev: any) => ({
        ...prev,
        activityId: String(matchingAct.id || prev?.activityId || ''),
        jenisPelatihan: matchingAct.jenisPelatihan || matchingAct.tingkatan || prev?.jenisPelatihan || '',
        pelatihanAkanDiikuti: matchingAct.namaKegiatan || val,
        lokasiPelatihan: matchingAct.lokasiPelatihan || matchingAct.lokasi || prev?.lokasiPelatihan || '',
        tanggalPelatihan: matchingAct.tanggalPelatihan || matchingAct.tanggal || prev?.tanggalPelatihan || '',
        biayaPelatihan: matchingAct.biayaPelatihan || matchingAct.biaya || prev?.biayaPelatihan || 'Rp 550.000',
        rekeningPembiayaan: matchingAct.rekeningPembiayaan || matchingAct.rekeningPembayaran || prev?.rekeningPembiayaan || ''
      }));
    } else {
      setEditingTrainingApp((prev: any) => ({
        ...prev,
        pelatihanAkanDiikuti: val
      }));
    }
  };

  const handleInlineScheduleTrainingChange = (val: string) => {
    setEditPelatihan(val);
    const activeActs = allTrainingActivitiesList.length > 0 ? allTrainingActivitiesList : (settings.trainingActivities || []);
    const matchingAct = activeActs.find((a: any) => 
      a.id === val || a.namaKegiatan === val || a.jenisPelatihan === val || (a.namaKegiatan && a.namaKegiatan.toLowerCase().trim() === val.toLowerCase().trim())
    ) || (activitiesList || []).find((a: any) => 
      a.id === val || a.namaKegiatan === val || a.jenisPelatihan === val
    );

    if (matchingAct) {
      if (matchingAct.lokasiPelatihan || matchingAct.lokasi) {
        setEditLokasi(matchingAct.lokasiPelatihan || matchingAct.lokasi);
      }
      if (matchingAct.tanggalPelatihan || matchingAct.tanggal) {
        setEditTanggal(matchingAct.tanggalPelatihan || matchingAct.tanggal);
      }
    }
  };

  const handleInlineScheduleLocationChange = (locVal: string) => {
    setEditLokasi(locVal);
    const activeActs = allTrainingActivitiesList.length > 0 ? allTrainingActivitiesList : (settings.trainingActivities || []);
    const matchingAct = activeActs.find((a: any) => 
      (a.lokasiPelatihan === locVal || a.lokasi === locVal) &&
      (!editPelatihan || a.namaKegiatan === editPelatihan || a.jenisPelatihan === editPelatihan)
    ) || activeActs.find((a: any) => a.lokasiPelatihan === locVal || a.lokasi === locVal);

    if (matchingAct && (matchingAct.tanggalPelatihan || matchingAct.tanggal)) {
      setEditTanggal(matchingAct.tanggalPelatihan || matchingAct.tanggal);
    }
  };

  const handleAddParticipant = async () => {
    let member = members.find(m => String(m.id) === String(addParticipantSelectedMemberId));
    
    if (addParticipantMode === 'select' && !member) {
      showToast('error', 'Silakan pilih anggota dari daftar terlebih dahulu.');
      return;
    }

    const nama = addParticipantMode === 'select' ? (member?.namaLengkap || member?.nama || addParticipantForm.nama) : addParticipantForm.nama;
    if (!nama.trim()) {
      showToast('error', 'Nama lengkap peserta wajib diisi.');
      return;
    }

    const finalNbm = addParticipantForm.nbm || member?.noKta || (member as any)?.nomorKta || member?.nbm || (member as any)?.noNbm || '';
    const finalTempatLahir = addParticipantForm.tempatLahir || member?.tempatLahir || '';
    const finalTanggalLahir = addParticipantForm.tanggalLahir || member?.tanggalLahir || '';
    const finalJkRaw = addParticipantForm.jenisKelamin || member?.jenisKelamin || 'L';
    const finalJenisKelamin = (finalJkRaw === 'Perempuan' || finalJkRaw === 'P') ? 'P' : 'L';
    const finalPhoto = addParticipantForm.photo || member?.photo || '';
    const finalAsalDaerah = addParticipantForm.asalDaerah || member?.asalKwarda || '';
    const finalQabilah = addParticipantForm.qabilah || member?.qabilah || '';
    const finalNoWa = addParticipantForm.noWa || member?.noHp || '';
    const finalEmail = addParticipantForm.email || member?.email || '';

    const createdProgramOptions = getCreatedTrainingProgramOptions();
    const chosenProgramName = (addParticipantForm.pelatihanAkanDiikuti || '').trim();
    const matchedProgram =
      createdProgramOptions.find((opt) => opt.name === chosenProgramName || opt.id === addParticipantForm.activityId) ||
      createdProgramOptions[0];

    if (!matchedProgram && !chosenProgramName) {
      showToast('error', 'Silakan buat dan pilih Program Pelatihan terlebih dahulu.');
      return;
    }

    try {
      setIsSubmittingAddParticipant(true);
      
      const nowIso = new Date().toISOString();
      const payload = {
        id: `training-${Date.now()}`,
        userId: member?.id || `user-manual-${Date.now()}`,
        nama: nama,
        noKta: finalNbm,
        nomorKta: finalNbm,
        nbm: finalNbm,
        noWa: finalNoWa,
        email: finalEmail,
        sosmed: member?.sosmed || '',
        golonganAnggota: addParticipantForm.golonganAnggota || member?.golongan || 'Pengenal',
        tingkatan: matchedProgram?.jenisPelatihan || addParticipantForm.jenisPelatihan || addParticipantForm.golonganAnggota || member?.golongan || 'Jaya Melati 1',
        pelatihGolongan: addParticipantForm.pelatihGolongan || addParticipantPelatihGolongan,
        asalDaerah: finalAsalDaerah,
        activityId: matchedProgram?.id || addParticipantForm.activityId || '',
        jenisPelatihan: matchedProgram?.jenisPelatihan || addParticipantForm.jenisPelatihan || '',
        pelatihanAkanDiikuti: matchedProgram?.name || chosenProgramName,
        lokasiPelatihan: addParticipantForm.lokasiPelatihan || matchedProgram?.location || addParticipantLokasi || 'Pusdiklat HW Jateng',
        tanggalPelatihan: addParticipantForm.tanggalPelatihan || matchedProgram?.date || addParticipantTanggal || 'Jadwal Reguler',
        biayaPelatihan: addParticipantForm.biayaPelatihan || matchedProgram?.fee || 'Rp 50.000',
        rekeningPembiayaan: addParticipantForm.rekeningPembiayaan || matchedProgram?.rekening || 'Bank Syariah Indonesia (BSI) 7307427448 a.n. Kwarwil HW Jateng',
        tempatLahir: finalTempatLahir,
        tanggalLahir: finalTanggalLahir,
        jenisKelamin: finalJenisKelamin,
        qabilah: finalQabilah,
        pendidikan: addParticipantForm.pendidikan || member?.pendidikan || '',
        photo: finalPhoto,
        status: addParticipantForm.status || 'approved',
        statusPembayaran: addParticipantForm.statusPembayaran || 'Lunas',
        agreeChecked: true,
        isNewParticipant: true,
        freshStartAt: nowIso,
        createdAt: nowIso,
        tanggalAjuan: nowIso,
        kehadiran: '{}',
        tugas: '[]',
        preTestScore: null,
        preTestData: '',
        preTestSubmittedAt: '',
        postTestScore: null,
        postTestData: '',
        postTestSubmittedAt: '',
        nilai: '',
        statusKelulusan: 'Proses Pelatihan',
        validasiPiagam: false,
        validasiPiagamAt: '',
        nomorPiagam: '',
        remark: ''
      };

      const res = await sheetsService.saveTrainingApplicationAndSyncMember(payload);
      if (res.success || res.application || res.id) {
        const savedApp = res.application || payload;
        
        // Optimistic UI update so table immediately reflects the newly added participant
        setTrainingApps(prev => {
          const filtered = prev.filter(x => x && x.id !== savedApp.id);
          return [savedApp, ...filtered];
        });

        const { roleKey: targetRoleKey, shortLabel: targetShortLabel, fullName: targetFullName } =
          resolveTrainingRoleFromApp(payload, allTrainingActivitiesList);
        const isRegisteredActive = isActiveRegisteredTrainingApp(payload);

        // Also update members list optimistically so new/existing participant immediately gets matching training role active
        setMembers(prev => {
          const isApproved = ['approved', 'terverifikasi', 'disetujui'].includes(String(payload.status || '').trim().toLowerCase());
          const isApprovedOrLunas = isApproved || payload.statusPembayaran === 'Lunas';
          const normKta = (v: unknown) => {
            const s = String(v || '').replace(/[^a-zA-Z0-9]/g, '').toLowerCase();
            return s.length >= 3 && !/^0+$/.test(s) ? s : '';
          };
          const payloadKtaKey = normKta(payload.noKta || payload.nbm);
          const existingIdx = prev.findIndex(m => 
            (m.id && String(m.id) === String(payload.userId)) ||
            (m.email && payload.email && m.email.trim().toLowerCase() === payload.email.trim().toLowerCase()) ||
            (payloadKtaKey && [m.noKta, (m as any).nomorKta, (m as any).nbm].some(c => normKta(c) === payloadKtaKey)) ||
            (m.namaLengkap && payload.nama && m.namaLengkap.trim().toLowerCase() === payload.nama.trim().toLowerCase())
          );
          if (existingIdx >= 0) {
            const updated = [...prev];
            const m = updated[existingIdx];
            const pelList = Array.isArray(m.pelatihan) ? [...m.pelatihan] : [];
            if (payload.pelatihanAkanDiikuti && !pelList.includes(payload.pelatihanAkanDiikuti)) {
              pelList.push(payload.pelatihanAkanDiikuti);
            }
            const merged = isRegisteredActive
              ? mergeMemberWithTrainingRoles(m, [targetRoleKey], [...pelList, targetShortLabel])
              : null;
            updated[existingIdx] = {
              ...m,
              namaLengkap: payload.nama || m.namaLengkap,
              noHp: payload.noWa || m.noHp,
              email: payload.email || m.email,
              noKta: payload.noKta || m.noKta,
              pelatihan: merged ? merged.pelatihan : pelList,
              ...(isRegisteredActive && merged
                ? {
                    role: merged.role,
                    roles: merged.roles,
                    activeRole: merged.activeRole,
                    statusAktivasi: merged.statusAktivasi,
                    status: merged.status,
                    isVerified: merged.isVerified
                  }
                : {
                    statusAktivasi: isApprovedOrLunas ? 'Aktif' : (m.statusAktivasi || 'Belum Aktif'),
                    isVerified: isApprovedOrLunas ? true : m.isVerified
                  }),
              statusPembayaran: payload.statusPembayaran || (isApprovedOrLunas ? 'Lunas' : (m.statusPembayaran || 'Belum Bayar'))
            };
            return updated;
          } else {
            const newM = {
              id: payload.userId || `user-manual-${Date.now()}`,
              namaLengkap: payload.nama,
              email: payload.email || '',
              noHp: payload.noWa || '',
              noKta: payload.noKta || '',
              nbm: payload.nbm || '',
              tempatLahir: payload.tempatLahir || '',
              tanggalLahir: payload.tanggalLahir || '',
              jenisKelamin: payload.jenisKelamin || 'L',
              qabilah: payload.qabilah || '',
              asalKwarda: payload.asalDaerah || '',
              golongan: payload.golonganAnggota || 'Pengenal',
              pelatihan: Array.from(new Set([payload.pelatihanAkanDiikuti, ...(isRegisteredActive ? [targetShortLabel] : [])].filter(Boolean))),
              role: isRegisteredActive ? targetRoleKey : 'umum',
              roles: isRegisteredActive ? ['umum', targetRoleKey] : ['umum'],
              activeRole: isRegisteredActive ? targetRoleKey : 'umum',
              statusPembayaran: payload.statusPembayaran || (isApprovedOrLunas ? 'Lunas' : 'Belum Bayar'),
              statusAktivasi: isRegisteredActive ? 'Aktif' : 'Belum Aktif',
              status: isRegisteredActive ? 'approved' : 'pending',
              isVerified: isRegisteredActive,
              createdAt: new Date().toISOString()
            };
            return [newM, ...prev];
          }
        });

        showToast(
          'success',
          isRegisteredActive
            ? `Peserta berhasil didaftarkan & role akses ${targetFullName} (${targetShortLabel}) otomatis ditambahkan!`
            : 'Berhasil mendaftarkan peserta ke pelatihan!'
        );
        setIsAddParticipantModalOpen(false);
        setAddParticipantSelectedMemberId('');
        setAddParticipantForm({
          nama: '', nbm: '', email: '', noWa: '', tempatLahir: '', tanggalLahir: '',
          jenisKelamin: 'L', asalDaerah: '', qabilah: '', pendidikan: '', photo: '',
          pelatihanAkanDiikuti: 'Jaya Melati 1',
          pelatihGolongan: 'Tunas Athfal',
          golonganAnggota: 'Pengenal',
          lokasiPelatihan: '',
          tanggalPelatihan: '',
          biayaPelatihan: '',
          rekeningPembiayaan: '',
          status: 'approved',
          statusPembayaran: 'Lunas'
        });

        // Background sync to pull latest state
        try {
          const [tData, mData] = await Promise.all([
            sheetsService.getTrainingApplications(),
            sheetsService.getMembers()
          ]);
          if (tData && Array.isArray(tData)) {
            setTrainingApps(prev => {
              const map = new Map<string, any>();
              map.set(savedApp.id, savedApp);
              tData.forEach((item: any) => {
                if (item && item.id && !map.has(item.id)) {
                  map.set(item.id, item);
                }
              });
              return Array.from(map.values());
            });
          }
          if (mData && Array.isArray(mData)) {
            setMembers(mData);
          }
        } catch (e) {
          console.warn('Background sync error after adding participant:', e);
        }
      } else {
        showToast('error', res.message || 'Gagal mendaftarkan peserta.');
      }
    } catch (err: any) {
      console.error(err);
      showToast('error', err.message || 'Gagal mendaftarkan peserta.');
    } finally {
      setIsSubmittingAddParticipant(false);
    }
  };

  // Training App Handlers
  const handleApproveTraining = async (appId: string) => {
    try {
      // 1. Optimistic local update
      setTrainingApps(prev => prev.map(t => {
        if (String(t.id) === String(appId)) {
          return {
            ...t,
            status: 'approved',
            statusPembayaran: 'Lunas'
          };
        }
        return t;
      }));

      const targetApp = trainingApps.find(t => String(t.id) === String(appId));
      const resolvedApprove = targetApp
        ? resolveTrainingRoleFromApp(targetApp, allTrainingActivitiesList)
        : { roleKey: 'jati1', shortLabel: 'Jati 1', fullName: 'Jaya Melati 1' };
      if (targetApp) {
        const normKta = (v: unknown) => {
          const s = String(v || '').replace(/[^a-zA-Z0-9]/g, '').toLowerCase();
          return s.length >= 3 && !/^0+$/.test(s) ? s : '';
        };
        const appKtaKey = normKta(targetApp.noKta || targetApp.nomorKta || targetApp.nbm);
        setMembers(prev => prev.map(m => {
          const isMatch =
            (targetApp.userId && String(m.id) === String(targetApp.userId)) ||
            (targetApp.email && m.email && m.email.trim().toLowerCase() === targetApp.email.trim().toLowerCase()) ||
            (appKtaKey && [m.noKta, (m as any).nomorKta, (m as any).nbm].some(c => normKta(c) === appKtaKey)) ||
            (targetApp.nama && m.namaLengkap && m.namaLengkap.trim().toLowerCase() === targetApp.nama.trim().toLowerCase());
          if (isMatch) {
            const pelList = Array.isArray(m.pelatihan) ? [...m.pelatihan] : [];
            if (targetApp.pelatihanAkanDiikuti && !pelList.includes(targetApp.pelatihanAkanDiikuti)) {
              pelList.push(targetApp.pelatihanAkanDiikuti);
            }
            const merged = mergeMemberWithTrainingRoles(m, [resolvedApprove.roleKey], [...pelList, resolvedApprove.shortLabel]);
            return {
              ...m,
              role: merged.role,
              roles: merged.roles,
              activeRole: merged.activeRole,
              pelatihan: merged.pelatihan,
              statusAktivasi: merged.statusAktivasi,
              status: merged.status,
              isVerified: merged.isVerified
            };
          }
          return m;
        }));
      }

      showToast(
        'success',
        `Pendaftaran pelatihan disetujui & role akses ${resolvedApprove.fullName} (${resolvedApprove.shortLabel}) otomatis ditambahkan!`
      );

      // 2. Background save
      (async () => {
        await sheetsService.updateTrainingStatus(appId, 'approved');
        const [tApps, mData] = await Promise.all([
          sheetsService.getTrainingApplications(),
          sheetsService.getMembers()
        ]);
        if (tApps?.length) setTrainingApps(tApps);
        if (mData?.length) setMembers(mData);
      })().catch(err => console.warn('Background approve training sync warning:', err));

    } catch (e: any) {
      console.error(e);
      showToast('error', 'Gagal menyetujui pendaftaran: ' + (e.message || 'Cek koneksi'));
    }
  };

  const handlePendingTraining = async (appId: string) => {
    try {
      // 1. Optimistic update
      setTrainingApps(prev => prev.map(t => String(t.id) === String(appId) ? { ...t, status: 'pending' } : t));
      showToast('info', 'Status pendaftaran dikembalikan ke Menunggu.');

      // 2. Background sync
      (async () => {
        await sheetsService.updateTrainingStatus(appId, 'pending');
        const tApps = await sheetsService.getTrainingApplications();
        if (tApps?.length) setTrainingApps(tApps);
      })().catch(err => console.warn('Background pending training sync warning:', err));

    } catch (e: any) {
      console.error(e);
      showToast('error', 'Gagal mengubah status pendaftaran ke Menunggu: ' + (e.message || 'Cek koneksi'));
    }
  };

  const handleSaveEditTraining = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingTrainingApp) return;
    try {
      const appToSave = { ...editingTrainingApp };

      // 1. Optimistic update for both trainingApps AND members
      setTrainingApps(prev => prev.map(t => String(t.id) === String(appToSave.id) ? appToSave : t));
      const { roleKey: editRoleKey, shortLabel: editShortLabel } = resolveTrainingRoleFromApp(appToSave, allTrainingActivitiesList);
      const isEditRegisteredActive = isActiveRegisteredTrainingApp(appToSave);
      setMembers(prev => prev.map(m => {
        const normKta = (v: unknown) => {
          const s = String(v || '').replace(/[^a-zA-Z0-9]/g, '').toLowerCase();
          return s.length >= 3 && !/^0+$/.test(s) ? s : '';
        };
        const appKtaKey = normKta(appToSave.noKta || appToSave.nomorKta || appToSave.nbm);
        if ((appToSave.userId && String(m.id) === String(appToSave.userId)) ||
            (appToSave.email && m.email && m.email.trim().toLowerCase() === appToSave.email.trim().toLowerCase()) ||
            (appKtaKey && [m.noKta, (m as any).nomorKta, (m as any).nbm].some(c => normKta(c) === appKtaKey)) ||
            (appToSave.nama && m.namaLengkap && m.namaLengkap.trim().toLowerCase() === appToSave.nama.trim().toLowerCase())) {
          const isApproved = ['approved', 'terverifikasi', 'disetujui'].includes(String(appToSave.status || '').trim().toLowerCase());
          const isApprovedOrLunas = isApproved || appToSave.statusPembayaran === 'Lunas';
          const pelList = Array.isArray(m.pelatihan) ? [...m.pelatihan] : [];
          if (appToSave.pelatihanAkanDiikuti && !pelList.includes(appToSave.pelatihanAkanDiikuti)) {
            pelList.push(appToSave.pelatihanAkanDiikuti);
          }
          const merged = isEditRegisteredActive
            ? mergeMemberWithTrainingRoles(m, [editRoleKey], [...pelList, editShortLabel])
            : null;
          return {
            ...m,
            namaLengkap: appToSave.nama || m.namaLengkap,
            noHp: appToSave.noWa || m.noHp,
            email: appToSave.email || m.email,
            pelatihan: merged ? merged.pelatihan : pelList,
            ...(isEditRegisteredActive && merged
              ? {
                  role: merged.role,
                  roles: merged.roles,
                  activeRole: merged.activeRole,
                  statusAktivasi: merged.statusAktivasi,
                  status: merged.status,
                  isVerified: merged.isVerified
                }
              : {
                  statusAktivasi: isApprovedOrLunas ? 'Aktif' : (m.statusAktivasi || 'Belum Aktif'),
                  isVerified: isApprovedOrLunas ? true : m.isVerified
                }),
            statusPembayaran: appToSave.statusPembayaran || (isApprovedOrLunas ? 'Lunas' : (m.statusPembayaran || 'Belum Bayar'))
          };
        }
        return m;
      }));

      setIsEditTrainingModalOpen(false);
      setEditingTrainingApp(null);
      showToast('success', 'Data peserta pelatihan berhasil diperbarui!');

      // 2. Background save
      (async () => {
        setBackgroundProcessingText('Menyimpan perubahan pelatihan di latar belakang...');
        try {
          await sheetsService.saveTrainingApplicationAndSyncMember(appToSave);
          const [tApps, mData] = await Promise.all([
            sheetsService.getTrainingApplications(),
            sheetsService.getMembers()
          ]);
          if (tApps?.length) setTrainingApps(tApps);
          if (mData?.length) setMembers(mData);
        } finally {
          setBackgroundProcessingText(null);
        }
      })().catch(err => console.warn('Background save training edit sync warning:', err));

    } catch (err: any) {
      console.error(err);
      showToast('error', 'Gagal menyimpan data pelatihan: ' + (err.message || 'Cek koneksi'));
    }
  };

  const handleDeleteTrainingParticipant = async (appId: string, participantName?: string) => {
    if (isPelatihOnly) {
      showToast('error', 'Pelatih dan Asisten Pelatih tidak diizinkan menghapus peserta pelatihan.');
      return;
    }
    try {
      const targetApp = trainingApps.find(t => String(t.id) === String(appId));

      // 1. Optimistic UI update (remove target & any sibling duplicate rows)
      setTrainingApps(prev =>
        prev.filter(t => String(t.id) !== String(appId) && !(targetApp && isSameTrainingParticipant(t, targetApp)))
      );
      showToast('success', `Data peserta ${participantName ? `"${participantName}"` : ''} berhasil dihapus.`);

      // 2. Background database deletion (wipes Firestore docs, Google Sheets rows, and member training status)
      (async () => {
        setBackgroundProcessingText('Menghapus data peserta pelatihan...');
        try {
          await sheetsService.updateTrainingStatus(appId, 'deleted', undefined, undefined, targetApp);
          const [tApps, mData] = await Promise.all([
            sheetsService.getTrainingApplications(true).catch(() => null),
            sheetsService.getMembers(true).catch(() => null)
          ]);
          if (Array.isArray(tApps)) {
            setTrainingApps(tApps);
          }
          if (Array.isArray(mData)) {
            setMembers(mData);
          }
        } finally {
          setBackgroundProcessingText(null);
        }
      })().catch(err => console.warn('Background delete training error:', err));
    } catch (err: any) {
      console.error(err);
      showToast('error', 'Gagal menghapus data peserta: ' + (err.message || 'Cek koneksi'));
    }
  };

  const handleSetAllToActivity = async (targetAct?: any) => {
    const acts = allTrainingActivitiesList || [];
    let act = targetAct;
    if (!act && acts.length > 0) {
      act = acts[0];
    }

    if (!act || isLegacySoloOrPlainJayaMelati1Activity(act)) {
      showToast('error', 'Belum ada Program Pelatihan aktif yang dapat ditugaskan.');
      return;
    }

    const activityName = act.namaKegiatan || act.jenisPelatihan || '';
    const activityJenis = act.jenisPelatihan || 'Jaya Melati 1';
    const activityLokasi = act.lokasiPelatihan || act.lokasi || '';
    const activityTanggal = act.tanggalPelatihan || act.tanggal || '';
    const activityBiaya = act.biayaPelatihan || act.biaya || '';
    const activityRekening = act.rekeningPembiayaan || act.rekeningPembayaran || '';
    const activityPelatih = act.namaPelatih || act.pelatih || '';
    const activityAsisten = act.asistenPelatih || '';
    const activityId = act.id || '';

    try {
      setLoading(true);
      setBackgroundProcessingText(`Mengubah semua peserta menjadi ${activityName}...`);

      const payload = {
        id: activityId,
        namaKegiatan: activityName,
        jenisPelatihan: activityJenis,
        tingkatan: activityJenis,
        pelatihanAkanDiikuti: activityName,
        lokasiPelatihan: activityLokasi,
        lokasi: activityLokasi,
        tanggalPelatihan: activityTanggal,
        tanggal: activityTanggal,
        biayaPelatihan: activityBiaya,
        biaya: activityBiaya,
        rekeningPembiayaan: activityRekening,
        rekeningPembayaran: activityRekening,
        namaPelatih: activityPelatih,
        pelatih: activityPelatih,
        asistenPelatih: activityAsisten,
        status: 'Buka',
        deskripsi: act.deskripsi || ''
      };

      // Optimistic update
      setTrainingApps(prev => prev.map(t => ({
        ...t,
        ...payload
      })));

      // Keep only this registered training activity in settings
      setSettings(prev => ({
        ...prev,
        trainingActivities: [payload],
        trainingTypes: [activityJenis],
        trainingLocations: activityLokasi ? [activityLokasi] : [],
        trainingDates: activityTanggal ? [activityTanggal] : []
      }));

      const res = await sheetsService.bulkSetAllTrainingParticipantsToActivity(payload);
      const [tApps, mData, sData] = await Promise.all([
        sheetsService.getTrainingApplications(),
        sheetsService.getMembers(),
        sheetsService.getSettings()
      ]);
      if (tApps?.length) setTrainingApps(tApps);
      if (mData?.length) setMembers(mData);
      if (sData) setSettings(sData);

      showToast('success', `Berhasil! ${res.count || tApps?.length || 0} peserta kini terdaftar di ${activityName}.`);
    } catch (err: any) {
      console.error(err);
      showToast('error', 'Gagal mengubah semua peserta: ' + (err.message || 'Cek koneksi'));
    } finally {
      setLoading(false);
      setBackgroundProcessingText(null);
    }
  };

  const handleSyncAndGenerateTrainingSubmissions = async () => {
    if (!trainingApps || trainingApps.length === 0) {
      showToast('error', 'Belum ada peserta pelatihan yang terdaftar.');
      return;
    }

    setBackgroundProcessingText('Menyinkronkan data Pre-Test dan Tugas untuk seluruh peserta...');
    try {
      const qList = Array.isArray(settings?.trainingQuestions) && settings.trainingQuestions.length > 0
        ? settings.trainingQuestions
        : DEFAULT_50_QUESTIONS;

      const updatedApps = generateFullSampleTrainingData(trainingApps, qList);

      // 1. Instant optimistic state update
      setTrainingApps(updatedApps);

      // 2. Local storage update
      safeStorageSet('training_applications', consolidateTrainingApplications(updatedApps));

      // 3. Dispatch global sync event
      window.dispatchEvent(new Event('training_applications_updated'));

      // 4. Background persistence to Google Spreadsheet
      (async () => {
        for (const app of updatedApps) {
          if (app.preTestData) {
            try {
              const sub = typeof app.preTestData === 'string' ? JSON.parse(app.preTestData) : app.preTestData;
              await sheetsService.submitTestSubmission(app.id, sub, app).catch(() => {});
            } catch (err) {
              console.warn('Syncing sample pre-test submission error:', err);
            }
          }
          if (app.postTestData) {
            try {
              const sub = typeof app.postTestData === 'string' ? JSON.parse(app.postTestData) : app.postTestData;
              await sheetsService.submitTestSubmission(app.id, sub, app).catch(() => {});
            } catch (err) {
              console.warn('Syncing sample post-test submission error:', err);
            }
          }
          if (app.tugas) {
            try {
              await sheetsService.submitAssignment(app.id, app.tugas);
            } catch (err) {}
          }
        }
      })().catch(e => console.warn('Background sync sample tests error:', e));

      showToast('success', `Berhasil! Data Pre-Test, Post-Test, dan Tugas telah disinkronkan untuk ${updatedApps.length} peserta.`);
    } catch (err: any) {
      console.error(err);
      showToast('error', 'Gagal menyinkronkan data ujian & tugas: ' + (err?.message || err));
    } finally {
      setBackgroundProcessingText(null);
    }
  };

  const handleGenerateSamplePreTest = handleSyncAndGenerateTrainingSubmissions;

  useEffect(() => {
    if (typeof window !== 'undefined') {
      (window as any).onGenerateSamplePreTest = handleSyncAndGenerateTrainingSubmissions;
      (window as any).handleGenerateSamplePreTest = handleSyncAndGenerateTrainingSubmissions;
      (window as any).handleSyncAndGenerateTrainingSubmissions = handleSyncAndGenerateTrainingSubmissions;
    }
  }, [handleSyncAndGenerateTrainingSubmissions]);

  const handleClearPostTestScores = async () => {
    const confirmClear = window.confirm(
      "Apakah Anda yakin ingin menghapus / mengosongkan seluruh isi nilai Post-Test peserta pelatihan? (Karena Post-Test belum dilaksanakan)"
    );
    if (!confirmClear) return;

    setBackgroundProcessingText("Mengosongkan isi nilai Post-Test seluruh peserta pelatihan...");
    try {
      const res = await sheetsService.clearPostTestScoresForTraining('all');
      const updatedApps = await sheetsService.getTrainingApplications(true);
      setTrainingApps(updatedApps);
      showToast("success", "Seluruh nilai Post-Test peserta pelatihan berhasil dikosongkan.");
    } catch (err: any) {
      console.error("Clear post-test error:", err);
      showToast("error", "Gagal mengosongkan nilai Post-Test: " + (err?.message || err));
    } finally {
      setBackgroundProcessingText(null);
    }
  };


  const handleSaveSchedule = async (appId: string) => {
    try {
      const targetPelatihan = editPelatihan ? editPelatihan.trim() : undefined;
      const targetLokasi = editLokasi;
      const targetTanggal = editTanggal;

      // Optimistic update
      setTrainingApps(prev => prev.map(t => String(t.id) === String(appId) ? { 
        ...t, 
        ...(targetPelatihan ? { pelatihanAkanDiikuti: targetPelatihan } : {}),
        lokasiPelatihan: targetLokasi, 
        tanggalPelatihan: targetTanggal 
      } : t));
      setEditingScheduleAppId(null);
      showToast('success', 'Program, jadwal, dan lokasi pelatihan berhasil diperbarui!');

      // Background save
      (async () => {
        setBackgroundProcessingText('Menyimpan jadwal dan program pelatihan...');
        try {
          await sheetsService.updateTrainingSchedule(appId, targetLokasi, targetTanggal, targetPelatihan);
          const tApps = await sheetsService.getTrainingApplications();
          if (tApps?.length) setTrainingApps(tApps);
        } finally {
          setBackgroundProcessingText(null);
        }
      })().catch(err => console.warn('Background save schedule warning:', err));

    } catch (e: any) {
      console.error(e);
      showToast('error', 'Gagal memperbarui jadwal: ' + (e.message || 'Cek koneksi'));
    }
  };

  const handleOpenRejectTraining = (appId: string) => {
    setTrainingRejectId(appId);
    setTrainingRejectReason('');
    setIsTrainingRejectModalOpen(true);
  };

  const handleRejectTraining = async () => {
    if (!trainingRejectId) return;
    try {
      const curId = trainingRejectId;
      const curReason = trainingRejectReason;

      // 1. Optimistic update
      setTrainingApps(prev => prev.map(t => String(t.id) === String(curId) ? { ...t, status: 'rejected', remark: curReason } : t));
      setIsTrainingRejectModalOpen(false);
      setTrainingRejectId(null);
      setTrainingRejectReason('');
      showToast('info', 'Pendaftaran pelatihan ditolak.');

      // 2. Background sync
      (async () => {
        await sheetsService.updateTrainingStatus(curId, 'rejected', curReason);
        const tApps = await sheetsService.getTrainingApplications();
        if (tApps?.length) setTrainingApps(tApps);
      })().catch(err => console.warn('Background reject training sync warning:', err));

    } catch (e: any) {
      console.error(e);
      showToast('error', 'Gagal menolak pendaftaran: ' + (e.message || 'Cek koneksi'));
    }
  };

  // Activity Handlers
  const handleOpenActivityModal = (activity?: any) => {
    if (activity) {
      setEditingKegiatan(activity);
      const isExt = isExternalRegistration(activity);
      const extLinks = getExternalLinks(activity);
      setKegiatanFormData({
        namaKegiatan: activity.namaKegiatan || activity.title || activity.jenisPelatihan || '',
        kategori: activity.kategori || activity.category || 'Rapat HW',
        tanggal: activity.tanggal || activity.tanggalPelatihan || activity.startDate || '',
        lokasi: activity.lokasi || activity.lokasiPelatihan || activity.location || '',
        biaya: activity.biaya || activity.biayaPelatihan || 'Gratis',
        status: activity.status || 'Buka',
        kuota: activity.kuota || '100 Peserta',
        deskripsi: activity.deskripsi || activity.description || '',
        gambarUrl: activity.gambarUrl || activity.imageUrl || 'https://images.unsplash.com/photo-1510312305653-8ed496efae75?auto=format&fit=crop&q=80&w=800',
        youtubeUrl: activity.youtubeUrl || activity.videoUrl || activity.youtube || activity.linkYoutube || '',
        themeSongUrl: activity.themeSongUrl || activity.themeSong || '',
        themeSongTitle: activity.themeSongTitle || activity.themeSongName || '',
        penyelenggara: activity.penyelenggara || 'Kwartir Wilayah HW Jawa Tengah',
        rekeningPembiayaan: activity.rekeningPembiayaan || activity.rekeningPembayaran || 'Bank Syariah Indonesia (BSI) 7307427448 a.n. Kwarwil HW Jateng',
        noWhatsappPanitia: activity.noWhatsappPanitia || activity.noKonfirmasi || activity.konfirmasiPembayaran || '089688754000',
        proposalUrl: activity.proposalUrl || activity.proposal || activity.linkProposal || '',
        nomorSuratPiagam: activity.nomorSuratPiagam || activity.nomorsuratpiagam || activity.nomorPiagam || activity.noSuratPiagam || '',
        piagamTemplateUrl: activity.piagamTemplateUrl || activity.piagamtemplateurl || activity.templatePiagamUrl || activity.linkTemplatePiagam || '',
        registrationType: isExt ? 'external' : 'internal',
        externalLinks: extLinks.length > 0 ? extLinks : [{ id: '1', label: 'Formulir Pendaftaran', url: '' }]
      });
    } else {
      setEditingKegiatan(null);
      setKegiatanFormData({
        namaKegiatan: '',
        kategori: 'Rapat HW',
        tanggal: '',
        lokasi: '',
        biaya: 'Gratis',
        status: 'Buka',
        kuota: '100 Peserta',
        deskripsi: '',
        gambarUrl: 'https://images.unsplash.com/photo-1510312305653-8ed496efae75?auto=format&fit=crop&q=80&w=800',
        youtubeUrl: '',
        themeSongUrl: '',
        themeSongTitle: '',
        penyelenggara: 'Kwartir Wilayah HW Jawa Tengah',
        rekeningPembiayaan: 'Bank Syariah Indonesia (BSI) 7307427448 a.n. Kwarwil HW Jateng',
        noWhatsappPanitia: '089688754000',
        proposalUrl: '',
        nomorSuratPiagam: '',
        piagamTemplateUrl: '',
        registrationType: 'internal',
        externalLinks: [{ id: '1', label: 'Formulir Pendaftaran (Google Form)', url: '' }]
      });
    }
    setIsKegiatanModalOpen(true);
  };

  const handleOpenPelatihanModal = (act?: any) => {
    setTrainerSearchQuery('');
    setAssistantSearchQuery('');

    if (act) {
      setEditingPelatihanId(act.id || null);
      const rawPelatih = Array.isArray(act.pelatih)
        ? act.pelatih
        : (typeof act.pelatih === 'string' && act.pelatih.trim() ? act.pelatih.split(',').map((s: string) => s.trim()).filter(Boolean) : []);
      const rawAsisten = Array.isArray(act.asistenPelatih)
        ? act.asistenPelatih
        : (typeof act.asistenPelatih === 'string' && act.asistenPelatih.trim() ? act.asistenPelatih.split(',').map((s: string) => s.trim()).filter(Boolean) : []);

      setPelatihanForm({
        namaPelatihan: act.namaPelatihan || act.namaKegiatan || '',
        jenisPelatihan: act.jenisPelatihan || (settings.trainingTypes || [])[0] || 'Jaya Melati 1',
        jenjangGolongan: act.jenjangGolongan || act.golongan || 'Pengenal',
        kualifikasiPelatih: act.kualifikasiPelatih || 'Pelatih Utama',
        lokasiPelatihan: act.lokasiPelatihan || act.lokasi || '',
        tanggalPelatihan: act.tanggalPelatihan || act.tanggal || '',
        status: (act.status === 'Berjalan' || act.status === 'Selesai' || act.status === 'Tutup') ? act.status : 'Buka',
        kuota: act.kuota || '40 Peserta',
        deskripsi: act.deskripsi || act.description || '',
        pelatih: rawPelatih,
        asistenPelatih: rawAsisten,
        persyaratan: act.persyaratan || '',
        biayaPelatihan: act.biayaPelatihan || act.biaya || 'Rp 50.000',
        rekeningPembiayaan: act.rekeningPembiayaan || act.rekeningPembayaran || 'Bank Syariah Indonesia (BSI) 7307427448 a.n. Kwarwil HW Jateng',
        noWhatsappPanitia: act.noWhatsappPanitia || act.konfirmasiPembayaran || '089688754000',
        proposalUrl: act.proposalUrl || act.silabusUrl || act.proposal || act.linkProposal || '',
        jadwalUrl: act.jadwalUrl || act.jadwalPelatihanUrl || act.linkJadwal || '',
        gambarUrl: act.gambarUrl || act.imageUrl || act.gambar || act.posterUrl || 'https://images.unsplash.com/photo-1510312305653-8ed496efae75?auto=format&fit=crop&q=80&w=800',
        nomorSuratPiagam: act.nomorSuratPiagam || act.noSuratPiagam || act.nomorPiagam || '',
        penyelenggaraPelatihan: act.penyelenggaraPelatihan || act.penyelenggara || '',
        piagamTemplateUrl: act.piagamTemplateUrl || act.templatePiagamUrl || act.linkTemplatePiagam || ''
      });
    } else {
      setEditingPelatihanId(null);
      setPelatihanForm({
        namaPelatihan: '',
        jenisPelatihan: (settings.trainingTypes || [])[0] || 'Jaya Melati 1',
        jenjangGolongan: 'Pengenal',
        kualifikasiPelatih: 'Pelatih Utama',
        lokasiPelatihan: (settings.trainingLocations || [])[0] || '',
        tanggalPelatihan: (settings.trainingDates || [])[0] || '',
        status: 'Buka',
        kuota: '40 Peserta',
        deskripsi: 'Pelatihan Kepemimpinan & Penguatan Kompetensi Pembina Pandu Hizbul Wathan Jawa Tengah',
        pelatih: [],
        asistenPelatih: [],
        persyaratan: '1. Anggota aktif Hizbul Wathan HW Jateng\n2. Membawa Surat Tugas dari Kwarda / Qabilah\n3. Membayar biaya pendaftaran & konfirmasi bukti bayar',
        biayaPelatihan: 'Rp 50.000',
        rekeningPembiayaan: 'Bank Syariah Indonesia (BSI) 7307427448 a.n. Kwarwil HW Jateng',
        noWhatsappPanitia: '089688754000',
        proposalUrl: '',
        jadwalUrl: '',
        gambarUrl: 'https://images.unsplash.com/photo-1510312305653-8ed496efae75?auto=format&fit=crop&q=80&w=800',
        nomorSuratPiagam: '',
        penyelenggaraPelatihan: '',
        piagamTemplateUrl: ''
      });
    }
    setIsPelatihanModalOpen(true);
  };

  const handleSavePelatihan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pelatihanForm.namaPelatihan.trim()) {
      showToast('error', 'Nama Pelatihan wajib diisi');
      return;
    }
    setIsSavingPelatihan(true);
    try {
      const trainId = editingPelatihanId || `pelatihan-${Date.now()}`;
      const existingAct = (settings.trainingActivities || []).find((a: any) => a && a.id === trainId)
        || (activitiesList || []).find((a: any) => a && a.id === trainId);

      const pelatihList = Array.isArray(pelatihanForm.pelatih)
        ? pelatihanForm.pelatih.map(s => String(s || '').trim()).filter(Boolean)
        : typeof pelatihanForm.pelatih === 'string' && (pelatihanForm.pelatih as string).trim()
          ? (pelatihanForm.pelatih as string).split(',').map(s => s.trim()).filter(Boolean)
          : [];
          
      const asistenList = Array.isArray(pelatihanForm.asistenPelatih)
        ? pelatihanForm.asistenPelatih.map(s => String(s || '').trim()).filter(Boolean)
        : typeof pelatihanForm.asistenPelatih === 'string' && (pelatihanForm.asistenPelatih as string).trim()
          ? (pelatihanForm.asistenPelatih as string).split(',').map(s => s.trim()).filter(Boolean)
          : [];

      const nowIso = new Date().toISOString();
      const payload = {
        ...(existingAct || {}),
        id: trainId,
        namaKegiatan: pelatihanForm.namaPelatihan.trim(),
        namaPelatihan: pelatihanForm.namaPelatihan.trim(),
        title: pelatihanForm.namaPelatihan.trim(),
        jenisPelatihan: pelatihanForm.jenisPelatihan || 'Jaya Melati 1',
        tingkatan: pelatihanForm.jenisPelatihan || 'Jaya Melati 1',
        jenjangGolongan: pelatihanForm.jenjangGolongan || 'Pengenal',
        golongan: pelatihanForm.jenjangGolongan || 'Pengenal',
        kualifikasiPelatih: pelatihanForm.kualifikasiPelatih || 'Pelatih Pratama',
        lokasiPelatihan: pelatihanForm.lokasiPelatihan,
        lokasi: pelatihanForm.lokasiPelatihan,
        location: pelatihanForm.lokasiPelatihan,
        tanggalPelatihan: pelatihanForm.tanggalPelatihan,
        tanggal: pelatihanForm.tanggalPelatihan,
        startDate: pelatihanForm.tanggalPelatihan,
        status: pelatihanForm.status || 'Buka',
        kuota: pelatihanForm.kuota || '40 Peserta',
        pelatih: pelatihList,
        asistenPelatih: asistenList,
        persyaratan: pelatihanForm.persyaratan || '',
        biayaPelatihan: pelatihanForm.biayaPelatihan || 'Rp 50.000',
        biaya: pelatihanForm.biayaPelatihan || 'Rp 50.000',
        rekeningPembiayaan: pelatihanForm.rekeningPembiayaan,
        rekeningPembayaran: pelatihanForm.rekeningPembiayaan,
        noWhatsappPanitia: pelatihanForm.noWhatsappPanitia,
        konfirmasiPembayaran: pelatihanForm.noWhatsappPanitia,
        proposalUrl: pelatihanForm.proposalUrl.trim(),
        silabusUrl: pelatihanForm.proposalUrl.trim(),
        linkProposal: pelatihanForm.proposalUrl.trim(),
        proposal: pelatihanForm.proposalUrl.trim(),
        jadwalUrl: pelatihanForm.jadwalUrl.trim(),
        jadwalPelatihanUrl: pelatihanForm.jadwalUrl.trim(),
        linkJadwal: pelatihanForm.jadwalUrl.trim(),
        nomorSuratPiagam: pelatihanForm.nomorSuratPiagam.trim(),
        noSuratPiagam: pelatihanForm.nomorSuratPiagam.trim(),
        nomorPiagam: pelatihanForm.nomorSuratPiagam.trim(),
        penyelenggaraPelatihan: pelatihanForm.penyelenggaraPelatihan.trim(),
        penyelenggara: pelatihanForm.penyelenggaraPelatihan.trim(),
        piagamTemplateUrl: pelatihanForm.piagamTemplateUrl.trim(),
        templatePiagamUrl: pelatihanForm.piagamTemplateUrl.trim(),
        linkTemplatePiagam: pelatihanForm.piagamTemplateUrl.trim(),
        gambarUrl: pelatihanForm.gambarUrl,
        imageUrl: pelatihanForm.gambarUrl,
        deskripsi: pelatihanForm.deskripsi || '',
        description: pelatihanForm.deskripsi || '',
        kategori: 'Pelatihan',
        category: 'Pelatihan',
        isPelatihan: true,
        isPublished: true,
        createdAt: existingAct?.createdAt || nowIso,
        updatedAt: nowIso
      };

      // 1. Update settings trainingActivities
      const currentActs = Array.isArray(settings.trainingActivities) ? [...settings.trainingActivities] : [];
      const normTitle = payload.namaPelatihan.toLowerCase();
      const filteredActs = currentActs.filter((a: any) => {
        if (!a) return false;
        if (String(a.id) === String(trainId)) return false;
        const aTitle = String(a.namaPelatihan || a.namaKegiatan || a.title || '').trim().toLowerCase();
        if (editingPelatihanId && aTitle && aTitle === normTitle && String(a.id) === String(editingPelatihanId)) return false;
        return true;
      });
      filteredActs.unshift(payload);

      const locs = Array.isArray(settings.trainingLocations) ? [...settings.trainingLocations] : [];
      if (pelatihanForm.lokasiPelatihan && !locs.includes(pelatihanForm.lokasiPelatihan)) {
        locs.push(pelatihanForm.lokasiPelatihan);
      }

      const dts = Array.isArray(settings.trainingDates) ? [...settings.trainingDates] : [];
      if (pelatihanForm.tanggalPelatihan && !dts.includes(pelatihanForm.tanggalPelatihan)) {
        dts.push(pelatihanForm.tanggalPelatihan);
      }

      const types = Array.isArray(settings.trainingTypes) ? [...settings.trainingTypes] : [];
      if (pelatihanForm.jenisPelatihan && !types.includes(pelatihanForm.jenisPelatihan)) {
        types.push(pelatihanForm.jenisPelatihan);
      }

      const existingTrainerConfigs =
        settings.trainingTrainerConfigs && typeof settings.trainingTrainerConfigs === 'object'
          ? { ...settings.trainingTrainerConfigs }
          : {};
      existingTrainerConfigs[trainId] = {
        targetKey: trainId,
        pelatih: pelatihList,
        asistenPelatih: asistenList,
        updatedAt: nowIso
      };

      const updatedSettings = {
        ...settings,
        trainingActivities: filteredActs,
        trainingTrainerConfigs: existingTrainerConfigs,
        trainingLocations: locs,
        trainingDates: dts,
        trainingTypes: types
      };

      setSettings(updatedSettings);

      // 2. Update activitiesList immediately
      setActivitiesList(prev => {
        const without = (prev || []).filter(a => String(a.id) !== String(trainId));
        return sortActivitiesNewestFirst([payload, ...without]);
      });

      // 3. Persist realtime to Google Spreadsheet (Settings + Activities sequentially to avoid lock contention)
      await sheetsService.saveSettings(updatedSettings);
      await sheetsService.saveActivity(payload);

      setIsPelatihanModalOpen(false);
      setEditingPelatihanId(null);
      showToast(
        'success',
        editingPelatihanId
          ? `Program pelatihan "${payload.namaPelatihan}" (Status: ${payload.status}) berhasil diperbarui & disinkronkan!`
          : 'Program pelatihan baru berhasil ditambahkan & disinkronkan!'
      );
    } catch (err: any) {
      console.error('Gagal menyimpan pelatihan:', err);
      showToast('error', 'Gagal menyimpan pelatihan: ' + (err?.message || 'Terjadi kesalahan'));
    } finally {
      setIsSavingPelatihan(false);
    }
  };

  const handleSaveActivity = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!kegiatanFormData.namaKegiatan) {
      showToast('error', 'Nama kegiatan wajib diisi');
      return;
    }
    setIsSavingActivity(true);
    try {
      const actId = editingKegiatan ? editingKegiatan.id : `act-${Date.now()}`;
      const isPel = kegiatanFormData.kategori === 'Pelatihan' || 
                    kegiatanFormData.kategori === 'Diklat' || 
                    isOnlyTrainingActivity({
                      namaKegiatan: kegiatanFormData.namaKegiatan,
                      title: kegiatanFormData.namaKegiatan,
                      kategori: kegiatanFormData.kategori,
                      lokasi: kegiatanFormData.lokasi
                    });

      const cleanedExternalLinks = kegiatanFormData.registrationType === 'external'
        ? (kegiatanFormData.externalLinks || []).filter(l => l && (l.url.trim() || l.label.trim()))
        : [];

      const payload = {
        ...(editingKegiatan || {}),
        ...kegiatanFormData,
        id: actId,
        previousTitle: editingKegiatan?.namaKegiatan || editingKegiatan?.title || '',
        oldTitle: editingKegiatan?.namaKegiatan || editingKegiatan?.title || '',
        namaKegiatan: kegiatanFormData.namaKegiatan,
        title: kegiatanFormData.namaKegiatan,
        kategori: kegiatanFormData.kategori || 'Rapat HW',
        category: kegiatanFormData.kategori || 'Rapat HW',
        tanggal: kegiatanFormData.tanggal,
        tanggalPelatihan: kegiatanFormData.tanggal,
        startDate: kegiatanFormData.tanggal,
        lokasi: kegiatanFormData.lokasi,
        lokasiPelatihan: kegiatanFormData.lokasi,
        location: kegiatanFormData.lokasi,
        biaya: kegiatanFormData.biaya,
        biayaPelatihan: kegiatanFormData.biaya,
        status: kegiatanFormData.status || 'Buka',
        kuota: kegiatanFormData.kuota || 'Terbuka',
        deskripsi: kegiatanFormData.deskripsi || '',
        description: kegiatanFormData.deskripsi || '',
        gambarUrl: kegiatanFormData.gambarUrl,
        imageUrl: kegiatanFormData.gambarUrl,
        gambar: kegiatanFormData.gambarUrl,
        posterUrl: kegiatanFormData.gambarUrl,
        coverImage: kegiatanFormData.gambarUrl,
        youtubeUrl: kegiatanFormData.youtubeUrl,
        videoUrl: kegiatanFormData.youtubeUrl,
        youtube: kegiatanFormData.youtubeUrl,
        linkYoutube: kegiatanFormData.youtubeUrl,
        themeSongUrl: kegiatanFormData.themeSongUrl,
        themeSong: kegiatanFormData.themeSongUrl,
        themeSongTitle: kegiatanFormData.themeSongTitle,
        themeSongName: kegiatanFormData.themeSongTitle,
        penyelenggara: kegiatanFormData.penyelenggara || 'Kwartir Wilayah HW Jawa Tengah',
        rekeningPembayaran: kegiatanFormData.rekeningPembiayaan,
        rekeningPembiayaan: kegiatanFormData.rekeningPembiayaan,
        nomorRekening: kegiatanFormData.rekeningPembiayaan,
        noWhatsappPanitia: kegiatanFormData.noWhatsappPanitia,
        konfirmasiPembayaran: kegiatanFormData.noWhatsappPanitia,
        noWaKonfirmasi: kegiatanFormData.noWhatsappPanitia,
        proposalUrl: kegiatanFormData.proposalUrl,
        proposal: kegiatanFormData.proposalUrl,
        linkProposal: kegiatanFormData.proposalUrl,
        nomorSuratPiagam: kegiatanFormData.nomorSuratPiagam.trim(),
        nomorPiagam: kegiatanFormData.nomorSuratPiagam.trim(),
        noSuratPiagam: kegiatanFormData.nomorSuratPiagam.trim(),
        piagamTemplateUrl: kegiatanFormData.piagamTemplateUrl.trim(),
        templatePiagamUrl: kegiatanFormData.piagamTemplateUrl.trim(),
        linkTemplatePiagam: kegiatanFormData.piagamTemplateUrl.trim(),
        registrationType: kegiatanFormData.registrationType,
        jenisPendaftaran: kegiatanFormData.registrationType,
        externalLinks: cleanedExternalLinks,
        linkEksternal: cleanedExternalLinks,
        isPelatihan: isPel,
        isPublished: true,
        createdAt: editingKegiatan?.createdAt || new Date().toISOString(),
        updatedAt: new Date().toISOString()
      };

      // Save directly to Google Spreadsheet
      const saved = await sheetsService.saveActivity(payload);
      
      // Update state with confirmed payload
      setActivitiesList(prev => {
        const without = (prev || []).filter(a => a.id !== actId);
        return sortActivitiesNewestFirst([saved || payload, ...without]);
      });

      // Keep React settings state in sync so future saveSettings calls won't overwrite with stale data
      if (isPel) {
        const currentActs = [...(settings.trainingActivities || [])];
        const normTitle = (kegiatanFormData.namaKegiatan || '').trim().toLowerCase();
        const filteredActs = currentActs.filter((a: any) => {
          if (a.id === actId) return false;
          const aTitle = (a.namaKegiatan || a.title || a.jenisPelatihan || '').trim().toLowerCase();
          if (aTitle && normTitle && (aTitle === normTitle || aTitle.includes(normTitle) || normTitle.includes(aTitle))) return false;
          return true;
        });
        filteredActs.unshift(saved || payload);
        const locs = Array.isArray(settings.trainingLocations) ? [...settings.trainingLocations] : [];
        if (kegiatanFormData.lokasi && !locs.includes(kegiatanFormData.lokasi)) locs.push(kegiatanFormData.lokasi);
        const dts = Array.isArray(settings.trainingDates) ? [...settings.trainingDates] : [];
        if (kegiatanFormData.tanggal && !dts.includes(kegiatanFormData.tanggal)) dts.push(kegiatanFormData.tanggal);
        setSettings(prev => ({
          ...prev,
          trainingActivities: filteredActs,
          trainingLocations: locs,
          trainingDates: dts
        }));
      }

      // Close modal states cleanly and display success
      setIsKegiatanModalOpen(false);
      setEditingKegiatan(null);
      showToast('success', editingKegiatan ? 'Kegiatan berhasil diperbarui!' : 'Kegiatan baru berhasil ditambahkan!');

      // Sync activities fresh from Google Spreadsheet
      try {
        const actData = await sheetsService.getActivities(true);
        if (Array.isArray(actData)) {
          setActivitiesList(sortActivitiesNewestFirst(actData));
        }
      } catch (e) {}

    } catch (err: any) {
      showToast('error', 'Gagal menyimpan kegiatan: ' + (err.message || err));
    } finally {
      setIsSavingActivity(false);
    }
  };

  const handleDeleteActivity = async (id: string, title?: string, skipConfirm = false) => {
    if (isPanduAdmin) {
      showToast('error', 'Admin Pandu tidak memiliki hak akses untuk menghapus kegiatan yang sudah ada.');
      return;
    }
    if (!skipConfirm) {
      setPendingDeleteActivity({ id, title: title || 'kegiatan ini' });
      return;
    }
    setBackgroundProcessingText('Menghapus kegiatan dan menyinkronkan ke Google Spreadsheet...');
    try {
      // Optimistic UI removal
      setActivitiesList(prev => prev.filter(a => String(a.id) !== String(id)));
      const filteredActs = (settings.trainingActivities || []).filter(
        (a: any) => String(a.id) !== String(id) && (!title || (a.namaKegiatan || a.title) !== title)
      );
      setSettings(prev => ({ ...prev, trainingActivities: filteredActs }));

      // Realtime delete on Google Spreadsheet and force-refresh
      await sheetsService.deleteActivity(id, title);
      try {
        const actData = await sheetsService.getActivities(true);
        if (Array.isArray(actData)) {
          setActivitiesList(sortActivitiesNewestFirst(actData));
        }
      } catch {}
      showToast('success', 'Kegiatan berhasil dihapus dan tersinkron ke Google Spreadsheet!');
    } catch (err: any) {
      showToast('error', 'Gagal menghapus kegiatan: ' + (err.message || err));
    } finally {
      setBackgroundProcessingText(null);
    }
  };

  const handleOpenAddActivityParticipantModal = () => {
    const nonTrainingActs = (activitiesList || []).filter((a: any) => !isOnlyTrainingActivity(a));
    const defaultAct =
      (selectedActivityForParticipants && selectedActivityForParticipants !== 'semua'
        ? nonTrainingActs.find((a: any) => String(a.id) === String(selectedActivityForParticipants))
        : null) || nonTrainingActs[0];

    setAddActivityParticipantMode('select');
    setAddActivityMemberSearchQuery('');
    setSelectedActivityMemberRefId('');
    setAddActivityParticipantForm({
      activityId: defaultAct?.id || 'keg-silaturahmi-pelatih',
      namaKegiatan: defaultAct?.namaKegiatan || defaultAct?.title || 'Kegiatan HW Jateng',
      userId: '',
      namaLengkap: '',
      noKta: '',
      unsur: 'Kwarwil HW Jateng',
      utusan: ACTIVITY_KWARDA_OPTIONS[0] || '',
      qabilahPtma: ACTIVITY_QABILAH_PTMA_OPTIONS[0] || '',
      jabatan: 'Anggota',
      kategoriUndangan: 'Peserta',
      noHp: '',
      email: ''
    });
    setIsAddActivityParticipantModalOpen(true);
  };

  const handleSelectMemberRefForActivity = (member: any) => {
    const mapped = mapMemberToActivityFormFields(member);
    setSelectedActivityMemberRefId(String(member.id || ''));
    setAddActivityParticipantForm((prev) => ({
      ...prev,
      ...mapped
    }));
  };

  const handleAddActivityParticipant = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!addActivityParticipantForm.namaLengkap.trim()) {
      showToast('error', 'Nama lengkap peserta kegiatan wajib diisi.');
      return;
    }
    if (!addActivityParticipantForm.noKta.trim()) {
      showToast('error', 'Nomor KTA HW Jateng wajib diisi. Jika belum punya, silahkan mendaftar di https://kta.hwjateng.org');
      return;
    }
    if (!addActivityParticipantForm.noHp.trim()) {
      showToast('error', 'Nomor WhatsApp peserta kegiatan wajib diisi.');
      return;
    }

    setIsSavingActivityParticipant(true);
    try {
      const nonTrainingActs = (activitiesList || []).filter((a: any) => !isOnlyTrainingActivity(a));
      const matchedAct = nonTrainingActs.find((a: any) => String(a.id) === String(addActivityParticipantForm.activityId));
      const resolvedActId = matchedAct?.id || addActivityParticipantForm.activityId || 'keg-silaturahmi-pelatih';
      const resolvedActTitle = matchedAct?.namaKegiatan || matchedAct?.title || addActivityParticipantForm.namaKegiatan || 'Kegiatan HW Jateng';
      const resolvedUtusan =
        addActivityParticipantForm.unsur === 'Kwarda HW'
          ? addActivityParticipantForm.utusan
          : addActivityParticipantForm.unsur === 'Qabilah PTMA'
            ? addActivityParticipantForm.qabilahPtma
            : addActivityParticipantForm.unsur;
      const cleanKta = addActivityParticipantForm.noKta.trim();

      const payload = {
        id: `actreg-${Date.now()}`,
        activityId: resolvedActId,
        namaKegiatan: resolvedActTitle,
        userId: addActivityParticipantForm.userId || '',
        nama: addActivityParticipantForm.namaLengkap.trim(),
        namaLengkap: addActivityParticipantForm.namaLengkap.trim(),
        noKta: cleanKta,
        nomorKta: cleanKta,
        unsur: addActivityParticipantForm.unsur,
        utusan: resolvedUtusan,
        qabilahPtma: addActivityParticipantForm.unsur === 'Qabilah PTMA' ? addActivityParticipantForm.qabilahPtma : '',
        asalKwarda: resolvedUtusan,
        jabatan: addActivityParticipantForm.jabatan,
        kategoriUndangan: addActivityParticipantForm.kategoriUndangan,
        noHp: addActivityParticipantForm.noHp.trim(),
        noWa: addActivityParticipantForm.noHp.trim(),
        email: addActivityParticipantForm.email.trim(),
        status: 'approved',
        tanggalDaftar: new Date().toISOString()
      };

      const saved = await sheetsService.registerActivity(payload);
      setActivityApplicationsList((prev) => [saved || payload, ...(prev || []).filter((a) => String(a.id) !== String((saved || payload).id))]);
      const freshApps = await sheetsService.getActivityApplications(true).catch(() => null);
      if (Array.isArray(freshApps) && freshApps.length > 0) {
        setActivityApplicationsList(sortActivityAppsByDate(freshApps, true));
      }
      setIsAddActivityParticipantModalOpen(false);
      showToast('success', `Peserta kegiatan "${payload.namaLengkap}" berhasil didaftarkan & tersimpan realtime di Spreadsheet!`);
    } catch (err: any) {
      showToast('error', 'Gagal menambahkan peserta kegiatan: ' + (err?.message || 'Cek koneksi'));
    } finally {
      setIsSavingActivityParticipant(false);
    }
  };

  const handleOpenEditActivityParticipantModal = (participant: any) => {
    const origin = normalizeActivityParticipantOrigin(participant);
    setEditingActivityParticipant({
      ...participant,
      _originalId: participant.id || '',
      _originalNama: participant.namaLengkap || participant.nama || '',
      _originalNoHp: participant.noHp || participant.noWa || '',
      _originalActivityId: participant.activityId || '',
      nama: participant.namaLengkap || participant.nama || '',
      namaLengkap: participant.namaLengkap || participant.nama || '',
      noKta: participant.noKta || participant.nomorKta || '',
      nomorKta: participant.noKta || participant.nomorKta || '',
      noHp: participant.noHp || participant.noWa || '',
      email: participant.email || '',
      unsur: origin.unsur,
      utusan: origin.utusan,
      qabilahPtma: origin.qabilahPtma,
      qabilah: origin.qabilahPtma,
      jabatan: participant.jabatan || 'Anggota',
      kategoriUndangan: participant.kategoriUndangan || participant.kategori || 'Tidak Ada / Umum'
    });
    setIsEditActivityParticipantModalOpen(true);
  };

  const handleSaveActivityParticipant = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingActivityParticipant) return;
    const cleanName = String(editingActivityParticipant.namaLengkap || editingActivityParticipant.nama || '').trim();
    const cleanHp = String(editingActivityParticipant.noHp || '').trim();
    if (!cleanName) {
      showToast('error', 'Nama lengkap peserta wajib diisi.');
      return;
    }
    if (!cleanHp) {
      showToast('error', 'Nomor WhatsApp peserta wajib diisi.');
      return;
    }

    setIsSavingActivityParticipant(true);
    try {
      const nonTrainingActs = (activitiesList || []).filter((a: any) => !isOnlyTrainingActivity(a));
      const matchedAct = nonTrainingActs.find((a: any) => String(a.id) === String(editingActivityParticipant.activityId));
      const resolvedUnsur = editingActivityParticipant.unsur || 'Kwarwil HW Jateng';
      const resolvedUtusan =
        resolvedUnsur === 'Kwarda HW'
          ? editingActivityParticipant.utusan || ACTIVITY_KWARDA_OPTIONS[0]
          : resolvedUnsur === 'Qabilah PTMA'
            ? editingActivityParticipant.qabilahPtma || ACTIVITY_QABILAH_PTMA_OPTIONS[0]
            : resolvedUnsur;
      const resolvedPtma = resolvedUnsur === 'Qabilah PTMA' ? resolvedUtusan : '';
      const cleanKta = String(editingActivityParticipant.noKta || editingActivityParticipant.nomorKta || '').trim();

      const partToSave = {
        ...editingActivityParticipant,
        activityId: matchedAct?.id || editingActivityParticipant.activityId || 'keg-silaturahmi-pelatih',
        namaKegiatan: matchedAct?.namaKegiatan || matchedAct?.title || editingActivityParticipant.namaKegiatan || 'Kegiatan HW Jateng',
        nama: cleanName,
        namaLengkap: cleanName,
        noKta: cleanKta,
        nomorKta: cleanKta,
        noHp: cleanHp,
        noWa: cleanHp,
        email: String(editingActivityParticipant.email || '').trim(),
        unsur: resolvedUnsur,
        utusan: resolvedUtusan,
        qabilahPtma: resolvedPtma,
        qabilah: resolvedPtma,
        asalKwarda: resolvedUtusan,
        jabatan: editingActivityParticipant.jabatan || 'Anggota',
        kategoriUndangan: editingActivityParticipant.kategoriUndangan || 'Tidak Ada / Umum',
        updatedAt: new Date().toISOString()
      };

      const savedPart = await sheetsService.registerActivity(partToSave);
      const targetId = String(savedPart?.id || partToSave.id);
      const origId = String(editingActivityParticipant._originalId || targetId);

      setActivityApplicationsList(prev =>
        (prev || []).map(a =>
          String(a.id) === targetId || String(a.id) === origId ? (savedPart || partToSave) : a
        )
      );

      // Re-fetch directly from Spreadsheet to confirm & maintain 100% consistency
      const freshApps = await sheetsService.getActivityApplications(true).catch(() => null);
      if (Array.isArray(freshApps) && freshApps.length > 0) {
        setActivityApplicationsList(sortActivityAppsByDate(freshApps, true));
      }

      setIsEditActivityParticipantModalOpen(false);
      setEditingActivityParticipant(null);
      showToast('success', 'Data peserta kegiatan berhasil diperbarui & tersimpan realtime di Spreadsheet!');
    } catch (err: any) {
      showToast('error', 'Gagal memperbarui data peserta: ' + (err.message || 'Cek koneksi'));
    } finally {
      setIsSavingActivityParticipant(false);
    }
  };

  const handleDeleteActivityParticipant = async (id: string) => {
    if (!window.confirm('Apakah Anda yakin ingin menghapus data peserta kegiatan ini?')) return;
    try {
      const strId = String(id);
      // Optimistic update
      setActivityApplicationsList(prev => prev.filter(a => String(a.id) !== strId));
      
      await sheetsService.deleteActivityApplication(strId);
      showToast('success', 'Data peserta berhasil dihapus dari Spreadsheet!');

      const updatedApps = await sheetsService.getActivityApplications(true);
      if (updatedApps) setActivityApplicationsList(sortActivityAppsByDate(updatedApps, true));
    } catch (err: any) {
      showToast('error', 'Gagal menghapus data peserta: ' + (err.message || 'Cek koneksi'));
    }
  };

  const handleStructuredAttendanceUpdate = async (
    app: any,
    sessionId: string,
    newStatus: 'hadir' | 'izin' | 'absen' | null,
    note?: string
  ) => {
    try {
      const appId = String(app?.id || '').trim();
      if (!appId) throw new Error('Pendaftaran tidak ditemukan.');

      const resolvedProg = resolveProgramAndCurriculum(
        settings,
        app?.activityId || app?.pelatihanAkanDiikuti || app?.jenisPelatihan
      );
      const result = recordStructuredAttendance(
        app.kehadiran,
        {
          memberId: String(app.userId || app.id || ''),
          registrationId: appId,
          trainingId: String(app.activityId || resolvedProg.jenjangKey || ''),
          curriculumId: resolvedProg.jenjangKey,
          sessionId,
          status: newStatus,
          note
        },
        true
      );
      const nextKehadiranStr = JSON.stringify(result.updatedMap);
      setTrainingApps(prev =>
        prev.map(a =>
          String(a.id) === appId || isSameTrainingParticipant(a, app)
            ? { ...a, kehadiran: nextKehadiranStr }
            : a
        )
      );
      await sheetsService.updateAttendance(appId, nextKehadiranStr, app);
    } catch (err: any) {
      showToast('error', 'Gagal update kehadiran: ' + (err?.message || 'Error'));
    }
  };

  const handleUpdateAttendance = async (appId: string, dayKey: string, isPresent: boolean) => {
    const app = trainingApps.find(a => String(a.id) === String(appId));
    if (!app) {
      showToast('error', 'Pendaftaran tidak ditemukan.');
      return;
    }
    await handleStructuredAttendanceUpdate(app, dayKey, isPresent ? 'hadir' : 'absen');
  };

  const getCalculatedGrading = (app: any) => {
    const resolved = resolveProgramAndCurriculum(
      settings,
      app?.activityId || app?.pelatihanAkanDiikuti || app?.jenisPelatihan
    );
    const assignedTasksForLevel =
      settings.assignedTasks?.filter(
        (t: any) => getNormalizedLevelKey(t.level) === resolved.jenjangKey || t.level === app?.pelatihanAkanDiikuti
      ) || [];
    const postCfg = getTestConfigForTarget(
      settings,
      app?.activityId || resolved.jenjangKey || 'global',
      'post_test'
    );
    const kkm = postCfg?.passingScore || resolved.defaultKkm || 70;
    const summary = computeConsolidatedEvaluation(
      app,
      resolved.sessions,
      assignedTasksForLevel.length,
      kkm,
      resolved.minAttendancePercent
    );

    return {
      attendancePercentage: summary.attendancePct,
      assignmentPercentage: summary.taskPct,
      preTestScore: summary.preScore,
      postTestScore: summary.postScore,
      pw1Percentage: summary.pw1Pct,
      pw2Percentage: summary.pw2Pct,
      pw2Scores: summary.pw2Scores,
      finalPercentage: summary.finalScore,
      calculatedScore: summary.calculatedScore,
      calculatedStatus: summary.displayStatus,
      isPiagamValidated: summary.isPiagamValidated,
      meetsAllPiagamCriteria: summary.meetsAllPiagamCriteria,
      kkm: summary.kkm,
      minAttendancePct: summary.minAttendancePct,
      totalSessions: summary.totalSessions,
      attendedSessions: summary.attendanceHadir,
      totalAssignedTasks: assignedTasksForLevel.length,
      submittedAssignedCount: getAppTasksList(app).length
    };
  };

  const handleOpenGradingModal = (app: any) => {
    setSelectedTrainingApp(app);
    const calc = getCalculatedGrading(app);
    setGradeInput(app.nilai !== undefined && app.nilai !== null && app.nilai !== '' ? String(app.nilai) : `${calc.finalPercentage}`);
    const preText = calc.preTestScore !== null ? `Pre-Test: ${calc.preTestScore}, ` : '';
    const postText = calc.postTestScore !== null ? `Post-Test: ${calc.postTestScore}, ` : '';
    setRemarkInput(
      app.remark ||
        `${preText}${postText}Presensi: ${calc.attendancePercentage}% (${calc.attendedSessions}/${calc.totalSessions} Sesi), Penugasan Wajib 2: ${calc.pw2Percentage}% (${calc.pw2Scores.completedCount}/4)`
    );
    setGraduationStatusInput(app.statusKelulusan || calc.calculatedStatus);
    setIsGradingModalOpen(true);
  };

  const handleTogglePiagamValidation = async (app: any, nextValidated: boolean, finalScore?: number) => {
    if (!app?.id) return;
    const nowIso = new Date().toISOString();
    const numericScore =
      finalScore !== undefined && !isNaN(Number(finalScore))
        ? String(Math.round(Number(finalScore)))
        : String(getCalculatedGrading(app).finalPercentage);

    const optimisticPatch = {
      ...app,
      validasiPiagam: nextValidated,
      validasiPiagamAt: nextValidated ? nowIso : '',
      statusKelulusan: nextValidated ? 'Lulus' : (app.statusKelulusan === 'Lulus' ? 'Proses Pelatihan' : app.statusKelulusan || 'Proses Pelatihan'),
      nilai: app.nilai !== undefined && app.nilai !== null && app.nilai !== '' ? app.nilai : numericScore,
      updatedAt: nowIso
    };

    setTrainingApps((prev) => prev.map((a) => (String(a.id) === String(app.id) ? optimisticPatch : a)));
    setPiagamParticipant((prev: any) => (prev && String(prev.id) === String(app.id) ? optimisticPatch : prev));

    try {
      await sheetsService.updatePiagamValidation(optimisticPatch, nextValidated, Number(numericScore));
      showToast(
        'success',
        nextValidated
          ? `Piagam "${app.nama || app.namaLengkap}" berhasil divalidasi & diterbitkan realtime ke portal peserta!`
          : `Validasi Piagam "${app.nama || app.namaLengkap}" dibatalkan.`
      );
    } catch (err: any) {
      showToast('error', 'Gagal menyinkronkan validasi Piagam: ' + (err?.message || 'Cek koneksi'));
    }
  };

  const handleSaveGradeAndRemark = async () => {
    if (!selectedTrainingApp) return;
    try {
      const appId = selectedTrainingApp.id;
      const targetGrade = String(gradeInput || '').replace(/%/g, '').trim();
      const targetRemark = remarkInput;
      const targetGradStatus = graduationStatusInput || selectedTrainingApp.statusKelulusan || 'Lulus';
      const nowIso = new Date().toISOString();
      const isLulus = targetGradStatus === 'Lulus';

      // Optimistic update
      setTrainingApps(prev => prev.map(a => String(a.id) === String(appId) ? {
        ...a,
        nilai: targetGrade,
        remark: targetRemark,
        statusKelulusan: targetGradStatus,
        validasiPiagam: isLulus,
        validasiPiagamAt: isLulus ? (a.validasiPiagamAt || nowIso) : '',
        updatedAt: nowIso
      } : a));

      setIsGradingModalOpen(false);
      setSelectedTrainingApp(null);
      showToast('success', 'Nilai, kelulusan & status Piagam berhasil disimpan dan disinkronkan realtime!');

      // Background save
      (async () => {
        setBackgroundProcessingText('Menyimpan nilai & menyinkronkan Piagam...');
        try {
          await sheetsService.updateAssignmentGrade(appId, targetGrade, targetRemark, targetGradStatus);
          const updated = await sheetsService.getTrainingApplications(true);
          if (Array.isArray(updated)) setTrainingApps(updated.filter(t => isValidTrainingApp(t)));
        } finally {
          setBackgroundProcessingText(null);
        }
      })().catch(err => console.warn('Background save grade warning:', err));

    } catch (err: any) {
      showToast('error', 'Gagal simpan nilai: ' + err.message);
    }
  };

  const handleDirectParticipantGradeUpdate = async (
    appId: string, 
    fields: {
      preTestScore?: number | null;
      postTestScore?: number | null;
      nilai?: string;
      statusKelulusan?: string;
      remark?: string;
    },
    showSuccessToast = false
  ) => {
    if (!appId) return;
    try {
      // 1. Optimistic state update
      setTrainingApps(prev => {
        const updated = prev.map(a => {
          if (String(a.id) === String(appId)) {
            const newApp = { ...a };
            if (fields.preTestScore !== undefined) {
              newApp.preTestScore = fields.preTestScore;
              if (fields.preTestScore !== null) {
                let pData = newApp.preTestData;
                try {
                  if (typeof pData === 'string') pData = JSON.parse(pData);
                } catch(e) { pData = {}; }
                pData = { ...(pData || {}), testType: 'pre_test', score: fields.preTestScore, submittedAt: newApp.preTestSubmittedAt || new Date().toISOString() };
                newApp.preTestData = JSON.stringify(pData);
                if (!newApp.preTestSubmittedAt) newApp.preTestSubmittedAt = new Date().toISOString();
              }
            }
            if (fields.postTestScore !== undefined) {
              newApp.postTestScore = fields.postTestScore;
              if (fields.postTestScore !== null) {
                let pData = newApp.postTestData;
                try {
                  if (typeof pData === 'string') pData = JSON.parse(pData);
                } catch(e) { pData = {}; }
                pData = { ...(pData || {}), testType: 'post_test', score: fields.postTestScore, submittedAt: newApp.postTestSubmittedAt || new Date().toISOString() };
                newApp.postTestData = JSON.stringify(pData);
                if (!newApp.postTestSubmittedAt) newApp.postTestSubmittedAt = new Date().toISOString();
              }
            }
            if (fields.nilai !== undefined) newApp.nilai = fields.nilai;
            if (fields.statusKelulusan !== undefined) newApp.statusKelulusan = fields.statusKelulusan;
            if (fields.remark !== undefined) newApp.remark = fields.remark;
            return newApp;
          }
          return a;
        });
        safeStorageSet('training_applications', consolidateTrainingApplications(updated));
        return updated;
      });

      // 2. Persist to Google Spreadsheet in background
      if (fields.preTestScore !== undefined && fields.preTestScore !== null) {
        const preSub = {
          testType: 'pre_test',
          score: fields.preTestScore,
          answers: {},
          submittedAt: new Date().toISOString()
        };
        await sheetsService.submitTestSubmission(appId, preSub).catch(() => {});
      }
      if (fields.postTestScore !== undefined && fields.postTestScore !== null) {
        const postSub = {
          testType: 'post_test',
          score: fields.postTestScore,
          answers: {},
          submittedAt: new Date().toISOString()
        };
        await sheetsService.submitTestSubmission(appId, postSub).catch(() => {});
      }

      if (fields.nilai !== undefined || fields.statusKelulusan !== undefined || fields.remark !== undefined) {
        await sheetsService.updateGrade(appId, {
          grade: fields.nilai,
          remark: fields.remark,
          statusKelulusan: fields.statusKelulusan
        }).catch(() => {});
      }

      if (showSuccessToast) {
        showToast('success', 'Nilai & evaluasi peserta berhasil disimpan!');
      }
    } catch (err: any) {
      console.error('Error updating grade inline:', err);
      showToast('error', 'Gagal memperbarui nilai: ' + (err.message || 'Terjadi kesalahan'));
    }
  };

  const isValidTrainingApp = (t: any) => {
    if (!t) return false;
    if (isLegacySoloTrainingParticipant(t)) return false;
    const name = (t?.nama || t?.namaLengkap || '').trim();
    const email = (t?.email || '').toLowerCase().trim();
    const sysEmails = ['admin@hwjateng.com', 'materihw@gmail.com', 'medkom@hwjateng.com', 'admin@hw.org'];
    if (sysEmails.includes(email)) return false;
    if (!name || name === '-' || name.toLowerCase() === 'tanpa nama' || name.includes('@') || !isValidName(name)) return false;
    const prog = (t?.pelatihanAkanDiikuti || '').trim();
    if (!prog || prog === '-') return false;
    const mockBadIds = ['training-1001', 'training-1002', 'training-1003', 'training-1004', 'training-1005', 'train-api-sample'];
    if (t?.id && mockBadIds.includes(String(t.id))) return false;
    return true;
  };

  const fetchData = async () => {
    const isValidName = (name?: string) => {
      if (!name) return false;
      const trimmed = name.trim().toLowerCase();
      return trimmed !== '' && trimmed !== 'tanpa nama' && trimmed !== '-' && trimmed !== 'null' && trimmed !== 'undefined';
    };

    const isValidMember = (m: any) => {
      if (!m) return false;
      const name = m.namaLengkap || m.nama || '';
      const email = m.email || '';
      const phone = m.noHp || m.nowa || '';
      return isValidName(name) || email !== '' || phone !== '';
    };

    // 1. Instant cache pre-fill (strictly verified remote-synced members only; never stale 188-member seed)
    try {
      const cachedTrainings = localStorage.getItem('training_applications');
      const cachedMateri = localStorage.getItem('materi');
      const cachedContents = localStorage.getItem('contents');
      const cachedActivities = localStorage.getItem('hw_activities');
      const cachedActRegs = localStorage.getItem('activity_applications');

      const syncMembers = sheetsService.getCachedMembersSync();
      if (syncMembers.length > 0) {
        setMembers(syncMembers.filter(isValidMember));
        setIsMembersSyncing(false);
      } else {
        setIsMembersSyncing(true);
      }
      if (cachedTrainings) { setTrainingApps(safeJsonParse(cachedTrainings, []).filter((t: any) => isValidTrainingApp(t))); }
      if (cachedMateri) { setMateriList(safeJsonParse(cachedMateri, [])); }
      if (cachedContents) { setContents(safeJsonParse(cachedContents, [])); }
      if (cachedActivities) { setActivitiesList(safeJsonParse(cachedActivities, [])); }
      if (cachedActRegs) { setActivityApplicationsList(sortActivityAppsByDate(safeJsonParse(cachedActRegs, []), true)); }
    } catch (e) {
      console.warn('Cache prefill warning:', e);
    }

    // Set loading false right away so dashboard is always clickable and responsive
    setLoading(false);

    // Immediately fetch full live member list from Google Spreadsheet (realtime)
    sheetsService.getMembers(true).then(members => {
      if (Array.isArray(members) && members.length > 0) {
        setMembers(members.filter(isValidMember));
      }
    }).catch(e => console.warn('getMembers error:', e))
      .finally(() => setIsMembersSyncing(false));

    // Purge legacy "Pelatihan Jaya Melati 1 Solo" & plain "Jaya Melati 1" cache, Firestore, and Sheets before live sync
    sheetsService.purgeLegacySoloAndPlainJm1TrainingData().catch(() => {});

    // Pre-fetch member material submissions queue so Materi tab badge & notifications stay current
    if (!isDiklatAdmin && !isPanduAdmin && !isBendaharaAdmin && !isPelatihOnly) {
      materialSubmissionService.fetchAdminSubmissions().then((subs) => {
        if (Array.isArray(subs)) {
          setPendingMemberMateriCount(subs.filter((s) => s.status === 'PENDING').length);
        }
      }).catch(() => {});
    }

    sheetsService.getTrainingApplications().then(trainings => {
      if (trainings) setTrainingApps((trainings || []).filter(t => isValidTrainingApp(t)));
    }).catch(e => console.warn('getTrainingApplications error:', e));

    Promise.allSettled([
      sheetsService.getActivities().then(activities => {
        if (activities) setActivitiesList((activities || []).filter((a: any) => !isLegacySoloOrPlainJayaMelati1Activity(a)));
      }).catch(e => console.warn('getActivities error:', e)),
      sheetsService.getSettings().then(settingsData => {
        if (settingsData) {
          setSettings(prev => ({
            ...prev,
            ...settingsData,
            gSheetApiUrl: prev.gSheetApiUrl,
            trainingTypes: Array.isArray(settingsData.trainingTypes) ? settingsData.trainingTypes : ['Jaya Melati 1', 'Jaya Melati 2', 'Jaya Matahari 1', 'Jaya Matahari 2'],
            trainingActivities: (Array.isArray(settingsData.trainingActivities) ? settingsData.trainingActivities : []).filter(
              (a: any) => isOnlyTrainingActivity(a) && !isLegacySoloOrPlainJayaMelati1Activity(a)
            ),
            trainingLocations: Array.isArray(settingsData.trainingLocations) ? settingsData.trainingLocations : [],
            trainingDates: Array.isArray(settingsData.trainingDates) ? settingsData.trainingDates : [],
            assignedTasks: Array.isArray(settingsData.assignedTasks) 
              ? settingsData.assignedTasks 
              : safeJsonParse<any[]>(settingsData.assignedTasks, [])
          }));
        }
      }).catch(e => console.warn('getSettings error:', e))
    ]).finally(() => {
      setIsTrainerScopeReady(true);
    });

    // Stagger non-critical UI datasets by 400ms to preserve frame rate
    setTimeout(() => {
      sheetsService.getMateri('admin').then(materi => {
        if (materi) setMateriList(materi);
      }).catch(e => console.warn('getMateri error:', e));

      setLoadingKwardaMateriBank(true);
      kwardaPtmaService.getAllMateri(false).then(kMateri => {
        if (Array.isArray(kMateri)) setKwardaMateriBank(kMateri);
      }).catch(e => console.warn('getAllMateri Kwarda/PTMA error:', e))
        .finally(() => setLoadingKwardaMateriBank(false));

      sheetsService.getContents().then(contents => {
        if (contents) setContents(contents);
      }).catch(e => console.warn('getContents error:', e));

      sheetsService.getActivityApplications(true).then(actRegs => {
        if (actRegs) setActivityApplicationsList(sortActivityAppsByDate(actRegs || [], true));
      }).catch(e => console.warn('getActivityApplications error:', e));
    }, 400);
  };

  useEffect(() => {
    fetchData();

    const unsubMembers = sheetsService.subscribeToMembers((mList: any[]) => {
      const isValidName = (name?: string) => {
        if (!name) return false;
        const trimmed = name.trim().toLowerCase();
        return trimmed !== '' && trimmed !== 'tanpa nama' && trimmed !== '-' && trimmed !== 'null' && trimmed !== 'undefined';
      };
      if (Array.isArray(mList) && mList.length > 0) {
        setMembers((mList || []).filter(m => isValidName(m?.namaLengkap || (m as any)?.nama)));
      }
    });

    const unsubCategories = sheetsService.subscribeToActivityCategories((cats: string[]) => {
      setActivityCategoriesList(cats);
    });

    const unsubActivities = sheetsService.subscribeToActivities((acts: any[]) => {
      const safeActs = (acts || []).filter((a: any) => !isLegacySoloOrPlainJayaMelati1Activity(a));
      setActivitiesList(safeActs);
      if (safeActs.length > 0) {
        const trainActs = safeActs.filter(isOnlyTrainingActivity);
        if (trainActs.length > 0) {
          setSettings(prev => {
            const m = new Map<string, any>();
            (prev.trainingActivities || [])
              .filter((a: any) => isOnlyTrainingActivity(a) && !isLegacySoloOrPlainJayaMelati1Activity(a))
              .forEach((a: any) => { if (a && a.id) m.set(a.id, a); });
            trainActs.forEach((a: any) => {
              if (a && a.id) {
                if (m.has(a.id)) {
                  m.set(a.id, { ...m.get(a.id), ...a });
                } else {
                  m.set(a.id, a);
                }
              }
            });
            const allActs = Array.from(m.values()).filter(
              (a: any) => isOnlyTrainingActivity(a) && !isLegacySoloOrPlainJayaMelati1Activity(a)
            );
            const locs = Array.isArray(prev.trainingLocations) ? [...prev.trainingLocations] : [];
            const dts = Array.isArray(prev.trainingDates) ? [...prev.trainingDates] : [];
            allActs.forEach((a: any) => {
              const loc = a.lokasiPelatihan || a.lokasi || a.location;
              if (loc && !locs.includes(loc)) locs.push(loc);
              const dt = a.tanggalPelatihan || a.tanggal || a.startDate;
              if (dt && !dts.includes(dt)) dts.push(dt);
            });
            return {
              ...prev,
              trainingActivities: allActs,
              trainingLocations: locs,
              trainingDates: dts
            };
          });
        }
      }
    });

    const unsubApps = sheetsService.subscribeToActivityApplications((apps: any[]) => {
      setActivityApplicationsList(sortActivityAppsByDate(apps || [], true));
    });

    const unsubTrainingApps = sheetsService.subscribeToTrainingApplications((tApps: any[]) => {
      if (Array.isArray(tApps)) {
        setTrainingApps(tApps.filter(t => isValidTrainingApp(t)));
      }
    });

    const handleTrainingUpdated = () => {
      try {
        const stored = localStorage.getItem('training_applications');
        if (stored) {
          const parsed = JSON.parse(stored);
          if (Array.isArray(parsed)) {
            setTrainingApps(parsed.filter(t => isValidTrainingApp(t)));
            return;
          }
        }
      } catch {}
      sheetsService.getTrainingApplications(false).then(trainings => {
        if (trainings) setTrainingApps((trainings || []).filter(t => isValidTrainingApp(t)));
      }).catch(e => console.warn('getTrainingApplications on event error:', e));
    };
    window.addEventListener('training_applications_updated', handleTrainingUpdated);

    const handleSettingsUpdated = (e: Event) => {
      const detail = (e as CustomEvent)?.detail;
      if (detail && typeof detail === 'object') {
        setSettings(prev => ({
          ...prev,
          ...(Array.isArray(detail.panduAdminAccounts) ? { panduAdminAccounts: detail.panduAdminAccounts } : {}),
          ...(detail.panduAdminAccountsUpdatedAt ? { panduAdminAccountsUpdatedAt: detail.panduAdminAccountsUpdatedAt } : {}),
          ...(Array.isArray(detail.bendaharaAdminAccounts) ? { bendaharaAdminAccounts: detail.bendaharaAdminAccounts } : {}),
          ...(detail.bendaharaAdminAccountsUpdatedAt ? { bendaharaAdminAccountsUpdatedAt: detail.bendaharaAdminAccountsUpdatedAt } : {}),
          ...(detail.preTestSettings ? { preTestSettings: detail.preTestSettings } : {}),
          ...(detail.postTestSettings ? { postTestSettings: detail.postTestSettings } : {}),
          ...(detail.testAccessByTarget ? { testAccessByTarget: detail.testAccessByTarget } : {}),
          ...(detail.testConfigsByTarget ? { testConfigsByTarget: detail.testConfigsByTarget } : {}),
          ...(detail.testSettingsUpdatedAt ? { testSettingsUpdatedAt: detail.testSettingsUpdatedAt } : {}),
          ...(detail.preTestQuestions ? { preTestQuestions: detail.preTestQuestions } : {}),
          ...(detail.postTestQuestions ? { postTestQuestions: detail.postTestQuestions } : {}),
          ...(Array.isArray(detail.trainingActivities)
            ? {
                trainingActivities: detail.trainingActivities.filter(
                  (a: any) => isOnlyTrainingActivity(a) && !isLegacySoloOrPlainJayaMelati1Activity(a)
                )
              }
            : {}),
          ...(detail.trainingTrainerConfigs ? { trainingTrainerConfigs: detail.trainingTrainerConfigs } : {})
        }));
      } else {
        const localPandu = readLocalPanduAdminAccounts();
        const localBendahara = readLocalBendaharaAdminAccounts();
        setSettings(prev => ({ ...prev, panduAdminAccounts: localPandu, bendaharaAdminAccounts: localBendahara }));
      }
    };
    window.addEventListener('hw_settings_updated', handleSettingsUpdated);

    const unsubSettings = sheetsService.subscribeToSettings((freshSettings: any) => {
      if (freshSettings && typeof freshSettings === 'object') {
        setSettings(prev => ({
          ...prev,
          ...freshSettings,
          ...(freshSettings.preTestSettings ? { preTestSettings: freshSettings.preTestSettings } : {}),
          ...(freshSettings.postTestSettings ? { postTestSettings: freshSettings.postTestSettings } : {}),
          ...(freshSettings.testAccessByTarget ? { testAccessByTarget: freshSettings.testAccessByTarget } : {}),
          ...(freshSettings.testConfigsByTarget ? { testConfigsByTarget: freshSettings.testConfigsByTarget } : {}),
          ...(freshSettings.testSettingsUpdatedAt ? { testSettingsUpdatedAt: freshSettings.testSettingsUpdatedAt } : {})
        }));
      }
    });

    const unsubContents = sheetsService.subscribeToContents((freshContents: Content[]) => {
      if (Array.isArray(freshContents)) {
        setContents(freshContents);
        if (selectedContentSectionRef.current) {
          const target = selectedContentSectionRef.current;
          if (target === 'playlist') {
            setContentList(getAllPlaylistTracks(freshContents));
          } else if (isSingletonContentSection(target)) {
            const single = pickLatestSingletonContent(freshContents, target);
            setContentList(single ? [single] : []);
          } else {
            setContentList(freshContents.filter(c => isContentSectionMatch(c.section, target)));
          }
        }
      }
    });

    const unsubKwardaMateri = kwardaPtmaService.subscribeToKwardaPtma((info) => {
      if (!info?.type || info.type === 'materi') {
        kwardaPtmaService.getAllMateri(Boolean(info?.forceRefresh)).then((kMateri) => {
          if (Array.isArray(kMateri)) setKwardaMateriBank(kMateri);
        }).catch(() => {});
      }
    });

    return () => {
      window.removeEventListener('training_applications_updated', handleTrainingUpdated);
      window.removeEventListener('hw_settings_updated', handleSettingsUpdated);
      unsubSettings();
      unsubMembers();
      unsubCategories();
      unsubActivities();
      unsubApps();
      unsubTrainingApps();
      unsubContents();
      unsubKwardaMateri();
    };
  }, []);

  // Training applications already sync via subscribeToTrainingApplications (realtime listener + BroadcastChannel + manual refresh),
  // so no periodic polling interval is needed here.

  const syncedParticipantRolesRef = React.useRef<Set<string>>(new Set());
  const isSyncingParticipantRolesRef = React.useRef(false);

  // Auto-sync missing training roles onto every member registered as a training participant
  useEffect(() => {
    if (!canManageMemberRoles(user) && !isPanduAdminUser(user)) return;
    if (!Array.isArray(members) || members.length === 0) return;
    if (!Array.isArray(trainingApps) || trainingApps.length === 0) return;
    if (isSyncingParticipantRolesRef.current) return;

    const normKta = (v: unknown) => {
      const s = String(v || '').replace(/[^a-zA-Z0-9]/g, '').toLowerCase();
      return s.length >= 3 && !/^0+$/.test(s) ? s : '';
    };

    const memberBuckets = new Map<string, { member: any; roleKeys: Set<string>; labels: Set<string> }>();

    trainingApps.forEach((app) => {
      if (!isActiveRegisteredTrainingApp(app)) return;
      const appUid = String(app.userId || '').trim();
      const appEmail = String(app.email || '').trim().toLowerCase();
      const appKta = normKta(app.noKta || app.nomorKta || app.nbm);
      const appNama = String(app.nama || app.namaLengkap || '').trim().toLowerCase();

      const matchedMember = members.find((m) => {
        if (!m) return false;
        if (appUid && String(m.id || '').trim() === appUid) return true;
        if (appEmail && m.email && String(m.email).trim().toLowerCase() === appEmail) return true;
        if (appKta) {
          const cands = [m.noKta, (m as any).nomorKta, (m as any).nbm, (m as any).nomorKtaHwJateng];
          if (cands.some((c) => normKta(c) === appKta)) return true;
        }
        if (!appEmail && !appKta && appNama && String(m.namaLengkap || (m as any).nama || '').trim().toLowerCase() === appNama) {
          return true;
        }
        return false;
      });

      if (!matchedMember || !matchedMember.id) return;
      const mId = String(matchedMember.id);
      const { roleKey, shortLabel } = resolveTrainingRoleFromApp(app, allTrainingActivitiesList);
      if (!memberBuckets.has(mId)) {
        memberBuckets.set(mId, { member: matchedMember, roleKeys: new Set(), labels: new Set() });
      }
      const bucket = memberBuckets.get(mId)!;
      bucket.roleKeys.add(roleKey);
      bucket.labels.add(shortLabel);
      if (app.pelatihanAkanDiikuti) bucket.labels.add(String(app.pelatihanAkanDiikuti).trim());
    });

    const pendingUpdates: Array<{ member: any; payload: any; sig: string }> = [];
    memberBuckets.forEach(({ member, roleKeys, labels }, mId) => {
      const rkArr = Array.from(roleKeys);
      const lblArr = Array.from(labels);
      const merged = mergeMemberWithTrainingRoles(member, rkArr, lblArr);
      if (!merged.changed) return;

      const sig = `${mId}::${merged.roles.join(',')}::${merged.activeRole}::${merged.role}`;
      if (syncedParticipantRolesRef.current.has(sig)) return;

      pendingUpdates.push({
        member,
        sig,
        payload: {
          ...member,
          role: merged.role,
          roles: merged.roles,
          activeRole: merged.activeRole,
          pelatihan: merged.pelatihan,
          statusAktivasi: merged.statusAktivasi,
          status: merged.status,
          isVerified: merged.isVerified,
          _grantedTrainingRole: rkArr[rkArr.length - 1],
          _grantedTrainingRoles: rkArr
        }
      });
    });

    if (pendingUpdates.length === 0) return;

    pendingUpdates.forEach((u) => syncedParticipantRolesRef.current.add(u.sig));

    const updateMap = new Map<string, any>();
    pendingUpdates.forEach((u) => {
      updateMap.set(String(u.member.id), {
        role: u.payload.role,
        roles: u.payload.roles,
        activeRole: u.payload.activeRole,
        pelatihan: u.payload.pelatihan,
        statusAktivasi: u.payload.statusAktivasi,
        status: u.payload.status,
        isVerified: u.payload.isVerified
      });
    });

    setMembers((prev) =>
      prev.map((m) => {
        const patch = m?.id ? updateMap.get(String(m.id)) : null;
        return patch ? { ...m, ...patch } : m;
      })
    );

    isSyncingParticipantRolesRef.current = true;
    (async () => {
      try {
        for (let i = 0; i < pendingUpdates.length; i += 5) {
          const chunk = pendingUpdates.slice(i, i + 5);
          await Promise.allSettled(
            chunk.map((item) => sheetsService.saveMember(item.payload, { allowTrainingRoleGrant: true }))
          );
        }
      } catch (err) {
        console.warn('Auto-sync participant training roles warning:', err);
      } finally {
        isSyncingParticipantRolesRef.current = false;
      }
    })();
  }, [members, trainingApps, allTrainingActivitiesList, user?.id, user?.role, (user as any)?.adminType]);


  const selectedContentSectionRef = React.useRef(selectedContentSection);
  useEffect(() => {
    selectedContentSectionRef.current = selectedContentSection;
  }, [selectedContentSection]);

  const isContentSectionMatch = (cSec: string | undefined, targetSection: string | null) => {
    if (!targetSection) return false;
    const c = (cSec || '').trim().toLowerCase();
    const t = targetSection.trim().toLowerCase();
    if (t === 'galeri' || t === 'video' || t === 'gallery') {
      return ['galeri', 'video', 'videos', 'galeri_video', 'galeri-video', 'gallery', 'youtube', 'media'].includes(c);
    }
    if (t === 'playlist' || t === 'lagu' || t === 'musik' || t === 'audio') {
      return ['playlist', 'lagu', 'musik', 'audio', 'songs', 'song', 'music', 'mars', 'daftarlagu', 'dataplaylist'].includes(c);
    }
    if (['running-text', 'running_text', 'running text', 'runningtext', 'teks-berjalan', 'teks_berjalan'].includes(t)) {
      return ['running-text', 'running_text', 'running text', 'runningtext', 'teks-berjalan', 'teks_berjalan'].includes(c);
    }
    return c === t;
  };

  const handleSelectSection = (section: string) => {
    setSelectedContentSection(section);
    if (section === 'playlist') {
      setContentList(getAllPlaylistTracks(contents));
    } else if (isSingletonContentSection(section)) {
      const single = pickLatestSingletonContent(contents, section);
      setContentList(single ? [single] : []);
    } else {
      setContentList(contents.filter(c => isContentSectionMatch(c.section, section)));
    }

    // Fetch live authoritative rows from Google Spreadsheet whenever opening a content section
    sheetsService.getContents(section, true).then(fresh => {
      if (!Array.isArray(fresh)) return;
      if (section === 'playlist') {
        setContents(prev => {
          const mergedMap = new Map<string, Content>();
          prev.forEach(p => mergedMap.set(String(p.id), p));
          fresh.forEach(f => mergedMap.set(String(f.id), { ...mergedMap.get(String(f.id)), ...f }));
          const merged = Array.from(mergedMap.values());
          setContentList(getAllPlaylistTracks(merged));
          return merged;
        });
      } else if (isSingletonContentSection(section)) {
        const latestSingle = pickLatestSingletonContent(fresh, section) || fresh[0] || null;
        setContents(prev => {
          const others = prev.filter(p => !isContentSectionMatch(p.section, section));
          return latestSingle ? [latestSingle, ...others] : prev;
        });
        if (latestSingle) {
          setContentList([latestSingle]);
        }
      } else {
        setContents(prev => {
          const others = prev.filter(p => !isContentSectionMatch(p.section, section));
          return [...fresh, ...others];
        });
        setContentList(fresh);
      }
    }).catch(() => {});
  };

  const DEFAULT_PROFIL_ARTICLE_TEXT = `Gerakan Kepanduan Hizbul Wathan (HW) merupakan organisasi otonom Muhammadiyah yang bergerak di bidang pendidikan kepanduan. Hizbul Wathan didirikan untuk membina anak, remaja, dan pemuda agar memiliki akidah yang kuat, berakhlak mulia, berjiwa kepemimpinan, mandiri, disiplin, serta siap menjadi kader persyarikatan, umat, dan bangsa.

Nama “Hizbul Wathan” berasal dari bahasa Arab yang berarti “Pembela Tanah Air” atau “Golongan Pecinta Tanah Air”. Organisasi ini berakar dari gerakan kepanduan yang dirintis oleh KH Ahmad Dahlan pada tahun 1918. Awalnya bernama Padvinder Muhammadiyah, kemudian pada 30 Januari 1920 resmi menggunakan nama Hizbul Wathan.

Sebagai gerakan kepanduan Islam, HW menjadikan Al-Qur’an dan As-Sunnah sebagai landasan utama dalam membentuk karakter generasi muda. Melalui berbagai kegiatan kepanduan, pelatihan kepemimpinan, pengabdian masyarakat, petualangan alam terbuka, dan pendidikan keterampilan hidup, HW berupaya melahirkan kader yang beriman, berilmu, berakhlak, serta memiliki semangat pengabdian kepada agama, bangsa, dan kemanusiaan.

Kwartir Wilayah Gerakan Kepanduan Hizbul Wathan Jawa Tengah merupakan struktur kepemimpinan Hizbul Wathan tingkat Provinsi Jawa Tengah yang bertugas mengoordinasikan, membina, dan mengembangkan gerakan kepanduan Hizbul Wathan di seluruh kabupaten dan kota di Jawa Tengah.

Sebagai salah satu wilayah dengan basis Muhammadiyah yang kuat, HW Jawa Tengah memiliki peran strategis dalam kaderisasi generasi muda melalui pendidikan kepanduan yang berlandaskan nilai-nilai Islam berkemajuan. Kwarwil HW Jawa Tengah menjadi pusat koordinasi berbagai program pelatihan, pengembangan kader, kegiatan kepanduan, serta penguatan organisasi di tingkat daerah hingga qabilah.

Kwartir Wilayah Gerakan Kepanduan Hizbul Wathan Jawa Tengah hadir sebagai wadah pembinaan generasi muda Muhammadiyah yang unggul, berkarakter, dan berdaya saing. Dengan semangat kepanduan Islami, Kwarwil HW Jawa Tengah terus bergerak dan menggerakkan kader-kader terbaik untuk menjadi pelopor, pelangsung, dan penyempurna perjuangan Muhammadiyah dalam mewujudkan masyarakat Islam yang sebenar-benarnya.`;

  const handleOpenContentModal = (content?: Content) => {
    const isSosmed = selectedContentSection === 'sosmed' || content?.section === 'sosmed';
    const isKontak = selectedContentSection === 'kontak' || content?.section === 'kontak';
    const isProfil = selectedContentSection === 'profil' || content?.section === 'profil';

    if (content) {
      setEditingContent(content);
      const isPl = selectedContentSection === 'playlist' || content.section === 'playlist';
      const isGal = selectedContentSection === 'galeri' || content.section === 'galeri';
      if (isPl) {
        const audio = content.field1 || (content as any).audioUrl || (content as any).audiourl || '';
        const title = content.field2 || (content as any).judul || (content as any).title || '';
        const creator = content.field3 || (content as any).pencipta || (content as any).creator || '';
        const vocalist = content.field4 || (content as any).vokalis || (content as any).vocalist || '';
        const lyrics = content.field5 || content.lyrics || (content as any).lirik || '';
        
        const resolved = resolveTrackMetadata(content);

        setContentFormData({
          field1: audio || (resolved ? resolved.audioUrl : '') || '',
          field2: title || (resolved ? resolved.title : '') || '',
          field3: creator || (resolved ? resolved.creator : '') || 'Muhammad Dzikron',
          field4: vocalist || (resolved ? resolved.vocalist : '') || 'HW Jateng',
          field5: lyrics || (resolved && resolved.lyrics && !resolved.lyrics.includes('Lirik lagu belum tersedia') ? resolved.lyrics : '') || ''
        });
      } else if (isGal) {
        const resolved = resolveVideoMetadata(content);
        setContentFormData({
          field1: resolved.url || content.field1 || (content as any).videoUrl || (content as any).url || '',
          field2: (resolved.title && resolved.title !== 'Video Hizbul Wathan') ? resolved.title : (content.field2 || (content as any).judul || (content as any).title || ''),
          field3: resolved.category || content.field3 || 'Galeri HW',
          field4: resolved.date || content.field4 || '',
          field5: resolved.description || content.field5 || ''
        });
      } else if (isSosmed) {
        const parsedRows = parseSosmedList(content).map(r => ({
          ...r,
          name: getSosmedDisplayName(r)
        }));
        setSosmedRows(parsedRows.length > 0 ? parsedRows : [
          { id: `sm-${Date.now()}-1`, platform: 'Instagram', name: 'Instagram', url: 'https://www.instagram.com/hwjateng' },
          { id: `sm-${Date.now()}-2`, platform: 'TikTok', name: 'TikTok', url: 'https://www.tiktok.com/@hwjateng' },
          { id: `sm-${Date.now()}-3`, platform: 'YouTube', name: 'YouTube', url: 'https://www.youtube.com/@hwjateng' }
        ]);
        setContentFormData({
          field1: String(content.field1 ?? 'https://www.instagram.com/hwjateng'),
          field2: String(content.field2 ?? 'https://www.tiktok.com/@hwjateng'),
          field3: String(content.field3 ?? 'https://www.youtube.com/@hwjateng'),
          field4: String(content.field4 ?? 'https://chat.whatsapp.com/'),
          field5: String(content.field5 ?? '')
        });
      } else if (isKontak) {
        const parsedKontak = parseKontakData(content);
        setContentFormData({
          field1: String(parsedKontak.namaKontak || ''),
          field2: String(parsedKontak.noWa || ''),
          field3: String(parsedKontak.website || ''),
          field4: String(parsedKontak.alamatKantor || ''),
          field5: String(content.field5 ?? parsedKontak.mapsUrl ?? '')
        });
      } else if (isProfil) {
        const rawProfil = String(content.field2 ?? '').trim();
        const normalizedProfilHtml = rawProfil
          ? plainTextToJustifiedHtml(rawProfil)
          : plainTextToJustifiedHtml(DEFAULT_PROFIL_ARTICLE_TEXT);
        setContentFormData({
          field1: String(content.field1 ?? ''),
          field2: normalizedProfilHtml,
          field3: String(content.field3 ?? ''),
          field4: String(content.field4 ?? ''),
          field5: String(content.field5 ?? '')
        });
      } else {
        setContentFormData({
          field1: String(content.field1 ?? ''),
          field2: String(content.field2 ?? ''),
          field3: String(content.field3 ?? ''),
          field4: String(content.field4 ?? ''),
          field5: String(content.field5 ?? '')
        });
      }
    } else {
      setEditingContent(null);
      if (isSosmed) {
        setSosmedRows([
          { id: `sm-${Date.now()}-1`, platform: 'Instagram', name: 'Instagram', url: 'https://www.instagram.com/hwjateng' },
          { id: `sm-${Date.now()}-2`, platform: 'TikTok', name: 'TikTok', url: 'https://www.tiktok.com/@hwjateng' },
          { id: `sm-${Date.now()}-3`, platform: 'YouTube', name: 'YouTube', url: 'https://www.youtube.com/@hwjateng' }
        ]);
        setContentFormData({
          field1: 'https://www.instagram.com/hwjateng',
          field2: 'https://www.tiktok.com/@hwjateng',
          field3: 'https://www.youtube.com/@hwjateng',
          field4: 'https://chat.whatsapp.com/',
          field5: ''
        });
      } else if (isKontak) {
        setContentFormData({
          field1: 'Kwartir Wilayah HW Jawa Tengah',
          field2: '6289688754000',
          field3: 'https://hwjateng.com',
          field4: 'Jl. Singosari No.33, Wonodri, Kec. Semarang Sel., Kota Semarang, Jawa Tengah 50242',
          field5: 'https://maps.google.com/?q=Jl.+Singosari+No.33+Wonodri+Semarang'
        });
      } else if (isProfil) {
        setContentFormData({
          field1: '',
          field2: plainTextToJustifiedHtml(DEFAULT_PROFIL_ARTICLE_TEXT),
          field3: 'Profil Gerakan Kepanduan',
          field4: '',
          field5: ''
        });
      } else {
        setContentFormData({
          field1: '',
          field2: '',
          field3: selectedContentSection === 'galeri' ? 'Galeri HW' : (selectedContentSection === 'playlist' ? 'Muhammad Dzikron' : ''),
          field4: selectedContentSection === 'playlist' ? 'HW Jateng' : '',
          field5: ''
        });
      }
    }
    setIsContentModalOpen(true);
  };

    const handleSaveContent = async () => {
      if (!selectedContentSection) return;
      
      const isGal = selectedContentSection === 'galeri';
      const isPl = selectedContentSection === 'playlist';
      const isSosmed = selectedContentSection === 'sosmed';
      const isKontak = selectedContentSection === 'kontak';
      const isProfil = selectedContentSection === 'profil';

      // Validation for list types
      if (isGal) {
        if (!contentFormData.field1 && !contentFormData.field2) {
          showToast('error', 'URL Video Youtube atau ID Video harus diisi');
          return;
        }
      }
      if (isPl) {
        if (!contentFormData.field1) {
          showToast('error', 'Link File Audio (Drive/URL) harus diisi');
          return;
        }
        if (!contentFormData.field2) {
          showToast('error', 'Judul lagu harus diisi');
          return;
        }
      }
      if (isSosmed) {
        const validRows = sosmedRows.filter(r => String(r.url || '').trim() !== '');
        if (validRows.length === 0) {
          showToast('error', 'Minimal tambahkan satu link media sosial');
          return;
        }
      }
      if (isKontak) {
        if (!String(contentFormData.field2 ?? '').trim() && !String(contentFormData.field4 ?? '').trim()) {
          showToast('error', 'Nomor WhatsApp atau Alamat Kantor harus diisi');
          return;
        }
      }
      if (isProfil) {
        const sanitizedCheck = sanitizeArticleHtml(String(contentFormData.field2 ?? '').trim());
        const plainCheck = generateArticleExcerpt(sanitizedCheck, 200);
        const hasImgCheck = /<img\s/i.test(sanitizedCheck);
        if (!plainCheck && !hasImgCheck) {
          showToast('error', 'Isi artikel halaman profil tidak boleh kosong');
          return;
        }
      }
      
      try {
        const isList = ['galeri', 'playlist', 'doa'].includes(selectedContentSection);
        let f1 = String(contentFormData.field1 ?? '').trim();
        let f2 = String(contentFormData.field2 ?? '').trim();
        let f3 = String(contentFormData.field3 ?? '').trim();
        let f4 = String(contentFormData.field4 ?? '').trim();
        let f5 = String(contentFormData.field5 ?? '').trim();

        if (isSosmed) {
          const cleanedRows = sosmedRows
            .filter(r => String(r.url || '').trim() !== '')
            .map((r, idx) => {
              const displayName = getSosmedDisplayName(r);
              return {
                id: r.id || `sm-${Date.now()}-${idx}`,
                platform: r.platform || 'Lainnya',
                name: displayName,
                customLabel: r.platform === 'Lainnya' ? displayName : (String(r.customLabel || '').trim() || undefined),
                url: String(r.url || '').trim()
              };
            });
          const igRow = cleanedRows.find(r => (r.name || r.platform).toLowerCase().includes('instagram'));
          const ttRow = cleanedRows.find(r => (r.name || r.platform).toLowerCase().includes('tiktok'));
          const ytRow = cleanedRows.find(r => (r.name || r.platform).toLowerCase().includes('youtube'));
          f1 = igRow ? igRow.url : (cleanedRows[0]?.url || f1);
          f2 = ttRow ? ttRow.url : (cleanedRows[1]?.url || f2);
          f3 = ytRow ? ytRow.url : (cleanedRows[2]?.url || f3);
          f4 = String(contentFormData.field4 ?? '').trim();
          f5 = JSON.stringify(cleanedRows);
        } else if (isKontak) {
          f1 = String(contentFormData.field1 ?? '').trim() || 'Kwartir Wilayah HW Jawa Tengah';
          f2 = String(contentFormData.field2 ?? '').trim();
          f3 = String(contentFormData.field3 ?? '').trim();
          f4 = String(contentFormData.field4 ?? '').trim();
          f5 = String(contentFormData.field5 ?? '').trim();
        } else if (isProfil) {
          f2 = sanitizeArticleHtml(f2);
        } else if (isPl || isGal) {
          // Detect swapped URL and Title ONLY for playlist and galeri
          const isUrl1 = f1.startsWith('http') || f1.includes('youtube.com') || f1.includes('youtu.be') || f1.endsWith('.mp3');
          const isUrl2 = f2.startsWith('http') || f2.includes('youtube.com') || f2.includes('youtu.be') || f2.endsWith('.mp3');
          if (!isUrl1 && isUrl2) {
            const temp = f1;
            f1 = f2;
            f2 = temp;
          }
        }
      
        const payload: any = {
          section: selectedContentSection,
          type: isList ? 'list' : 'single',
          field1: f1,
          field2: f2,
          field3: f3,
          field4: f4,
          field5: f5,
          judul: isSosmed ? 'Media Sosial Resmi' : (isKontak ? f1 : isProfil ? (f3 || 'Profil Hizbul Wathan') : f2),
          title: isSosmed ? 'Media Sosial Resmi' : (isKontak ? f1 : isProfil ? (f3 || 'Profil Hizbul Wathan') : f2)
        };

        if (isPl) {
          payload.audioUrl = f1;
          payload.audiourl = f1;
          payload.pencipta = f3 || 'Muhammad Dzikron';
          payload.creator = f3 || 'Muhammad Dzikron';
          payload.field3 = f3 || 'Muhammad Dzikron';
          payload.vokalis = f4 || 'HW Jateng';
          payload.vocalist = f4 || 'HW Jateng';
          payload.field4 = f4 || 'HW Jateng';
          payload.lirik = f5;
          payload.lyrics = f5;
          payload.field5 = f5;
        }

        if (isGal) {
          payload.videoUrl = f1;
          payload.url = f1;
          payload.category = f3 || 'Galeri HW';
          payload.kategori = f3 || 'Galeri HW';
          payload.description = f5;
          payload.deskripsi = f5;
          const vId = extractYoutubeId(f1) || extractYoutubeId(f2);
          if (vId) payload.videoId = vId;
        }

        if (editingContent) {
          payload.id = editingContent.id;
          payload.previousTitle = String(editingContent.field2 ?? (editingContent as any).judul ?? (editingContent as any).title ?? '').trim();
          payload.previousUrl = String(editingContent.field1 ?? (editingContent as any).url ?? (editingContent as any).videoUrl ?? (editingContent as any).audioUrl ?? '').trim();
        } else {
          // For single types, check if we already have one
          if (!isList && contentList.length > 0) {
            payload.id = contentList[0].id;
          } else {
            payload.id = isPl
              ? `playlist-${Date.now()}`
              : isGal
              ? `galeri-${Date.now()}`
              : isSosmed
              ? 'sosmed-1'
              : isKontak
              ? 'kontak-1'
              : isProfil
              ? 'profil-1'
              : selectedContentSection === 'running-text'
              ? 'running-text-1'
              : Date.now().toString();
          }
        }
        payload.updatedAt = new Date().toISOString();

        const editTargetId = editingContent ? String(editingContent.id) : null;
        const editTargetTitle = editingContent ? String(editingContent.field2 ?? (editingContent as any).judul ?? (editingContent as any).title ?? '').trim().toLowerCase() : null;
        const isSingleton = isSingletonContentSection(selectedContentSection);

        const isMatchTarget = (c: any) => {
          if (!c) return false;
          if (isSingleton && isContentSectionMatch(c.section, selectedContentSection)) return true;
          const cId = String(c.id || '');
          if (payload.id && cId === String(payload.id)) return true;
          if (editTargetId && cId === editTargetId) return true;
          const cTitle = String(c.field2 ?? c.judul ?? c.title ?? '').trim().toLowerCase();
          if (editTargetTitle && cTitle === editTargetTitle) return true;
          if (!editingContent && isPl && cTitle === String(payload.field2 ?? '').trim().toLowerCase()) return true;
          return false;
        };

        // Optimistic update in state
        setContents(prev => {
          if (isSingleton) {
            return [payload, ...prev.filter(c => !isContentSectionMatch(c?.section, selectedContentSection))];
          }
          const idx = prev.findIndex(isMatchTarget);
          if (idx >= 0) {
            const next = [...prev];
            next[idx] = payload;
            return next;
          }
          return [payload, ...prev];
        });
        setContentList(prev => {
          if (isSingleton) {
            return [payload];
          }
          const idx = prev.findIndex(isMatchTarget);
          if (idx >= 0) {
            const next = [...prev];
            next[idx] = payload;
            return next;
          }
          return [payload, ...prev];
        });

        // Store immediately to localStorage for playlist resilience
        if (isPl) {
          try {
            const plStored = localStorage.getItem('hw_playlist') || '[]';
            const parsedPl = JSON.parse(plStored);
            if (Array.isArray(parsedPl)) {
              const pIdx = parsedPl.findIndex(isMatchTarget);
              if (pIdx >= 0) parsedPl[pIdx] = payload;
              else parsedPl.unshift(payload);
              localStorage.setItem('hw_playlist', JSON.stringify(parsedPl));
            }
          } catch (e) {}
          try {
            const plStored2 = localStorage.getItem('playlist') || '[]';
            const parsedPl2 = JSON.parse(plStored2);
            if (Array.isArray(parsedPl2)) {
              const pIdx2 = parsedPl2.findIndex(isMatchTarget);
              if (pIdx2 >= 0) parsedPl2[pIdx2] = payload;
              else parsedPl2.unshift(payload);
              localStorage.setItem('playlist', JSON.stringify(parsedPl2));
            }
          } catch (e) {}
        }

        // Store immediately to localStorage for gallery resilience
        if (isGal) {
          try {
            const galStored = localStorage.getItem('hw_galeri') || '[]';
            const parsedGal = JSON.parse(galStored);
            if (Array.isArray(parsedGal)) {
              const gIdx = parsedGal.findIndex(isMatchTarget);
              if (gIdx >= 0) parsedGal[gIdx] = payload;
              else parsedGal.unshift(payload);
              localStorage.setItem('hw_galeri', JSON.stringify(parsedGal));
            }
          } catch (e) {}
          try {
            const galStored2 = localStorage.getItem('galeri') || '[]';
            const parsedGal2 = JSON.parse(galStored2);
            if (Array.isArray(parsedGal2)) {
              const gIdx2 = parsedGal2.findIndex(isMatchTarget);
              if (gIdx2 >= 0) parsedGal2[gIdx2] = payload;
              else parsedGal2.unshift(payload);
              localStorage.setItem('galeri', JSON.stringify(parsedGal2));
            }
          } catch (e) {}
        }

        // Store to contents in localStorage
        try {
          const cStored = localStorage.getItem('contents') || '[]';
          const parsedC = JSON.parse(cStored);
          if (Array.isArray(parsedC)) {
            if (isSingleton) {
              const filteredC = parsedC.filter((c: any) => !isContentSectionMatch(c?.section, selectedContentSection));
              filteredC.unshift(payload);
              localStorage.setItem('contents', JSON.stringify(filteredC));
            } else {
              const cIdx = parsedC.findIndex(isMatchTarget);
              if (cIdx >= 0) parsedC[cIdx] = payload;
              else parsedC.unshift(payload);
              localStorage.setItem('contents', JSON.stringify(parsedC));
            }
          }
        } catch (e) {}

        // Remove from deletedContentIds if previously marked deleted
        try {
          const s = localStorage.getItem('hw_settings');
          if (s) {
            const parsedS = JSON.parse(s);
            if (Array.isArray(parsedS.deletedContentIds)) {
              parsedS.deletedContentIds = parsedS.deletedContentIds.filter((x: any) => String(x) !== String(payload.id));
              localStorage.setItem('hw_settings', JSON.stringify(parsedS));
            }
          }
        } catch (e) {}

        setIsContentModalOpen(false);
        setEditingContent(null);

        // Reset form
        setContentFormData({
          field1: '',
          field2: '',
          field3: '',
          field4: '',
          field5: ''
        });

        // Await realtime sync to Google Spreadsheet before refreshing list
        setBackgroundProcessingText('Menyinkronkan ke Google Spreadsheet...');
        try {
          const saveRes = await sheetsService.saveContent(payload);
          const confirmedItem = saveRes?.content || payload;

          // Update React state with canonical ID / updatedAt returned from Spreadsheet
          setContents(prev => {
            if (isSingleton) {
              return [confirmedItem, ...prev.filter(c => !isContentSectionMatch(c?.section, selectedContentSection))];
            }
            const idx = prev.findIndex(c => String(c.id) === String(payload.id) || String(c.id) === String(confirmedItem.id));
            if (idx >= 0) {
              const next = [...prev];
              next[idx] = confirmedItem;
              return next;
            }
            return [confirmedItem, ...prev];
          });
          setContentList(prev => {
            if (isSingleton) return [confirmedItem];
            const idx = prev.findIndex(c => String(c.id) === String(payload.id) || String(c.id) === String(confirmedItem.id));
            if (idx >= 0) {
              const next = [...prev];
              next[idx] = confirmedItem;
              return next;
            }
            return [confirmedItem, ...prev];
          });

          window.dispatchEvent(new CustomEvent('hw_contents_updated'));

          const itemLabel = isPl ? 'Lagu' : (isGal ? 'Video galeri' : (isProfil ? 'Konten profil' : 'Konten'));
          if (saveRes?.spreadsheetSynced) {
            // Re-sync live Spreadsheet state cleanly in the background
            sheetsService.getContents(selectedContentSection, true).then(fresh => {
              if (!Array.isArray(fresh) || fresh.length === 0) return;
              if (isSingleton) {
                const latest = pickLatestSingletonContent(fresh, selectedContentSection) || fresh[0];
                if (latest) {
                  setContentList([latest]);
                  setContents(prev => [latest, ...prev.filter(c => !isContentSectionMatch(c?.section, selectedContentSection))]);
                }
              } else if (isPl) {
                setContentList(getAllPlaylistTracks(fresh));
              } else {
                setContentList(fresh);
              }
            }).catch(() => {});

            showToast('success', `${itemLabel} berhasil disimpan & tersinkron realtime ke Spreadsheet!`);
          } else if (sheetsService.isMockEnabled()) {
            showToast('info', `${itemLabel} tersimpan di cache lokal. Atur URL Google Spreadsheet di tab Pengaturan agar tersimpan ke Spreadsheet.`);
          } else {
            showToast('error', `${itemLabel} tersimpan lokal, tetapi gagal sinkron ke Spreadsheet: ${saveRes?.syncError || 'Periksa koneksi atau deploy ulang Apps Script.'}`);
          }
        } finally {
          setBackgroundProcessingText(null);
        }

      } catch (error: any) {
        showToast('error', 'Gagal menyimpan konten: ' + (error.message || 'Error tidak diketahui'));
      }
    };

  const handleDeleteContent = async (id: string) => {
    const isPl = selectedContentSection === 'playlist';
    const isGal = selectedContentSection === 'galeri';
    const itemName = isPl ? 'lagu' : (isGal ? 'video' : 'konten');
    
    let confirmed = true;
    try {
      confirmed = window.confirm(`Apakah Anda yakin ingin menghapus ${itemName} ini?`);
    } catch {
      confirmed = true;
    }
    if (!confirmed) return;

    try {
      const cleanId = String(id || '');
      if (!cleanId) return;

      const targetItem = contentList.find(c => String(c.id) === cleanId) || contents.find(c => String(c.id) === cleanId);
      const targetTitle = String(targetItem?.field2 || (targetItem as any)?.judul || (targetItem as any)?.title || '').trim();
      const targetUrl = String(targetItem?.field1 || (targetItem as any)?.url || (targetItem as any)?.videoUrl || (targetItem as any)?.audioUrl || '').trim();

      // Optimistic update in UI
      setContents(prev => prev.filter(c => String(c.id) !== cleanId));
      setContentList(prev => prev.filter(c => String(c.id) !== cleanId));

      setBackgroundProcessingText(`Menghapus ${itemName} dari Spreadsheet...`);
      try {
        await sheetsService.deleteContent(cleanId, {
          title: targetTitle,
          url: targetUrl,
          section: isPl ? 'playlist' : isGal ? 'galeri' : selectedContentSection
        });
        window.dispatchEvent(new CustomEvent('hw_contents_updated'));
        showToast('success', `${isPl ? 'Lagu' : (isGal ? 'Video' : 'Konten')} berhasil dihapus & disinkronkan!`);
      } finally {
        setBackgroundProcessingText(null);
      }

    } catch (error: any) {
      showToast('error', 'Gagal menghapus konten: ' + (error?.message || 'Error'));
    }
  };

  const handleRestoreDefaultMateri = async () => {
    if (!window.confirm('Apakah Anda yakin ingin memulihkan seluruh modul materi kurikulum HW standar (Jati 1, Jati 2, Jari 1, Sugli, Kwarda, Umum)?\n\nMateri yang terhapus atau kosong akan dipulihkan secara otomatis.')) {
      return;
    }
    setIsRestoringMateri(true);
    setBackgroundProcessingText('Memulihkan seluruh materi standar HW...');
    try {
      const restored = await sheetsService.restoreDefaultMateri();
      setMateriList(restored || []);
      showToast('success', `Berhasil memulihkan ${restored?.length || 0} modul materi kurikulum HW!`);
    } catch (err: any) {
      console.error('Restore materi error:', err);
      showToast('error', `Gagal memulihkan materi: ${err.message || 'Error'}`);
    } finally {
      setIsRestoringMateri(false);
      setBackgroundProcessingText(null);
    }
  };

  const handleRefreshKwardaMateriBank = async (forceRefresh = true) => {
    setLoadingKwardaMateriBank(true);
    try {
      const [kMateri, allMateri] = await Promise.all([
        kwardaPtmaService.getAllMateri(forceRefresh),
        sheetsService.getMateri('admin')
      ]);
      if (Array.isArray(kMateri)) setKwardaMateriBank(kMateri);
      if (Array.isArray(allMateri)) setMateriList(allMateri);
    } catch (err) {
      console.warn('Refresh kwarda materi bank warning:', err);
    } finally {
      setLoadingKwardaMateriBank(false);
    }
  };

  const handleDeepScanMateri = async () => {
    setIsScanningMateri(true);
    setBackgroundProcessingText('Super Admin: Mendeteksi seluruh materi yang tersimpan...');
    try {
      const [scanRes, kMateri] = await Promise.all([
        sheetsService.detectAllStoredMateri(),
        kwardaPtmaService.getAllMateri(true).catch(() => null)
      ]);
      if (Array.isArray(kMateri)) {
        setKwardaMateriBank(kMateri);
      }
      if (scanRes && Array.isArray(scanRes.allMateri)) {
        setMateriList(scanRes.allMateri);
        showToast('success', `Super Admin: Terdeteksi ${scanRes.total} materi dari semua sumber (Spreadsheet, Kwarda, PTMA, dan Kurikulum)!`);
      }
    } catch (err: any) {
      console.error('Deep scan error:', err);
      showToast('error', `Gagal mendeteksi materi: ${err.message || 'Error'}`);
    } finally {
      setIsScanningMateri(false);
      setBackgroundProcessingText(null);
    }
  };

  const handleOpenMateriModal = (materi?: Materi) => {
    if (materi) {
      setEditingMateri(materi);
      setMateriFormData({
        judul: materi.judul || '',
        konten: materi.konten || '',
        kategori: materi.kategori || 'umum',
        coverImage: materi.coverImage || 'https://upload.wikimedia.org/wikipedia/id/b/ba/Logo_Hizbul_Wathan.png',
        driveUrl: materi.driveUrl || '',
        linkExternal: (materi as any).linkExternal || ''
      });
    } else {
      setEditingMateri(null);
      setMateriFormData({
        judul: '',
        konten: '',
        kategori: 'umum',
        coverImage: 'https://upload.wikimedia.org/wikipedia/id/b/ba/Logo_Hizbul_Wathan.png',
        driveUrl: '',
        linkExternal: ''
      });
    }
    setIsMateriModalOpen(true);
  };

  const handleSaveMateri = async () => {
    try {
      const materiPayload = editingMateri 
        ? { ...editingMateri, ...materiFormData }
        : {
            ...materiFormData,
            id: Date.now().toString(),
            tanggal: new Date().toISOString()
          };

      // Optimistic update
      setMateriList(prev => {
        const idx = prev.findIndex(m => m.id === materiPayload.id);
        if (idx >= 0) {
          const next = [...prev];
          next[idx] = materiPayload;
          return next;
        }
        return [materiPayload, ...prev];
      });
      setIsMateriModalOpen(false);
      showToast('success', editingMateri ? 'Materi berhasil diperbarui!' : 'Materi baru berhasil ditambahkan!');

      // Background save
      (async () => {
        setBackgroundProcessingText('Menyimpan materi...');
        try {
          await sheetsService.saveMateri(materiPayload);
          const data = await sheetsService.getMateri('admin');
          if (data) setMateriList(data);
          GPTKnowledgeService.syncKnowledgeIndex(user, useAuthStore.getState().token).catch(() => {});
        } finally {
          setBackgroundProcessingText(null);
        }
      })().catch(err => console.warn('Background save materi warning:', err));

    } catch (error: any) {
      showToast('error', 'Gagal menyimpan materi: ' + (error?.message || 'Error'));
    }
  };

  const handleDeleteMateri = async (id: string) => {
    if (confirm('Yakin ingin menghapus materi ini?')) {
      try {
        const targetMateri = materiList.find(m => m.id === id);
        // Optimistic update
        setMateriList(prev => prev.filter(m => m.id !== id));
        if (targetMateri && (targetMateri.source === 'kwarda_ptma' || targetMateri.orgCode)) {
          setKwardaMateriBank(prev => prev.filter(item => item.id !== id));
        }
        showToast('success', 'Materi berhasil dihapus!');

        // Background delete
        (async () => {
          setBackgroundProcessingText('Menghapus materi...');
          try {
            if (targetMateri && (targetMateri.source === 'kwarda_ptma' || targetMateri.orgCode)) {
              await kwardaPtmaService.deleteMateri(id, targetMateri.orgCode || '');
              const freshBank = await kwardaPtmaService.getAllMateri(false);
              if (Array.isArray(freshBank)) setKwardaMateriBank(freshBank);
            } else {
              await sheetsService.deleteMateri(id);
            }
            const data = await sheetsService.getMateri('admin');
            if (data) setMateriList(data);
            GPTKnowledgeService.syncKnowledgeIndex(user, useAuthStore.getState().token).catch(() => {});
          } finally {
            setBackgroundProcessingText(null);
          }
        })().catch(err => console.warn('Background delete materi warning:', err));

      } catch (error: any) {
        showToast('error', 'Gagal menghapus materi: ' + (error?.message || 'Error'));
      }
    }
  };

  const handleOpenMemberDashboard = (member: any) => {
    if (!member || !member.id) return;
    if (!isAdminPortalUser(user)) {
      showToast('error', 'Hanya Admin yang dapat membuka mode tampilan dasbor anggota.');
      return;
    }

    const parsedRoles = parseRolesField(member.roles, member.role);
    const isAct = Boolean(member.isVerified || member.statusAktivasi === 'Aktif' || member.status === 'approved');
    const cleanMember: any = { ...member };
    delete cleanMember.password;

    const normalizedUser: User = {
      ...cleanMember,
      id: String(member.id),
      namaLengkap: member.namaLengkap || member.nama || 'Anggota HW',
      email: member.email || '',
      role: (parsedRoles[0] || member.role || 'umum') as any,
      roles: parsedRoles as any,
      isVerified: isAct,
      statusAktivasi: member.statusAktivasi || (isAct ? 'Aktif' : 'Belum Aktif'),
      status: member.status || (isAct ? 'approved' : 'pending'),
    };

    const entered = useAuthStore.getState().enterMemberPreview(normalizedUser, '/admin?tab=anggota');
    if (!entered) {
      showToast('error', 'Gagal membuka mode tampilan dasbor anggota.');
      return;
    }
    navigate('/profile');
  };

  const handleOpenModal = (member?: any, defaultRole: string = 'umum') => {
    if (member) {
      setEditingMember(member);

      const rawRoles = parseRolesField(member.roles, member.role);
      const pelatihanArr = Array.isArray(member.pelatihan) ? member.pelatihan : (typeof member.pelatihan === 'string' ? member.pelatihan.split(',').map((s: string) => s.trim()).filter(Boolean) : []);
      const synced = syncRolesAndPelatihan(rawRoles, pelatihanArr, member.role, true);

      const rawTanggal = member.tanggalLahir || (member as any)?.tanggallahir || '';
      const normTanggal = normalizeDateForInput(rawTanggal);
      const resolvedNoKta = (member.noKta || (member as any)?.nomorKta || member.nbm || (member as any)?.noNbm || '').trim();
      const resolvedNbm = resolvedNoKta;

      setFormData({
        email: member.email || '',
        namaLengkap: member.namaLengkap || member.nama || '',
        role: member.role || synced.primaryRole,
        roles: synced.roles,
        jenisKelamin: member.jenisKelamin || 'L',
        golongan: member.golongan === 'Pelatih' ? 'Dewasa' : (member.golongan || 'Penghela'),
        golonganPelatih: (member as any)?.golonganPelatih || (['Athfal', 'Pengenal', 'Penghela', 'Penuntun'].includes(member?.golongan || '') ? member.golongan : 'Penghela'),
        pelatihan: synced.pelatihan,
        pendidikan: member.pendidikan || 'SMA/SMK/MA',
        asalKwarda: member.asalKwarda || '',
        qabilah: member.qabilah || '',
        alamat: member.alamat || '',
        noHp: member.noHp || '',
        sosmed: member.sosmed || '',
        password: '', // Always empty when opening for security, only update if typed
        isVerified: member.isVerified !== undefined ? member.isVerified : true,
        upgradeRequests: Array.isArray(member.upgradeRequests) ? member.upgradeRequests : [],
        photo: member.photo || member.foto || '',
        tempatLahir: member.tempatLahir || (member as any)?.tempatlahir || '',
        tanggalLahir: normTanggal,
        nbm: resolvedNbm,
        noKta: resolvedNoKta
      });
    } else {
      const syncedNew = syncRolesAndPelatihan([defaultRole], []);
      setEditingMember(null);
      setFormData({
        email: '',
        namaLengkap: '',
        role: syncedNew.primaryRole,
        roles: syncedNew.roles,
        jenisKelamin: 'L',
        golongan: 'Penghela',
        golonganPelatih: 'Penghela',
        pelatihan: syncedNew.pelatihan,
        pendidikan: 'SMA/SMK/MA',
        asalKwarda: '',
        qabilah: '',
        alamat: '',
        noHp: '',
        sosmed: '',
        password: '',
        isVerified: true,
        upgradeRequests: [],
        photo: '',
        tempatLahir: '',
        tanggalLahir: '',
        nbm: '',
        noKta: ''
      });
    }
    setIsModalOpen(true);
  };

  const handleSaveMember = async () => {
    try {
      const synced = syncRolesAndPelatihan(formData.roles, formData.pelatihan, formData.role, true);
      const isJM = synced.roles.includes('jari1') || synced.roles.includes('jari2') || synced.roles.includes('jaya_matahari_1') || synced.roles.includes('jaya_matahari_2') || synced.primaryRole === 'jari1' || synced.primaryRole === 'jari2';
      const memberId = editingMember?.id || Date.now().toString();
      const primaryRole = formData.role || synced.primaryRole;
      const cleanTanggalLahir = normalizeDateForInput(formData.tanggalLahir || '');
      const cleanNoKta = (formData.noKta ?? '').trim();
      const resolvedOrgCode =
        resolveSingleCode(formData.asalKwarda || '') ||
        resolveSingleCode(formData.qabilah || '') ||
        '';

      const payload = editingMember 
        ? { 
            ...editingMember, 
            ...formData,
            id: memberId,
            previousEmail: editingMember?.email || '',
            previousName: editingMember?.namaLengkap || '',
            nbm: cleanNoKta,
            noKta: cleanNoKta,
            nomorKta: cleanNoKta,
            role: primaryRole,
            roles: synced.roles && synced.roles.length > 0 ? synced.roles : [primaryRole],
            pelatihan: synced.pelatihan,
            photo: formData.photo ?? editingMember?.photo ?? (editingMember as any)?.foto ?? '',
            foto: formData.photo ?? (editingMember as any)?.foto ?? editingMember?.photo ?? '',
            noHp: (formData.noHp ?? '').trim(),
            noWa: (formData.noHp ?? '').trim(),
            asalKwarda: formData.asalKwarda ?? '',
            asalDaerah: formData.asalKwarda ?? '',
            kodeKwarda: resolvedOrgCode,
            kwardaCode: resolvedOrgCode,
            qabilah: formData.qabilah ?? '',
            asalQabilah: formData.qabilah ?? '',
            alamat: formData.alamat ?? '',
            tempatLahir: formData.tempatLahir ?? '',
            tanggalLahir: cleanTanggalLahir,
            jenisKelamin: formData.jenisKelamin || editingMember?.jenisKelamin || 'L',
            golongan: formData.golongan || editingMember?.golongan || 'Penghela',
            tingkatan: formData.golongan || editingMember?.golongan || 'Penghela',
            pendidikan: formData.pendidikan || editingMember?.pendidikan || 'SMA/SMK/MA',
            sosmed: formData.sosmed ?? '',
            isVerified: formData.isVerified !== undefined ? formData.isVerified : (editingMember?.isVerified ?? true),
            statusAktivasi: formData.isVerified ? 'Aktif' : 'Belum Aktif',
            statusPembayaran: formData.isVerified ? 'Lunas' : 'Belum Bayar',
            status: formData.isVerified ? 'approved' : 'pending',
            ...(isJM ? {
              golongan: formData.golonganPelatih || formData.golongan,
              golonganPelatih: formData.golonganPelatih || formData.golongan
            } : {})
          }
        : { 
            ...formData, 
            id: memberId,
            nbm: cleanNoKta,
            noKta: cleanNoKta,
            nomorKta: cleanNoKta,
            role: primaryRole,
            roles: synced.roles && synced.roles.length > 0 ? synced.roles : [primaryRole],
            pelatihan: synced.pelatihan,
            photo: formData.photo || '',
            foto: formData.photo || '',
            noHp: (formData.noHp || '').trim(),
            noWa: (formData.noHp || '').trim(),
            asalKwarda: formData.asalKwarda || '',
            asalDaerah: formData.asalKwarda || '',
            kodeKwarda: resolvedOrgCode,
            kwardaCode: resolvedOrgCode,
            qabilah: formData.qabilah || '',
            asalQabilah: formData.qabilah || '',
            alamat: formData.alamat || '',
            tempatLahir: formData.tempatLahir || '',
            tanggalLahir: cleanTanggalLahir,
            jenisKelamin: formData.jenisKelamin || 'L',
            golongan: formData.golongan || 'Penghela',
            tingkatan: formData.golongan || 'Penghela',
            pendidikan: formData.pendidikan || 'SMA/SMK/MA',
            sosmed: formData.sosmed || '',
            isVerified: formData.isVerified !== undefined ? formData.isVerified : true,
            statusAktivasi: formData.isVerified ? 'Aktif' : 'Belum Aktif',
            statusPembayaran: formData.isVerified ? 'Lunas' : 'Belum Bayar',
            status: formData.isVerified ? 'approved' : 'pending',
            ...(isJM ? {
              golongan: formData.golonganPelatih || formData.golongan,
              golonganPelatih: formData.golonganPelatih || formData.golongan
            } : {})
          };
      
      // If editing and password is empty, don't update it
      if (editingMember && !formData.password) {
        delete (payload as any).password;
      }
      
      if (!canManageRoles) {
        showToast('error', 'Hanya Admin atau Super Admin yang berwenang mengubah role dan aktivasi anggota.');
        return;
      }

      // Prevent non-superadmin (Admin Petugas) from granting superadmin, admin, or admin_pandu staff roles
      const isSuperAdmin = isSuperAdminAccount;
      const existingMemberRoles = editingMember ? parseRolesField(editingMember.roles, editingMember.role) : [];
      const hadSuperAdmin = existingMemberRoles.includes('superadmin');
      const hadAdmin = existingMemberRoles.includes('admin');
      const hadAdminPandu = existingMemberRoles.includes('admin_pandu');
      const nextHasSuperAdmin = payload.role === 'superadmin' || (Array.isArray(payload.roles) && payload.roles.includes('superadmin'));
      const nextHasAdmin = payload.role === 'admin' || (Array.isArray(payload.roles) && payload.roles.includes('admin'));
      const nextHasAdminPandu = payload.role === 'admin_pandu' || (Array.isArray(payload.roles) && payload.roles.includes('admin_pandu'));

      if (!isSuperAdmin && ((nextHasSuperAdmin && !hadSuperAdmin) || (nextHasAdmin && !hadAdmin) || (nextHasAdminPandu && !hadAdminPandu))) {
        showToast('error', 'Hanya Super Admin yang memiliki izin untuk menambahkan atau mengangkat Staff Admin.');
        return;
      }

      const isStaffModal = activeTab === 'admin';
      setBackgroundProcessingText(isStaffModal ? 'Menyimpan data staff admin ke Google Spreadsheet...' : 'Menyimpan data anggota ke Google Spreadsheet...');

      // Optimistically update local members state immediately
      setMembers(prev => {
        const idx = prev.findIndex(m => m.id === payload.id || (m.email && payload.email && m.email.toLowerCase().trim() === payload.email.toLowerCase().trim()));
        if (idx >= 0) {
          const next = [...prev];
          next[idx] = { ...next[idx], ...payload };
          return next;
        }
        return [payload, ...prev];
      });

      // If current logged-in user is being updated, sync authStore
      if (user && (user.id === payload.id || (user.email && payload.email && user.email.toLowerCase() === payload.email.toLowerCase()))) {
        useAuthStore.getState().updateUser(payload as Partial<User>);
      }

      setIsModalOpen(false);

      // Realtime save & force-refresh directly from Google Spreadsheet
      const saveRes = await sheetsService.saveMember(payload, { allowRoleAndActivationChange: true });
      if (saveRes && saveRes.error) {
        throw new Error(saveRes.error);
      }
      if (saveRes?.member?.photo && saveRes.member.photo !== payload.photo) {
        setMembers(prev =>
          prev.map(m =>
            m.id === payload.id || (m.email && payload.email && m.email.toLowerCase().trim() === payload.email.toLowerCase().trim())
              ? { ...m, photo: saveRes.member.photo }
              : m
          )
        );
      }
      try {
        const freshMembers = await sheetsService.getMembers(true);
        if (Array.isArray(freshMembers)) setMembers(freshMembers);
      } catch {}

      showToast(
        saveRes && (saveRes.synced === false || saveRes.driveWarning) ? 'info' : 'success',
        saveRes && saveRes.driveWarning
          ? saveRes.message
          : saveRes && saveRes.synced === false
          ? 'Data tersimpan di cache lokal, sinkronisasi Google Spreadsheet tertunda.'
          : editingMember
          ? (isStaffModal ? 'Data staff admin berhasil diperbarui & tersinkron real-time ke Spreadsheet!' : 'Role & data anggota berhasil diperbarui secara real-time ke Spreadsheet!')
          : (isStaffModal ? 'Staff admin baru berhasil ditambahkan & tersinkron ke Spreadsheet!' : 'Anggota baru berhasil ditambahkan & tersinkron real-time ke Spreadsheet!')
      );
    } catch (error: any) {
      console.error('Save member error:', error);
      showToast('error', 'Gagal menyimpan data: ' + (error.message || 'Error tidak diketahui'));
    } finally {
      setBackgroundProcessingText(null);
    }
  };

  const handleDeleteMember = async (id: string) => {
    const label = activeTab === 'admin' ? 'staff admin' : 'anggota';
    if (!confirm(`Yakin ingin menghapus data ${label} ini?`)) return;
    setBackgroundProcessingText(`Menghapus ${label} dari Google Spreadsheet...`);
    try {
      setMembers(prev => prev.filter(m => m.id !== id));
      await sheetsService.deleteMember(id);
      try {
        const data = await sheetsService.getMembers(true);
        if (Array.isArray(data)) setMembers(data);
      } catch {}
      showToast('success', `Data ${label} berhasil dihapus & tersinkron ke Spreadsheet!`);
    } catch (error: any) {
      showToast('error', `Gagal menghapus ${label}: ` + (error?.message || 'Error'));
    } finally {
      setBackgroundProcessingText(null);
    }
  };

  // === BULK ACTIONS: DATA ANGGOTA ===
  const handleBulkUpdateMembersStatus = async (activate: boolean) => {
    if (!canManageRoles) {
      showToast('error', 'Hanya Admin atau Super Admin yang berwenang mengaktifkan/menonaktifkan anggota.');
      return;
    }
    const selectedSet = new Set(selectedMemberIds);
    const targets = members.filter(m => selectedSet.has(String(m.id)));
    if (targets.length === 0 || bulkMemberBusy) return;
    setBulkMemberBusy(true);
    setBackgroundProcessingText(`${activate ? 'Mengaktifkan' : 'Menonaktifkan'} ${targets.length} anggota...`);
    try {
      const updatesMap = new Map<string, any>();
      targets.forEach(m => {
        updatesMap.set(String(m.id), {
          ...m,
          previousEmail: m.email || '',
          previousName: m.namaLengkap || m.nama || '',
          isVerified: activate,
          status: activate ? 'approved' : 'pending',
          statusAktivasi: activate ? 'Aktif' : 'Belum Aktif',
          updatedAt: new Date().toISOString()
        });
      });
      setMembers(prev => prev.map(m => updatesMap.get(String(m.id)) || m));
      for (const updated of updatesMap.values()) {
        await sheetsService.saveMember(updated, { allowRoleAndActivationChange: true });
      }
      invalidateMasterMembersCache();
      try {
        const fresh = await sheetsService.getMembers(true);
        if (Array.isArray(fresh)) setMembers(fresh);
      } catch {}
      setSelectedMemberIds([]);
      showToast('success', `${targets.length} anggota berhasil ${activate ? 'diaktifkan' : 'diubah menjadi Menunggu Verifikasi'} & tersinkron real-time!`);
    } catch (err: any) {
      showToast('error', 'Sebagian perubahan gagal disinkronkan: ' + (err?.message || 'Cek koneksi'));
    } finally {
      setBulkMemberBusy(false);
      setBackgroundProcessingText(null);
    }
  };

  const handleBulkMoveMembersGolongan = async () => {
    if (!bulkMemberGolongan) return;
    if (!canManageRoles) {
      showToast('error', 'Hanya Admin atau Super Admin yang berwenang mengubah data anggota.');
      return;
    }
    const selectedSet = new Set(selectedMemberIds);
    const targets = members.filter(m => selectedSet.has(String(m.id)));
    if (targets.length === 0 || bulkMemberBusy) return;
    setBulkMemberBusy(true);
    setBackgroundProcessingText(`Memindahkan ${targets.length} anggota ke golongan ${bulkMemberGolongan}...`);
    try {
      const updatesMap = new Map<string, any>();
      targets.forEach(m => {
        updatesMap.set(String(m.id), {
          ...m,
          previousEmail: m.email || '',
          previousName: m.namaLengkap || m.nama || '',
          golongan: bulkMemberGolongan,
          updatedAt: new Date().toISOString()
        });
      });
      setMembers(prev => prev.map(m => updatesMap.get(String(m.id)) || m));
      for (const updated of updatesMap.values()) {
        await sheetsService.saveMember(updated, { allowRoleAndActivationChange: false });
      }
      invalidateMasterMembersCache();
      try {
        const fresh = await sheetsService.getMembers(true);
        if (Array.isArray(fresh)) setMembers(fresh);
      } catch {}
      setSelectedMemberIds([]);
      setBulkMemberGolongan('');
      showToast('success', `${targets.length} anggota berhasil dipindahkan ke golongan ${bulkMemberGolongan}!`);
    } catch (err: any) {
      showToast('error', 'Gagal memindahkan golongan anggota: ' + (err?.message || 'Cek koneksi'));
    } finally {
      setBulkMemberBusy(false);
      setBackgroundProcessingText(null);
    }
  };

  const handleBulkAddMembersRole = async () => {
    if (!bulkMemberRole) return;
    if (!canManageRoles) {
      showToast('error', 'Hanya Admin atau Super Admin yang berwenang mengubah role anggota.');
      return;
    }
    if (!isSuperAdminAccount && (bulkMemberRole === 'admin' || bulkMemberRole === 'admin_pandu' || bulkMemberRole === 'superadmin')) {
      showToast('error', 'Hanya Super Admin yang berwenang memberikan role Staff Admin atau Super Admin.');
      return;
    }
    const selectedSet = new Set(selectedMemberIds);
    const targets = members.filter(m => selectedSet.has(String(m.id)));
    if (targets.length === 0 || bulkMemberBusy) return;
    setBulkMemberBusy(true);
    setBackgroundProcessingText(`Menambahkan hak akses ${bulkMemberRole} ke ${targets.length} anggota...`);
    try {
      const updatesMap = new Map<string, any>();
      targets.forEach(m => {
        const curRoles = parseRolesField(m.roles, m.role);
        const curPel = Array.isArray(m.pelatihan)
          ? m.pelatihan
          : typeof m.pelatihan === 'string'
            ? m.pelatihan.split(',').map((s: string) => s.trim()).filter(Boolean)
            : [];
        const synced = syncRolesAndPelatihan(Array.from(new Set([...curRoles, bulkMemberRole])), curPel, m.role, true);
        updatesMap.set(String(m.id), {
          ...m,
          previousEmail: m.email || '',
          previousName: m.namaLengkap || m.nama || '',
          role: synced.primaryRole || m.role,
          roles: synced.roles,
          pelatihan: synced.pelatihan,
          updatedAt: new Date().toISOString()
        });
      });
      setMembers(prev => prev.map(m => updatesMap.get(String(m.id)) || m));
      for (const updated of updatesMap.values()) {
        await sheetsService.saveMember(updated, { allowRoleAndActivationChange: true });
      }
      invalidateMasterMembersCache();
      try {
        const fresh = await sheetsService.getMembers(true);
        if (Array.isArray(fresh)) setMembers(fresh);
      } catch {}
      setSelectedMemberIds([]);
      setBulkMemberRole('');
      showToast('success', `Hak akses berhasil ditambahkan ke ${targets.length} anggota & tersinkron real-time!`);
    } catch (err: any) {
      showToast('error', 'Gagal memperbarui hak akses anggota: ' + (err?.message || 'Cek koneksi'));
    } finally {
      setBulkMemberBusy(false);
      setBackgroundProcessingText(null);
    }
  };

  const handleBulkDeleteMembers = () => {
    const selectedSet = new Set(selectedMemberIds);
    const targets = members.filter(m => selectedSet.has(String(m.id)));
    if (targets.length === 0 || bulkMemberBusy) return;
    setBulkConfirmModal({
      title: `Hapus ${targets.length} Data Anggota?`,
      description: `Sebanyak ${targets.length} anggota yang dipilih akan dihapus secara permanen dari daftar anggota dan Google Spreadsheet.`,
      confirmLabel: `Ya, Hapus ${targets.length} Anggota`,
      onConfirm: async () => {
        setBulkMemberBusy(true);
        setBackgroundProcessingText(`Menghapus ${targets.length} anggota dari Spreadsheet...`);
        try {
          const deleteIds = new Set(targets.map(m => String(m.id)));
          setMembers(prev => prev.filter(m => !deleteIds.has(String(m.id))));
          for (const target of targets) {
            await sheetsService.deleteMember(String(target.id));
          }
          invalidateMasterMembersCache();
          try {
            const fresh = await sheetsService.getMembers(true);
            if (Array.isArray(fresh)) setMembers(fresh);
          } catch {}
          setSelectedMemberIds([]);
          showToast('success', `${targets.length} data anggota berhasil dihapus!`);
        } catch (err: any) {
          showToast('error', 'Gagal menghapus beberapa anggota: ' + (err?.message || 'Cek koneksi'));
        } finally {
          setBulkMemberBusy(false);
          setBackgroundProcessingText(null);
        }
      }
    });
  };

  const anggotaHwSyncTargets = useMemo(
    () => members.filter((m) => Boolean((m as any)?._rawWasAnggotaHw) && Boolean(m.email && m.email.includes('@'))),
    [members]
  );

  const handleSyncAnggotaHwNamesToSheet = async () => {
    if (syncingAnggotaHwNames || anggotaHwSyncTargets.length === 0) return;
    setSyncingAnggotaHwNames(true);
    setBackgroundProcessingText(`Menyimpan ${anggotaHwSyncTargets.length} nama pemilik akun ke Spreadsheet...`);
    try {
      const res = await sheetsService.fixAnggotaHwNames(anggotaHwSyncTargets);
      invalidateMasterMembersCache();
      try {
        const fresh = await sheetsService.getMembers(true);
        if (Array.isArray(fresh)) setMembers(fresh);
      } catch {
        setMembers((prev) =>
          prev.map((m: any) => {
            if (!m?._rawWasAnggotaHw) return m;
            const copy = { ...m };
            delete copy._rawWasAnggotaHw;
            return copy;
          })
        );
      }
      if (res.success) {
        showToast('success', res.message || `Berhasil memperbarui ${res.updatedCount} nama Anggota HW ke Spreadsheet.`);
      } else {
        showToast('error', res.message || 'Gagal menyinkronkan nama ke Spreadsheet.');
      }
    } catch (err: any) {
      showToast('error', 'Gagal menyimpan nama ke Spreadsheet: ' + (err?.message || 'Cek koneksi'));
    } finally {
      setSyncingAnggotaHwNames(false);
      setBackgroundProcessingText(null);
    }
  };

  // === DIRECT CHECK-IN (PRESENSI LANGSUNG TANPA SCAN) DARI PESERTA TERDAFTAR ===
  const refreshActivityAttendanceRows = React.useCallback(async (forceRefresh = false) => {
    try {
      const recap = await qrAttendanceService.getAdminAttendanceRecap('semua', forceRefresh);
      setActivityAttendanceRows(Array.isArray(recap?.rows) ? recap.rows : []);
    } catch {
      // ignore background recap load errors
    }
  }, []);

  useEffect(() => {
    if (activeTab === 'kegiatan') {
      void refreshActivityAttendanceRows(false);
    }
  }, [activeTab, activitySubTab, refreshActivityAttendanceRows]);

  useEffect(() => {
    const onAttUpdated = () => {
      if (activeTab === 'kegiatan') {
        void refreshActivityAttendanceRows(true);
      }
    };
    window.addEventListener('qr_attendance_updated', onAttUpdated);
    return () => window.removeEventListener('qr_attendance_updated', onAttUpdated);
  }, [activeTab, refreshActivityAttendanceRows]);

  const getParticipantAttendanceRow = React.useCallback((app: any): AttendanceRecapRow | undefined => {
    if (!app || activityAttendanceRows.length === 0) return undefined;
    const evId = String(app.activityId || app.eventId || '').trim();
    const regId = String(app.id || '').trim();
    const uId = String(app.userId || app.memberId || '').trim();
    const email = String(app.email || '').trim().toLowerCase();
    const normKta = (v: any) => {
      const clean = String(v || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
      return clean.length >= 4 ? clean : '';
    };
    const appKta = normKta(app.noKta || app.nomorKta || app.nbm);

    return activityAttendanceRows.find((r) => {
      if (evId && r.eventId && String(r.eventId).trim() !== evId) return false;
      if (regId && r.registrationId && String(r.registrationId).trim() === regId) return true;
      if (uId && r.memberId && String(r.memberId).trim() === uId) return true;
      if (email && r.memberEmail && r.memberEmail.trim().toLowerCase() === email) return true;
      if (appKta && normKta(r.ktaNumber) === appKta) return true;
      return false;
    });
  }, [activityAttendanceRows]);

  const resolveActivityForParticipant = React.useCallback((app: any) => {
    const actId = String(app?.activityId || app?.eventId || '').trim();
    return (
      activitiesList.find((a) => String(a.id) === actId) ||
      activitiesList.find(
        (a) =>
          app?.namaKegiatan &&
          String(a.namaKegiatan || '').trim().toLowerCase() === String(app.namaKegiatan).trim().toLowerCase()
      ) ||
      null
    );
  }, [activitiesList]);

  const handleDirectCheckInRegisteredParticipant = async (app: any) => {
    if (!app || directCheckInBusyId) return;
    const matchedAct = resolveActivityForParticipant(app);
    const eventId = String(app.activityId || app.eventId || matchedAct?.id || '').trim();
    if (!eventId) {
      showToast('error', 'Kegiatan tujuan peserta tidak ditemukan.');
      return;
    }
    const appIdStr = String(app.id || app.userId || '');
    setDirectCheckInBusyId(appIdStr);
    try {
      const res = await qrAttendanceService.directCheckInParticipant({
        eventId,
        event: matchedAct
          ? {
              id: matchedAct.id,
              namaKegiatan: matchedAct.namaKegiatan || matchedAct.title,
              tanggal: matchedAct.tanggal,
              lokasi: matchedAct.lokasi,
              status: matchedAct.status || 'Buka'
            }
          : {
              id: eventId,
              namaKegiatan: app.namaKegiatan || 'Kegiatan HW Jateng',
              status: 'Buka'
            },
        registrationId: app.id ? String(app.id) : undefined,
        ktaNumber: String(app.noKta || app.nomorKta || app.nbm || '').trim() || undefined,
        participant: app
      });

      if (res.ok) {
        showToast('success', res.message || `Presensi ${app.namaLengkap || 'peserta'} berhasil dicatat!`);
        await refreshActivityAttendanceRows(true);
      } else {
        showToast('error', res.message || 'Gagal mencatat presensi langsung.');
      }
    } catch (err: any) {
      showToast('error', err?.message || 'Gagal memproses presensi langsung.');
    } finally {
      setDirectCheckInBusyId(null);
    }
  };

  const handleBulkDirectCheckInParticipants = async () => {
    const selectedSet = new Set(selectedActivityParticipantIds);
    const targets = activityApplicationsList.filter((a) => selectedSet.has(String(a.id)));
    if (targets.length === 0 || bulkActivityBusy) return;
    setBulkActivityBusy(true);
    setBackgroundProcessingText(`Mencatat presensi langsung untuk ${targets.length} peserta...`);
    try {
      const items = targets
        .map((app) => {
          const matchedAct = resolveActivityForParticipant(app);
          const eventId = String(app.activityId || app.eventId || matchedAct?.id || '').trim();
          if (!eventId) return null;
          return {
            eventId,
            event: matchedAct
              ? {
                  id: matchedAct.id,
                  namaKegiatan: matchedAct.namaKegiatan || matchedAct.title,
                  tanggal: matchedAct.tanggal,
                  lokasi: matchedAct.lokasi,
                  status: matchedAct.status || 'Buka'
                }
              : { id: eventId, namaKegiatan: app.namaKegiatan || 'Kegiatan HW Jateng', status: 'Buka' },
            registrationId: app.id ? String(app.id) : undefined,
            ktaNumber: String(app.noKta || app.nomorKta || app.nbm || '').trim() || undefined,
            participant: app
          };
        })
        .filter((x): x is NonNullable<typeof x> => Boolean(x));

      if (items.length === 0) {
        showToast('error', 'Tidak ada peserta dengan kegiatan valid untuk dipresensi.');
        return;
      }

      const res = await qrAttendanceService.directCheckInBulk({ items });
      setSelectedActivityParticipantIds([]);
      await refreshActivityAttendanceRows(true);
      const parts: string[] = [];
      if (res.succeeded > 0) parts.push(`${res.succeeded} hadir tercatat`);
      if (res.matchedAccounts > 0) parts.push(`${res.matchedAccounts} otomatis terhubung ke Akun Anggota HW`);
      if (res.alreadyCheckedIn > 0) parts.push(`${res.alreadyCheckedIn} sudah hadir sebelumnya`);
      if (res.failed > 0) parts.push(`${res.failed} gagal`);
      showToast(res.succeeded > 0 || res.alreadyCheckedIn > 0 ? 'success' : 'error', `Presensi Langsung: ${parts.join(', ') || 'selesai'}.`);
    } catch (err: any) {
      showToast('error', err?.message || 'Gagal mencatat presensi massal.');
    } finally {
      setBulkActivityBusy(false);
      setBackgroundProcessingText(null);
    }
  };

  // === BULK ACTIONS: DATA PESERTA KEGIATAN ===
  const handleBulkUpdateActivityParticipantsStatus = async (nextStatus: 'approved' | 'pending') => {
    const selectedSet = new Set(selectedActivityParticipantIds);
    const targets = activityApplicationsList.filter(a => selectedSet.has(String(a.id)));
    if (targets.length === 0 || bulkActivityBusy) return;
    setBulkActivityBusy(true);
    setBackgroundProcessingText(`Memperbarui status ${targets.length} peserta kegiatan...`);
    try {
      const updatesMap = new Map<string, any>();
      targets.forEach(app => {
        updatesMap.set(String(app.id), {
          ...app,
          status: nextStatus,
          updatedAt: new Date().toISOString()
        });
      });
      setActivityApplicationsList(prev => prev.map(a => updatesMap.get(String(a.id)) || a));
      for (const updated of updatesMap.values()) {
        await sheetsService.registerActivity(updated);
      }
      setSelectedActivityParticipantIds([]);
      showToast('success', `Status ${targets.length} peserta kegiatan diubah menjadi ${nextStatus === 'approved' ? 'Disetujui (Aktif)' : 'Pending'}!`);
    } catch (err: any) {
      showToast('error', 'Gagal memperbarui status peserta kegiatan: ' + (err?.message || 'Cek koneksi'));
    } finally {
      setBulkActivityBusy(false);
      setBackgroundProcessingText(null);
    }
  };

  const handleBulkMoveActivityParticipants = async () => {
    if (!bulkTargetActivityId) return;
    const matchedAct = nonTrainingActivities.find((a: any) => String(a.id) === String(bulkTargetActivityId));
    if (!matchedAct) return;
    const selectedSet = new Set(selectedActivityParticipantIds);
    const targets = activityApplicationsList.filter(a => selectedSet.has(String(a.id)));
    if (targets.length === 0 || bulkActivityBusy) return;
    setBulkActivityBusy(true);
    setBackgroundProcessingText(`Memindahkan ${targets.length} peserta ke ${matchedAct.namaKegiatan}...`);
    try {
      const updatesMap = new Map<string, any>();
      targets.forEach(app => {
        updatesMap.set(String(app.id), {
          ...app,
          activityId: matchedAct.id,
          namaKegiatan: matchedAct.namaKegiatan || matchedAct.title || app.namaKegiatan,
          updatedAt: new Date().toISOString()
        });
      });
      setActivityApplicationsList(prev => prev.map(a => updatesMap.get(String(a.id)) || a));
      for (const updated of updatesMap.values()) {
        await sheetsService.registerActivity(updated);
      }
      const freshApps = await sheetsService.getActivityApplications(true).catch(() => null);
      if (Array.isArray(freshApps) && freshApps.length > 0) {
        setActivityApplicationsList(sortActivityAppsByDate(freshApps, true));
      }
      setSelectedActivityParticipantIds([]);
      setBulkTargetActivityId('');
      showToast('success', `${targets.length} peserta berhasil dipindahkan ke "${matchedAct.namaKegiatan}"!`);
    } catch (err: any) {
      showToast('error', 'Gagal memindahkan peserta kegiatan: ' + (err?.message || 'Cek koneksi'));
    } finally {
      setBulkActivityBusy(false);
      setBackgroundProcessingText(null);
    }
  };

  const handleBulkDeleteActivityParticipants = () => {
    const selectedSet = new Set(selectedActivityParticipantIds);
    const targets = activityApplicationsList.filter(a => selectedSet.has(String(a.id)));
    if (targets.length === 0 || bulkActivityBusy) return;
    setBulkConfirmModal({
      title: `Hapus ${targets.length} Peserta Kegiatan?`,
      description: `Sebanyak ${targets.length} data peserta kegiatan yang dipilih akan dihapus dari daftar kegiatan dan Google Spreadsheet.`,
      confirmLabel: `Ya, Hapus ${targets.length} Peserta`,
      onConfirm: async () => {
        setBulkActivityBusy(true);
        setBackgroundProcessingText(`Menghapus ${targets.length} peserta kegiatan...`);
        try {
          const deleteIds = new Set(targets.map(a => String(a.id)));
          setActivityApplicationsList(prev => prev.filter(a => !deleteIds.has(String(a.id))));
          for (const target of targets) {
            await sheetsService.deleteActivityApplication(String(target.id));
          }
          const updatedApps = await sheetsService.getActivityApplications(true).catch(() => null);
          if (Array.isArray(updatedApps)) setActivityApplicationsList(sortActivityAppsByDate(updatedApps, true));
          setSelectedActivityParticipantIds([]);
          showToast('success', `${targets.length} peserta kegiatan berhasil dihapus!`);
        } catch (err: any) {
          showToast('error', 'Gagal menghapus peserta kegiatan: ' + (err?.message || 'Cek koneksi'));
        } finally {
          setBulkActivityBusy(false);
          setBackgroundProcessingText(null);
        }
      }
    });
  };

  const getStaffAdminRoleLabel = (roleKey: string) => {
    if (roleKey === 'superadmin') return 'Super Admin';
    if (roleKey === 'admin_bendahara') return 'Admin Bendahara';
    if (roleKey === 'admin_pandu') return 'Admin Pandu';
    return 'Admin Petugas';
  };

  // Super Admin: Appoint an existing member as Super Admin, Admin Petugas, Admin Bendahara, or Admin Pandu
  const handleAppointStaffAdmin = async () => {
    if (!isSuperAdminAccount) {
      showToast('error', 'Hanya Super Admin yang dapat mengangkat Staff Admin.');
      return;
    }
    if (!selectedMemberToAppoint) {
      showToast('error', 'Pilih nama anggota terlebih dahulu.');
      return;
    }
    setIsAppointingAdmin(true);
    setBackgroundProcessingText('Mengangkat Staff Admin & menyinkronkan ke Google Spreadsheet...');
    try {
      const existingRoles = parseRolesField(selectedMemberToAppoint.roles, selectedMemberToAppoint.role)
        .filter((r: string) => r !== 'admin' && r !== 'admin_pandu' && r !== 'admin_bendahara' && r !== 'superadmin');
      const nextRoles = Array.from(new Set([appointAdminRole, ...existingRoles]));
      const payload = {
        ...selectedMemberToAppoint,
        previousEmail: selectedMemberToAppoint.email || '',
        previousName: selectedMemberToAppoint.namaLengkap || '',
        role: appointAdminRole,
        roles: nextRoles,
        adminType: appointAdminRole === 'admin_pandu' ? 'pandu' : appointAdminRole === 'admin_bendahara' ? 'bendahara' : '',
        adminAppointedBySuperAdmin: true,
        isVerified: true
      };
      setMembers(prev => prev.map(m => (m.id === payload.id ? { ...m, ...payload } : m)));
      await sheetsService.saveMember(payload, { allowRoleAndActivationChange: true });
      setSettings(prev => ({
        ...prev,
        panduAdminAccounts: readLocalPanduAdminAccounts(),
        bendaharaAdminAccounts: readLocalBendaharaAdminAccounts()
      }));
      try {
        const fresh = await sheetsService.getMembers(true);
        if (Array.isArray(fresh)) setMembers(fresh);
      } catch {}
      showToast(
        'success',
        `${selectedMemberToAppoint.namaLengkap} berhasil diangkat sebagai ${getStaffAdminRoleLabel(appointAdminRole)}!`
      );
      setIsAppointAdminModalOpen(false);
      setSelectedMemberToAppoint(null);
      setAppointAdminSearch('');
      setAppointAdminRole('admin_pandu');
    } catch (error: any) {
      showToast('error', 'Gagal mengangkat Staff Admin: ' + (error?.message || 'Error'));
    } finally {
      setIsAppointingAdmin(false);
      setBackgroundProcessingText(null);
    }
  };

  // Super Admin: Change appointed staff admin level between Admin Pandu, Admin Bendahara, Admin Petugas, and Super Admin
  const handleChangeStaffAdminLevel = async (adm: any, nextAdminRole: 'admin_pandu' | 'admin_bendahara' | 'admin' | 'superadmin') => {
    if (!isSuperAdminAccount || !adm) return;
    if (adm.id === user?.id || adm.email === 'admin@hw.org') {
      showToast('error', 'Role akun Super Admin utama yang sedang aktif tidak dapat diturunkan di sini.');
      return;
    }
    setBackgroundProcessingText('Memperbarui level Staff Admin ke Google Spreadsheet...');
    try {
      const baseRoles = parseRolesField(adm.roles, adm.role).filter(
        (r: string) => r !== 'admin' && r !== 'admin_pandu' && r !== 'admin_bendahara' && r !== 'superadmin'
      );
      const nextRoles = Array.from(new Set([nextAdminRole, ...baseRoles]));
      const payload = {
        ...adm,
        previousEmail: adm.email || '',
        previousName: adm.namaLengkap || '',
        role: nextAdminRole,
        roles: nextRoles,
        adminType: nextAdminRole === 'admin_pandu' ? 'pandu' : nextAdminRole === 'admin_bendahara' ? 'bendahara' : '',
        adminAppointedBySuperAdmin: true
      };
      setMembers(prev => prev.map(m => (m.id === adm.id ? { ...m, ...payload } : m)));
      await sheetsService.saveMember(payload, { allowRoleAndActivationChange: true });
      setSettings(prev => ({
        ...prev,
        panduAdminAccounts: readLocalPanduAdminAccounts(),
        bendaharaAdminAccounts: readLocalBendaharaAdminAccounts()
      }));
      try {
        const fresh = await sheetsService.getMembers(true);
        if (Array.isArray(fresh)) setMembers(fresh);
      } catch {}
      showToast(
        'success',
        `${adm.namaLengkap} kini ditetapkan sebagai ${getStaffAdminRoleLabel(nextAdminRole)}.`
      );
    } catch (error: any) {
      showToast('error', 'Gagal mengubah level admin: ' + (error?.message || 'Error'));
    } finally {
      setBackgroundProcessingText(null);
    }
  };

  // Super Admin: Revoke staff admin privileges without deleting the member record
  const handleRevokeAdminAccess = async (adm: any) => {
    if (!isSuperAdminAccount || !adm) return;
    if (adm.id === user?.id || adm.email === 'admin@hw.org') {
      showToast('error', 'Tidak dapat mencabut akses akun Super Admin yang sedang aktif.');
      return;
    }
    if (!confirm(`Cabut akses Staff Admin dari ${adm.namaLengkap}? (Data keanggotaan tidak dihapus)`)) return;
    setBackgroundProcessingText('Mencabut akses Staff Admin & menyinkronkan ke Spreadsheet...');
    try {
      const remainingRoles = parseRolesField(adm.roles, adm.role).filter(
        (r: string) => r !== 'admin' && r !== 'admin_pandu' && r !== 'admin_bendahara' && r !== 'superadmin'
      );
      const finalRoles = remainingRoles.length > 0 ? remainingRoles : ['umum'];
      const payload = {
        ...adm,
        previousEmail: adm.email || '',
        previousName: adm.namaLengkap || '',
        role: finalRoles[0],
        roles: finalRoles,
        adminType: '',
        adminAppointedBySuperAdmin: false
      };
      setMembers(prev => prev.map(m => (m.id === adm.id ? { ...m, ...payload } : m)));
      await sheetsService.saveMember(payload, { allowRoleAndActivationChange: true });
      setSettings(prev => ({
        ...prev,
        panduAdminAccounts: readLocalPanduAdminAccounts(),
        bendaharaAdminAccounts: readLocalBendaharaAdminAccounts()
      }));
      try {
        const fresh = await sheetsService.getMembers(true);
        if (Array.isArray(fresh)) setMembers(fresh);
      } catch {}
      showToast('success', `Akses Staff Admin untuk ${adm.namaLengkap} berhasil dicabut.`);
    } catch (error: any) {
      showToast('error', 'Gagal mencabut akses admin: ' + (error?.message || 'Error'));
    } finally {
      setBackgroundProcessingText(null);
    }
  };

  const handleToggleVerifyMember = async (member: any) => {
    if (!member) return;
    if (!canManageRoles) {
      showToast('error', 'Hanya Admin atau Super Admin yang berwenang mengaktifkan/menonaktifkan anggota.');
      return;
    }
    const nextVerified = !member.isVerified;
    const updatedMember = {
      ...member,
      isVerified: nextVerified,
      statusAktivasi: nextVerified ? 'Aktif' : 'Belum Aktif',
      statusPembayaran: nextVerified ? 'Lunas' : 'Belum Bayar',
      status: nextVerified ? 'approved' : 'pending'
    };

    setMembers(prev => prev.map(m => (m.id === member.id ? updatedMember : m)));
    setBackgroundProcessingText('Menyinkronkan status verifikasi ke Google Spreadsheet...');
    try {
      const saveRes = await sheetsService.saveMember(updatedMember, { allowRoleAndActivationChange: true });
      if (saveRes && saveRes.error) throw new Error(saveRes.error);
      const fresh = await sheetsService.getMembers(true);
      if (Array.isArray(fresh)) setMembers(fresh);
      showToast('success', nextVerified ? `${member.namaLengkap} berhasil diaktifkan & tersinkron real-time ke Spreadsheet!` : `Status ${member.namaLengkap} diubah ke Menunggu Verifikasi.`);
    } catch (e: any) {
      showToast('error', 'Gagal memperbarui status verifikasi: ' + (e?.message || 'Error'));
    } finally {
      setBackgroundProcessingText(null);
    }
  };

  const handleApproveUpgradeMember = async (member: any, roleKey: string) => {
    if (!member || !roleKey) return;
    if (!canManageRoles) {
      showToast('error', 'Hanya Admin atau Super Admin yang berwenang menyetujui pengajuan role anggota.');
      return;
    }
    if (!isSuperAdminAccount && (roleKey === 'admin' || roleKey === 'admin_pandu' || roleKey === 'superadmin')) {
      showToast('error', 'Hanya Super Admin yang berwenang menyetujui role Staff Admin atau Super Admin.');
      return;
    }

    const currentRoles = parseRolesField(member.roles, member.role);
    const updatedRoles = Array.from(new Set([...currentRoles, roleKey]));
    const synced = syncRolesAndPelatihan(updatedRoles, member.pelatihan || [], member.role, true);
    const currentReqs: string[] = Array.isArray(member.upgradeRequests)
      ? member.upgradeRequests
      : safeJsonParse(member.upgradeRequests, []);
    const remainingReqs = currentReqs.filter(r => r !== roleKey);

    const currentDetails =
      member.upgradeRequestDetails && typeof member.upgradeRequestDetails === 'object'
        ? { ...member.upgradeRequestDetails }
        : safeJsonParse(member.upgradeRequestDetails, {});
    if (currentDetails && currentDetails[roleKey]) {
      currentDetails[roleKey] = {
        ...currentDetails[roleKey],
        status: 'approved',
        updatedAt: new Date().toISOString()
      };
    }

    const updatedMember = {
      ...member,
      roles: synced.roles,
      role: member.role === 'umum' ? synced.primaryRole : (member.role || synced.primaryRole),
      pelatihan: synced.pelatihan,
      upgradeRequests: remainingReqs,
      upgradeRequestDetails: currentDetails,
      isVerified: true,
      statusAktivasi: 'Aktif',
      status: 'approved'
    };

    setMembers(prev => prev.map(m => (m.id === member.id ? updatedMember : m)));
    setBackgroundProcessingText('Menyetujui pengajuan role & menyinkronkan ke Google Spreadsheet...');
    try {
      const saveRes = await sheetsService.saveMember(updatedMember, { allowRoleAndActivationChange: true });
      if (saveRes && saveRes.error) throw new Error(saveRes.error);
      const fresh = await sheetsService.getMembers(true);
      if (Array.isArray(fresh)) setMembers(fresh);
      showToast('success', `Pengajuan role ${ROLE_LABELS[roleKey] || roleKey} untuk ${member.namaLengkap} disetujui & tersinkron real-time ke Spreadsheet!`);
    } catch (e: any) {
      showToast('error', 'Gagal menyetujui pengajuan role: ' + (e?.message || 'Error'));
    } finally {
      setBackgroundProcessingText(null);
    }
  };

  const handleRejectUpgradeMember = async (member: any, roleKey: string) => {
    if (!member || !roleKey) return;
    if (!canManageRoles) {
      showToast('error', 'Hanya Admin atau Super Admin yang berwenang menolak pengajuan role anggota.');
      return;
    }

    const currentReqs: string[] = Array.isArray(member.upgradeRequests)
      ? member.upgradeRequests
      : safeJsonParse(member.upgradeRequests, []);
    const currentDetails =
      member.upgradeRequestDetails && typeof member.upgradeRequestDetails === 'object'
        ? { ...member.upgradeRequestDetails }
        : safeJsonParse(member.upgradeRequestDetails, {});
    if (currentDetails && currentDetails[roleKey]) {
      currentDetails[roleKey] = {
        ...currentDetails[roleKey],
        status: 'rejected',
        updatedAt: new Date().toISOString()
      };
    }
    const updatedMember = {
      ...member,
      upgradeRequests: currentReqs.filter(r => r !== roleKey),
      upgradeRequestDetails: currentDetails
    };

    setMembers(prev => prev.map(m => (m.id === member.id ? updatedMember : m)));
    setBackgroundProcessingText('Memperbarui penolakan pengajuan role ke Google Spreadsheet...');
    try {
      const saveRes = await sheetsService.saveMember(updatedMember, { allowRoleAndActivationChange: true });
      if (saveRes && saveRes.error) throw new Error(saveRes.error);
      const fresh = await sheetsService.getMembers(true);
      if (Array.isArray(fresh)) setMembers(fresh);
      showToast('info', `Pengajuan role ${ROLE_LABELS[roleKey] || roleKey} untuk ${member.namaLengkap} ditolak & tersinkron ke Spreadsheet.`);
    } catch (e: any) {
      showToast('error', 'Gagal menolak pengajuan role: ' + (e?.message || 'Error'));
    } finally {
      setBackgroundProcessingText(null);
    }
  };

  const exportMembersToCSV = () => {
    const headers = ['No', 'Nama Lengkap', 'Nomor KTA HW Jateng', 'Email', 'No. WhatsApp', 'L/P', 'Golongan', 'Asal Kwarda', 'Qabilah', 'Role / Hak Akses', 'Status'];
    const rows = filteredRegisteredMembers.map((m, idx) => {
      const rolesArr = parseRolesField(m.roles, m.role);
      const ktaVal = m.noKta || (m as any).nomorKta || m.nbm || '';
      return [
        idx + 1,
        m.namaLengkap || '-',
        ktaVal ? `'${ktaVal}` : '-',
        m.email || '-',
        m.noHp ? `'${m.noHp}` : '-',
        m.jenisKelamin || '-',
        m.golongan || '-',
        m.asalKwarda || '-',
        m.qabilah || '-',
        rolesArr.map((r: string) => ROLE_LABELS[r] || r).join(', '),
        m.isVerified ? 'Aktif' : 'Menunggu Verifikasi'
      ];
    });

    const csvContent = "\ufeff" + headers.join(",") + "\n" + rows.map(r => r.map(c => `"${String(c).replace(/"/g, '""')}"`).join(",")).join("\n");
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Data_Anggota_HW_Jateng_${new Date().toISOString().split('T')[0]}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const exportMembersToPDF = () => {
    const doc = new jsPDF({ orientation: 'landscape' });
    doc.setFontSize(14);
    doc.text('Daftar Anggota Terdaftar — SATU HW JATENG', 14, 16);
    doc.setFontSize(9);
    const golonganLabel =
      memberFilterGolongan === 'semua'
        ? ''
        : ` • Golongan: ${memberFilterGolongan === 'lainnya' ? 'Belum Diisi / Lainnya' : memberFilterGolongan}`;
    doc.text(`Dicetak pada: ${getCurrentIndonesianDate()}${golonganLabel} • Total: ${filteredRegisteredMembers.length} anggota`, 14, 22);

    autoTable(doc, {
      startY: 28,
      head: [['No', 'Nama Lengkap', 'Nomor KTA', 'Email', 'No. WA', 'L/P', 'Golongan', 'Kwarda / Qabilah', 'Hak Akses', 'Status']],
      body: filteredRegisteredMembers.map((m, idx) => {
        const rolesArr = parseRolesField(m.roles, m.role);
        return [
          idx + 1,
          m.namaLengkap || '-',
          (m as any).noKta || (m as any).nomorKta || (m as any).nbm || '-',
          m.email || '-',
          m.noHp || '-',
          m.jenisKelamin || '-',
          m.golongan || '-',
          [m.asalKwarda, m.qabilah].filter(Boolean).join(' / ') || '-',
          rolesArr.map((r: string) => ROLE_LABELS[r] || r).join(', '),
          m.isVerified ? 'Aktif' : 'Menunggu'
        ];
      }),
      styles: { fontSize: 8, cellPadding: 2.5 },
      headStyles: { fillColor: [4, 120, 87] }
    });
    doc.save(`Data_Anggota_HW_Jateng_${new Date().toISOString().split('T')[0]}.pdf`);
  };



  const handleUpdatePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (passwordFormData.newPassword !== passwordFormData.confirmPassword) {
      setPasswordMessage({ type: 'error', text: 'Konfirmasi password tidak cocok' });
      return;
    }
    if (passwordFormData.newPassword.length < 6) {
      setPasswordMessage({ type: 'error', text: 'Password minimal 6 karakter' });
      return;
    }

    try {
      setPasswordLoading(true);
      setPasswordMessage({ type: '', text: '' });
      
      // In a real app we would verify current password on backend
      // Here we just update the user record
      await sheetsService.saveMember(
        {
          ...user,
          password: passwordFormData.newPassword
        },
        { allowRoleAndActivationChange: false }
      );
      
      setPasswordMessage({ type: 'success', text: 'Password berhasil diperbarui' });
      setPasswordFormData({ currentPassword: '', newPassword: '', confirmPassword: '' });
    } catch (error) {
      setPasswordMessage({ type: 'error', text: 'Gagal memperbarui password' });
    } finally {
      setPasswordLoading(false);
    }
  };

  const handleUpdateSettings = async (customSettings?: any) => {
    try {
      setIsSavingSettings(true);
      const payload = {
        ...settings,
        ...customSettings
      };
      
      if (payload.gSheetApiUrl !== undefined) {
        localStorage.setItem('VITE_GSHEET_API_URL', payload.gSheetApiUrl.trim());
        sheetsService.updateApiUrlFromStorage();
      }

      const res = await sheetsService.saveSettings(payload);
      if (res && res.settings) {
        const updatedSettings = { ...payload };
        for (const key in res.settings) {
          const val = res.settings[key];
          if (typeof val === 'string' && (val.startsWith('[') || val.startsWith('{'))) {
            try {
              updatedSettings[key] = JSON.parse(val);
            } catch (e) {
              updatedSettings[key] = val;
            }
          } else {
            updatedSettings[key] = val;
          }
        }
        setSettings(updatedSettings);
        safeStorageSet('hw_settings', updatedSettings);
      } else {
      setSettings(prev => ({ ...prev, ...payload }));
      }
      showToast('success', 'Pengaturan berhasil disimpan.');
    } catch (error) {
      showToast('error', 'Gagal menyimpan pengaturan.');
    } finally {
      setIsSavingSettings(false);
    }
  };

  const handleBackupNow = async () => {
    if (!confirm('Yakin ingin membackup data sekarang?')) return;
    try {
      setLoading(true);
      const res = await sheetsService.backupNow();
      if (res.success) {
        setSettings(prev => ({ ...prev, lastBackup: new Date().toLocaleString('id-ID') }));
        alert(`Backup Berhasil!\n\nNama: ${res.name}\n\nSilakan cek di Google Drive Anda atau buka URL berikut:\n${res.url}`);
        window.open(res.url, '_blank');
      }
    } catch (error) {
      alert('Gagal melakukan backup');
    } finally {
      setLoading(false);
    }
  };

  const exportActivityParticipantsToExcel = () => {
    const list = displayedActivityApplications;
    
    let activityName = 'Semua_Kegiatan';
    if (selectedActivityForParticipants !== 'semua') {
      const selectedAct = activitiesList.find(a => a.id === selectedActivityForParticipants);
      if (selectedAct) {
        activityName = (selectedAct.namaKegiatan || 'Kegiatan').replace(/[^a-zA-Z0-9]/g, '_');
      }
    }

    const cleanExcelField = (val: unknown): string => {
      const cleaned = String(val ?? '').replace(/^'+/, '').trim();
      return cleaned || '-';
    };

    const headers = ['No', 'Nama Lengkap', 'Nomor KTA HW Jateng', 'Nama Kegiatan', 'Unsur', 'Utusan / Qabilah', 'Jabatan', 'Kategori Undangan', 'No. WhatsApp', 'Tanggal Daftar'];
    const data = list.map((app, idx) => [
      idx + 1,
      cleanExcelField(app.namaLengkap),
      cleanExcelField(app.noKta || app.nomorKta),
      cleanExcelField(app.namaKegiatan),
      cleanExcelField(app.unsur || app.asalKwarda),
      cleanExcelField(app.utusan || app.qabilahPtma || app.qabilah),
      cleanExcelField(app.jabatan),
      cleanExcelField(app.kategoriUndangan),
      cleanExcelField(app.noHp || app.noWa),
      app.tanggalDaftar ? new Date(app.tanggalDaftar).toLocaleDateString('id-ID') : '-'
    ]);

    const rows =
      data.length > 0
        ? mapMatrixToXlsxRows(headers, data)
        : [
            headers.reduce<Record<string, any>>((acc, header) => {
              acc[header] = '';
              return acc;
            }, {})
          ];

    const dateStr = new Date().toISOString().split('T')[0];
    exportRowsToXlsx(
      rows,
      'Daftar Peserta Kegiatan',
      `Daftar_Hadir_Peserta_${activityName}_${dateStr}.xlsx`,
      [6, 28, 22, 38, 18, 24, 20, 20, 20, 16]
    );
  };

  const exportActivityParticipantsToPDF = () => {
    const list = displayedActivityApplications;

    let activityTitle = 'Semua Kegiatan HW Jateng';
    let activityNameFile = 'Semua_Kegiatan';
    if (selectedActivityForParticipants !== 'semua') {
      const selectedAct = activitiesList.find(a => a.id === selectedActivityForParticipants);
      if (selectedAct) {
        activityTitle = selectedAct.namaKegiatan || 'Kegiatan HW';
        activityNameFile = (selectedAct.namaKegiatan || 'Kegiatan').replace(/[^a-zA-Z0-9]/g, '_');
      }
    }

    const doc = new jsPDF() as any;
    const headers = [['No', 'Nama Lengkap', 'No. KTA HW Jateng', 'Unsur', 'Utusan / Qabilah', 'Jabatan', 'Undangan', 'No. WA']];
    const data = list.map((app, idx) => [
      idx + 1,
      app.namaLengkap || '-',
      app.noKta || app.nomorKta || '-',
      app.unsur || app.asalKwarda || '-',
      app.utusan || app.qabilahPtma || app.qabilah || '-',
      app.jabatan || '-',
      app.kategoriUndangan && app.kategoriUndangan !== 'Tidak Ada / Umum' ? app.kategoriUndangan : '-',
      app.noHp || '-'
    ]);

    doc.setFontSize(14);
    doc.text('DAFTAR HADIR / PESERTA KEGIATAN HW JATENG', 14, 15);
    doc.setFontSize(10);
    doc.text(`Kegiatan: ${activityTitle}`, 14, 21);
    doc.setFontSize(9);
    doc.text(`Kwartir Wilayah Hizbul Wathan Jawa Tengah - Dicetak: ${new Date().toLocaleString('id-ID')}`, 14, 26);
    doc.text(`Total Peserta: ${list.length} Orang`, 14, 31);

    autoTable(doc, {
      head: headers,
      body: data,
      startY: 36,
      theme: 'grid',
      styles: { fontSize: 8, cellPadding: 2 },
      headStyles: { fillColor: '#1a413d', textColor: '#ffffff', fontStyle: 'bold' }
    });

    const dateStr = new Date().toISOString().split('T')[0];
    doc.save(`Daftar_Hadir_Peserta_${activityNameFile}_${dateStr}.pdf`);
  };

  // =========================================================================
  // EXPORT FUNCTIONS FOR PELATIHAN (TRAINING MODULE)
  // =========================================================================

  // Helper for matching selected training activity across all tabs
  const isMatchSelectedActivity = (app: any, filterActivity: string, settingsActivities: any[]) => {
    if (!filterActivity || filterActivity === 'Semua') return true;
    const acts = settingsActivities || [];
    const selAct = acts.find((a: any) => String(a.id) === String(filterActivity) || a.namaKegiatan === filterActivity);
    if (!selAct) return true;

    const filterStr = (selAct.namaKegiatan || selAct.jenisPelatihan || filterActivity).toLowerCase();
    const prog = (app?.pelatihanAkanDiikuti || '').toLowerCase();
    const loc = (app?.lokasiPelatihan || '').toLowerCase();
    const dt = (app?.tanggalPelatihan || '').toLowerCase();

    const matchProg = isMatchTrainingLevel(app, selAct.jenisPelatihan || selAct.namaKegiatan) || prog.includes(filterStr);
    const matchLoc = !selAct.lokasiPelatihan || !loc || loc.includes(selAct.lokasiPelatihan.toLowerCase()) || selAct.lokasiPelatihan.toLowerCase().includes(loc);
    const matchDt = !selAct.tanggalPelatihan || !dt || dt.includes(selAct.tanggalPelatihan.toLowerCase()) || selAct.tanggalPelatihan.toLowerCase().includes(dt);

    return matchProg && matchLoc && matchDt;
  };

  const mapMatrixToXlsxRows = (headers: string[], matrix: any[][]): Record<string, any>[] =>
    matrix.map(row =>
      headers.reduce<Record<string, any>>((acc, header, idx) => {
        acc[header] = row[idx] ?? '';
        return acc;
      }, {})
    );

  // 1. Export Data Pelatihan (Kegiatan / Program Pelatihan)
  const exportTrainingActivitiesToExcel = () => {
    const rawActs = settings.trainingActivities || [];
    const acts = Array.isArray(rawActs) ? rawActs : (typeof rawActs === 'string' ? safeJsonParse(rawActs, []) : []);
    const list = acts.length > 0 ? acts : allTrainingActivitiesList;

    const headers = ['No', 'Nama Kegiatan / Program', 'Jenis Pelatihan', 'Lokasi Pelatihan', 'Tanggal Pelatihan', 'Pelatih (Jaya Matahari 1+)', 'Asisten Pelatih (Jaya Melati 2)', 'Status', 'Biaya Pelatihan', 'Rekening Pembiayaan', 'No. WA Panitia'];
    const data = list.map((a: any, idx: number) => [
      idx + 1,
      a.namaKegiatan || a.jenisPelatihan || '-',
      a.jenisPelatihan || '-',
      a.lokasiPelatihan || '-',
      a.tanggalPelatihan || '-',
      Array.isArray(a.pelatih) ? (a.pelatih.length > 0 ? a.pelatih.join('; ') : '-') : (a.pelatih || '-'),
      Array.isArray(a.asistenPelatih) ? (a.asistenPelatih.length > 0 ? a.asistenPelatih.join('; ') : '-') : (a.asistenPelatih || '-'),
      a.status || 'Buka',
      a.biayaPelatihan || 'Rp 50.000',
      a.rekeningPembiayaan || '-',
      a.noWhatsappPanitia || '-'
    ]);

    const dateStr = new Date().toISOString().split('T')[0];
    exportRowsToXlsx(mapMatrixToXlsxRows(headers, data), 'Kegiatan Pelatihan', `Data_Kegiatan_Pelatihan_HW_Jateng_${dateStr}.xlsx`);
  };

  const exportTrainingActivitiesToPDF = () => {
    const rawActs = settings.trainingActivities || [];
    const acts = Array.isArray(rawActs) ? rawActs : (typeof rawActs === 'string' ? safeJsonParse(rawActs, []) : []);
    const list = acts.length > 0 ? acts : allTrainingActivitiesList;

    const doc = new jsPDF() as any;
    const headers = [['No', 'Nama Kegiatan / Program', 'Jenis', 'Lokasi', 'Tanggal', 'Biaya', 'Status']];
    const data = list.map((a: any, idx: number) => [
      idx + 1,
      a.namaKegiatan || a.jenisPelatihan || '-',
      a.jenisPelatihan || '-',
      a.lokasiPelatihan || '-',
      a.tanggalPelatihan || '-',
      a.biayaPelatihan || 'Rp 50.000',
      a.status || 'Buka'
    ]);

    doc.setFontSize(14);
    doc.text('DAFTAR KEGIATAN & PROGRAM PELATIHAN HW JATENG', 14, 15);
    doc.setFontSize(9);
    doc.text(`Kwartir Wilayah Hizbul Wathan Jawa Tengah - Dicetak: ${new Date().toLocaleString('id-ID')}`, 14, 21);
    doc.text(`Total Program Aktif: ${list.length} Kegiatan`, 14, 26);

    autoTable(doc, {
      head: headers,
      body: data,
      startY: 32,
      theme: 'grid',
      styles: { fontSize: 8, cellPadding: 2 },
      headStyles: { fillColor: '#1a413d', textColor: '#ffffff', fontStyle: 'bold' }
    });

    const dateStr = new Date().toISOString().split('T')[0];
    doc.save(`Laporan_Kegiatan_Pelatihan_HW_Jateng_${dateStr}.pdf`);
  };

  // 2. Export Data Peserta Pelatihan
  const exportTrainingParticipantsToExcel = (customRows?: any[]) => {
    const list = Array.isArray(customRows) ? customRows : filteredTrainingAppsList;

    const headers = [
      ...UNIFIED_PARTICIPANT_EXCEL_HEADERS,
      'Tempat Lahir',
      'Tanggal Lahir',
      'Pelatih Golongan',
      'Status Pendaftaran',
      'Status Pembayaran',
      'Tanggal Ajuan'
    ];
    const data = list.map((app, idx) => {
      const idn = getUnifiedParticipantIdentity(app, trainingMemberLookupMap);
      const dispTempat =
        idn.tempatLahir !== '-'
          ? idn.tempatLahir
          : (idn.member?.alamat ? cleanTempatLahir(idn.member.alamat) : '') || '-';

      return [
        ...buildUnifiedParticipantExcelRowValues(app, idx, trainingMemberLookupMap),
        dispTempat,
        idn.tanggalLahir,
        app.pelatihGolongan || '-',
        app.status === 'pending' ? 'Menunggu' : app.status === 'approved' ? 'Disetujui' : 'Ditolak',
        app.statusPembayaran || 'Belum Lunas',
        app.createdAt ? new Date(app.createdAt).toLocaleDateString('id-ID') : '-'
      ];
    });

    const dateStr = new Date().toISOString().split('T')[0];
    exportRowsToXlsx(mapMatrixToXlsxRows(headers, data), 'Data Peserta', `Data_Peserta_Pelatihan_HW_Jateng_${dateStr}.xlsx`);
  };

  const exportTrainingParticipantsToPDF = (customRows?: any[]) => {
    const list = Array.isArray(customRows) ? customRows : filteredTrainingAppsList;

    const doc = new jsPDF({ orientation: 'landscape' }) as any;
    const headers = [['No', 'Nama Lengkap', 'Nomor KTA HW Jateng', 'JK', 'No. WhatsApp / Email', 'Asal Kwarda / Qabilah', 'Program Pelatihan', 'Pembayaran', 'Status']];
    const data = list.map((app, idx) => {
      const idn = getUnifiedParticipantIdentity(app, trainingMemberLookupMap);
      return [
        idx + 1,
        idn.nama,
        idn.noKta,
        idn.genderShort,
        `${idn.noWa}${idn.email !== '-' ? `\n${idn.email}` : ''}`,
        `${idn.asalDaerah}${idn.qabilah !== '-' ? `\n${idn.qabilah}` : ''}`,
        idn.programPelatihan,
        app.statusPembayaran || 'Belum Lunas',
        app.status === 'pending' ? 'Menunggu' : app.status === 'approved' ? 'Disetujui' : 'Ditolak'
      ];
    });

    doc.setFontSize(14);
    doc.text('LAPORAN DATA PESERTA PELATIHAN HW JATENG', 14, 15);
    doc.setFontSize(9);
    doc.text(`Kwartir Wilayah Hizbul Wathan Jawa Tengah - Dicetak: ${new Date().toLocaleString('id-ID')}`, 14, 21);
    doc.text(`Total Peserta: ${list.length} Orang`, 14, 26);

    autoTable(doc, {
      head: headers,
      body: data,
      startY: 32,
      theme: 'grid',
      styles: { fontSize: 7.5, cellPadding: 2 },
      headStyles: { fillColor: '#1a413d', textColor: '#ffffff', fontStyle: 'bold' }
    });

    const dateStr = new Date().toISOString().split('T')[0];
    doc.save(`Laporan_Peserta_Pelatihan_HW_Jateng_${dateStr}.pdf`);
  };

  // 3. Export Data Presensi Pelatihan
  const exportTrainingAttendanceToExcel = (customRows?: any[], levelLabel?: string) => {
    const resolved = resolveProgramAndCurriculum(settings, levelLabel || 'jati1');
    const sessionList = resolved.sessions;

    const enrolled = Array.isArray(customRows)
      ? customRows
      : scopedTrainingApps.filter(app => isApprovedParticipant(app));

    const sessionHeaders = sessionList.map(s => `${s.id} (${s.title})`);
    const headers = [
      ...UNIFIED_PARTICIPANT_EXCEL_HEADERS,
      ...sessionHeaders,
      'Hadir',
      'Izin',
      'Tidak Hadir',
      'Belum Isi',
      'Total Sesi',
      'Persentase Kehadiran (%)',
      'Status Syarat'
    ];

    const data = enrolled.map((app, idx) => {
      const rowCurriculum = resolveProgramAndCurriculum(
        settings,
        app.activityId || app.pelatihanAkanDiikuti || app.jenisPelatihan || app.tingkatan || levelLabel || 'jati1'
      );
      const stats = getAttendanceStatsForApp(app, sessionList);
      const meetsMin = stats.percentage >= rowCurriculum.minAttendancePercent;

      const sessionStatuses = stats.sessionStatuses.map(s => {
        if (s.status === 'hadir') return 'Hadir';
        if (s.status === 'izin') return 'Izin';
        if (s.status === 'absen') return 'Tidak Hadir';
        return 'Belum';
      });

      return [
        ...buildUnifiedParticipantExcelRowValues(app, idx, trainingMemberLookupMap),
        ...sessionStatuses,
        stats.hadirCount,
        stats.izinCount,
        stats.absenCount,
        stats.unrecordedCount,
        stats.totalSessions,
        `${stats.percentage}%`,
        meetsMin ? 'Memenuhi Syarat' : 'Belum Memenuhi'
      ];
    });

    const dateStr = new Date().toISOString().split('T')[0];
    const safeLevel = (levelLabel || resolved.subtitle || 'Pelatihan').replace(/[^a-zA-Z0-9_-]/g, '_');
    exportRowsToXlsx(mapMatrixToXlsxRows(headers, data), 'Rekap Presensi', `Data_Presensi_${safeLevel}_${dateStr}.xlsx`);
  };

  const exportTrainingAttendanceToPDF = (customRows?: any[], levelLabel?: string) => {
    const resolved = resolveProgramAndCurriculum(settings, levelLabel || 'jati1');
    const sessionList = resolved.sessions;

    const enrolled = Array.isArray(customRows)
      ? customRows
      : scopedTrainingApps.filter(app => isApprovedParticipant(app));

    const doc = new jsPDF({ orientation: 'landscape' }) as any;
    const headers = [['No', 'Nama Lengkap', 'Nomor KTA HW Jateng', 'JK', 'Asal Kwarda / Qabilah', 'Program Pelatihan', 'Hadir/Sesi', 'Izin', 'Absen', '% Kehadiran', 'Status Syarat']];
    const data = enrolled.map((app, idx) => {
      const rowCurriculum = resolveProgramAndCurriculum(
        settings,
        app.activityId || app.pelatihanAkanDiikuti || app.jenisPelatihan || app.tingkatan || levelLabel || 'jati1'
      );
      const stats = getAttendanceStatsForApp(app, rowCurriculum.sessions);
      const meetsMin = stats.percentage >= rowCurriculum.minAttendancePercent;
      const idn = getUnifiedParticipantIdentity(app, trainingMemberLookupMap);

      return [
        idx + 1,
        idn.nama,
        idn.noKta,
        idn.genderShort,
        `${idn.asalDaerah}${idn.qabilah !== '-' ? ` (${idn.qabilah})` : ''}`,
        idn.programPelatihan,
        `${stats.hadirCount}/${stats.totalSessions}`,
        stats.izinCount,
        stats.absenCount,
        `${stats.percentage}%`,
        meetsMin ? 'Memenuhi Syarat' : 'Belum Memenuhi'
      ];
    });

    doc.setFontSize(14);
    doc.text(`REKAPITULASI PRESENSI PELATIHAN HW JATENG (${levelLabel || resolved.subtitle})`, 14, 15);
    doc.setFontSize(9);
    doc.text(`Kwartir Wilayah Hizbul Wathan Jawa Tengah - Dicetak: ${new Date().toLocaleString('id-ID')}`, 14, 21);
    doc.text(`Total Peserta: ${enrolled.length} Orang | Jumlah Sesi Kurikulum: ${sessionList.length}`, 14, 26);

    autoTable(doc, {
      head: headers,
      body: data,
      startY: 32,
      theme: 'grid',
      styles: { fontSize: 7.5, cellPadding: 2 },
      headStyles: { fillColor: '#1a413d', textColor: '#ffffff', fontStyle: 'bold' }
    });

    const dateStr = new Date().toISOString().split('T')[0];
    doc.save(`Rekap_Presensi_Pelatihan_${dateStr}.pdf`);
  };

  // 4. Export Data Kelulusan Pelatihan
  const exportTrainingGraduationToExcel = (customRows?: any[]) => {
    const enrolled = Array.isArray(customRows)
      ? customRows
      : scopedTrainingApps.filter(app => isApprovedParticipant(app));

    const headers = [
      ...UNIFIED_PARTICIPANT_EXCEL_HEADERS,
      'Presensi (%)',
      'Pre-Test',
      'Post-Test',
      'Penugasan Wajib 2 (%)',
      'Nilai Akhir',
      'Status Kelulusan',
      'Validasi Piagam',
      'Catatan / Ulasan Pelatih'
    ];
    const data = enrolled.map((app, idx) => {
      const calc = getCalculatedGrading(app);
      const pw2 = extractPenugasanWajib2(app);
      const piagamStatus = (app.validasiPiagam === true || app.validasiPiagam === 'true') ? 'Terbit' : 'Belum Terbit';

      return [
        ...buildUnifiedParticipantExcelRowValues(app, idx, trainingMemberLookupMap),
        `${calc.attendancePercentage}%`,
        calc.preTestScore !== null ? calc.preTestScore : '-',
        calc.postTestScore !== null ? calc.postTestScore : '-',
        `${pw2.scores.overall}%`,
        app.nilai || `${calc.finalPercentage}`,
        app.statusKelulusan || calc.calculatedStatus || 'Proses',
        piagamStatus,
        app.remark || '-'
      ];
    });

    const dateStr = new Date().toISOString().split('T')[0];
    exportRowsToXlsx(mapMatrixToXlsxRows(headers, data), 'Rekap Evaluasi', `Rekap_Evaluasi_Kelulusan_Pelatihan_${dateStr}.xlsx`);
  };

  const exportTrainingGraduationToPDF = (customRows?: any[]) => {
    const enrolled = Array.isArray(customRows)
      ? customRows
      : scopedTrainingApps.filter(app => isApprovedParticipant(app));

    const doc = new jsPDF({ orientation: 'landscape' }) as any;
    const headers = [['No', 'Nama Lengkap', 'Nomor KTA HW Jateng', 'JK', 'Asal Kwarda / Qabilah', 'Program Pelatihan', 'Presensi', 'Pre / Post', 'PW2', 'Nilai Akhir', 'Status Kelulusan']];
    const data = enrolled.map((app, idx) => {
      const calc = getCalculatedGrading(app);
      const pw2 = extractPenugasanWajib2(app);
      const idn = getUnifiedParticipantIdentity(app, trainingMemberLookupMap);
      return [
        idx + 1,
        idn.nama,
        idn.noKta,
        idn.genderShort,
        `${idn.asalDaerah}${idn.qabilah !== '-' ? ` (${idn.qabilah})` : ''}`,
        idn.programPelatihan,
        `${calc.attendancePercentage}%`,
        `${calc.preTestScore ?? '-'} / ${calc.postTestScore ?? '-'}`,
        `${pw2.scores.overall}%`,
        app.nilai || `${calc.finalPercentage}`,
        app.statusKelulusan || calc.calculatedStatus || 'Proses'
      ];
    });

    doc.setFontSize(14);
    doc.text(`LAPORAN EVALUASI & KELULUSAN PELATIHAN`, 14, 15);
    doc.setFontSize(9);
    doc.text(`Kwartir Wilayah Hizbul Wathan Jawa Tengah - Dicetak: ${new Date().toLocaleString('id-ID')}`, 14, 21);
    doc.text(`Total Peserta Evaluasi: ${enrolled.length} Orang`, 14, 26);

    autoTable(doc, {
      head: headers,
      body: data,
      startY: 32,
      theme: 'grid',
      styles: { fontSize: 7.5, cellPadding: 2 },
      headStyles: { fillColor: '#1a413d', textColor: '#ffffff', fontStyle: 'bold' }
    });

    const dateStr = new Date().toISOString().split('T')[0];
    doc.save(`Laporan_Kelulusan_Pelatihan_${dateStr}.pdf`);
  };

  // 5. Export Piagam Tervalidasi
  const exportValidatedCertificatesToExcel = () => {
    const sysEmails = ['admin@hwjateng.com', 'materihw@gmail.com', 'medkom@hwjateng.com', 'admin@hw.org'];
    const graduates = scopedTrainingApps.filter(app => {
      const name = (app?.nama || app?.namaLengkap || '').trim();
      const email = (app?.email || '').toLowerCase().trim();
      if (!name || name === '-' || name.toLowerCase() === 'tanpa nama' || name.includes('@') || sysEmails.includes(email)) return false;
      const isGrad = app.statusKelulusan === 'Lulus' || app.statusKelulusan === 'Lulus Bersyarat' || getCalculatedGrading(app).calculatedStatus !== 'Tidak Lulus';
      return isApprovedParticipant(app) && isGrad;
    });

    const headers = [
      ...UNIFIED_PARTICIPANT_EXCEL_HEADERS,
      'No. Seri Piagam',
      'Predikat Nilai',
      'Status Validasi',
      'Tanggal Terbit',
      'URL Verifikasi'
    ];
    const data = graduates.map((app, idx) => {
      const serialNo = `HW-JT/PLT/${new Date().getFullYear()}/${String(app.id || idx).slice(0, 4).toUpperCase()}`;
      const verifyUrl = `${window.location.origin}/pelatihan?verify=${app.id}`;

      return [
        ...buildUnifiedParticipantExcelRowValues(app, idx, trainingMemberLookupMap),
        serialNo,
        app.nilai || 'A',
        'Tervalidasi / Valid (Sah Kwarwil HW Jateng)',
        app.updatedAt ? new Date(app.updatedAt).toLocaleDateString('id-ID') : new Date().toLocaleDateString('id-ID'),
        verifyUrl
      ];
    });

    const dateStr = new Date().toISOString().split('T')[0];
    exportRowsToXlsx(mapMatrixToXlsxRows(headers, data), 'Piagam Tervalidasi', `Data_Piagam_Tervalidasi_${dateStr}.xlsx`);
  };

  const exportValidatedCertificatesToPDF = () => {
    const sysEmails = ['admin@hwjateng.com', 'materihw@gmail.com', 'medkom@hwjateng.com', 'admin@hw.org'];
    const graduates = scopedTrainingApps.filter(app => {
      const name = (app?.nama || app?.namaLengkap || '').trim();
      const email = (app?.email || '').toLowerCase().trim();
      if (!name || name === '-' || name.toLowerCase() === 'tanpa nama' || name.includes('@') || sysEmails.includes(email)) return false;
      const isGrad = app.statusKelulusan === 'Lulus' || app.statusKelulusan === 'Lulus Bersyarat' || getCalculatedGrading(app).calculatedStatus !== 'Tidak Lulus';
      return isApprovedParticipant(app) && isGrad;
    });

    const doc = new jsPDF({ orientation: 'landscape' }) as any;
    const headers = [['No', 'Nama Lengkap', 'Nomor KTA HW Jateng', 'JK', 'Asal Kwarda / Qabilah', 'Program Pelatihan', 'No. Seri Piagam', 'Predikat', 'Status Validasi']];
    const data = graduates.map((app, idx) => {
      const idn = getUnifiedParticipantIdentity(app, trainingMemberLookupMap);
      const serialNo = `HW-JT/PLT/${new Date().getFullYear()}/${String(app.id || idx).slice(0, 4).toUpperCase()}`;
      return [
        idx + 1,
        idn.nama,
        idn.noKta,
        idn.genderShort,
        `${idn.asalDaerah}${idn.qabilah !== '-' ? ` (${idn.qabilah})` : ''}`,
        idn.programPelatihan,
        serialNo,
        app.nilai || 'A',
        'TERVALIDASI'
      ];
    });

    doc.setFontSize(14);
    doc.text(`DAFTAR PIAGAM KELULUSAN TERVALIDASI`, 14, 15);
    doc.setFontSize(9);
    doc.text(`Kwartir Wilayah Hizbul Wathan Jawa Tengah - Dicetak: ${new Date().toLocaleString('id-ID')}`, 14, 21);
    doc.text(`Total Piagam Sah: ${graduates.length} Sertifikat`, 14, 26);

    autoTable(doc, {
      head: headers,
      body: data,
      startY: 32,
      theme: 'grid',
      styles: { fontSize: 7.5, cellPadding: 2 },
      headStyles: { fillColor: '#1a413d', textColor: '#ffffff', fontStyle: 'bold' }
    });

    const dateStr = new Date().toISOString().split('T')[0];
    doc.save(`Laporan_Piagam_Tervalidasi_${dateStr}.pdf`);
  };

  const [trainingPage, setTrainingPage] = useState(1);
  const [trainingPageSize, setTrainingPageSize] = useState(100);

  const [activityPage, setActivityPage] = useState(1);
  const [activityPageSize, setActivityPageSize] = useState(25);

  useEffect(() => {
    setTrainingPage(1);
  }, [trainingSearchQuery, trainingFilterStatus, trainingFilterActivity]);

  useEffect(() => {
    setActivityPage(1);
  }, [selectedActivityForParticipants, activityParticipantSearchQuery]);

  // High-performance Memoized Lookup Maps for O(1) row queries
  const memberLookupMap = useMemo(() => {
    const map = new Map<string, any>();
    for (const m of members) {
      if (m.id) map.set(String(m.id), m);
      if (m.email) map.set(String(m.email).toLowerCase().trim(), m);
      if (m.namaLengkap) map.set(String(m.namaLengkap).toLowerCase().trim(), m);
    }
    return map;
  }, [members]);

  // trainingMemberLookupMap is defined earlier alongside scopedTrainingApps using buildTrainingMemberLookupMap(members)

  const filteredTrainingAppsList = useMemo(() => {
    const sysEmails = ['admin@hwjateng.com', 'materihw@gmail.com', 'medkom@hwjateng.com', 'admin@hw.org'];
    const query = trainingSearchQuery.toLowerCase().trim();

    return scopedTrainingApps.filter(app => {
      const name = (app?.nama || app?.namaLengkap || '').trim();
      const email = (app?.email || '').toLowerCase().trim();
      if (!name || name === '-' || name.toLowerCase() === 'tanpa nama' || name.includes('@') || sysEmails.includes(email)) return false;

      const matchSearch = !query ||
        name.toLowerCase().includes(query) ||
        (app?.email || '').toLowerCase().includes(query) ||
        (app?.noWa || '').toLowerCase().includes(query) ||
        (app?.asalDaerah || '').toLowerCase().includes(query);
      const matchStatus = trainingFilterStatus === 'Semua' || (app?.status || '').toString().toLowerCase().trim() === trainingFilterStatus.toLowerCase().trim();

      let matchActivity = true;
      if (trainingFilterActivity !== 'Semua') {
        const rawFilter = trainingFilterActivity.startsWith('jenis:')
          ? trainingFilterActivity.replace('jenis:', '').trim()
          : trainingFilterActivity.trim();

        const allTypes = (settings.trainingTypes && settings.trainingTypes.length > 0)
          ? settings.trainingTypes
          : ['Jaya Melati 1', 'Jaya Melati 2', 'Jaya Matahari 1', 'Jaya Matahari 2', 'Jati 1', 'Jati 2', 'Jari 1', 'Jari 2'];
        
        const isTypeMatch = trainingFilterActivity.startsWith('jenis:') || allTypes.some((t: string) => t.toLowerCase() === rawFilter.toLowerCase());

        if (isTypeMatch) {
          const targetType = rawFilter.toLowerCase();
          const prog = (app?.pelatihanAkanDiikuti || app?.jenisPelatihan || '').toLowerCase().trim();
          const targetKey = getNormalizedLevelKey(targetType);
          const appKey = getNormalizedLevelKey(prog);
          matchActivity = prog.includes(targetType) || targetType.includes(prog) || (targetKey && appKey && targetKey === appKey);
        } else {
          const acts = scopedTrainingActivities;
          const selAct = acts.find((a: any) => String(a.id) === trainingFilterActivity || a.namaKegiatan === trainingFilterActivity);
          const filterStr = (selAct?.namaKegiatan || selAct?.jenisPelatihan || rawFilter).toLowerCase();
          const prog = (app?.pelatihanAkanDiikuti || app?.jenisPelatihan || '').toLowerCase();
          const loc = (app?.lokasiPelatihan || app?.lokasi || '').toLowerCase();
          const dt = (app?.tanggalPelatihan || app?.tanggal || '').toLowerCase();
          const appActId = String(app?.activityId || app?.activity_id || app?.kegiatanId || '').toLowerCase();

          matchActivity = (selAct?.id && appActId && appActId === String(selAct.id).toLowerCase()) ||
            prog.includes(filterStr) ||
            (selAct?.lokasiPelatihan && loc.includes(selAct.lokasiPelatihan.toLowerCase())) ||
            (selAct?.tanggalPelatihan && dt.includes(selAct.tanggalPelatihan.toLowerCase()));
        }
      }

      return matchSearch && matchStatus && matchActivity;
    }).sort((a, b) => {
      const nameA = String(a?.nama || a?.namaLengkap || '').trim();
      const nameB = String(b?.nama || b?.namaLengkap || '').trim();
      if (nameA && nameB) {
        const comp = nameA.localeCompare(nameB, 'id', { sensitivity: 'base' });
        if (comp !== 0) return comp;
      }
      const timeA = new Date(a.tanggalAjuan || a.updatedAt || a.createdAt || 0).getTime();
      const timeB = new Date(b.tanggalAjuan || b.updatedAt || b.createdAt || 0).getTime();
      if (timeA !== timeB) return timeB - timeA;
      return String(b.id || '').localeCompare(String(a.id || ''));
    });
  }, [scopedTrainingApps, trainingSearchQuery, trainingFilterStatus, trainingFilterActivity, settings.trainingActivities, settings.trainingTypes, scopedTrainingActivities]);

  const paginatedTrainingApps = useMemo(() => {
    const start = (trainingPage - 1) * trainingPageSize;
    return filteredTrainingAppsList.slice(start, start + trainingPageSize);
  }, [filteredTrainingAppsList, trainingPage, trainingPageSize]);

  const totalTrainingPages = Math.max(1, Math.ceil(filteredTrainingAppsList.length / trainingPageSize));

  const paginatedActivityApps = useMemo(() => {
    const start = (activityPage - 1) * activityPageSize;
    return displayedActivityApplications.slice(start, start + activityPageSize);
  }, [displayedActivityApplications, activityPage, activityPageSize]);

  const totalActivityPages = Math.max(1, Math.ceil(displayedActivityApplications.length / activityPageSize));

  const readNotificationIds = useMemo(() => {
    return new Set(getReadNotificationIds(user?.email || user?.id));
  }, [user?.email, user?.id]);

  // Registered Members (excluding pure demo superadmin account & obsolete CSV KTA-only seeds)
  const deduplicatedMembers = useMemo(() => {
    const seen = new Map<string, any>();
    (members || []).forEach((m: any) => {
      if (!m || !isValidName(m.namaLengkap || m.nama)) return;
      if (m.id === 'super-admin' || m.email === 'admin@hw.org') return;
      if (String(m.id || '').startsWith('user-csv-') || (m as any).isOfficialCsv) return;

      const emailKey = String(m.email || '').trim().toLowerCase();
      const phoneKey = String(m.noHp || '').replace(/[^0-9]/g, '');
      const key = emailKey || (phoneKey.length >= 7 ? phoneKey : String(m.id || m.namaLengkap).toLowerCase());
      if (!seen.has(key)) {
        seen.set(key, m);
      } else {
        const existing = seen.get(key);
        seen.set(key, {
          ...existing,
          ...m,
          roles: Array.from(new Set([...parseRolesField(existing.roles, existing.role), ...parseRolesField(m.roles, m.role)]))
        });
      }
    });
    return Array.from(seen.values());
  }, [members]);

  const membersWithUpgradeRequests = useMemo(() => {
    return deduplicatedMembers.filter(m => {
      const reqs = Array.isArray(m.upgradeRequests) ? m.upgradeRequests : safeJsonParse(m.upgradeRequests, []);
      if (!Array.isArray(reqs) || reqs.length === 0) return false;
      const safeId = m.id || m.email || m.namaLengkap;
      if (readNotificationIds.has(`admin-upgrade-app-${safeId}`) || readNotificationIds.has('admin-member-all')) return false;
      return true;
    });
  }, [deduplicatedMembers, readNotificationIds]);

  const pendingMembersList = useMemo(() => {
    return deduplicatedMembers.filter(m => {
      if (m.isVerified || m.statusAktivasi === 'Aktif' || m.status === 'approved') return false;
      const safeId = m.id || m.email || m.namaLengkap;
      if (readNotificationIds.has(`admin-mem-app-${safeId}`) || readNotificationIds.has('admin-member-all')) return false;
      return true;
    });
  }, [deduplicatedMembers, readNotificationIds]);

  const MEMBER_GOLONGAN_LIST = [
    'Tunas Athfal',
    'Athfal',
    'Pengenal',
    'Penghela',
    'Penuntun',
    'Dewasa',
  ] as const;

  const normalizeMemberGolongan = (raw: unknown): string => {
    const cleaned = String(raw || '').trim().toLowerCase().replace(/[_-]+/g, ' ').replace(/\s+/g, ' ');
    if (!cleaned) return '';
    if (cleaned.includes('tunas athfal') || cleaned === 'tunasathfal') return 'Tunas Athfal';
    if (cleaned.includes('athfal')) return 'Athfal';
    if (cleaned.includes('pengenal')) return 'Pengenal';
    if (cleaned.includes('penghela')) return 'Penghela';
    if (cleaned.includes('penuntun')) return 'Penuntun';
    if (cleaned.includes('dewasa') || cleaned.includes('pelatih')) return 'Dewasa';
    return '';
  };

  const memberStats = useMemo(() => {
    let aktif = 0;
    let menunggu = 0;
    let upgrade = 0;
    let laki = 0;
    let perempuan = 0;
    const golonganCounts: Record<string, number> = {
      'Tunas Athfal': 0,
      Athfal: 0,
      Pengenal: 0,
      Penghela: 0,
      Penuntun: 0,
      Dewasa: 0,
    };
    let golonganLainnya = 0;

    deduplicatedMembers.forEach(m => {
      if (m.isVerified || m.statusAktivasi === 'Aktif' || m.status === 'approved') aktif++;
      else menunggu++;
      const reqs = Array.isArray(m.upgradeRequests) ? m.upgradeRequests : safeJsonParse(m.upgradeRequests, []);
      if (Array.isArray(reqs) && reqs.length > 0) upgrade++;
      if (String(m.jenisKelamin || '').toUpperCase().startsWith('P')) perempuan++;
      else laki++;

      const normGol = normalizeMemberGolongan(m.golongan);
      if (normGol && Object.prototype.hasOwnProperty.call(golonganCounts, normGol)) {
        golonganCounts[normGol]++;
      } else {
        golonganLainnya++;
      }
    });
    return {
      total: deduplicatedMembers.length,
      aktif,
      menunggu,
      upgrade,
      laki,
      perempuan,
      golonganCounts,
      golonganLainnya,
    };
  }, [deduplicatedMembers]);

  const filteredRegisteredMembers = useMemo(() => {
    const q = safeLower(memberSearchQuery).trim();
    return deduplicatedMembers.filter(m => {
      const rolesArr = parseRolesField(m.roles, m.role).map(r => normalizeTrainingKey(r) || safeLower(r));
      if (memberFilterRole !== 'semua') {
        const targetNorm = normalizeTrainingKey(memberFilterRole) || safeLower(memberFilterRole);
        const matchRole = targetNorm === 'kwarda'
          ? (rolesArr.includes('kwarda') || rolesArr.includes('ptma') || rolesArr.includes('admin_kwarda'))
          : rolesArr.includes(targetNorm);
        if (!matchRole) return false;
      }

      const isAct = Boolean(m.isVerified || m.statusAktivasi === 'Aktif' || m.status === 'approved');
      const reqs = Array.isArray(m.upgradeRequests) ? m.upgradeRequests : safeJsonParse(m.upgradeRequests, []);
      if (memberFilterStatus === 'aktif' && !isAct) return false;
      if (memberFilterStatus === 'menunggu' && isAct) return false;
      if (memberFilterStatus === 'upgrade' && (!Array.isArray(reqs) || reqs.length === 0)) return false;

      if (memberFilterGender !== 'semua') {
        const jk = String(m.jenisKelamin || 'L').toUpperCase().startsWith('P') ? 'P' : 'L';
        if (jk !== memberFilterGender) return false;
      }

      if (memberFilterGolongan !== 'semua') {
        const normGol = normalizeMemberGolongan(m.golongan);
        if (memberFilterGolongan === 'lainnya') {
          if (normGol !== '') return false;
        } else if (normGol !== memberFilterGolongan) {
          return false;
        }
      }

      if (q) {
        const matchSearch =
          safeLower(m.namaLengkap).includes(q) ||
          safeLower(m.email).includes(q) ||
          safeLower(m.noHp).includes(q) ||
          safeLower(m.asalKwarda).includes(q) ||
          safeLower(m.qabilah).includes(q) ||
          safeLower(m.golongan).includes(q) ||
          safeLower((m as any).noKta || (m as any).nomorKta || m.nbm).includes(q);
        if (!matchSearch) return false;
      }
      return true;
    });
  }, [deduplicatedMembers, memberSearchQuery, memberFilterRole, memberFilterStatus, memberFilterGender, memberFilterGolongan]);

  const totalMemberPages = Math.max(1, Math.ceil(filteredRegisteredMembers.length / memberPageSize));
  const paginatedRegisteredMembers = useMemo(() => {
    const start = (memberPage - 1) * memberPageSize;
    return filteredRegisteredMembers.slice(start, start + memberPageSize);
  }, [filteredRegisteredMembers, memberPage, memberPageSize]);

  const pendingTrainingApps = scopedTrainingApps.filter(t => {
    if (!t || !isValidName(t.nama || t.namaLengkap)) return false;
    const s = (t.status || '').toString().trim().toLowerCase();
    const isPending = s === 'pending' || s === 'menunggu' || s === 'diproses' || s === 'belum verifikasi';
    if (!isPending) return false;
    const safeId = t.id || t.email || t.nama || t.namaLengkap;
    if (readNotificationIds.has(`admin-training-app-${safeId}`) || readNotificationIds.has('admin-training-all')) {
      return false;
    }
    return true;
  });

  // Training apps with submitted tasks
  const parseAppTasks = (app: any) => {
    try {
      if (!app?.tugas) return [];
      const parsed = typeof app.tugas === 'string' ? JSON.parse(app.tugas) : app.tugas;
      return Array.isArray(parsed) ? parsed : [parsed];
    } catch (e) {
      return [];
    }
  };

  const submittedTaskApps = scopedTrainingApps.filter(t => {
    if (!t || !isValidName(t.nama || t.namaLengkap)) return false;
    const safeId = t.id || t.email || t.nama || t.namaLengkap;
    if (readNotificationIds.has(`admin-task-app-${safeId}`) || readNotificationIds.has('admin-task-all')) {
      return false;
    }
    const tasks = parseAppTasks(t);
    const hasUngraded = tasks.some((task: any) => {
      const isSubmitted = task.status === 'submitted' || task.submitted;
      const isGraded = task.status === 'graded' || (task.nilai !== undefined && task.nilai !== null && task.nilai !== '' && Number(task.nilai) > 0);
      return isSubmitted && !isGraded;
    });
    return hasUngraded;
  });

  // When admin views Pelatihan or Anggota tab, automatically mark relevant admin notifications as read
  useEffect(() => {
    const userKey = (user?.email || user?.id || '').toLowerCase().trim();
    if (activeTab === 'pelatihan') {
      const allNotifs = buildAllNotifications({ user });
      const trainingAdminNotifs = allNotifs.filter(n => n.id.startsWith('admin-training-app-') || n.id.startsWith('admin-task-app-'));
      if (trainingAdminNotifs.length > 0) {
        markAllNotificationsAsRead(trainingAdminNotifs.map(n => n.id), userKey);
      }
      markNotificationAsRead('admin-training-all', userKey);
      markNotificationAsRead('admin-task-all', userKey);
    } else if (activeTab === 'anggota') {
      const allNotifs = buildAllNotifications({
        user,
        adminData: {
          pendingMembers: pendingMembersList,
          membersWithUpgradeRequests
        }
      });
      const memNotifs = allNotifs.filter(n => n.id.startsWith('admin-mem-app-') || n.id.startsWith('admin-upgrade-app-'));
      if (memNotifs.length > 0) {
        markAllNotificationsAsRead(memNotifs.map(n => n.id), userKey);
      }
      markNotificationAsRead('admin-member-all', userKey);
    }
  }, [activeTab, user?.email, user?.id]);

  // Strict RBAC check: wait for settings/activities load before rejecting potential Pelatih / Asisten Pelatih
  if (isAuthenticated && !isRealAdmin && !isAppointedJayaMatahariTrainer && !isTrainerScopeReady) {
    return <LoadingPage />;
  }

  if (!isAuthenticated || (!isRealAdmin && !isAppointedJayaMatahariTrainer)) {
    return <Navigate to="/" replace />;
  }

  const trainerRoleDisplay = assignedTrainingEntries.some((e) => e.isPelatih) && assignedTrainingEntries.some((e) => e.isAsisten)
    ? 'Pelatih & Asisten Pelatih'
    : assignedTrainingEntries.some((e) => e.isPelatih)
    ? 'Pelatih'
    : 'Asisten Pelatih';

  const adminNavTabs = [
    (!isDiklatAdmin && !isPanduAdmin && !isBendaharaAdmin) && { id: 'anggota', label: 'Anggota', icon: Users, badge: activeTab === 'anggota' ? 0 : (pendingMembersList.length + membersWithUpgradeRequests.length), activeClass: 'bg-gradient-to-br from-emerald-600 to-teal-700 text-white shadow-sm border-transparent', iconClass: 'bg-emerald-50 text-emerald-700 border-emerald-200/70' },
    (!isDiklatAdmin && !isBendaharaAdmin) && { id: 'kegiatan', label: 'Kegiatan', icon: Calendar, activeClass: 'bg-gradient-to-br from-sky-600 to-blue-700 text-white shadow-sm border-transparent', iconClass: 'bg-sky-50 text-sky-700 border-sky-200/70' },
    (!isBendaharaAdmin) && { id: 'pelatihan', label: 'Pelatihan', icon: GraduationCap, badge: activeTab === 'pelatihan' ? 0 : (pendingTrainingApps.length + submittedTaskApps.length), activeClass: 'bg-gradient-to-br from-amber-500 to-orange-600 text-white shadow-sm border-transparent', iconClass: 'bg-amber-50 text-amber-700 border-amber-200/70' },
    (!isPanduAdmin) && { id: 'kwarda-ptma', label: isBendaharaAdmin ? 'Kwarda / PTMA (Keuangan)' : 'Kwarda / PTMA', icon: Building2, activeClass: 'bg-gradient-to-br from-emerald-700 via-teal-700 to-indigo-700 text-white shadow-sm border-transparent', iconClass: 'bg-teal-50 text-teal-700 border-teal-200/70' },
    (!isBendaharaAdmin) && { id: 'skt-hw', label: 'SKT HW', icon: Award, activeClass: 'bg-gradient-to-br from-emerald-600 to-cyan-700 text-white shadow-sm border-transparent', iconClass: 'bg-cyan-50 text-cyan-700 border-cyan-200/70' },
    (!isDiklatAdmin && !isPanduAdmin && !isBendaharaAdmin) && { id: 'materi', label: 'Materi', icon: BookOpen, badge: pendingMemberMateriCount, activeClass: 'bg-gradient-to-br from-teal-600 to-cyan-700 text-white shadow-sm border-transparent', iconClass: 'bg-teal-50 text-teal-700 border-teal-200/70' },
    (!isDiklatAdmin && !isPanduAdmin && !isBendaharaAdmin) && { id: 'artikel', label: 'Artikel / Berita', icon: Newspaper, activeClass: 'bg-gradient-to-br from-emerald-600 to-sky-700 text-white shadow-sm border-transparent', iconClass: 'bg-emerald-50 text-emerald-700 border-emerald-200/70' },
    (!isDiklatAdmin && !isPanduAdmin && !isBendaharaAdmin) && { id: 'e-majalah', label: 'E-Majalah', icon: BookOpen, activeClass: 'bg-gradient-to-br from-emerald-700 to-teal-900 text-white shadow-sm border-transparent', iconClass: 'bg-emerald-50 text-emerald-700 border-emerald-200/70' },
    (!isDiklatAdmin && !isPanduAdmin && !isBendaharaAdmin) && { id: 'pesan-lagu', label: 'Pesanan Lagu', icon: Headphones, badge: newSongRequestsCount, activeClass: 'bg-gradient-to-br from-emerald-700 via-teal-700 to-amber-600 text-white shadow-sm border-transparent', iconClass: 'bg-emerald-50 text-emerald-700 border-emerald-200/70' },
    (!isDiklatAdmin && !isPanduAdmin && !isBendaharaAdmin) && { id: 'e-surat', label: 'E-Surat', icon: Mail, badge: pendingEsuratCount, activeClass: 'bg-gradient-to-br from-emerald-800 via-teal-700 to-amber-600 text-white shadow-sm border-transparent', iconClass: 'bg-emerald-50 text-emerald-700 border-emerald-200/70' },
    (!isDiklatAdmin && !isPanduAdmin && !isBendaharaAdmin) && { id: 'hw-go', label: 'Kelola HW GO', icon: Compass, activeClass: 'bg-gradient-to-br from-emerald-800 via-teal-700 to-amber-500 text-white shadow-sm border-transparent', iconClass: 'bg-emerald-50 text-emerald-700 border-emerald-200/70' },
    (!isDiklatAdmin && !isBendaharaAdmin) && { id: 'konten', label: 'Konten', icon: Layout, activeClass: 'bg-gradient-to-br from-violet-600 to-indigo-700 text-white shadow-sm border-transparent', iconClass: 'bg-violet-50 text-violet-700 border-violet-200/70' },
    (!isDiklatAdmin && !isPanduAdmin && !isBendaharaAdmin) && { id: 'gpt-hw', label: 'GPT HW', icon: Bot, activeClass: 'bg-gradient-to-br from-teal-600 to-sky-700 text-white shadow-sm border-transparent', iconClass: 'bg-sky-50 text-teal-700 border-sky-200/70' },
    (!isDiklatAdmin && !isPanduAdmin && !isBendaharaAdmin) && isSuperAdminAccount && { id: 'admin', label: 'Admin', icon: Shield, activeClass: 'bg-gradient-to-br from-indigo-600 to-blue-800 text-white shadow-sm border-transparent', iconClass: 'bg-indigo-50 text-indigo-700 border-indigo-200/70' },
    (!isDiklatAdmin && !isPanduAdmin && !isBendaharaAdmin) && isSuperAdminAccount && { id: 'pengaturan', label: 'Pengaturan', icon: Settings, activeClass: 'bg-gradient-to-br from-slate-700 to-slate-900 text-white shadow-sm border-transparent', iconClass: 'bg-slate-100 text-slate-700 border-slate-200' },
    { id: 'akun', label: 'Akun Saya', icon: UserIcon, activeClass: 'bg-gradient-to-br from-rose-600 to-pink-700 text-white shadow-sm border-transparent', iconClass: 'bg-rose-50 text-rose-700 border-rose-200/70' }
  ].filter(Boolean) as Array<{ id: string; label: string; icon: any; badge?: number; activeClass: string; iconClass: string }>;

  const headerTitle = isPelatihOnly
    ? 'Dasbor Pengelolaan Pelatihan'
    : isDiklatAdmin
    ? 'Dashboard Admin Diklat'
    : isBendaharaAdmin
    ? 'Dashboard Admin Bendahara'
    : isPanduAdmin
    ? 'Dashboard Admin Pandu'
    : isSuperAdminAccount
    ? 'Dashboard Super Admin'
    : 'Dashboard Admin';

  const headerRoleLabel = isPelatihOnly
    ? `Mode ${trainerRoleDisplay}`
    : isDiklatAdmin
    ? 'Admin Diklat'
    : isBendaharaAdmin
    ? 'Admin Bendahara'
    : isPanduAdmin
    ? 'Admin Pandu'
    : isSuperAdminAccount
    ? 'Super Admin'
    : String(user?.role || 'Admin');

  const canSeeFullOverview = !isPelatihOnly && !isDiklatAdmin && !isPanduAdmin && !isBendaharaAdmin;
  const memberQueueCount = memberStats.menunggu + memberStats.upgrade;
  const trainingQueueCount = pendingTrainingApps.length + submittedTaskApps.length;

  return (
    <div className="w-full max-w-full min-w-0 space-y-4 sm:space-y-5 pb-24 print:pb-0 print:space-y-0">
      {/* Executive Header */}
      <div className="relative overflow-hidden rounded-2xl sm:rounded-3xl bg-gradient-to-br from-slate-950 via-emerald-950 to-teal-950 border border-emerald-800/40 shadow-md p-4 sm:p-6 text-white print:hidden">
        <div className="pointer-events-none absolute inset-x-0 top-0 h-0.5 bg-gradient-to-r from-amber-300/80 via-emerald-400/80 to-teal-300/80" />
        <div className="pointer-events-none absolute -top-20 -right-16 w-64 h-64 rounded-full bg-amber-400/10 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 -left-16 w-60 h-60 rounded-full bg-emerald-400/10 blur-3xl" />

        <div className="relative z-10 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 sm:gap-4 min-w-0 flex-1">
            <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-xl bg-white/10 border border-amber-300/35 flex items-center justify-center text-amber-300 shadow-inner shrink-0">
              <Shield size={22} className="sm:w-6 sm:h-6" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center flex-wrap gap-x-1.5 gap-y-0.5 text-[11px] font-semibold text-emerald-200/90">
                <span className="text-amber-300">{headerRoleLabel}</span>
                <span aria-hidden="true" className="text-white/35">·</span>
                <span className="truncate">Gerakan Kepanduan Hizbul Wathan</span>
              </div>
              <h2 className="text-lg sm:text-2xl font-display font-extrabold text-white tracking-tight leading-snug truncate mt-0.5">
                {headerTitle}
              </h2>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {isPelatihOnly && (
              <div className="hidden sm:flex bg-white/10 p-1 rounded-xl items-center border border-white/15">
                <Link
                  to="/pelatihan"
                  className="px-3 py-1.5 rounded-lg text-[11px] font-bold text-white/80 hover:text-white transition-colors"
                >
                  Mode Anggota
                </Link>
                <span className="px-3 py-1.5 rounded-lg text-[11px] font-bold bg-emerald-600 text-white shadow-xs flex items-center gap-1 cursor-default">
                  <GraduationCap size={13} />
                  Mode {trainerRoleDisplay}
                </span>
              </div>
            )}

            <Link
              to="/"
              title="Ke Beranda"
              className="inline-flex items-center gap-1.5 px-2.5 sm:px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-semibold text-white/95 transition-colors whitespace-nowrap"
            >
              <Layout size={15} className="shrink-0" />
              <span className="hidden sm:inline">Beranda</span>
            </Link>
            <button
              type="button"
              onClick={() => useAuthStore.getState().logout()}
              className="inline-flex items-center gap-1.5 px-2.5 sm:px-3.5 py-2 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-400/30 text-rose-100 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
              title="Keluar"
            >
              <LogOut size={15} className="shrink-0" />
              <span className="hidden sm:inline">Keluar</span>
            </button>
          </div>
        </div>

        {/* Live Executive Overview Strip */}
        {canSeeFullOverview && (
          <div className="relative z-10 mt-4 pt-3.5 border-t border-white/10 grid grid-cols-2 lg:grid-cols-4 gap-2 sm:gap-2.5">
            <button
              type="button"
              onClick={() => { setActiveTab('anggota'); setMemberFilterStatus('semua'); }}
              className="rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 px-3 py-2 text-left transition-colors cursor-pointer"
            >
              <span className="text-[11px] font-medium text-emerald-200/85 block truncate">Total Anggota</span>
              <span className="text-base sm:text-lg font-bold text-white tabular-nums mt-0.5 block">
                {memberStats.total}
              </span>
            </button>

            <button
              type="button"
              onClick={() => { setActiveTab('anggota'); setMemberFilterStatus(memberStats.menunggu > 0 ? 'menunggu' : 'upgrade'); }}
              className="rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 px-3 py-2 text-left transition-colors cursor-pointer"
            >
              <span className="text-[11px] font-medium text-emerald-200/85 block truncate">Antrean Anggota</span>
              <span className={cn(
                "text-base sm:text-lg font-bold tabular-nums mt-0.5 block",
                memberQueueCount > 0 ? "text-amber-300" : "text-white"
              )}>
                {memberQueueCount}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('pelatihan')}
              className="rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 px-3 py-2 text-left transition-colors cursor-pointer"
            >
              <span className="text-[11px] font-medium text-emerald-200/85 block truncate">Peserta Pelatihan</span>
              <span className="text-base sm:text-lg font-bold text-white tabular-nums mt-0.5 block">
                {scopedTrainingApps.length}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('pelatihan')}
              className="rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 px-3 py-2 text-left transition-colors cursor-pointer"
            >
              <span className="text-[11px] font-medium text-emerald-200/85 block truncate">Tugas &amp; Verifikasi</span>
              <span className={cn(
                "text-base sm:text-lg font-bold tabular-nums mt-0.5 block",
                trainingQueueCount > 0 ? "text-amber-300" : "text-white"
              )}>
                {trainingQueueCount}
              </span>
            </button>
          </div>
        )}
      </div>

      {/* Navigation Tabs - Responsive Compact Boxy Menu Grid (Mobile, Tablet & Desktop) */}
      {!isPelatihOnly && (
        <div className="w-full bg-white rounded-2xl sm:rounded-3xl border border-slate-200/80 shadow-xs p-2.5 sm:p-3 print:hidden">
          <div
            className={cn(
              "grid gap-2",
              adminNavTabs.length <= 2
                ? "grid-cols-2"
                : adminNavTabs.length <= 4
                ? "grid-cols-2 sm:grid-cols-4"
                : adminNavTabs.length <= 6
                ? "grid-cols-3 sm:grid-cols-6"
                : "grid-cols-3 sm:grid-cols-4 lg:grid-cols-6"
            )}
          >
            {adminNavTabs.map((tab) => {
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={`admin-tab-${tab.id}`}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={cn(
                    "group relative flex flex-col items-center justify-center gap-1.5 min-h-[68px] sm:min-h-[72px] px-2 py-2.5 rounded-2xl border text-center transition-all cursor-pointer touch-manipulation active:scale-[0.97] min-w-0",
                    isActive
                      ? tab.activeClass
                      : "bg-slate-50/75 hover:bg-white text-slate-700 hover:text-slate-950 border-slate-200/80 hover:border-slate-300 hover:shadow-2xs"
                  )}
                >
                  <span
                    className={cn(
                      "w-8 h-8 rounded-xl border flex items-center justify-center shrink-0 transition-transform duration-150 group-hover:scale-105",
                      isActive
                        ? "bg-white/20 text-white border-white/25"
                        : tab.iconClass
                    )}
                  >
                    <tab.icon size={16} />
                  </span>
                  <span className="text-[11px] sm:text-xs font-bold leading-tight truncate max-w-full px-0.5">
                    {tab.label}
                  </span>
                  {tab.badge && tab.badge > 0 ? (
                    <span className={cn(
                      "absolute top-1.5 right-1.5 min-w-[18px] h-[18px] px-1 rounded-full text-[9px] font-bold tabular-nums flex items-center justify-center leading-none shadow-2xs",
                      isActive ? "bg-amber-300 text-slate-950" : "bg-rose-600 text-white"
                    )}>
                      {tab.badge}
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <AnimatePresence mode="wait">
        <motion.div
          key={activeTab}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -8 }}
          transition={{ duration: 0.16 }}
          className="w-full min-w-0 bg-white rounded-2xl sm:rounded-3xl border border-slate-200/80 shadow-xs overflow-hidden min-h-[400px]"
        >
          {/* ANGGOTA TAB (Pendaftar Aplikasi - Tanpa KTA) */}
          {activeTab === 'anggota' && !isDiklatAdmin && !isPanduAdmin && !isBendaharaAdmin && !isPelatihOnly && (
            <div className="flex flex-col h-full">
              <div className="p-4 sm:p-6 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3.5 bg-slate-50/50">
                <div className="min-w-0">
                  <h3 className="text-base sm:text-lg font-display font-bold text-slate-900">Data Anggota Terdaftar</h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Anggota terdaftar pada aplikasi SATU HW JATENG (tersinkron realtime dengan Google Spreadsheet)
                  </p>
                </div>
                <div className="grid grid-cols-2 sm:flex sm:flex-nowrap items-center gap-2 w-full sm:w-auto sm:shrink-0">
                  <button
                    type="button"
                    onClick={exportMembersToCSV}
                    title="Export CSV"
                    className="justify-center px-3 py-2 min-h-[38px] bg-white hover:bg-slate-50 text-emerald-800 border border-slate-200 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors cursor-pointer"
                  >
                    <FileSpreadsheet size={14} className="shrink-0 text-emerald-700" />
                    <span>Export CSV</span>
                  </button>
                  <button
                    type="button"
                    onClick={exportMembersToPDF}
                    title="Export PDF"
                    className="justify-center px-3 py-2 min-h-[38px] bg-white hover:bg-slate-50 text-rose-700 border border-slate-200 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors cursor-pointer"
                  >
                    <Download size={14} className="shrink-0 text-rose-600" />
                    <span>Export PDF</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleOpenModal(null, 'umum')}
                    className="col-span-2 sm:col-span-1 justify-center px-4 py-2 min-h-[38px] bg-gradient-to-r from-emerald-700 to-teal-700 hover:opacity-95 text-white rounded-xl shadow-xs inline-flex items-center gap-1.5 text-xs font-semibold whitespace-nowrap transition-all cursor-pointer"
                  >
                    <Plus size={15} className="shrink-0" />
                    <span>Tambah Anggota</span>
                  </button>
                </div>
              </div>

              {anggotaHwSyncTargets.length > 0 && (
                <div className="px-5 sm:px-6 py-3.5 bg-amber-50/90 border-b border-amber-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h4 className="text-xs font-black text-amber-950">
                      {anggotaHwSyncTargets.length} Nama &ldquo;Anggota HW&rdquo; Otomatis Dikonversi dari Email
                    </h4>
                    <p className="text-[11px] text-amber-900/80 font-medium mt-0.5">
                      Nama pemilik akun sudah tampil otomatis di tabel (data nama lain tetap dipertahankan). Klik simpan untuk memperbarui permanen di Google Spreadsheet.
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={syncingAnggotaHwNames}
                    onClick={handleSyncAnggotaHwNamesToSheet}
                    className="shrink-0 px-3.5 py-2 bg-amber-600 hover:bg-amber-700 disabled:opacity-60 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-sm transition-colors cursor-pointer"
                  >
                    <RefreshCw size={13} className={syncingAnggotaHwNames ? 'animate-spin' : ''} />
                    {syncingAnggotaHwNames ? 'Menyimpan...' : `Simpan ke Spreadsheet (${anggotaHwSyncTargets.length})`}
                  </button>
                </div>
              )}

              {/* Pending Role Upgrade Queue Banner for Super Admin */}
              {memberStats.upgrade > 0 && (
                <div className="px-5 sm:px-6 py-4 bg-purple-50/90 border-b border-purple-200/80 space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <h4 className="text-xs font-black text-purple-950 uppercase tracking-wider">
                        Pengajuan Akses Role Menunggu Persetujuan Super Admin ({memberStats.upgrade})
                      </h4>
                      <p className="text-[11px] text-purple-800/80 font-medium">
                        Setujui atau tolak pengajuan akses Jati 1, Jati 2, Jari 1, Jawi, Dewan Sugli, atau Kwarda / Qabilah PTMA secara langsung.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => { setMemberFilterStatus('upgrade'); setMemberPage(1); }}
                      className="shrink-0 px-3 py-1.5 bg-purple-600 hover:bg-purple-700 text-white rounded-xl text-[11px] font-bold transition-colors cursor-pointer"
                    >
                      Tampilkan Semua Ajuan
                    </button>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                    {deduplicatedMembers
                      .filter(m => {
                        const reqs = Array.isArray(m.upgradeRequests) ? m.upgradeRequests : safeJsonParse(m.upgradeRequests, []);
                        return Array.isArray(reqs) && reqs.length > 0;
                      })
                      .slice(0, 6)
                      .map((m, idx) => {
                        const reqs: string[] = Array.isArray(m.upgradeRequests) ? m.upgradeRequests : safeJsonParse(m.upgradeRequests, []);
                        const detailsMap: Record<string, any> =
                          m.upgradeRequestDetails && typeof m.upgradeRequestDetails === 'object'
                            ? m.upgradeRequestDetails
                            : safeJsonParse(m.upgradeRequestDetails, {});
                        const canApproveRole = canManageRoles;
                        return (
                          <div key={`pending-upg-${m.id || idx}`} className="bg-white p-3 rounded-2xl border border-purple-200/80 flex flex-col gap-2">
                            <div className="flex items-center justify-between gap-2">
                              <div className="min-w-0">
                                <p className="text-xs font-extrabold text-gray-900 truncate">{m.namaLengkap}</p>
                                <p className="text-[10px] text-gray-500 truncate">{m.asalKwarda || m.email || '-'}</p>
                              </div>
                            </div>
                            <div className="flex flex-col gap-1.5">
                              {reqs.map((reqKey: string) => {
                                const reqDetail = detailsMap?.[reqKey];
                                const reqKta = reqDetail?.noKta || m.noKta || (m as any).nomorKta || m.nbm || '';
                                const rawDocUrl = String(reqDetail?.documentUrl || '').trim();
                                const safeDocUrl = /^https?:\/\//i.test(rawDocUrl) ? rawDocUrl : '';
                                return (
                                  <div key={`${m.id}-q-${reqKey}`} className="flex flex-col gap-1 bg-purple-50 border border-purple-200 px-2.5 py-2 rounded-xl">
                                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                                      <span className="text-[10px] font-black text-purple-900">
                                        {ROLE_LABELS[reqKey] || reqKey}
                                      </span>
                                      <div className="flex items-center gap-1">
                                        {canApproveRole ? (
                                          <>
                                            <button
                                              type="button"
                                              onClick={() => handleApproveUpgradeMember(m, reqKey)}
                                              className="px-2 py-0.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-[10px] font-bold cursor-pointer"
                                            >
                                              Setujui
                                            </button>
                                            <button
                                              type="button"
                                              onClick={() => handleRejectUpgradeMember(m, reqKey)}
                                              className="px-2 py-0.5 bg-rose-500 hover:bg-rose-600 text-white rounded-lg text-[10px] font-bold cursor-pointer"
                                            >
                                              Tolak
                                            </button>
                                          </>
                                        ) : (
                                          <span className="text-[10px] font-semibold text-amber-700">Khusus Admin / Super Admin</span>
                                        )}
                                      </div>
                                    </div>
                                    {(reqKta || safeDocUrl) && (
                                      <div className="flex flex-wrap items-center gap-2 text-[10px] text-slate-600">
                                        {reqKta && (
                                          <span className="font-mono font-bold text-slate-700 bg-white/80 px-1.5 py-0.5 rounded border border-purple-100">
                                            KTA: {reqKta}
                                          </span>
                                        )}
                                        {safeDocUrl && (
                                          <a
                                            href={safeDocUrl}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className="inline-flex items-center gap-1 font-bold text-teal-700 hover:text-teal-900 underline underline-offset-2"
                                          >
                                            Lihat Sertifikat / SK <ExternalLink size={10} />
                                          </a>
                                        )}
                                      </div>
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        );
                      })}
                  </div>
                </div>
              )}

              {/* Stats Grid */}
              <div className="p-4 sm:p-6 border-b border-slate-100 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 sm:gap-3 bg-white">
                <button
                  type="button"
                  onClick={() => { setMemberFilterStatus('semua'); setMemberFilterGender('semua'); setMemberFilterGolongan('semua'); setMemberPage(1); }}
                  className={cn(
                    "p-3 sm:p-3.5 rounded-xl border text-left transition-all cursor-pointer",
                    memberFilterStatus === 'semua' && memberFilterGender === 'semua' && memberFilterGolongan === 'semua'
                      ? "bg-emerald-50/90 border-emerald-400 shadow-xs"
                      : "bg-slate-50/60 border-slate-200/80 hover:border-emerald-200"
                  )}
                >
                  <span className="text-[11px] font-medium text-slate-500 block truncate">Total Anggota</span>
                  <span className="text-xl font-bold text-slate-900 tabular-nums mt-1 block">
                    {isMembersSyncing && memberStats.total === 0 ? <Loader2 size={18} className="animate-spin text-emerald-600 mt-1" /> : memberStats.total}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => { setMemberFilterStatus('aktif'); setMemberFilterGender('semua'); setMemberPage(1); }}
                  className={cn(
                    "p-3 sm:p-3.5 rounded-xl border text-left transition-all cursor-pointer",
                    memberFilterStatus === 'aktif'
                      ? "bg-emerald-50/90 border-emerald-400 shadow-xs"
                      : "bg-slate-50/60 border-slate-200/80 hover:border-emerald-200"
                  )}
                >
                  <span className="text-[11px] font-medium text-emerald-700 block truncate">Aktif / Terverifikasi</span>
                  <span className="text-xl font-bold text-emerald-900 tabular-nums mt-1 block">
                    {isMembersSyncing && memberStats.total === 0 ? '...' : memberStats.aktif}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => { setMemberFilterStatus('menunggu'); setMemberFilterGender('semua'); setMemberPage(1); }}
                  className={cn(
                    "p-3 sm:p-3.5 rounded-xl border text-left transition-all cursor-pointer",
                    memberFilterStatus === 'menunggu'
                      ? "bg-amber-50/90 border-amber-400 shadow-xs"
                      : "bg-slate-50/60 border-slate-200/80 hover:border-amber-200"
                  )}
                >
                  <span className="text-[11px] font-medium text-amber-700 block truncate">Menunggu Verif</span>
                  <span className="text-xl font-bold text-amber-900 tabular-nums mt-1 block">
                    {isMembersSyncing && memberStats.total === 0 ? '...' : memberStats.menunggu}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => { setMemberFilterStatus('upgrade'); setMemberFilterGender('semua'); setMemberPage(1); }}
                  className={cn(
                    "p-3 sm:p-3.5 rounded-xl border text-left transition-all cursor-pointer",
                    memberFilterStatus === 'upgrade'
                      ? "bg-purple-50/90 border-purple-400 shadow-xs"
                      : "bg-slate-50/60 border-slate-200/80 hover:border-purple-200"
                  )}
                >
                  <span className="text-[11px] font-medium text-purple-700 block truncate">Ajuan Upgrade</span>
                  <span className="text-xl font-bold text-purple-900 tabular-nums mt-1 block">
                    {isMembersSyncing && memberStats.total === 0 ? '...' : memberStats.upgrade}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => { setMemberFilterStatus('semua'); setMemberFilterGender(memberFilterGender === 'L' ? 'semua' : 'L'); setMemberPage(1); }}
                  className={cn(
                    "p-3 sm:p-3.5 rounded-xl border text-left transition-all cursor-pointer",
                    memberFilterGender === 'L'
                      ? "bg-sky-50/90 border-sky-400 shadow-xs"
                      : "bg-slate-50/60 border-slate-200/80 hover:border-sky-200"
                  )}
                >
                  <span className="text-[11px] font-medium text-sky-700 block truncate">Pandu Putra (L)</span>
                  <span className="text-xl font-bold text-sky-900 tabular-nums mt-1 block">
                    {isMembersSyncing && memberStats.total === 0 ? '...' : memberStats.laki}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => { setMemberFilterStatus('semua'); setMemberFilterGender(memberFilterGender === 'P' ? 'semua' : 'P'); setMemberPage(1); }}
                  className={cn(
                    "p-3 sm:p-3.5 rounded-xl border text-left transition-all cursor-pointer",
                    memberFilterGender === 'P'
                      ? "bg-rose-50/90 border-rose-400 shadow-xs"
                      : "bg-slate-50/60 border-slate-200/80 hover:border-rose-200"
                  )}
                >
                  <span className="text-[11px] font-medium text-rose-700 block truncate">Pandu Putri (P)</span>
                  <span className="text-xl font-bold text-rose-900 tabular-nums mt-1 block">
                    {isMembersSyncing && memberStats.total === 0 ? '...' : memberStats.perempuan}
                  </span>
                </button>
              </div>

              {/* Statistik & Filter Cepat Golongan Anggota */}
              <div className="px-4 sm:px-6 py-4 border-b border-slate-100 bg-slate-50/40">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    Statistik Golongan Anggota
                  </span>
                  <div className="flex flex-wrap items-center gap-2">
                    {memberStats.golonganLainnya > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setMemberFilterGolongan(memberFilterGolongan === 'lainnya' ? 'semua' : 'lainnya');
                          setMemberPage(1);
                        }}
                        className={cn(
                          "px-2.5 py-1 rounded-lg border text-[11px] font-semibold transition-all cursor-pointer",
                          memberFilterGolongan === 'lainnya'
                            ? "bg-slate-800 text-white border-slate-800"
                            : "bg-white text-slate-600 border-slate-200 hover:border-slate-300"
                        )}
                      >
                        Belum Diisi / Lainnya: {memberStats.golonganLainnya}
                      </button>
                    )}
                    {memberFilterGolongan !== 'semua' && (
                      <button
                        type="button"
                        onClick={() => { setMemberFilterGolongan('semua'); setMemberPage(1); }}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-100 text-emerald-800 hover:bg-emerald-200 text-[11px] font-semibold transition-colors cursor-pointer"
                      >
                        <X size={12} />
                        Reset Golongan
                      </button>
                    )}
                  </div>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 sm:gap-3">
                  {([
                    {
                      key: 'Tunas Athfal',
                      label: 'Tunas Athfal',
                      labelCls: 'text-lime-700',
                      countCls: 'text-lime-950',
                      activeCls: 'bg-lime-50/90 border-lime-400 shadow-xs',
                      hoverCls: 'hover:border-lime-300',
                    },
                    {
                      key: 'Athfal',
                      label: 'Athfal',
                      labelCls: 'text-teal-700',
                      countCls: 'text-teal-950',
                      activeCls: 'bg-teal-50/90 border-teal-400 shadow-xs',
                      hoverCls: 'hover:border-teal-300',
                    },
                    {
                      key: 'Pengenal',
                      label: 'Pengenal',
                      labelCls: 'text-amber-700',
                      countCls: 'text-amber-950',
                      activeCls: 'bg-amber-50/90 border-amber-400 shadow-xs',
                      hoverCls: 'hover:border-amber-300',
                    },
                    {
                      key: 'Penghela',
                      label: 'Penghela',
                      labelCls: 'text-sky-700',
                      countCls: 'text-sky-950',
                      activeCls: 'bg-sky-50/90 border-sky-400 shadow-xs',
                      hoverCls: 'hover:border-sky-300',
                    },
                    {
                      key: 'Penuntun',
                      label: 'Penuntun',
                      labelCls: 'text-indigo-700',
                      countCls: 'text-indigo-950',
                      activeCls: 'bg-indigo-50/90 border-indigo-400 shadow-xs',
                      hoverCls: 'hover:border-indigo-300',
                    },
                    {
                      key: 'Dewasa',
                      label: 'Dewasa',
                      labelCls: 'text-emerald-700',
                      countCls: 'text-emerald-950',
                      activeCls: 'bg-emerald-50/90 border-emerald-400 shadow-xs',
                      hoverCls: 'hover:border-emerald-300',
                    },
                  ] as const).map((gol) => {
                    const count = memberStats.golonganCounts[gol.key] || 0;
                    const pct = memberStats.total > 0 ? ((count / memberStats.total) * 100).toFixed(1) : '0.0';
                    const isActive = memberFilterGolongan === gol.key;
                    return (
                      <button
                        key={gol.key}
                        type="button"
                        onClick={() => {
                          setMemberFilterGolongan(isActive ? 'semua' : gol.key);
                          setMemberPage(1);
                        }}
                        className={cn(
                          "p-3 sm:p-3.5 rounded-xl border text-left transition-all cursor-pointer",
                          isActive
                            ? gol.activeCls
                            : cn("bg-white border-slate-200/80", gol.hoverCls)
                        )}
                      >
                        <div className="flex items-center justify-between gap-1.5">
                          <span className={cn("text-[11px] font-semibold block truncate", gol.labelCls)}>
                            {gol.label}
                          </span>
                          <span className="text-[10px] font-medium text-slate-400 tabular-nums shrink-0">
                            {pct}%
                          </span>
                        </div>
                        <span className={cn("text-xl font-bold tabular-nums mt-1 block", gol.countCls)}>
                          {isMembersSyncing && memberStats.total === 0 ? '...' : count}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Filter & Search Bar */}
              <div className="p-4 sm:p-6 border-b border-slate-100 flex flex-col lg:flex-row gap-2.5 sm:gap-3 items-stretch lg:items-center">
                <div className="relative flex-1 min-w-0">
                  <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" size={16} />
                  <input
                    type="text"
                    placeholder="Cari nama anggota, KTA HW Jateng, email, WhatsApp, Kwarda..."
                    value={memberSearchQuery}
                    onChange={(e) => { setMemberSearchQuery(e.target.value); setMemberPage(1); }}
                    className="w-full pl-10 pr-9 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium focus:bg-white focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/15 outline-none"
                  />
                  {memberSearchQuery && (
                    <button
                      type="button"
                      onClick={() => { setMemberSearchQuery(''); setMemberPage(1); }}
                      aria-label="Hapus pencarian anggota"
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                    >
                      <X size={15} />
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 lg:flex lg:items-center gap-2 shrink-0">
                  <select
                    value={memberFilterGolongan}
                    onChange={(e) => { setMemberFilterGolongan(e.target.value); setMemberPage(1); }}
                    aria-label="Filter Golongan Anggota"
                    className="w-full lg:w-auto min-w-0 px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 outline-none cursor-pointer"
                  >
                    <option value="semua">Semua Golongan</option>
                    {MEMBER_GOLONGAN_LIST.map((gol) => (
                      <option key={gol} value={gol}>
                        {gol} ({memberStats.golonganCounts[gol] || 0})
                      </option>
                    ))}
                    {memberStats.golonganLainnya > 0 && (
                      <option value="lainnya">Belum Diisi / Lainnya ({memberStats.golonganLainnya})</option>
                    )}
                  </select>

                  <select
                    value={memberFilterRole}
                    onChange={(e) => { setMemberFilterRole(e.target.value); setMemberPage(1); }}
                    className="w-full lg:w-auto min-w-0 px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 outline-none cursor-pointer"
                  >
                    <option value="semua">Semua Role</option>
                    <option value="umum">Umum</option>
                    <option value="jati1">Jaya Melati 1 (Jati 1)</option>
                    <option value="jati2">Jaya Melati 2 (Jati 2)</option>
                    <option value="jari1">Jaya Matahari 1 (Jari 1)</option>
                    <option value="jawi">Jaya Pertiwi (Jawi)</option>
                    <option value="sugli">Dewan Sugli</option>
                    <option value="kwarda">Kwarda / PTMA</option>
                  </select>

                  <select
                    value={memberFilterStatus}
                    onChange={(e) => { setMemberFilterStatus(e.target.value as any); setMemberPage(1); }}
                    className="w-full lg:w-auto min-w-0 px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 outline-none cursor-pointer"
                  >
                    <option value="semua">Semua Status</option>
                    <option value="aktif">Aktif / Terverifikasi</option>
                    <option value="menunggu">Menunggu Verifikasi</option>
                    <option value="upgrade">Ajuan Upgrade</option>
                  </select>
                </div>
              </div>

              {/* Bulk Action Bar for Registered Members */}
              {(() => {
                const existingMemberIds = new Set(members.map(m => String(m.id)));
                const activeSelectedMembers = selectedMemberIds.filter(id => existingMemberIds.has(id));
                if (activeSelectedMembers.length === 0) return null;
                return (
                  <div className="mx-5 sm:mx-6 mt-5 bg-emerald-50/90 border border-emerald-200 rounded-2xl p-3.5 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="px-2.5 py-1 rounded-lg bg-emerald-700 text-white font-bold tabular-nums">
                          {activeSelectedMembers.length} anggota dipilih
                        </span>
                        {filteredRegisteredMembers.length > paginatedRegisteredMembers.length && activeSelectedMembers.length < filteredRegisteredMembers.length && (
                          <button
                            type="button"
                            onClick={() => setSelectedMemberIds(filteredRegisteredMembers.map(m => String(m.id)))}
                            className="text-emerald-800 hover:underline font-bold cursor-pointer"
                          >
                            Pilih semua {filteredRegisteredMembers.length} hasil filter
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setSelectedMemberIds([])}
                          className="text-gray-500 hover:text-gray-800 font-semibold cursor-pointer"
                        >
                          Batal Pilih
                        </button>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          disabled={bulkMemberBusy}
                          onClick={() => handleBulkUpdateMembersStatus(true)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-[11px] font-bold cursor-pointer disabled:opacity-50"
                        >
                          <CheckCircle2 size={13} /> Aktifkan
                        </button>
                        <button
                          type="button"
                          disabled={bulkMemberBusy}
                          onClick={() => handleBulkUpdateMembersStatus(false)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-[11px] font-bold cursor-pointer disabled:opacity-50"
                        >
                          <Clock size={13} /> Pending
                        </button>
                        <button
                          type="button"
                          disabled={bulkMemberBusy}
                          onClick={handleBulkDeleteMembers}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-bold cursor-pointer disabled:opacity-50"
                        >
                          <Trash2 size={13} /> Hapus ({activeSelectedMembers.length})
                        </button>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-emerald-200/70 text-xs">
                      <div className="flex items-center gap-1.5">
                        <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-900">
                          <ArrowRightLeft size={13} /> Pindahkan Golongan:
                        </span>
                        <select
                          value={bulkMemberGolongan}
                          onChange={(e) => setBulkMemberGolongan(e.target.value)}
                          className="px-2.5 py-1.5 bg-white border border-emerald-200 rounded-xl text-xs font-semibold text-gray-800 outline-none"
                        >
                          <option value="">-- Pilih Golongan --</option>
                          <option value="Tunas Athfal">Tunas Athfal</option>
                          <option value="Athfal">Athfal</option>
                          <option value="Pengenal">Pengenal</option>
                          <option value="Penghela">Penghela</option>
                          <option value="Penuntun">Penuntun</option>
                          <option value="Dewasa">Dewasa</option>
                        </select>
                        <button
                          type="button"
                          disabled={bulkMemberBusy || !bulkMemberGolongan}
                          onClick={handleBulkMoveMembersGolongan}
                          className="px-3 py-1.5 rounded-xl bg-gray-900 hover:bg-gray-800 text-white text-[11px] font-bold cursor-pointer disabled:opacity-40"
                        >
                          Terapkan
                        </button>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <span className="text-[11px] font-bold text-emerald-900">Tambah Role:</span>
                        <select
                          value={bulkMemberRole}
                          onChange={(e) => setBulkMemberRole(e.target.value)}
                          className="px-2.5 py-1.5 bg-white border border-emerald-200 rounded-xl text-xs font-semibold text-gray-800 outline-none"
                        >
                          <option value="">-- Pilih Role --</option>
                          <option value="umum">Umum</option>
                          <option value="sugli">Dewan Sugli</option>
                          <option value="jati1">Jaya Melati 1</option>
                          <option value="jati2">Jaya Melati 2</option>
                          <option value="jari1">Jaya Matahari 1</option>
                          <option value="jawi">Jaya Pertiwi</option>
                          <option value="kwarda">Kwarda / PTMA</option>
                        </select>
                        <button
                          type="button"
                          disabled={bulkMemberBusy || !bulkMemberRole}
                          onClick={handleBulkAddMembersRole}
                          className="px-3 py-1.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-[11px] font-bold cursor-pointer disabled:opacity-40"
                        >
                          Terapkan
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })()}

              {/* Members Table & Responsive Cards */}
              <div className="p-4 sm:p-6">
                {paginatedRegisteredMembers.length === 0 ? (
                  <div className="py-12 text-center bg-slate-50 rounded-2xl border border-dashed border-slate-200 space-y-2">
                    <Users size={36} className="mx-auto text-slate-300" />
                    <p className="text-xs font-semibold text-slate-500">Tidak ada data anggota yang sesuai dengan filter.</p>
                  </div>
                ) : (
                  <>
                    {/* Mobile & Tablet Member Cards (< lg) */}
                    <div className="lg:hidden space-y-3">
                      <div className="flex items-center justify-between px-3 py-2 bg-slate-50 border border-slate-200/80 rounded-xl text-xs">
                        <label className="inline-flex items-center gap-2 font-semibold text-slate-700 cursor-pointer select-none">
                          <input
                            type="checkbox"
                            checked={
                              paginatedRegisteredMembers.length > 0 &&
                              paginatedRegisteredMembers.every(m => selectedMemberIds.includes(String(m.id)))
                            }
                            onChange={() => {
                              const pageIds = paginatedRegisteredMembers.map(m => String(m.id));
                              const allChecked = pageIds.every(id => selectedMemberIds.includes(id));
                              if (allChecked) {
                                setSelectedMemberIds(prev => prev.filter(id => !pageIds.includes(id)));
                              } else {
                                setSelectedMemberIds(prev => Array.from(new Set([...prev, ...pageIds])));
                              }
                            }}
                            aria-label="Pilih semua anggota di halaman ini"
                            className="w-4 h-4 rounded border-slate-300 text-emerald-700 focus:ring-emerald-600 cursor-pointer accent-emerald-700"
                          />
                          <span>Pilih halaman ini ({paginatedRegisteredMembers.length})</span>
                        </label>
                        <span className="text-[11px] font-medium text-slate-500 tabular-nums">
                          {filteredRegisteredMembers.length} anggota
                        </span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {paginatedRegisteredMembers.map((m, idx) => {
                          const rolesArr = parseRolesField(m.roles, m.role);
                          const upgradeReqs: string[] = Array.isArray(m.upgradeRequests)
                            ? m.upgradeRequests
                            : safeJsonParse(m.upgradeRequests, []);
                          const isAct = Boolean(m.isVerified || m.statusAktivasi === 'Aktif' || m.status === 'approved');
                          const waDigits = buildWaDigits(m.noHp);
                          const mId = String(m.id);
                          const isMemberSelected = selectedMemberIds.includes(mId);
                          const ktaVal = (m as any).noKta || (m as any).nomorKta || m.nbm;

                          return (
                            <div
                              key={`mem-card-${m.id || idx}`}
                              className={cn(
                                "rounded-xl border p-3.5 space-y-3 transition-colors",
                                isMemberSelected ? "bg-emerald-50/50 border-emerald-300 shadow-xs" : "bg-white border-slate-200/80 shadow-2xs"
                              )}
                            >
                              <div className="flex items-start justify-between gap-2.5">
                                <div className="flex items-start gap-2.5 min-w-0 flex-1">
                                  <input
                                    type="checkbox"
                                    checked={isMemberSelected}
                                    onChange={() =>
                                      setSelectedMemberIds(prev =>
                                        prev.includes(mId) ? prev.filter(x => x !== mId) : [...prev, mId]
                                      )
                                    }
                                    aria-label={`Pilih ${m.namaLengkap || 'anggota'}`}
                                    className="w-4 h-4 mt-1 rounded border-slate-300 text-emerald-700 focus:ring-emerald-600 cursor-pointer accent-emerald-700 shrink-0"
                                  />
                                  <div className="w-10 h-10 rounded-xl bg-emerald-100 text-emerald-800 flex items-center justify-center font-bold shrink-0 overflow-hidden border border-emerald-200/60">
                                    <SmartAvatarImg
                                      src={m.photo}
                                      alt={m.namaLengkap || 'Anggota'}
                                      fallback={(m.namaLengkap || 'A').charAt(0).toUpperCase()}
                                    />
                                  </div>
                                  <div className="min-w-0 flex-1">
                                    <p className="text-xs font-bold text-slate-900 truncate">{m.namaLengkap}</p>
                                    <p className="text-[11px] text-slate-500 truncate">{m.email || '-'}</p>
                                    {ktaVal && (
                                      <p className="text-[10px] font-mono text-teal-700 font-semibold tabular-nums truncate">
                                        KTA: {ktaVal}
                                      </p>
                                    )}
                                  </div>
                                </div>

                                <button
                                  type="button"
                                  onClick={() => handleToggleVerifyMember(m)}
                                  className={cn(
                                    "px-2.5 py-1 rounded-lg text-[10px] font-bold uppercase tracking-wider flex items-center gap-1 transition-colors cursor-pointer shrink-0",
                                    isAct
                                      ? "bg-emerald-50 text-emerald-800 border border-emerald-200 hover:bg-emerald-100"
                                      : "bg-amber-50 text-amber-800 border border-amber-200 hover:bg-amber-100"
                                  )}
                                >
                                  {isAct ? <CheckCircle2 size={11} /> : <AlertCircle size={11} />}
                                  <span>{isAct ? 'Aktif' : 'Menunggu'}</span>
                                </button>
                              </div>

                              <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-100 text-[11px]">
                                <div className="min-w-0">
                                  <span className="text-[10px] font-semibold uppercase text-slate-400 block">Kontak &amp; Asal</span>
                                  {waDigits ? (
                                    <a
                                      href={`https://wa.me/${waDigits}`}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="inline-flex items-center gap-1 text-emerald-700 hover:underline font-mono font-semibold mt-0.5"
                                    >
                                      <MessageCircle size={11} className="shrink-0" />
                                      <span className="truncate">{m.noHp}</span>
                                    </a>
                                  ) : (
                                    <span className="text-slate-400">-</span>
                                  )}
                                  <p className="text-slate-600 truncate">{m.asalKwarda || '-'}</p>
                                  {m.qabilah && <p className="text-[10px] text-slate-400 truncate">{m.qabilah}</p>}
                                </div>
                                <div className="min-w-0">
                                  <span className="text-[10px] font-semibold uppercase text-slate-400 block">Golongan &amp; Role</span>
                                  <p className="font-semibold text-slate-800 mt-0.5 truncate">
                                    {m.golongan || '-'} · {String(m.jenisKelamin || 'L').toUpperCase().startsWith('P') ? 'Putri' : 'Putra'}
                                  </p>
                                  <div className="flex flex-wrap gap-1 mt-1">
                                    {rolesArr.map((r: string) => (
                                      <span key={`${m.id}-mrole-${r}`} className="px-1.5 py-0.5 bg-slate-100 text-slate-700 rounded text-[10px] font-semibold">
                                        {ROLE_LABELS[r] || r}
                                      </span>
                                    ))}
                                  </div>
                                </div>
                              </div>

                              {Array.isArray(upgradeReqs) && upgradeReqs.length > 0 && (
                                <div className="space-y-1 pt-1">
                                  {upgradeReqs.map((reqKey: string) => {
                                    const canApproveRole = canManageRoles;
                                    const detailsMap: Record<string, any> =
                                      m.upgradeRequestDetails && typeof m.upgradeRequestDetails === 'object'
                                        ? m.upgradeRequestDetails
                                        : safeJsonParse(m.upgradeRequestDetails, {});
                                    const reqDetail = detailsMap?.[reqKey];
                                    const rawDocUrl = String(reqDetail?.documentUrl || '').trim();
                                    const safeDocUrl = /^https?:\/\//i.test(rawDocUrl) ? rawDocUrl : '';
                                    return (
                                      <div key={`${m.id}-mupg-${reqKey}`} className="flex items-center justify-between gap-2 bg-purple-50 border border-purple-200 px-2.5 py-1.5 rounded-lg text-[10px]">
                                        <div className="min-w-0">
                                          <span className="font-bold text-purple-900 block truncate">Ajuan: {ROLE_LABELS[reqKey] || reqKey}</span>
                                          {safeDocUrl && (
                                            <a href={safeDocUrl} target="_blank" rel="noopener noreferrer" className="text-teal-700 underline font-semibold inline-flex items-center gap-0.5">
                                              Sertifikat / SK <ExternalLink size={9} />
                                            </a>
                                          )}
                                        </div>
                                        {canApproveRole && (
                                          <div className="flex items-center gap-1 shrink-0">
                                            <button type="button" onClick={() => handleApproveUpgradeMember(m, reqKey)} className="px-2 py-1 bg-emerald-600 text-white rounded text-[10px] font-semibold cursor-pointer">
                                              Setujui
                                            </button>
                                            <button type="button" onClick={() => handleRejectUpgradeMember(m, reqKey)} className="px-2 py-1 bg-rose-600 text-white rounded text-[10px] font-semibold cursor-pointer">
                                              Tolak
                                            </button>
                                          </div>
                                        )}
                                      </div>
                                    );
                                  })}
                                </div>
                              )}

                              <div className="grid grid-cols-2 gap-1.5 pt-2 border-t border-slate-100">
                                <button
                                  type="button"
                                  onClick={() => handleOpenMemberDashboard(m)}
                                  className="col-span-2 min-h-[38px] inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-600 text-emerald-800 hover:text-white border border-emerald-200/80 text-xs font-bold cursor-pointer transition-colors"
                                >
                                  <Eye size={14} />
                                  <span>Buka Dasbor Anggota</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleOpenModal(m)}
                                  className="min-h-[38px] inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-50 hover:bg-emerald-50 text-slate-700 hover:text-emerald-800 border border-slate-200/80 text-xs font-semibold cursor-pointer transition-colors"
                                >
                                  <Edit2 size={13} />
                                  <span>Edit Anggota</span>
                                </button>
                                {m.id !== user?.id ? (
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteMember(m.id)}
                                    className="min-h-[38px] inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-50/70 hover:bg-rose-100 text-rose-700 border border-rose-200/70 text-xs font-semibold cursor-pointer transition-colors"
                                  >
                                    <Trash2 size={13} />
                                    <span>Hapus</span>
                                  </button>
                                ) : (
                                  <span className="min-h-[38px] inline-flex items-center justify-center px-3 py-1.5 rounded-lg bg-slate-50 text-slate-400 border border-slate-100 text-[11px] font-medium">
                                    Akun Aktif
                                  </span>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    {/* Desktop Members Table (>= lg) */}
                    <div className="hidden lg:block overflow-x-auto">
                      <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-gray-100 text-[10px] font-black text-gray-400 uppercase tracking-wider">
                          <th className="py-3 pl-3 pr-2 w-10">
                            <input
                              type="checkbox"
                              checked={
                                paginatedRegisteredMembers.length > 0 &&
                                paginatedRegisteredMembers.every(m => selectedMemberIds.includes(String(m.id)))
                              }
                              onChange={() => {
                                const pageIds = paginatedRegisteredMembers.map(m => String(m.id));
                                const allChecked = pageIds.every(id => selectedMemberIds.includes(id));
                                if (allChecked) {
                                  setSelectedMemberIds(prev => prev.filter(id => !pageIds.includes(id)));
                                } else {
                                  setSelectedMemberIds(prev => Array.from(new Set([...prev, ...pageIds])));
                                }
                              }}
                              aria-label="Pilih semua anggota di halaman ini"
                              className="w-4 h-4 rounded border-gray-300 text-emerald-700 focus:ring-emerald-600 cursor-pointer accent-emerald-700"
                            />
                          </th>
                          <th className="py-3 px-3">Anggota</th>
                          <th className="py-3 px-3">WhatsApp &amp; Asal</th>
                          <th className="py-3 px-3">Golongan</th>
                          <th className="py-3 px-3">Hak Akses / Role</th>
                          <th className="py-3 px-3">Status &amp; Ajuan</th>
                          <th className="py-3 px-3 text-right">Aksi</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100 text-xs">
                        {paginatedRegisteredMembers.map((m, idx) => {
                          const rolesArr = parseRolesField(m.roles, m.role);
                          const upgradeReqs: string[] = Array.isArray(m.upgradeRequests)
                            ? m.upgradeRequests
                            : safeJsonParse(m.upgradeRequests, []);
                          const isAct = Boolean(m.isVerified || m.statusAktivasi === 'Aktif' || m.status === 'approved');
                          const waDigits = buildWaDigits(m.noHp);
                          const mId = String(m.id);
                          const isMemberSelected = selectedMemberIds.includes(mId);

                          return (
                            <tr key={`mem-row-${m.id || idx}`} className={`${isMemberSelected ? 'bg-emerald-50/50' : 'hover:bg-emerald-50/30'} transition-colors`}>
                              <td className="py-3.5 pl-3 pr-2">
                                <input
                                  type="checkbox"
                                  checked={isMemberSelected}
                                  onChange={() =>
                                    setSelectedMemberIds(prev =>
                                      prev.includes(mId) ? prev.filter(x => x !== mId) : [...prev, mId]
                                    )
                                  }
                                  aria-label={`Pilih ${m.namaLengkap || 'anggota'}`}
                                  className="w-4 h-4 rounded border-gray-300 text-emerald-700 focus:ring-emerald-600 cursor-pointer accent-emerald-700"
                                />
                              </td>
                              <td className="py-3.5 px-3">
                                <div className="flex items-center gap-3 min-w-[180px]">
                                  <div className="w-10 h-10 rounded-xl bg-emerald-100 text-emerald-800 flex items-center justify-center font-black shrink-0 overflow-hidden border border-emerald-200/60">
                                    <SmartAvatarImg
                                      src={m.photo}
                                      alt={m.namaLengkap || 'Anggota'}
                                      fallback={(m.namaLengkap || 'A').charAt(0).toUpperCase()}
                                    />
                                  </div>
                                  <div className="min-w-0">
                                    <p className="font-bold text-gray-900 truncate max-w-[200px]">{m.namaLengkap}</p>
                                    <p className="text-[11px] text-gray-500 truncate max-w-[200px]">{m.email || '-'}</p>
                                    {((m as any).noKta || (m as any).nomorKta || m.nbm) && (
                                      <span className="text-[10px] font-mono text-teal-700 font-bold">
                                        KTA HW Jateng: {(m as any).noKta || (m as any).nomorKta || m.nbm}
                                      </span>
                                    )}
                                  </div>
                                </div>
                              </td>
                              <td className="py-3.5 px-3">
                                <div className="space-y-0.5 min-w-[160px]">
                                  {waDigits ? (
                                    <a
                                      href={`https://wa.me/${waDigits}`}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="inline-flex items-center gap-1 text-emerald-700 hover:underline font-semibold"
                                    >
                                      <MessageCircle size={12} /> {m.noHp}
                                    </a>
                                  ) : (
                                    <span className="text-gray-400">-</span>
                                  )}
                                  <p className="text-[11px] text-gray-600 truncate max-w-[190px]">
                                    {m.asalKwarda || '-'}
                                  </p>
                                  {m.qabilah && (
                                    <p className="text-[10px] text-gray-400 truncate max-w-[190px]">
                                      {m.qabilah}
                                    </p>
                                  )}
                                </div>
                              </td>
                              <td className="py-3.5 px-3">
                                <div className="space-y-1">
                                  <span className="px-2 py-0.5 bg-slate-100 text-slate-700 rounded-md text-[10px] font-bold">
                                    {m.golongan || '-'}
                                  </span>
                                  <span className="block text-[10px] text-gray-400">
                                    {String(m.jenisKelamin || 'L').toUpperCase().startsWith('P') ? 'Putri (P)' : 'Putra (L)'}
                                  </span>
                                </div>
                              </td>
                              <td className="py-3.5 px-3">
                                <div className="flex flex-wrap gap-1 max-w-[200px]">
                                  {rolesArr.map((r: string) => (
                                    <span key={`${m.id}-role-${r}`} className="px-2 py-0.5 bg-emerald-50 text-emerald-800 border border-emerald-200/70 rounded-md text-[10px] font-bold">
                                      {ROLE_LABELS[r] || r}
                                    </span>
                                  ))}
                                </div>
                              </td>
                              <td className="py-3.5 px-3">
                                <div className="space-y-1.5">
                                  <button
                                    type="button"
                                    onClick={() => handleToggleVerifyMember(m)}
                                    className={cn(
                                      "px-2.5 py-1 rounded-lg text-[10px] font-black uppercase tracking-wider flex items-center gap-1 transition-all cursor-pointer",
                                      isAct
                                        ? "bg-emerald-100 text-emerald-800 hover:bg-emerald-200"
                                        : "bg-amber-100 text-amber-800 hover:bg-amber-200"
                                    )}
                                    title="Klik untuk ubah status aktif"
                                  >
                                    {isAct ? <CheckCircle2 size={12} /> : <AlertCircle size={12} />}
                                    {isAct ? 'Aktif' : 'Menunggu'}
                                  </button>

                                  {Array.isArray(upgradeReqs) && upgradeReqs.length > 0 && (
                                    <div className="flex flex-col gap-1">
                                      {upgradeReqs.map((reqKey: string) => {
                                        const canApproveRole = canManageRoles;
                                        const detailsMap: Record<string, any> =
                                          m.upgradeRequestDetails && typeof m.upgradeRequestDetails === 'object'
                                            ? m.upgradeRequestDetails
                                            : safeJsonParse(m.upgradeRequestDetails, {});
                                        const reqDetail = detailsMap?.[reqKey];
                                        const rawDocUrl = String(reqDetail?.documentUrl || '').trim();
                                        const safeDocUrl = /^https?:\/\//i.test(rawDocUrl) ? rawDocUrl : '';
                                        return (
                                          <div key={`${m.id}-upg-${reqKey}`} className="flex flex-col gap-0.5 bg-purple-50 border border-purple-200 px-2 py-1 rounded-lg">
                                            <div className="flex items-center gap-1">
                                              <span className="text-[10px] font-bold text-purple-800">
                                                Ajuan: {ROLE_LABELS[reqKey] || reqKey}
                                              </span>
                                              {canApproveRole ? (
                                                <>
                                                  <button
                                                    type="button"
                                                    onClick={() => handleApproveUpgradeMember(m, reqKey)}
                                                    className="p-0.5 bg-emerald-600 text-white rounded hover:bg-emerald-700 cursor-pointer"
                                                    title="Setujui Pengajuan Role (Admin / Super Admin)"
                                                  >
                                                    <Check size={10} />
                                                  </button>
                                                  <button
                                                    type="button"
                                                    onClick={() => handleRejectUpgradeMember(m, reqKey)}
                                                    className="p-0.5 bg-rose-600 text-white rounded hover:bg-rose-700 cursor-pointer"
                                                    title="Tolak Pengajuan Role (Admin / Super Admin)"
                                                  >
                                                    <X size={10} />
                                                  </button>
                                                </>
                                              ) : (
                                                <span className="text-[9px] font-bold text-amber-700">(ACC Admin / Super Admin)</span>
                                              )}
                                            </div>
                                            {safeDocUrl && (
                                              <a
                                                href={safeDocUrl}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                className="inline-flex items-center gap-1 text-[9px] font-bold text-teal-700 hover:text-teal-900 underline"
                                              >
                                                Link Sertifikat / SK <ExternalLink size={9} />
                                              </a>
                                            )}
                                          </div>
                                        );
                                      })}
                                    </div>
                                  )}
                                </div>
                              </td>
                              <td className="py-3.5 px-3 text-right">
                                <div className="flex items-center justify-end gap-1">
                                  <button
                                    type="button"
                                    onClick={() => handleOpenMemberDashboard(m)}
                                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-600 text-emerald-700 hover:text-white border border-emerald-200/80 text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap"
                                    title={`Buka tampilan dasbor anggota (${m.namaLengkap || 'Anggota'})`}
                                  >
                                    <Eye size={14} className="shrink-0" />
                                    <span>Dasbor</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleOpenModal(m)}
                                    className="p-2 text-gray-500 hover:text-emerald-700 hover:bg-emerald-50 rounded-xl transition-colors cursor-pointer"
                                    title="Edit Anggota"
                                  >
                                    <Edit2 size={15} />
                                  </button>
                                  {m.id !== user?.id && (
                                    <button
                                      type="button"
                                      onClick={() => handleDeleteMember(m.id)}
                                      className="p-2 text-gray-500 hover:text-rose-600 hover:bg-rose-50 rounded-xl transition-colors cursor-pointer"
                                      title="Hapus Anggota"
                                    >
                                      <Trash2 size={15} />
                                    </button>
                                  )}
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                    </div>
                  </>
                )}

                {totalMemberPages > 1 && (
                  <div className="mt-5 pt-4 border-t border-slate-100 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs">
                    <span className="text-slate-500 font-medium tabular-nums">
                      Menampilkan {(memberPage - 1) * memberPageSize + 1} - {Math.min(memberPage * memberPageSize, filteredRegisteredMembers.length)} dari {filteredRegisteredMembers.length} anggota
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={memberPage <= 1}
                        onClick={() => setMemberPage(p => Math.max(1, p - 1))}
                        className="p-2 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
                      >
                        <ChevronLeft size={15} />
                      </button>
                      <span className="px-3 py-1.5 bg-slate-100 rounded-xl font-bold text-slate-700 tabular-nums">
                        {memberPage} / {totalMemberPages}
                      </span>
                      <button
                        type="button"
                        disabled={memberPage >= totalMemberPages}
                        onClick={() => setMemberPage(p => Math.min(totalMemberPages, p + 1))}
                        className="p-2 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
                      >
                        <ChevronRight size={15} />
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* MATERI TAB */}
          {activeTab === 'materi' && !isDiklatAdmin && !isPanduAdmin && !isBendaharaAdmin && !isPelatihOnly && (
            <div className="flex flex-col h-full">
              {/* Executive Section Header */}
              <div className="px-4 py-4 sm:px-6 sm:py-5 border-b border-slate-200/80 bg-gradient-to-br from-slate-50/90 via-white to-emerald-50/35 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 text-xs font-medium text-emerald-700 mb-1 flex-wrap">
                    <span>Kurikulum &amp; Bank Materi</span>
                    <span aria-hidden="true" className="text-slate-300">·</span>
                    <span className="text-slate-500 tabular-nums">{materiList.length} Materi Aktif</span>
                    {pendingMemberMateriCount > 0 && (
                      <>
                        <span aria-hidden="true" className="text-slate-300">·</span>
                        <span className="text-orange-700 font-bold tabular-nums">
                          {pendingMemberMateriCount} Kiriman Anggota Menunggu Review
                        </span>
                      </>
                    )}
                    {kwardaMateriBank.filter(item => item.approvalStatus === 'pending').length > 0 && (
                      <>
                        <span aria-hidden="true" className="text-slate-300">·</span>
                        <span className="text-amber-700 font-semibold tabular-nums">
                          {kwardaMateriBank.filter(item => item.approvalStatus === 'pending').length} Bank Kwarda Menunggu Persetujuan
                        </span>
                      </>
                    )}
                  </div>
                  <h3 className="text-lg sm:text-xl font-display font-extrabold text-slate-900 tracking-tight">
                    Manajemen Materi
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5 max-w-2xl">
                    Kelola silabus resmi jenjang Jaya Melati, Jaya Matahari, Jari, Jawi, Dewan Sugli, serta repositori Kwarda &amp; PTMA.
                  </p>
                </div>

                <div className="grid grid-cols-2 sm:flex sm:items-center gap-2.5 w-full lg:w-auto shrink-0">
                  {isRealAdmin && (
                    <button
                      type="button"
                      onClick={handleDeepScanMateri}
                      disabled={isScanningMateri}
                      className="min-h-[42px] px-3.5 sm:px-4 py-2 bg-white hover:bg-slate-50 text-slate-800 border border-slate-200/90 hover:border-slate-300 rounded-xl shadow-xs flex items-center justify-center gap-2 text-xs font-semibold transition-all cursor-pointer disabled:opacity-50 whitespace-nowrap"
                      title="Deteksi seluruh materi yang tersimpan di Spreadsheet, Kwarda, PTMA, dan kurikulum standar"
                    >
                      <Eye size={15} className={`text-emerald-700 shrink-0 ${isScanningMateri ? 'animate-spin' : ''}`} />
                      <span className="truncate">{isScanningMateri ? 'Mendeteksi...' : 'Deteksi Materi'}</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => handleOpenMateriModal()}
                    className={`min-h-[42px] px-4 sm:px-5 py-2 bg-gradient-to-r from-emerald-700 via-teal-700 to-emerald-800 hover:from-emerald-800 hover:to-teal-800 text-white rounded-xl shadow-sm shadow-emerald-900/15 flex items-center justify-center gap-2 text-xs font-semibold active:scale-[0.98] transition-all cursor-pointer whitespace-nowrap ${!isRealAdmin ? 'col-span-2 sm:col-span-1' : ''}`}
                  >
                    <Plus size={16} className="shrink-0" />
                    <span>Buat Materi</span>
                  </button>
                </div>
              </div>

              {/* MATERI MENUNGGU PERSETUJUAN — Kiriman Anggota (PALING ATAS sebelum daftar kategori & katalog) */}
              <AdminMaterialReviewSection
                onPendingCountChange={setPendingMemberMateriCount}
                onCatalogPublished={(published) => {
                  if (published) {
                    setMateriList((prev) => {
                      const idx = prev.findIndex((m) => m.id === published.id);
                      if (idx !== -1) {
                        const copy = [...prev];
                        copy[idx] = published;
                        return copy;
                      }
                      return [published, ...prev];
                    });
                  }
                  sheetsService.getMateri('admin').then((data) => {
                    if (Array.isArray(data)) setMateriList(data);
                  }).catch(() => {});
                }}
              />

              {(() => {
                const isKwardaTab = materiFilter === 'kwarda';
                const materiTabs = [
                  { key: 'semua', label: 'Semua' },
                  { key: 'umum', label: 'Umum' },
                  { key: 'umum_pandu', label: 'Umum Pandu' },
                  { key: 'jati1', label: 'Jati 1' },
                  { key: 'jati2', label: 'Jati 2' },
                  { key: 'jari1', label: 'Jari 1' },
                  { key: 'jawi', label: 'Jawi' },
                  { key: 'sugli', label: 'Dewan Sugli' },
                  { key: 'kwarda', label: 'Kwarda / PTMA' }
                ];

                const getTabCount = (tabKey: string) => {
                  const f = normalizeTrainingKey(tabKey) || safeLower(tabKey).replace(/\s+/g, '');
                  if (f === 'semua') return materiList.length;
                  return materiList.filter(m => {
                    if (f === 'kwarda' && (m.source === 'kwarda_ptma' || m.orgCode)) return false;
                    const kat = normalizeTrainingKey(m.kategori) || safeLower(m.kategori).replace(/\s+/g, '');
                    return f === 'umum' ? kat === 'umum' : f === 'kwarda' ? (kat === 'kwarda' || kat === 'ptma') : kat === f;
                  }).length;
                };

                const filteredAdminMateri = materiList.filter(m => {
                  const kat = normalizeTrainingKey(m.kategori) || safeLower(m.kategori).replace(/\s+/g, '');
                  const f = normalizeTrainingKey(materiFilter) || safeLower(materiFilter).replace(/\s+/g, '');
                  // Pada tab Kwarda/ PTMA, grid atas khusus menampilkan materi yang diinput oleh Admin;
                  // materi buatan Kwarda/ PTMA ditampilkan di seksi "Bank Materi & Arsip Kwarda/ PTMA" di bawahnya.
                  if (isKwardaTab && (m.source === 'kwarda_ptma' || m.orgCode)) {
                    return false;
                  }
                  const matchFilter =
                    f === 'semua' ||
                    (f === 'umum' ? kat === 'umum' : f === 'kwarda' ? (kat === 'kwarda' || kat === 'ptma') : kat === f);
                  const q = safeLower(materiSearch).trim();
                  const matchSearch = !q ||
                    safeLower(m.judul).includes(q) ||
                    safeLower(m.konten).includes(q) ||
                    safeLower(m.pemateri || '').includes(q) ||
                    safeLower(m.orgCode || '').includes(q) ||
                    safeLower(m.kategoriMateri || '').includes(q);
                  return matchFilter && matchSearch;
                });

                const activeTabLabel = materiTabs.find(t => t.key === materiFilter)?.label || 'Semua';

                return (
                  <>
                    {/* Segmented Category Dock & Search */}
                    <div className="px-4 py-3.5 sm:px-6 sm:py-4 border-b border-slate-100 bg-white space-y-3">
                      <div
                        role="tablist"
                        aria-label="Filter Kategori Materi"
                        className="grid grid-cols-3 sm:flex sm:flex-wrap gap-1 p-1.5 bg-slate-100/90 rounded-2xl border border-slate-200/75"
                      >
                        {materiTabs.map((tab) => {
                          const isActive = materiFilter === tab.key;
                          const pendingKwardaCount = tab.key === 'kwarda'
                            ? kwardaMateriBank.filter(item => item.approvalStatus === 'pending').length
                            : 0;
                          const tabCount = getTabCount(tab.key);
                          return (
                            <button
                              key={tab.key}
                              type="button"
                              role="tab"
                              aria-selected={isActive}
                              onClick={() => setMateriFilter(tab.key)}
                              className={`min-h-[38px] inline-flex items-center justify-center gap-1.5 px-2 sm:px-3.5 py-1.5 rounded-xl text-[11px] sm:text-xs font-semibold transition-all cursor-pointer whitespace-nowrap ${
                                isActive
                                  ? 'bg-slate-900 text-white shadow-xs'
                                  : 'text-slate-600 hover:text-slate-900 hover:bg-white/75'
                              }`}
                            >
                              <span className="truncate">{tab.label}</span>
                              {pendingKwardaCount > 0 ? (
                                <span
                                  className={`px-1.5 py-0.5 rounded-md text-[10px] font-bold tabular-nums leading-none ${
                                    isActive ? 'bg-amber-400 text-amber-950' : 'bg-amber-100 text-amber-800'
                                  }`}
                                >
                                  {pendingKwardaCount}
                                </span>
                              ) : (
                                <span
                                  className={`text-[10px] tabular-nums hidden sm:inline ${
                                    isActive ? 'text-emerald-300 font-semibold' : 'text-slate-400 font-medium'
                                  }`}
                                >
                                  {tabCount}
                                </span>
                              )}
                            </button>
                          );
                        })}
                      </div>

                      <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 sm:justify-between">
                        <div className="relative flex-1">
                          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" size={16} />
                          <input
                            type="text"
                            placeholder="Cari judul materi, silabus, pemateri, atau qabilah..."
                            value={materiSearch || ''}
                            onChange={(e) => setMateriSearch(e.target.value)}
                            className="w-full bg-slate-50/80 focus:bg-white border border-slate-200/90 focus:ring-4 focus:ring-emerald-600/10 focus:border-emerald-600 rounded-xl py-2.5 pl-10 pr-10 text-xs sm:text-sm text-slate-800 placeholder:text-slate-400 font-medium transition-colors"
                          />
                          {materiSearch && (
                            <button
                              type="button"
                              onClick={() => setMateriSearch('')}
                              aria-label="Hapus pencarian materi"
                              className="absolute right-2 top-1/2 -translate-y-1/2 w-7 h-7 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 flex items-center justify-center transition-colors cursor-pointer"
                            >
                              <X size={15} />
                            </button>
                          )}
                        </div>
                        <div className="flex items-center justify-between sm:justify-end gap-2 text-xs text-slate-500 px-1 shrink-0 tabular-nums">
                          <span>
                            Menampilkan <strong className="text-slate-800 font-semibold">{filteredAdminMateri.length}</strong> materi
                          </span>
                          <span aria-hidden="true" className="text-slate-300">·</span>
                          <span className="text-emerald-700 font-semibold">{activeTabLabel}</span>
                        </div>
                      </div>
                    </div>

                    {isKwardaTab && (
                      <div className="px-4 sm:px-6 pt-5 pb-1 flex items-center justify-between gap-2 flex-wrap">
                        <div>
                          <h4 className="text-sm font-display font-bold text-slate-900">
                            Materi Role Kwarda / PTMA (Input Admin)
                          </h4>
                          <p className="text-xs text-slate-500 mt-0.5">
                            Materi resmi yang diinput langsung oleh Admin dan otomatis tayang untuk pemegang role Kwarda / PTMA.
                          </p>
                        </div>
                        <span className="text-xs font-semibold text-emerald-700 tabular-nums">
                          {filteredAdminMateri.length} Materi Admin
                        </span>
                      </div>
                    )}

                    <div className="p-4 sm:p-6 grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3.5 sm:gap-4">
                      {filteredAdminMateri.map((m, i) => {
                        const categoryLabel = (() => {
                          const nk = normalizeTrainingKey(m.kategori) || safeLower(m.kategori);
                          if (nk === 'umum') return 'Umum';
                          if (nk === 'umum_pandu') return 'Umum Pandu';
                          if (nk === 'jati1') return 'Jati 1';
                          if (nk === 'jati2') return 'Jati 2';
                          if (nk === 'jari1') return 'Jari 1';
                          if (nk === 'jari2') return 'Jari 2';
                          if (nk === 'jawi') return 'Jawi';
                          if (nk === 'sugli') return 'Dewan Sugli';
                          if (nk === 'kwarda' || nk === 'ptma') return 'Kwarda / PTMA';
                          return m.kategori || 'Umum';
                        })();
                        const isKwardaItem = Boolean(m.source === 'kwarda_ptma' || m.orgCode);
                        const formattedDate = m.tanggal ? new Date(m.tanggal).toLocaleDateString('id-ID') : '-';

                        return (
                          <article
                            key={`materi-card-${m.id}-${m.kategori}-${i}`}
                            className="bg-white rounded-2xl border border-slate-200/85 p-4 flex flex-col justify-between gap-3 group hover:border-emerald-300/90 hover:shadow-md hover:shadow-slate-900/5 transition-all"
                          >
                            <div className="flex items-start gap-3.5 min-w-0">
                              <div className="w-14 h-14 rounded-xl bg-slate-100 border border-slate-200/70 overflow-hidden shrink-0 flex items-center justify-center">
                                <img
                                  src={getCorsSafeUrl(m.coverImage, m.updatedAt || m.id)}
                                  alt={m.judul}
                                  referrerPolicy="no-referrer"
                                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                                />
                              </div>

                              <div className="flex-1 min-w-0">
                                <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-500 flex-wrap mb-1">
                                  <span className="text-emerald-700 font-semibold">{categoryLabel}</span>
                                  {m.orgCode && (
                                    <>
                                      <span aria-hidden="true" className="text-slate-300">·</span>
                                      <span className="text-slate-600">Org: {m.orgCode}</span>
                                    </>
                                  )}
                                  {isKwardaItem && m.approvalStatus === 'pending' && (
                                    <>
                                      <span aria-hidden="true" className="text-slate-300">·</span>
                                      <span className="text-amber-700 font-semibold">Pending</span>
                                    </>
                                  )}
                                  {isKwardaItem && m.approvalStatus === 'rejected' && (
                                    <>
                                      <span aria-hidden="true" className="text-slate-300">·</span>
                                      <span className="text-rose-600 font-semibold">Ditolak</span>
                                    </>
                                  )}
                                </div>

                                <h4 className="text-sm font-bold text-slate-900 leading-snug line-clamp-2 group-hover:text-emerald-900 transition-colors">
                                  {m.judul}
                                </h4>

                                {m.konten && (
                                  <p className="text-xs text-slate-500 line-clamp-1 mt-1">
                                    {m.konten}
                                  </p>
                                )}
                              </div>
                            </div>

                            <div className="pt-2.5 border-t border-slate-100 flex items-center justify-between gap-2">
                              <div className="flex items-center gap-1.5 text-[11px] text-slate-500 min-w-0 tabular-nums truncate">
                                <span className="shrink-0">Dibuat {formattedDate}</span>
                                {m.pemateri && (
                                  <>
                                    <span aria-hidden="true" className="text-slate-300 shrink-0">·</span>
                                    <span className="text-slate-700 font-medium truncate">{m.pemateri}</span>
                                  </>
                                )}
                              </div>

                              <div className="flex items-center gap-1.5 shrink-0">
                                {m.driveUrl && (
                                  <a
                                    href={m.driveUrl}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="h-8 px-2.5 rounded-lg bg-sky-50 hover:bg-sky-100 text-sky-700 border border-sky-200/70 text-[11px] font-semibold inline-flex items-center gap-1 transition-colors whitespace-nowrap"
                                    title="Buka Berkas Drive"
                                  >
                                    <ExternalLink size={12} />
                                    <span>Drive</span>
                                  </a>
                                )}
                                <button
                                  type="button"
                                  onClick={() => handleOpenMateriModal(m)}
                                  className="w-8 h-8 rounded-lg border border-slate-200/85 bg-slate-50 hover:bg-emerald-50 hover:border-emerald-200 text-slate-500 hover:text-emerald-700 flex items-center justify-center transition-colors cursor-pointer"
                                  title="Edit Materi"
                                  aria-label={`Edit ${m.judul}`}
                                >
                                  <Edit2 size={14} />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteMateri(m.id)}
                                  className="w-8 h-8 rounded-lg border border-slate-200/85 bg-slate-50 hover:bg-rose-50 hover:border-rose-200 text-slate-500 hover:text-rose-600 flex items-center justify-center transition-colors cursor-pointer"
                                  title="Hapus Materi"
                                  aria-label={`Hapus ${m.judul}`}
                                >
                                  <Trash2 size={14} />
                                </button>
                              </div>
                            </div>
                          </article>
                        );
                      })}
                      {filteredAdminMateri.length === 0 && (
                        <div className="col-span-full py-12 px-4 text-center space-y-3 rounded-2xl border border-dashed border-slate-200 bg-slate-50/50">
                          <div className="w-12 h-12 bg-white border border-slate-200 rounded-2xl flex items-center justify-center mx-auto text-slate-400 shadow-xs">
                            <BookOpen size={22} />
                          </div>
                          <div className="space-y-1">
                            <p className="text-sm font-semibold text-slate-700">
                              {isKwardaTab
                                ? 'Belum ada materi Kwarda / PTMA dari Admin'
                                : materiList.length === 0
                                ? 'Data materi belum tersedia'
                                : 'Tidak ada materi yang sesuai filter'}
                            </p>
                            <p className="text-xs text-slate-500">
                              {materiSearch
                                ? 'Ubah kata kunci pencarian atau pilih kategori lain.'
                                : 'Tambahkan materi baru melalui tombol Buat Materi di kanan atas.'}
                            </p>
                          </div>
                        </div>
                      )}
                    </div>

                    {isKwardaTab && (
                      <AdminBankMateriKwardaSection
                        items={kwardaMateriBank}
                        loading={loadingKwardaMateriBank}
                        searchQuery={materiSearch}
                        adminName={user?.namaLengkap || user?.nama || 'Admin SATU HW'}
                        onRefresh={() => handleRefreshKwardaMateriBank(true)}
                        onSynced={async () => {
                          await handleRefreshKwardaMateriBank(false);
                          GPTKnowledgeService.syncKnowledgeIndex(user, useAuthStore.getState().token).catch(() => {});
                        }}
                        showToast={showToast}
                      />
                    )}
                  </>
                );
              })()}
            </div>
          )}

          {/* KONTEN TAB */}
          {activeTab === 'konten' && !isBendaharaAdmin && (
            <div className="p-8">
              {!selectedContentSection ? (
                <>
                  <div className="mb-8">
                    <h3 className="text-lg font-display font-black text-gray-800">Manajemen Konten</h3>
                    <p className="text-[10px] text-gray-400 font-bold uppercase tracking-widest mt-1">Sesuaikan isi aplikasi Anda</p>
                  </div>
                  
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                    {[
                      {
                        id: 'profil',
                        label: 'Halaman Profil',
                        icon: Globe,
                        desc: 'Ubah teks tentang HW',
                        cardClass: 'bg-gradient-to-br from-emerald-50 via-teal-50/70 to-white border-emerald-200/80 hover:border-emerald-400 hover:shadow-emerald-500/10',
                        iconClass: 'bg-gradient-to-br from-emerald-500 to-teal-600 text-white shadow-emerald-500/30',
                        titleClass: 'text-emerald-950',
                        descClass: 'text-emerald-700/80',
                        arrowClass: 'text-emerald-400 group-hover:text-emerald-600'
                      },
                      {
                        id: 'galeri',
                        label: 'Galeri Video',
                        icon: Youtube,
                        desc: 'Kelola video Youtube',
                        cardClass: 'bg-gradient-to-br from-rose-50 via-pink-50/70 to-white border-rose-200/80 hover:border-rose-400 hover:shadow-rose-500/10',
                        iconClass: 'bg-gradient-to-br from-rose-500 to-red-600 text-white shadow-rose-500/30',
                        titleClass: 'text-rose-950',
                        descClass: 'text-rose-700/80',
                        arrowClass: 'text-rose-400 group-hover:text-rose-600'
                      },
                      {
                        id: 'playlist',
                        label: 'Playlist Audio',
                        icon: Music,
                        desc: 'Kelola file mp3/audio',
                        cardClass: 'bg-gradient-to-br from-violet-50 via-purple-50/70 to-white border-violet-200/80 hover:border-violet-400 hover:shadow-violet-500/10',
                        iconClass: 'bg-gradient-to-br from-violet-500 to-purple-600 text-white shadow-violet-500/30',
                        titleClass: 'text-violet-950',
                        descClass: 'text-violet-700/80',
                        arrowClass: 'text-violet-400 group-hover:text-violet-600'
                      },
                      {
                        id: 'sosmed',
                        label: 'Media Sosial',
                        icon: Share2,
                        desc: 'Update link sosmed',
                        cardClass: 'bg-gradient-to-br from-sky-50 via-blue-50/70 to-white border-sky-200/80 hover:border-sky-400 hover:shadow-sky-500/10',
                        iconClass: 'bg-gradient-to-br from-sky-500 to-blue-600 text-white shadow-sky-500/30',
                        titleClass: 'text-sky-950',
                        descClass: 'text-sky-700/80',
                        arrowClass: 'text-sky-400 group-hover:text-sky-600'
                      },
                      {
                        id: 'kontak',
                        label: 'Info Kontak',
                        icon: Phone,
                        desc: 'Update info qabilah',
                        cardClass: 'bg-gradient-to-br from-amber-50 via-orange-50/70 to-white border-amber-200/80 hover:border-amber-400 hover:shadow-amber-500/10',
                        iconClass: 'bg-gradient-to-br from-amber-500 to-orange-500 text-white shadow-amber-500/30',
                        titleClass: 'text-amber-950',
                        descClass: 'text-amber-700/80',
                        arrowClass: 'text-amber-400 group-hover:text-amber-600'
                      },
                      {
                        id: 'running-text',
                        label: 'Teks Berjalan',
                        icon: FileText,
                        desc: 'Update teks pengumuman berjalan',
                        cardClass: 'bg-gradient-to-br from-indigo-50 via-cyan-50/70 to-white border-indigo-200/80 hover:border-indigo-400 hover:shadow-indigo-500/10',
                        iconClass: 'bg-gradient-to-br from-indigo-500 to-cyan-600 text-white shadow-indigo-500/30',
                        titleClass: 'text-indigo-950',
                        descClass: 'text-indigo-700/80',
                        arrowClass: 'text-indigo-400 group-hover:text-indigo-600'
                      }
                    ].map((item) => (
                      <button 
                        key={item.id} 
                        type="button"
                        onClick={() => handleSelectSection(item.id)}
                        className={`p-6 rounded-[2rem] border group hover:shadow-xl hover:-translate-y-1 transition-all text-left cursor-pointer relative overflow-hidden ${item.cardClass}`}
                      >
                        <div className="flex items-start justify-between gap-3 mb-4">
                          <div className={`w-12 h-12 rounded-2xl shadow-lg flex items-center justify-center group-hover:scale-110 transition-transform duration-300 ${item.iconClass}`}>
                            <item.icon size={24} />
                          </div>
                          <ChevronRight size={18} className={`mt-1 transition-transform duration-300 group-hover:translate-x-1 ${item.arrowClass}`} />
                        </div>
                        <h4 className={`text-sm font-extrabold mb-1 ${item.titleClass}`}>{item.label}</h4>
                        <p className={`text-xs font-medium ${item.descClass}`}>{item.desc}</p>
                      </button>
                    ))}
                  </div>
                </>
              ) : (
                <div className="bg-white rounded-[2rem] border border-gray-100 overflow-hidden">
                  <div className="p-6 border-b border-gray-50 flex items-center justify-between bg-gray-50/30">
                    <div className="flex items-center gap-4">
                      <button 
                        onClick={() => setSelectedContentSection(null)}
                        className="p-3 bg-white rounded-2xl border border-gray-100 text-gray-400 hover:text-hw-dark transition-all shadow-sm"
                      >
                        <ArrowLeft size={18} />
                      </button>
                      <div>
                        <h3 className="text-lg font-display font-black text-gray-800 capitalize">
                          {String(selectedContentSection).replace('-', ' ')}
                        </h3>
                        <p className="text-[10px] text-gray-400 font-bold uppercase tracking-widest mt-1">Pengaturan Konten Aplikasi</p>
                      </div>
                    </div>
    {['galeri', 'playlist', 'doa'].includes(selectedContentSection) && (
      <button 
        onClick={() => handleOpenContentModal()}
        className="px-5 py-3 bg-hw-dark text-white rounded-2xl shadow-lg shadow-hw-dark/20 flex items-center gap-2 text-xs font-bold"
      >
        <Plus size={16} /> Tambah Item
      </button>
    )}
                  </div>

                  <div className="p-8">
                    {selectedContentSection && (
                      <div className="space-y-6">
                        {selectedContentSection !== 'running-text' && (
                          <div className="flex items-center justify-between">
                            <h4 className="text-xs font-black text-gray-400 uppercase tracking-widest">
                              {contentList.length === 0 ? 'Belum ada data' : `Daftar Item (${contentList.length})`}
                            </h4>
            {['galeri', 'playlist', 'doa'].includes(selectedContentSection) && (
              <button 
                onClick={() => handleOpenContentModal()}
                className="px-4 py-2 bg-hw-green text-white rounded-xl text-[10px] font-bold flex items-center gap-1.5 hover:scale-105 transition-all"
              >
                <Plus size={14} /> Tambah Baru
              </button>
            )}
                          </div>
                        )}

                        {selectedContentSection === 'profil' ? (
                          <div className="space-y-6">
                            {/* BAGIAN A: PROFIL ARTIKEL (EXISTING - PRESERVED) */}
                            <div className="space-y-3">
                              <div className="flex items-center justify-between gap-2">
                                <h4 className="text-xs sm:text-sm font-display font-bold text-slate-800">
                                  A. Profil Artikel Organisasi
                                </h4>
                              </div>
                              {(() => {
                                const singleProfil = pickLatestSingletonContent(contentList, 'profil') || (Array.isArray(contentList) && contentList.length > 0 ? contentList[0] : null);
                                if (!singleProfil) {
                                  return (
                                    <div className="p-8 text-center bg-gray-50 rounded-2xl border border-dashed border-gray-200">
                                      <p className="text-xs text-gray-500 font-medium">Belum ada artikel profil organisasi yang disimpan.</p>
                                      <button
                                        key="init-content-profil-btn"
                                        type="button"
                                        onClick={() => {
                                          const emptyItem = { id: `init-profil-${Date.now()}`, section: 'profil', type: 'single' } as any;
                                          handleOpenContentModal(emptyItem);
                                        }}
                                        className="mt-4 px-5 py-2.5 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl text-xs font-bold cursor-pointer"
                                      >
                                        Inisialisasi Artikel Profil
                                      </button>
                                    </div>
                                  );
                                }
                                const coverPreview = isSafeHttpUrl(singleProfil.field1) ? singleProfil.field1 : '';
                                const headingTitle = (singleProfil.field3 || '').trim() || 'Profil Gerakan Kepanduan Hizbul Wathan';
                                const excerptText = generateArticleExcerpt(String(singleProfil.field2 || ''), 280) || 'Artikel profil belum memiliki teks.';
                                const imgCount = (String(singleProfil.field2 || '').match(/<img\b/gi) || []).length;

                                return (
                                  <div key={`section-content-profil-${singleProfil.id || 'main'}`} className="bg-gray-50 p-5 rounded-3xl border border-gray-200/80 space-y-4">
                                    <div className="flex flex-wrap items-center justify-between gap-3">
                                      <div>
                                        <h4 className="text-sm font-black text-gray-900">{headingTitle}</h4>
                                        <p className="text-[11px] text-gray-500">
                                          Artikel Halaman Profil &bull; {imgCount} gambar sisipan dalam artikel
                                        </p>
                                      </div>
                                      <div className="flex items-center gap-2">
                                        <Link
                                          to="/about"
                                          className="px-3.5 py-2 bg-white hover:bg-gray-100 text-gray-700 border border-gray-200 rounded-xl text-xs font-bold flex items-center gap-1.5"
                                        >
                                          <ExternalLink size={13} /> Lihat Profil
                                        </Link>
                                        <button
                                          type="button"
                                          onClick={() => handleOpenContentModal(singleProfil)}
                                          className="px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                                        >
                                          <Edit2 size={14} /> Edit Artikel Profil
                                        </button>
                                      </div>
                                    </div>

                                    <div className="bg-white p-4 rounded-2xl border border-gray-200/80 flex flex-col sm:flex-row gap-4 items-start">
                                      {coverPreview && (
                                        <img
                                          src={coverPreview}
                                          alt={headingTitle}
                                          referrerPolicy="no-referrer"
                                          className="w-full sm:w-40 h-24 rounded-xl object-cover border border-gray-100 shrink-0"
                                        />
                                      )}
                                      <div className="flex-1 min-w-0 space-y-1.5">
                                        <p className="text-xs text-gray-700 leading-relaxed text-justify">
                                          {excerptText}
                                        </p>
                                        {coverPreview && (
                                          <p className="text-[10px] font-mono text-gray-400 truncate">
                                            Sampul Banner: {coverPreview}
                                          </p>
                                        )}
                                      </div>
                                    </div>
                                  </div>
                                );
                              })()}
                            </div>

                            {/* BAGIAN B: DIREKTORI PENGURUS & PELATIH HW (ADDITIVE) */}
                            <AdminProfilPengurusManager actor={user} showToast={showToast} />
                          </div>
                        ) : selectedContentSection === 'running-text' ? (
                          <AdminRunningTextManager
                            initialItem={pickLatestSingletonContent(contentList, 'running-text') || pickLatestSingletonContent(contents, 'running-text')}
                            onSaved={(savedItem) => {
                              setContents((prev) => [
                                savedItem,
                                ...prev.filter((c) => !isContentSectionMatch(c?.section, 'running-text')),
                              ]);
                              setContentList([savedItem]);
                            }}
                            showToast={showToast}
                          />
                        ) : contentList.length === 0 ? (
                           <div className="p-10 text-center bg-gray-50 rounded-[2rem] border-2 border-dashed border-gray-100">
                             <p className="text-xs text-gray-400 font-medium">Belum ada konten untuk bagian ini.</p>
                             {['profil', 'sosmed', 'kontak', 'running-text'].includes(selectedContentSection) && (
                               <button 
                                 key="init-content-btn"
                                 onClick={() => {
                                   const emptyItem = { id: `init-${selectedContentSection}-${Date.now()}`, section: selectedContentSection, type: 'single' } as any;
                                   handleOpenContentModal(emptyItem);
                                 }}
                                 className="mt-4 px-6 py-2.5 bg-hw-dark text-white rounded-xl text-[10px] font-black"
                                >
                                  Inisialisasi Konten
                                </button>
                             )}
                             {!['profil', 'sosmed', 'kontak', 'running-text'].includes(selectedContentSection) && (
                               <button 
                                 key="add-first-item-btn"
                                 onClick={() => handleOpenContentModal()}
                                 className="mt-4 px-6 py-2.5 bg-hw-dark text-white rounded-xl text-[10px] font-black"
                               >
                                 Tambah Item Pertama
                               </button>
                             )}
                           </div>
                        ) : selectedContentSection === 'playlist' ? (
                          /* DEDICATED RESPONSIVE PLAYLIST CARDS VIEW (NO HORIZONTAL SCROLL) */
                          <div className="space-y-4">
                            {/* Search & Filter Bar */}
                            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 bg-gray-50/80 p-3.5 rounded-2xl border border-gray-200">
                              <div className="relative flex-1">
                                <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" />
                                <input
                                  type="text"
                                  placeholder="Cari judul lagu, pencipta, vokalis, atau lirik..."
                                  value={playlistSearchQuery}
                                  onChange={(e) => setPlaylistSearchQuery(e.target.value)}
                                  className="w-full pl-10 pr-9 py-2 bg-white border border-gray-200 rounded-xl text-xs focus:border-emerald-600 outline-none text-gray-800 placeholder-gray-400 transition-all"
                                />
                                {playlistSearchQuery && (
                                  <button
                                    type="button"
                                    onClick={() => setPlaylistSearchQuery('')}
                                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 p-1"
                                  >
                                    <X size={14} />
                                  </button>
                                )}
                              </div>
                              <div className="flex items-center justify-between sm:justify-end gap-2 text-xs">
                                <span className="px-3 py-1.5 bg-white border border-gray-200 rounded-xl font-bold text-gray-600 text-[11px] whitespace-nowrap shadow-2xs">
                                  Menampilkan {filteredPlaylist.length} Lagu
                                </span>
                                <button
                                  type="button"
                                  onClick={() => handleOpenContentModal()}
                                  className="px-3.5 py-1.5 bg-emerald-800 hover:bg-emerald-900 text-white rounded-xl font-bold text-[11px] flex items-center gap-1.5 shadow-xs transition-all cursor-pointer whitespace-nowrap"
                                >
                                  <Plus size={14} /> Tambah Lagu
                                </button>
                              </div>
                            </div>

                            {/* Responsive Card Grid */}
                            {filteredPlaylist.length === 0 ? (
                              <div className="p-8 text-center bg-gray-50 rounded-2xl border border-dashed border-gray-200">
                                <Music size={32} className="mx-auto text-gray-300 mb-2" />
                                <p className="text-xs font-bold text-gray-600">Tidak ada lagu yang cocok dengan pencarian &quot;{playlistSearchQuery}&quot;</p>
                                <button
                                  type="button"
                                  onClick={() => setPlaylistSearchQuery('')}
                                  className="mt-2 text-xs font-bold text-emerald-700 hover:underline"
                                >
                                  Reset Pencarian
                                </button>
                              </div>
                            ) : (
                              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                                {filteredPlaylist.map((item, i) => {
                                  const meta = resolveTrackMetadata(item);
                                  const songTitle = (item.field2 || (item as any).judul || (item as any).title || meta.title || 'Lagu Hizbul Wathan').trim();
                                  const songUrl = item.field1 || (item as any).audioUrl || (item as any).audiourl || meta.audioUrl || '';
                                  const isDrive = isGoogleDriveUrl(songUrl);
                                  const creatorName = item.field3 || (item as any).pencipta || (item as any).creator || meta.creator || 'Muhammad Dzikron';
                                  const vocalistName = item.field4 || (item as any).vokalis || (item as any).vocalist || meta.vocalist || 'HW Jateng';
                                  const rawLyrics = item.field5 || (item as any).lirik || (item as any).lyrics || meta.lyrics || '';
                                  const hasLyrics = rawLyrics && !rawLyrics.includes('Lirik lagu belum tersedia');

                                  return (
                                    <div
                                      key={`playlist-admin-card-${item.id || i}`}
                                      className="bg-white rounded-2xl border border-gray-200 p-4 shadow-2xs hover:shadow-md hover:border-emerald-200 transition-all flex flex-col justify-between group"
                                    >
                                      {/* Top Header: Badge & Actions */}
                                      <div>
                                        <div className="flex items-center justify-between gap-2 mb-2.5">
                                          <div className="flex items-center gap-1.5 min-w-0">
                                            <span className="w-6 h-6 rounded-lg bg-emerald-50 text-emerald-800 text-[10px] font-black font-mono flex items-center justify-center border border-emerald-200/60 shrink-0">
                                              #{i + 1}
                                            </span>
                                            <span className="px-2 py-0.5 rounded-md bg-gray-100 text-gray-600 text-[10px] font-bold truncate max-w-[150px]">
                                              {meta.category || 'Lagu Pandu HW'}
                                            </span>
                                          </div>
                                          <div className="flex items-center gap-1 shrink-0">
                                            <button
                                              type="button"
                                              onClick={() => handleOpenContentModal(item)}
                                              className="p-1.5 text-gray-400 hover:text-emerald-700 hover:bg-emerald-50 rounded-lg transition-colors cursor-pointer"
                                              title="Edit Lagu Ini"
                                            >
                                              <Edit2 size={14} />
                                            </button>
                                            <button
                                              type="button"
                                              onClick={() => handleDeleteContent(item.id || (item as any)._id || '')}
                                              className="p-1.5 text-gray-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                                              title="Hapus Lagu Ini"
                                            >
                                              <Trash2 size={14} />
                                            </button>
                                          </div>
                                        </div>

                                        {/* Title */}
                                        <div className="flex items-start gap-2.5 mb-3">
                                          <div className="w-9 h-9 rounded-xl bg-emerald-100 text-emerald-800 flex items-center justify-center font-black shrink-0 shadow-2xs group-hover:scale-105 transition-transform">
                                            <Music size={16} />
                                          </div>
                                          <div className="min-w-0 flex-1">
                                            <h4 className="font-bold text-gray-900 text-sm leading-tight group-hover:text-emerald-800 transition-colors">
                                              {songTitle}
                                            </h4>
                                          </div>
                                        </div>

                                        {/* Creator & Vocalist Badges */}
                                        <div className="space-y-1.5 mb-3">
                                          <div className="flex items-center gap-1.5 text-xs text-gray-700 bg-emerald-50/70 px-2.5 py-1 rounded-xl border border-emerald-100">
                                            <UserIcon size={12} className="text-emerald-700 shrink-0" />
                                            <span className="text-[10px] font-medium text-gray-400">Pencipta:</span>
                                            <span className="font-bold text-emerald-900 truncate">{creatorName}</span>
                                          </div>
                                          <div className="flex items-center gap-1.5 text-xs text-gray-700 bg-teal-50/70 px-2.5 py-1 rounded-xl border border-teal-100">
                                            <Mic size={12} className="text-teal-700 shrink-0" />
                                            <span className="text-[10px] font-medium text-gray-400">Vokalis:</span>
                                            <span className="font-bold text-teal-900 truncate">{vocalistName}</span>
                                          </div>
                                        </div>

                                        {/* Lyrics Preview */}
                                        <div className="mb-3 bg-gray-50 rounded-xl p-2.5 border border-gray-150">
                                          <div className="flex items-center justify-between text-[10px] text-gray-400 font-bold mb-1">
                                            <span>LIRIK LAGU</span>
                                            {hasLyrics ? (
                                              <span className="text-emerald-700 font-semibold">{rawLyrics.length} karakter</span>
                                            ) : (
                                              <span className="text-amber-600 font-semibold">Belum diisi</span>
                                            )}
                                          </div>
                                          {hasLyrics ? (
                                            <p className="text-[11px] text-gray-600 line-clamp-3 italic font-sans leading-relaxed">
                                              &quot;{rawLyrics.substring(0, 110)}...&quot;
                                            </p>
                                          ) : (
                                            <p className="text-[11px] text-gray-400 italic">
                                              Lirik belum ditambahkan untuk lagu ini.
                                            </p>
                                          )}
                                          {hasLyrics && (
                                            <button
                                              type="button"
                                              onClick={() => setSelectedLyricsTrack({
                                                title: songTitle,
                                                lyrics: rawLyrics,
                                                creator: creatorName,
                                                vocalist: vocalistName
                                              })}
                                              className="mt-1.5 text-[10px] font-bold text-emerald-700 hover:text-emerald-900 hover:underline flex items-center gap-1 cursor-pointer"
                                            >
                                              Lihat Lirik Lengkap →
                                            </button>
                                          )}
                                        </div>
                                      </div>

                                      {/* Bottom: Audio Link & Action Buttons */}
                                      <div className="pt-2.5 border-t border-gray-100 flex items-center justify-between gap-2">
                                        <div className="min-w-0 flex-1">
                                          {songUrl ? (
                                            <a
                                              href={songUrl}
                                              target="_blank"
                                              rel="noreferrer"
                                              className="text-[11px] text-emerald-700 hover:text-emerald-900 font-mono truncate flex items-center gap-1 hover:underline"
                                              title={songUrl}
                                            >
                                              <Volume2 size={12} className="shrink-0" />
                                              <span className="truncate">{isDrive ? 'Google Drive Audio' : 'Buka Link Audio'}</span>
                                              <ExternalLink size={10} className="shrink-0 text-gray-400" />
                                            </a>
                                          ) : (
                                            <span className="text-[10px] text-gray-400 italic">Link audio kosong</span>
                                          )}
                                        </div>
                                        <button
                                          type="button"
                                          onClick={() => handleOpenContentModal(item)}
                                          className="px-2.5 py-1 bg-gray-100 hover:bg-emerald-50 text-gray-700 hover:text-emerald-800 rounded-lg text-[11px] font-bold transition-all cursor-pointer shrink-0"
                                        >
                                          Edit
                                        </button>
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                            )}
                          </div>
                        ) : selectedContentSection === 'galeri' ? (
                          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                            {(Array.isArray(contentList) ? contentList : []).map((item, i) => {
                              const meta = resolveVideoMetadata(item);
                              const vId = meta.videoId;
                              const thumbUrl = vId 
                                ? `https://img.youtube.com/vi/${vId}/mqdefault.jpg` 
                                : 'https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?w=600&auto=format&fit=crop&q=80';

                              return (
                                <div 
                                  key={`section-content-galeri-${item.id || i}`} 
                                  className="bg-white p-4 rounded-3xl border border-gray-200 flex flex-col justify-between shadow-2xs hover:shadow-xl transition-all group"
                                >
                                  <div>
                                    <div className="w-full aspect-video rounded-2xl bg-gray-900 overflow-hidden relative mb-3">
                                      <img 
                                        src={thumbUrl} 
                                        alt={meta.title} 
                                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300" 
                                      />
                                      <div className="absolute inset-0 bg-black/20 group-hover:bg-black/40 flex items-center justify-center text-white transition-colors">
                                        <div className="w-10 h-10 rounded-full bg-red-600/90 flex items-center justify-center text-white shadow-lg group-hover:scale-110 transition-transform">
                                          <Youtube size={20} />
                                        </div>
                                      </div>
                                      <span className="absolute bottom-2 left-2 px-2 py-0.5 rounded-md bg-black/70 text-white text-[9px] font-bold">
                                        {meta.category || 'Galeri HW'}
                                      </span>
                                    </div>
                                    <h4 className="text-xs font-bold text-gray-900 line-clamp-2 uppercase tracking-tight mb-1">
                                      {meta.title}
                                    </h4>
                                    {meta.description && (
                                      <p className="text-[10px] text-gray-500 line-clamp-2 mb-2 font-medium">
                                        {meta.description}
                                      </p>
                                    )}
                                    <a 
                                      href={meta.url} 
                                      target="_blank" 
                                      rel="noreferrer" 
                                      className="text-[10px] text-blue-600 font-mono hover:underline truncate block mb-2"
                                      title={meta.url}
                                    >
                                      {meta.url || '-'}
                                    </a>
                                  </div>
                                  <div className="flex items-center justify-between pt-3 border-t border-gray-100 mt-2">
                                    <span className="text-[9px] text-gray-400 font-mono font-bold">#{i + 1}</span>
                                    <div className="flex items-center gap-1">
                                      <button 
                                        type="button"
                                        onClick={() => handleOpenContentModal(item)}
                                        className="p-2 text-gray-500 hover:text-emerald-700 hover:bg-emerald-50 rounded-xl transition-colors cursor-pointer"
                                        title="Edit Video"
                                      >
                                        <Edit2 size={15} />
                                      </button>
                                      <button 
                                        type="button"
                                        onClick={() => handleDeleteContent(item.id)}
                                        className="p-2 text-gray-500 hover:text-rose-600 hover:bg-rose-50 rounded-xl transition-colors cursor-pointer"
                                        title="Hapus Video"
                                      >
                                        <Trash2 size={15} />
                                      </button>
                                    </div>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        ) : selectedContentSection === 'sosmed' ? (
                          <div className="space-y-4">
                            {(() => {
                              const singleSosmed = pickLatestSingletonContent(contentList, 'sosmed') || (Array.isArray(contentList) ? contentList[0] : null);
                              if (!singleSosmed) return null;
                              const links = parseSosmedList(singleSosmed);
                              return (
                                <div key={`section-content-sosmed-${singleSosmed.id || 'main'}`} className="bg-gray-50 p-5 rounded-3xl border border-gray-200/80 space-y-4">
                                  <div className="flex flex-wrap items-center justify-between gap-3">
                                    <div>
                                      <h4 className="text-sm font-black text-gray-900">Daftar Media Sosial Resmi</h4>
                                      <p className="text-[11px] text-gray-500">{links.length} saluran aktif • Grup WA: {singleSosmed.field4 || '-'}</p>
                                    </div>
                                    <button
                                      type="button"
                                      onClick={() => handleOpenContentModal(singleSosmed)}
                                      className="px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                                    >
                                      <Edit2 size={14} /> Edit Sosmed
                                    </button>
                                  </div>
                                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                                    {links.map((sm) => {
                                      const displayName = getSosmedDisplayName(sm);
                                      return (
                                        <a
                                          key={sm.id}
                                          href={formatPlatformLink(displayName || sm.platform, sm.url)}
                                          target="_blank"
                                          rel="noopener noreferrer"
                                          className="bg-white p-3.5 rounded-2xl border border-gray-200/80 hover:border-teal-400 transition-all flex items-center justify-between gap-2"
                                        >
                                          <div className="min-w-0">
                                            <span className="text-[10px] font-black uppercase text-teal-700 tracking-wider block truncate">
                                              {displayName}
                                            </span>
                                            <span className="text-xs font-semibold text-gray-700 truncate block">{sm.url}</span>
                                          </div>
                                          <ExternalLink size={14} className="text-gray-400 shrink-0" />
                                        </a>
                                      );
                                    })}
                                  </div>
                                </div>
                              );
                            })()}
                          </div>
                        ) : selectedContentSection === 'kontak' ? (
                          <div className="space-y-4">
                            {(() => {
                              const singleKontak = pickLatestSingletonContent(contentList, 'kontak') || (Array.isArray(contentList) ? contentList[0] : null);
                              if (!singleKontak) return null;
                              const kData = parseKontakData(singleKontak);
                              return (
                                <div key={`section-content-kontak-${singleKontak.id || 'main'}`} className="bg-gray-50 p-5 rounded-3xl border border-gray-200/80 space-y-4">
                                  <div className="flex flex-wrap items-center justify-between gap-3">
                                    <div>
                                      <h4 className="text-sm font-black text-gray-900">{kData.namaKontak}</h4>
                                      <p className="text-[11px] text-gray-500">Informasi kontak, WhatsApp chat otomatis, alamat, dan Google Maps kantor</p>
                                    </div>
                                    <button
                                      type="button"
                                      onClick={() => handleOpenContentModal(singleKontak)}
                                      className="px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                                    >
                                      <Edit2 size={14} /> Edit Kontak
                                    </button>
                                  </div>
                                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                                    <div className="bg-white p-3.5 rounded-2xl border border-gray-200/80">
                                      <span className="text-[10px] font-black uppercase text-emerald-700 block mb-0.5">Nomor WhatsApp (Otomatis Chat WA)</span>
                                      <a href={kData.waLink} target="_blank" rel="noopener noreferrer" className="font-bold text-gray-800 hover:text-emerald-700 underline">
                                        {kData.noWa} ({kData.waLink})
                                      </a>
                                    </div>
                                    <div className="bg-white p-3.5 rounded-2xl border border-gray-200/80">
                                      <span className="text-[10px] font-black uppercase text-sky-700 block mb-0.5">Website Resmi</span>
                                      <span className="font-semibold text-gray-800">{kData.website}</span>
                                    </div>
                                    <div className="bg-white p-3.5 rounded-2xl border border-gray-200/80 md:col-span-2">
                                      <span className="text-[10px] font-black uppercase text-gray-500 block mb-0.5">Alamat Kantor</span>
                                      <p className="font-medium text-gray-800">{kData.alamatKantor}</p>
                                    </div>
                                    <div className="bg-white p-3.5 rounded-2xl border border-gray-200/80 md:col-span-2">
                                      <span className="text-[10px] font-black uppercase text-teal-700 block mb-0.5">Maps Kantor</span>
                                      <a href={kData.mapsUrl} target="_blank" rel="noopener noreferrer" className="text-blue-600 hover:underline truncate block">
                                        {kData.mapsUrl}
                                      </a>
                                    </div>
                                  </div>
                                </div>
                              );
                            })()}
                          </div>
                        ) : selectedContentSection === 'profil' ? (
                          <div className="space-y-4">
                            {(() => {
                              const singleProfil = pickLatestSingletonContent(contentList, 'profil') || (Array.isArray(contentList) ? contentList[0] : null);
                              if (!singleProfil) return null;
                              const coverPreview = isSafeHttpUrl(singleProfil.field1) ? singleProfil.field1 : '';
                              const headingTitle = (singleProfil.field3 || '').trim() || 'Profil Gerakan Kepanduan Hizbul Wathan';
                              const excerptText = generateArticleExcerpt(String(singleProfil.field2 || ''), 280) || 'Artikel profil belum memiliki teks.';
                              const imgCount = (String(singleProfil.field2 || '').match(/<img\b/gi) || []).length;

                              return (
                                <div key={`section-content-profil-${singleProfil.id || 'main'}`} className="bg-gray-50 p-5 rounded-3xl border border-gray-200/80 space-y-4">
                                  <div className="flex flex-wrap items-center justify-between gap-3">
                                    <div>
                                      <h4 className="text-sm font-black text-gray-900">{headingTitle}</h4>
                                      <p className="text-[11px] text-gray-500">
                                        Artikel Halaman Profil &bull; {imgCount} gambar sisipan dalam artikel
                                      </p>
                                    </div>
                                    <div className="flex items-center gap-2">
                                      <Link
                                        to="/about"
                                        className="px-3.5 py-2 bg-white hover:bg-gray-100 text-gray-700 border border-gray-200 rounded-xl text-xs font-bold flex items-center gap-1.5"
                                      >
                                        <ExternalLink size={13} /> Lihat Profil
                                      </Link>
                                      <button
                                        type="button"
                                        onClick={() => handleOpenContentModal(singleProfil)}
                                        className="px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                                      >
                                        <Edit2 size={14} /> Edit Artikel Profil
                                      </button>
                                    </div>
                                  </div>

                                  <div className="bg-white p-4 rounded-2xl border border-gray-200/80 flex flex-col sm:flex-row gap-4 items-start">
                                    {coverPreview && (
                                      <img
                                        src={coverPreview}
                                        alt={headingTitle}
                                        referrerPolicy="no-referrer"
                                        className="w-full sm:w-40 h-24 rounded-xl object-cover border border-gray-100 shrink-0"
                                      />
                                    )}
                                    <div className="flex-1 min-w-0 space-y-1.5">
                                      <p className="text-xs text-gray-700 leading-relaxed text-justify">
                                        {excerptText}
                                      </p>
                                      {coverPreview && (
                                        <p className="text-[10px] font-mono text-gray-400 truncate">
                                          Sampul Banner: {coverPreview}
                                        </p>
                                      )}
                                    </div>
                                  </div>
                                </div>
                              );
                            })()}
                          </div>
                        ) : (
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            {(Array.isArray(contentList) ? contentList : []).map((item, i) => (
                              <div key={`section-content-${selectedContentSection}-${item.id || i}`} className="bg-gray-50 p-4 rounded-3xl border border-gray-100 flex items-center gap-4 group hover:bg-white hover:shadow-xl transition-all">
                                <div className="w-12 h-12 rounded-2xl bg-hw-green/10 text-hw-green flex items-center justify-center font-black shrink-0 uppercase">
                                  {(item.field2 || item.field1 || item.section).charAt(0)}
                                </div>
                                <div className="flex-1 min-w-0">
                                  <h4 className="text-xs font-bold text-gray-800 truncate uppercase">
                                    {selectedContentSection === 'running-text' ? 'Teks Berjalan' : (item.field2 || item.field1 || item.section)}
                                  </h4>
                                  <p className="text-[9px] text-gray-400 truncate font-black tracking-widest uppercase">{item.field1 || item.section}</p>
                                </div>
                                <div className="flex gap-1">
                                  <button 
                                    onClick={() => handleOpenContentModal(item)}
                                    className="p-2 text-gray-400 hover:text-hw-green transition-colors cursor-pointer"
                                  ><Edit2 size={16} /></button>
                                  {['galeri', 'playlist', 'doa'].includes(selectedContentSection) && (
                                    <button 
                                      onClick={() => handleDeleteContent(item.id)}
                                      className="p-2 text-gray-400 hover:text-red-500 transition-colors cursor-pointer"
                                    ><Trash2 size={16} /></button>
                                  )}
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ARTIKEL / BERITA TAB */}
          {activeTab === 'artikel' && !isDiklatAdmin && !isPanduAdmin && !isBendaharaAdmin && !isPelatihOnly && (
            <div className="p-4 sm:p-8">
              <AdminArticleManager
                currentUserName={user?.namaLengkap || user?.email || 'Admin SATU HW'}
                showToast={showToast}
              />
            </div>
          )}

          {/* E-MAJALAH TAB */}
          {activeTab === 'e-majalah' && !isDiklatAdmin && !isPanduAdmin && !isBendaharaAdmin && !isPelatihOnly && (
            <AdminEmagazineManager
              currentUserId={user?.id || user?.uid}
              currentUserName={user?.namaLengkap || user?.email || 'Admin SATU HW'}
              showToast={showToast}
            />
          )}

          {/* MANAJEMEN PESANAN LAGU TAB */}
          {activeTab === 'pesan-lagu' && !isDiklatAdmin && !isPanduAdmin && !isBendaharaAdmin && !isPelatihOnly && (
            <AdminSongRequestsManager
              currentUser={user}
              showToast={showToast}
              onNewOrdersCountChange={setNewSongRequestsCount}
            />
          )}

          {/* E-SURAT TAB */}
          {activeTab === 'e-surat' && !isDiklatAdmin && !isPanduAdmin && !isBendaharaAdmin && !isPelatihOnly && (
            <AdminEsuratManager
              currentUser={user}
              onPendingCountChange={setPendingEsuratCount}
            />
          )}

          {/* KELOLA HW GO TAB */}
          {activeTab === 'hw-go' && !isDiklatAdmin && !isPanduAdmin && !isBendaharaAdmin && !isPelatihOnly && (
            <AdminHwGoManager />
          )}

          {/* GPT HW TAB */}
          {activeTab === 'gpt-hw' && !isDiklatAdmin && !isPanduAdmin && !isBendaharaAdmin && !isPelatihOnly && (
            <GPTCustomMateriManager
              isSuperAdmin={isSuperAdminAccount}
              materiList={materiList}
              onNavigateToMateri={() => setActiveTab('materi')}
            />
          )}

          {/* ADMIN TAB (SUPER ADMIN ONLY) */}
          {activeTab === 'admin' && isSuperAdminAccount && (() => {
            const registeredPanduAdmins = Array.isArray((settings as any)?.panduAdminAccounts)
              ? (settings as any).panduAdminAccounts
              : readLocalPanduAdminAccounts();
            const registeredBendaharaAdmins = Array.isArray((settings as any)?.bendaharaAdminAccounts)
              ? (settings as any).bendaharaAdminAccounts
              : readLocalBendaharaAdminAccounts();
            const rawStaffAdmins = members.filter(m => {
              if (!m) return false;
              const rArr = parseRolesField(m.roles, m.role);
              return (
                rArr.includes('superadmin') ||
                rArr.includes('admin') ||
                rArr.includes('admin_pandu') ||
                rArr.includes('admin_bendahara') ||
                m.role === 'superadmin' ||
                m.role === 'admin' ||
                m.role === 'admin_pandu' ||
                m.role === 'admin_bendahara' ||
                isMatchedInPanduAdminList(m, registeredPanduAdmins) ||
                isMatchedInBendaharaAdminList(m, registeredBendaharaAdmins)
              );
            });
            const staffAdminsMap = new Map<string, any>();
            rawStaffAdmins.forEach((m: any) => {
              const emailKey = String(m.email || '').trim().toLowerCase();
              const idKey = String(m.id || '').trim().toLowerCase();
              const nameKey = String(m.namaLengkap || m.nama || '').trim().toLowerCase();
              const dedupKey = emailKey || idKey || nameKey;
              if (!dedupKey) return;
              const baseRoles = parseRolesField(m.roles, m.role);
              const matchedBendahara = isMatchedInBendaharaAdminList(m, registeredBendaharaAdmins);
              const matchedPandu = isMatchedInPanduAdminList(m, registeredPanduAdmins);
              const normalizedMember =
                matchedBendahara && !baseRoles.includes('superadmin') && !baseRoles.includes('admin')
                  ? {
                      ...m,
                      role: 'admin_bendahara',
                      roles: Array.from(new Set(['admin_bendahara', ...baseRoles])),
                      adminType: 'bendahara',
                      isVerified: true
                    }
                  : matchedPandu && !baseRoles.includes('superadmin') && !baseRoles.includes('admin')
                  ? {
                      ...m,
                      role: 'admin_pandu',
                      roles: Array.from(new Set(['admin_pandu', ...baseRoles])),
                      adminType: 'pandu',
                      isVerified: true
                    }
                  : m;
              if (!staffAdminsMap.has(dedupKey)) {
                staffAdminsMap.set(dedupKey, normalizedMember);
              } else {
                const existing = staffAdminsMap.get(dedupKey);
                staffAdminsMap.set(dedupKey, {
                  ...existing,
                  ...normalizedMember,
                  roles: Array.from(new Set([...parseRolesField(existing.roles, existing.role), ...parseRolesField(normalizedMember.roles, normalizedMember.role)]))
                });
              }
            });
            const staffAdmins = Array.from(staffAdminsMap.values());
            return (
              <div className="p-4 sm:p-8">
                <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-6 sm:mb-8">
                  <div>
                    <h3 className="text-lg font-display font-black text-gray-800">Manajemen Admin</h3>
                    <p className="text-[10px] text-gray-400 font-bold uppercase tracking-widest mt-1">
                      Khusus Super Admin • Daftar Staff Admin yang diangkat &amp; diizinkan oleh Super Admin
                    </p>
                  </div>
                  <button 
                    type="button"
                    onClick={() => {
                      setAppointAdminSearch('');
                      setSelectedMemberToAppoint(null);
                      setAppointAdminRole('admin_pandu');
                      setIsAppointAdminModalOpen(true);
                    }}
                    className="w-full sm:w-auto justify-center px-5 py-3 bg-red-600 text-white rounded-2xl shadow-lg shadow-red-600/20 flex items-center gap-2 text-xs font-bold hover:scale-[1.02] active:scale-95 transition-all cursor-pointer"
                  >
                    <Plus size={16} /> Tambah Staff Admin
                  </button>
                </div>

                {/* Role Scope Info */}
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3 mb-6">
                  <div className="p-3.5 rounded-2xl bg-red-50/70 border border-red-200/70">
                    <div className="text-[11px] font-black text-red-700 uppercase tracking-wider mb-1">Super Admin</div>
                    <p className="text-[11px] text-red-900/80 leading-relaxed">
                      Akses penuh ke seluruh fitur aplikasi termasuk Manajemen Admin, Persetujuan Role, dan Pengaturan Aplikasi.
                    </p>
                  </div>
                  <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200">
                    <div className="text-[11px] font-black text-slate-800 uppercase tracking-wider mb-1">Admin Petugas</div>
                    <p className="text-[11px] text-slate-600 leading-relaxed">
                      Hanya dapat mengelola Anggota, Pelatihan, Kegiatan, Kwarda/PTMA, Materi, Konten, dan Artikel/Berita. Tidak dapat menambahkan admin atau membuka Pengaturan Aplikasi.
                    </p>
                  </div>
                  <div className="p-3.5 rounded-2xl bg-emerald-50/70 border border-emerald-200/80">
                    <div className="text-[11px] font-black text-emerald-800 uppercase tracking-wider mb-1">Admin Pandu</div>
                    <p className="text-[11px] text-emerald-900/80 leading-relaxed">
                      Membantu proses input data dan presensi (Kegiatan, Pelatihan, Konten, dan Akun Saya). Dapat menambah Kegiatan &amp; Pelatihan, tetapi tidak dapat menghapus Kegiatan maupun Pelatihan yang sudah ada.
                    </p>
                  </div>
                  <div className="p-3.5 rounded-2xl bg-amber-50/80 border border-amber-200/90">
                    <div className="text-[11px] font-black text-amber-800 uppercase tracking-wider mb-1">Admin Bendahara</div>
                    <p className="text-[11px] text-amber-950/80 leading-relaxed">
                      Hanya dapat membuka akses Kwarda / PTMA khusus untuk mengelola Keuangan (Jenis Iuran, Input Pembayaran, Rekapitulasi Keuangan, Kontak Bendahara) serta Akun Saya.
                    </p>
                  </div>
                </div>

                <div className="space-y-3 sm:space-y-4">
                  {staffAdmins.map((adm, idx) => {
                    const rArr = parseRolesField(adm.roles, adm.role);
                    const isStaffSuperAdmin = rArr.includes('superadmin') || adm.role === 'superadmin';
                    const isStaffAdminPetugas = !isStaffSuperAdmin && (rArr.includes('admin') || adm.role === 'admin');
                    const isStaffAdminBendahara =
                      !isStaffSuperAdmin &&
                      !isStaffAdminPetugas &&
                      (rArr.includes('admin_bendahara') || adm.role === 'admin_bendahara' || isMatchedInBendaharaAdminList(adm, registeredBendaharaAdmins));
                    const isStaffAdminPandu =
                      !isStaffSuperAdmin &&
                      !isStaffAdminPetugas &&
                      !isStaffAdminBendahara &&
                      (rArr.includes('admin_pandu') || adm.role === 'admin_pandu' || isMatchedInPanduAdminList(adm, registeredPanduAdmins));
                    const currentAdminLevel: 'admin_pandu' | 'admin_bendahara' | 'admin' | 'superadmin' = isStaffSuperAdmin
                      ? 'superadmin'
                      : isStaffAdminBendahara
                      ? 'admin_bendahara'
                      : isStaffAdminPandu
                      ? 'admin_pandu'
                      : 'admin';
                    const isSelfOrMaster = adm.id === user?.id || adm.email === 'admin@hw.org';
                    return (
                      <div key={`admin-row-${adm.id || adm.email || 'staff'}-${idx}`} className="flex flex-col sm:flex-row sm:items-center justify-between p-4 sm:p-5 bg-gray-50 rounded-3xl border border-gray-100 group hover:bg-white hover:shadow-xl transition-all gap-3 sm:gap-4 w-full overflow-hidden">
                        <div className="flex items-center gap-3 sm:gap-4 min-w-0 w-full sm:w-auto">
                          <div className={`w-10 h-10 sm:w-12 sm:h-12 rounded-2xl shadow-sm flex items-center justify-center font-black shrink-0 ${
                            isStaffSuperAdmin
                              ? 'bg-red-600 text-white'
                              : isStaffAdminBendahara
                              ? 'bg-amber-600 text-white'
                              : isStaffAdminPandu
                              ? 'bg-emerald-600 text-white'
                              : 'bg-white text-hw-dark'
                          }`}>
                            {adm.namaLengkap?.charAt(0) || 'A'}
                          </div>
                          <div className="min-w-0 flex-1">
                            <h4 className="text-sm font-bold text-gray-800 truncate">{adm.namaLengkap}</h4>
                            <p className="text-xs text-gray-500 truncate">
                              {adm.email || 'Tanpa Email'}{adm.asalKwarda ? ` • ${adm.asalKwarda}` : ''}
                            </p>
                          </div>
                        </div>
                        <div className="flex flex-wrap items-center justify-between sm:justify-end gap-2 sm:gap-3 w-full sm:w-auto pt-2.5 sm:pt-0 border-t border-gray-200/60 sm:border-t-0">
                          <span className={`px-3 py-1 text-[10px] font-black uppercase rounded-lg tracking-widest ${
                            isStaffSuperAdmin
                              ? 'bg-red-600 text-white'
                              : isStaffAdminBendahara
                              ? 'bg-amber-600 text-white'
                              : isStaffAdminPandu
                              ? 'bg-emerald-700 text-white'
                              : 'bg-hw-dark text-white'
                          }`}>
                            {isStaffSuperAdmin ? 'SUPER ADMIN' : isStaffAdminBendahara ? 'ADMIN BENDAHARA' : isStaffAdminPandu ? 'ADMIN PANDU' : 'ADMIN PETUGAS'}
                          </span>
                          {!isSelfOrMaster && (
                            <select
                              value={currentAdminLevel}
                              onChange={(e) => handleChangeStaffAdminLevel(adm, e.target.value as 'admin_pandu' | 'admin_bendahara' | 'admin' | 'superadmin')}
                              className="px-2.5 py-1.5 bg-white border border-gray-200 rounded-xl text-[11px] font-bold text-gray-700 cursor-pointer outline-none focus:border-indigo-400"
                              title="Ubah Level Staff Admin"
                            >
                              <option value="admin_pandu">Admin Pandu</option>
                              <option value="admin_bendahara">Admin Bendahara</option>
                              <option value="admin">Admin Petugas</option>
                              <option value="superadmin">Super Admin</option>
                            </select>
                          )}
                          <div className="flex items-center gap-1 shrink-0">
                            {!isSelfOrMaster && (
                              <button 
                                type="button"
                                onClick={() => handleRevokeAdminAccess(adm)}
                                className="p-2 text-gray-500 hover:text-red-600 hover:bg-red-50 rounded-xl transition-colors cursor-pointer"
                                title="Cabut Akses Staff Admin"
                              >
                                <Trash2 size={18} />
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                  {staffAdmins.length === 0 && (
                    <div className="text-center py-12 bg-gray-50 rounded-3xl border border-dashed border-gray-200">
                      <Shield size={32} className="mx-auto text-gray-200 mb-3" />
                      <p className="text-xs font-bold text-gray-400 uppercase tracking-widest">Belum ada staff admin yang diangkat</p>
                    </div>
                  )}
                </div>
              </div>
            );
          })()}

          {/* PENGATURAN TAB */}
          {activeTab === 'pengaturan' && isSuperAdminAccount && (
            <div className="p-4 sm:p-8 space-y-8 sm:space-y-10">
              {/* App Names */}
              <div className="space-y-4">
                <h4 className="text-xs font-black text-gray-400 uppercase tracking-widest">Identitas Aplikasi</h4>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label className="text-[10px] font-bold text-gray-500 ml-1">Nama Aplikasi</label>
                    <input 
                      type="text" 
                      value={settings.appName || ''} 
                      onChange={(e) => setSettings({...settings, appName: e.target.value})}
                      className="w-full bg-gray-50 border-gray-100 focus:ring-hw-green/20 rounded-2xl px-4 py-3 text-xs font-bold" 
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-[10px] font-bold text-gray-500 ml-1">Nama Organisasi</label>
                    <input 
                      type="text" 
                      value={settings.orgName || ''} 
                      onChange={(e) => setSettings({...settings, orgName: e.target.value})}
                      className="w-full bg-gray-50 border-gray-100 focus:ring-hw-green/20 rounded-2xl px-4 py-3 text-xs font-bold" 
                    />
                  </div>
                </div>
              </div>

              {/* GPT HW AI Knowledge Assistant Settings */}
              <GPTAdminSettings />

              {/* Google Sheets API Config */}
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-black text-gray-400 uppercase tracking-widest">Integrasi Database Google Sheets</h4>
                  <span className="text-[9px] font-black px-2.5 py-0.5 rounded-full uppercase bg-emerald-500/10 text-emerald-600">
                    {sheetsService.isMock() ? 'Mode Cache Lokal Aktif (Isi URL Apps Script di bawah)' : 'Google Spreadsheet Live Aktif'}
                  </span>
                </div>
                <div className="bg-white p-6 rounded-[2rem] border border-gray-100 space-y-4 shadow-sm">
                  <div className="space-y-1.5">
                    <label className="text-[10px] font-bold text-gray-500 ml-1">URL API Google Sheets (Apps Script Web App URL)</label>
                    <input 
                      type="text" 
                      placeholder="Contoh: https://script.google.com/macros/s/AKfycb.../exec"
                      value={settings.gSheetApiUrl || ''} 
                      onChange={(e) => setSettings({...settings, gSheetApiUrl: e.target.value})}
                      className="w-full bg-gray-50 border-gray-100 focus:ring-hw-green/20 rounded-2xl px-4 py-3 text-xs font-mono font-bold text-gray-800" 
                    />
                    <p className="text-[10px] text-gray-400 mt-1">
                      * Silakan salin URL Web App dari deployment Google Apps Script Anda. Tekan tombol <strong>"Simpan Semua Perubahan"</strong> di bagian bawah untuk menerapkan.
                    </p>
                  </div>
                </div>
              </div>

              {/* Upgrade Fees */}
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-black text-gray-400 uppercase tracking-widest">Biaya Upgrade Role</h4>
                  <span className="text-[9px] font-black bg-hw-blue/10 text-hw-blue px-2 py-0.5 rounded-full uppercase">Konfigurasi Sistem</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {(Array.isArray(settings?.upgradeFees) ? settings.upgradeFees : []).map((fee, idx) => (
                    <div key={idx} className="bg-white p-5 rounded-3xl border border-gray-100 flex flex-col gap-4 shadow-sm hover:shadow-md transition-shadow">
                      <div className="flex items-center justify-between">
                        <p className="text-[9px] font-black text-hw-green uppercase tracking-widest">{fee.label}</p>
                        <Settings size={12} className="text-gray-300" />
                      </div>
                      
                      <div className="space-y-3">
                        <div className="space-y-1">
                          <label className="text-[8px] font-black text-gray-400 uppercase tracking-tighter ml-1">Nominal Biaya</label>
                          <input 
                            type="text" 
                            value={fee.value || ''} 
                            onChange={(e) => {
                              const newFees = [...settings.upgradeFees];
                              newFees[idx] = { ...fee, value: e.target.value };
                              setSettings({ ...settings, upgradeFees: newFees });
                            }}
                            placeholder="Contoh: Rp 50.000 atau Gratis"
                            className="w-full bg-gray-50 border-gray-100 focus:ring-hw-green/20 rounded-xl px-3 py-2 text-xs font-bold text-gray-800" 
                          />
                        </div>
                        
                        <div className="space-y-1">
                          <label className="text-[8px] font-black text-gray-400 uppercase tracking-tighter ml-1">Syarat / Keterangan</label>
                          <input 
                            type="text" 
                            value={fee.note || ''} 
                            onChange={(e) => {
                              const newFees = [...settings.upgradeFees];
                              newFees[idx] = { ...fee, note: e.target.value };
                              setSettings({ ...settings, upgradeFees: newFees });
                            }}
                            placeholder="Contoh: Konfirmasi Bayar / Lampirkan SK"
                            className="w-full bg-gray-50 border-gray-100 focus:ring-hw-green/20 rounded-xl px-3 py-2 text-[10px] font-medium text-gray-600" 
                          />
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
                <div className="p-4 bg-orange-50 border border-orange-100 rounded-2xl flex items-start gap-3">
                  <Info size={16} className="text-orange-500 shrink-0 mt-0.5" />
                  <p className="text-[10px] text-orange-600 font-medium leading-relaxed">
                    <strong>PENTING:</strong> Data ini akan muncul di halaman Upgrade Role. Pastikan nominal dan syarat yang diinput sudah sesuai dengan kebijakan organisasi. Biaya <strong>Rp 0</strong> akan otomatis memicu form pengajuan dokumen SK di WhatsApp.
                  </p>
                </div>

                <div className="bg-white p-6 rounded-[2rem] border border-gray-100 space-y-4">
                  <div className="flex items-center gap-3 mb-2">
                    <div className="w-8 h-8 rounded-xl bg-hw-green/10 flex items-center justify-center text-hw-green">
                      <MessageCircle size={18} />
                    </div>
                    <div>
                      <h4 className="text-xs font-black text-gray-800 uppercase tracking-widest">Nomor Konfirmasi WhatsApp</h4>
                      <p className="text-[9px] text-gray-400 font-bold uppercase tracking-widest">Tujuan konfirmasi upgrade anggota</p>
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-[10px] font-bold text-gray-500 ml-1">Nomor WhatsApp (Gunakan kode negara: 628...)</label>
                    <input 
                      type="text" 
                      placeholder="Contoh: 628123456789"
                      value={settings.waConfirmation || ''} 
                      onChange={(e) => setSettings({...settings, waConfirmation: e.target.value})}
                      className="w-full bg-gray-50 border-gray-100 focus:ring-hw-green/20 rounded-2xl px-4 py-3 text-sm font-bold text-hw-green" 
                    />
                    <p className="text-[10px] text-gray-400 italic ml-1">* Nomor ini akan digunakan sebagai link konfirmasi otomatis saat anggota klik tombol upgrade.</p>
                  </div>
                </div>
              </div>

              {/* Backup */}
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-black text-gray-400 uppercase tracking-widest">Pusat Data & Sinkronisasi 100% Google Spreadsheet</h4>
                  <span className="text-[9px] font-black px-2.5 py-1 rounded-full uppercase bg-emerald-100 text-emerald-800 border border-emerald-300">
                    📊 Penyimpanan Google Spreadsheet Aktif
                  </span>
                </div>

                {/* Banner Google Spreadsheet */}
                <div className="bg-gradient-to-r from-emerald-900 via-teal-900 to-slate-900 p-6 rounded-[2rem] text-white shadow-xl space-y-4 border border-emerald-500/30">
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                    <div className="flex items-center gap-4">
                      <div className="w-14 h-14 rounded-2xl bg-emerald-500/20 text-emerald-400 border border-emerald-400/30 flex items-center justify-center text-2xl shrink-0 shadow-lg">
                        📊
                      </div>
                      <div>
                        <h5 className="text-base font-black tracking-wide text-white">Migrasi & Salin Semua Data ke Google Spreadsheet</h5>
                        <p className="text-xs text-emerald-250 font-medium mt-0.5 leading-relaxed">
                          Seluruh data Anggota, Pelatihan, Kegiatan, Materi, Playlist, dan Konten disimpan langsung ke Google Spreadsheet melalui Google Apps Script.
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        if (!confirm('Kirim dan sinkronkan seluruh data (Anggota, Pelatihan, Kegiatan, Materi, Pengaturan) ke Google Spreadsheet sekarang?')) return;
                        try {
                          setIsSyncing(true);
                          const res = await sheetsService.uploadAllToSpreadsheet();
                          if (res.success) {
                            await fetchData();
                            alert('✅ SINKRONISASI SUKSES: ' + (res.message || 'Seluruh data berhasil disalin ke Google Spreadsheet!'));
                          } else {
                            alert('Info: ' + res.message);
                          }
                        } catch (err: any) {
                          alert('Gagal sinkronisasi ke Spreadsheet: ' + (err?.message || err));
                        } finally {
                          setIsSyncing(false);
                        }
                      }}
                      disabled={isSyncing}
                      className="px-6 py-3.5 bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-slate-950 rounded-2xl font-black text-xs uppercase tracking-wider shadow-lg shadow-emerald-500/20 flex items-center justify-center gap-2 cursor-pointer transition-all active:scale-95 shrink-0"
                    >
                      <RefreshCw size={16} className={isSyncing ? 'animate-spin' : ''} />
                      {isSyncing ? 'Mengunggah Data...' : 'Salin Semua Data ke Spreadsheet'}
                    </button>
                  </div>
                </div>

                <div className="bg-hw-blue/5 p-6 rounded-[2rem] border border-hw-blue/10 flex flex-wrap items-center justify-between gap-6">
                  <div className="flex items-center gap-4">
                    <div className="w-14 h-14 rounded-2xl bg-hw-blue text-white flex items-center justify-center shadow-lg shadow-hw-blue/20">
                      <Database size={28} />
                    </div>
                    <div>
                      <h5 className="text-sm font-bold text-gray-800">Backup & Sinkronisasi Spreadsheet</h5>
                      <p className="text-xs text-hw-blue font-medium mt-1">Terakhir backup: {settings.lastBackup}</p>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-3">
                    <button 
                      onClick={async () => {
                        try {
                          setIsSyncing(true);
                          const res = await sheetsService.initAndSyncWithSpreadsheet();
                          await fetchData();
                          alert('Google Spreadsheet berhasil disinkronkan: ' + (res.message || 'Sukses'));
                        } catch (error: any) {
                          alert('Gagal Sinkronisasi: ' + (error.message || 'Cek koneksi internet & URL Apps Script anda'));
                        } finally {
                          setIsSyncing(false);
                        }
                      }}
                      disabled={isSyncing}
                      className={`px-6 py-3 bg-white text-hw-blue border border-hw-blue/20 rounded-2xl text-xs font-bold hover:bg-hw-blue/5 transition-all flex items-center gap-2 ${isSyncing ? 'opacity-50 cursor-not-allowed' : ''}`}
                    >
                      <RefreshCw size={16} className={isSyncing ? 'animate-spin' : ''} /> 
                      {isSyncing ? 'Syncing...' : 'Sync Spreadsheet'}
                    </button>
                    <button 
                      onClick={handleBackupNow}
                      className="px-6 py-3 bg-hw-blue text-white rounded-2xl shadow-lg shadow-hw-blue/20 text-xs font-bold flex items-center gap-2 hover:scale-105 active:scale-95 transition-all"
                    >
                      <Download size={16} /> Backup Now
                    </button>
                  </div>
                </div>

                <SuperAdminJsonBackupCard
                  user={user}
                  lastJsonBackup={settings?.lastJsonBackup}
                  showToast={(type, text) => showToast(type, text)}
                  onBackupCompleted={(timestampLabel) => {
                    setSettings((prev: any) => {
                      const next = { ...prev, lastJsonBackup: timestampLabel };
                      sheetsService.saveSettings(next).catch(() => {});
                      return next;
                    });
                  }}
                  onRestoreCompleted={async (payload) => {
                    const { data } = payload;
                    if (data.settings && Object.keys(data.settings).length > 0) {
                      setSettings((prev: any) => ({
                        ...prev,
                        ...data.settings,
                        gSheetApiUrl: data.settings.gSheetApiUrl || prev.gSheetApiUrl
                      }));
                    }
                    if (Array.isArray(data.members) && data.members.length > 0) {
                      setMembers(data.members);
                    }
                    if (Array.isArray(data.trainingApplications)) {
                      setTrainingApps(data.trainingApplications.filter((t: any) => isValidTrainingApp(t)));
                    }
                    if (Array.isArray(data.activities)) {
                      setActivitiesList(data.activities.filter((a: any) => !isLegacySoloOrPlainJayaMelati1Activity(a)));
                    }
                    if (Array.isArray(data.activityCategories)) {
                      setActivityCategoriesList(data.activityCategories);
                    }
                    if (Array.isArray(data.activityApplications)) {
                      setActivityApplicationsList(sortActivityAppsByDate(data.activityApplications, true));
                    }
                    if (Array.isArray(data.materi)) {
                      setMateriList(data.materi);
                    }
                    if (Array.isArray(data.contents)) {
                      setContents(data.contents);
                    }
                  }}
                />
              </div>

              {/* Google Sheets Apps Script Integration Guide */}
              <div className="space-y-4">
                <h4 className="text-xs font-black text-gray-400 uppercase tracking-widest">Google Sheets & Apps Script</h4>
                <div className="bg-emerald-500/5 p-6 rounded-[2rem] border border-emerald-500/10 space-y-4">
                  <div className="flex items-center justify-between gap-4 flex-wrap">
                    <div className="flex items-center gap-4">
                      <div className="w-14 h-14 rounded-2xl bg-emerald-500 text-white flex items-center justify-center shadow-lg shadow-emerald-500/20">
                        <Globe size={28} />
                      </div>
                      <div>
                        <h5 className="text-sm font-bold text-gray-800">Perbarui Google Apps Script</h5>
                        <p className="text-[10px] text-emerald-600 font-bold uppercase tracking-wider mt-1">
                          Solusi Error "Action not found" atau "Aksi tidak ditemukan"
                        </p>
                      </div>
                    </div>
                    <button 
                      onClick={() => setShowAppsScriptGuide(!showAppsScriptGuide)}
                      className="px-5 py-2.5 bg-emerald-500 hover:bg-emerald-600 text-white rounded-2xl text-xs font-bold transition-all shadow-md shadow-emerald-500/10 flex items-center gap-1.5"
                    >
                      {showAppsScriptGuide ? 'Sembunyikan Panduan' : 'Lihat Kode Apps Script'}
                    </button>
                  </div>

                  {showAppsScriptGuide && (
                    <motion.div 
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: 'auto' }}
                      className="space-y-4 pt-4 border-t border-emerald-500/10 overflow-hidden"
                    >
                      <div className="p-4 bg-emerald-500/10 rounded-2xl text-[11px] text-emerald-800 leading-relaxed space-y-1 font-medium">
                        <p className="font-bold text-xs mb-1">💡 Cara Memperbarui Kode Apps Script Anda:</p>
                        <p>1. Buka file Google Sheet yang Anda gunakan sebagai database.</p>
                        <p>2. Klik menu <strong>Ekstensi (Extensions)</strong> &gt; <strong>Apps Script</strong>.</p>
                        <p>3. Hapus seluruh kode lama yang ada di editor Apps Script Anda.</p>
                        <p>4. Klik tombol <strong>"Salin Kode"</strong> di bawah ini, lalu tempel (paste) ke editor Apps Script Anda.</p>
                        <p>5. Klik tombol <strong>Simpan (Save/ikon disket)</strong> di Apps Script.</p>
                        <p>6. Klik <strong>Terapkan (Deploy)</strong> &gt; <strong>Kelola Penerapan (Manage Deployments)</strong> &gt; klik ikon pensil (edit) &gt; pilih versi <strong>Baru (New Version)</strong> &gt; klik <strong>Terapkan (Deploy)</strong> agar perubahan aktif.</p>
                      </div>

                      <div className="space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="text-[10px] font-black text-gray-400 uppercase tracking-widest ml-1">backend/code.gs</span>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                const blob = new Blob([codeGsText], { type: 'text/plain;charset=utf-8' });
                                const url = URL.createObjectURL(blob);
                                const a = document.createElement('a');
                                a.href = url;
                                a.download = 'Code.gs';
                                document.body.appendChild(a);
                                a.click();
                                document.body.removeChild(a);
                                URL.revokeObjectURL(url);
                              }}
                              className="text-xs font-bold text-gray-700 hover:text-emerald-700 flex items-center gap-1 bg-white px-3 py-1.5 rounded-xl border border-gray-200 shadow-sm cursor-pointer"
                            >
                              <Download size={14} /> Unduh File Code.gs
                            </button>
                            <button 
                              type="button"
                              onClick={async () => {
                                try {
                                  if (navigator.clipboard && navigator.clipboard.writeText) {
                                    await navigator.clipboard.writeText(codeGsText);
                                  } else {
                                    throw new Error('Fallback');
                                  }
                                } catch {
                                  try {
                                    const textarea = document.createElement('textarea');
                                    textarea.value = codeGsText;
                                    document.body.appendChild(textarea);
                                    textarea.select();
                                    document.execCommand('copy');
                                    document.body.removeChild(textarea);
                                  } catch (e) {
                                    console.warn('Copy script error:', e);
                                  }
                                }
                                setCopiedScript(true);
                                setTimeout(() => setCopiedScript(false), 2000);
                              }}
                              className="text-xs font-bold text-emerald-600 hover:text-emerald-700 flex items-center gap-1 bg-white px-3 py-1.5 rounded-xl border border-emerald-500/20 shadow-sm cursor-pointer"
                            >
                              {copiedScript ? <><Check size={14} /> Tersalin!</> : <><Copy size={14} /> Salin Kode</>}
                            </button>
                          </div>
                        </div>
                        <div className="relative">
                          <pre className="w-full max-h-60 overflow-y-auto bg-gray-900 text-gray-100 text-[10px] p-5 rounded-2xl font-mono leading-relaxed select-all">
                            {codeGsText}
                          </pre>
                        </div>
                      </div>
                    </motion.div>
                  )}
                </div>
              </div>

              <div className="flex justify-end pt-4">
                <button 
                  onClick={handleUpdateSettings}
                  disabled={isSavingSettings}
                  className="px-10 py-4 bg-hw-dark text-white rounded-2xl shadow-xl shadow-hw-dark/20 text-sm font-black hover:scale-105 active:scale-95 transition-all"
                >
                  {isSavingSettings ? 'Menyimpan...' : 'Simpan Semua Perubahan'}
                </button>
              </div>
            </div>
          )}
          {/* KELOLA PELATIHAN TAB */}
          {activeTab === 'pelatihan' && !isBendaharaAdmin && (
            <div className="p-4 sm:p-6 space-y-5 bg-slate-50/40 min-h-full">
              {/* Top Module Header & Live Counters */}
              <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-3 sm:gap-4">
                <div className="min-w-0">
                  <h3 className="text-base font-bold text-slate-900 font-display leading-snug">
                    Sistem Manajemen Pelatihan HW Jawa Tengah
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
                    Pusat kendali peserta, presensi materi, pre/post test, evaluasi kelulusan, kurikulum, pelatih, dan pembiayaan
                  </p>
                </div>

                <div className="grid grid-cols-3 sm:flex sm:flex-nowrap items-stretch sm:items-center gap-1.5 sm:gap-2.5 w-full lg:w-auto lg:shrink-0">
                  <div className="px-2 sm:px-3 py-1.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 flex flex-col sm:flex-row items-center justify-center sm:gap-1 text-center tabular-nums min-w-0">
                    <span className="text-[10px] sm:text-xs font-medium sm:font-semibold leading-tight truncate max-w-full">
                      Menunggu<span className="hidden sm:inline">:</span>
                    </span>
                    <span className="text-xs font-bold sm:font-semibold leading-tight mt-0.5 sm:mt-0">
                      {scopedTrainingApps.filter(t => !t.status || t.status === 'pending').length}
                    </span>
                  </div>
                  <div className="px-2 sm:px-3 py-1.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 flex flex-col sm:flex-row items-center justify-center sm:gap-1 text-center tabular-nums min-w-0">
                    <span className="text-[10px] sm:text-xs font-medium sm:font-semibold leading-tight truncate max-w-full">
                      Terverifikasi<span className="hidden sm:inline">:</span>
                    </span>
                    <span className="text-xs font-bold sm:font-semibold leading-tight mt-0.5 sm:mt-0">
                      {scopedTrainingApps.filter(t => t.status === 'approved').length}
                    </span>
                  </div>
                  <div className="px-2 sm:px-3 py-1.5 rounded-lg bg-slate-100 border border-slate-200 text-slate-700 flex flex-col sm:flex-row items-center justify-center sm:gap-1 text-center tabular-nums min-w-0">
                    <span className="text-[10px] sm:text-xs font-medium sm:font-semibold leading-tight truncate max-w-full">
                      Program Aktif<span className="hidden sm:inline">:</span>
                    </span>
                    <span className="text-xs font-bold sm:font-semibold leading-tight mt-0.5 sm:mt-0">
                      {scopedTrainingActivities.length}
                    </span>
                  </div>
                </div>
              </div>

              {isPelatihOnly && (
                <div className="bg-gradient-to-r from-amber-50 via-orange-50/70 to-emerald-50/70 border border-amber-200 rounded-2xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="px-2.5 py-0.5 rounded-md bg-amber-600 text-white text-[10px] font-bold uppercase tracking-wider">
                        Akses {trainerRoleDisplay}
                      </span>
                      <span className="text-xs font-bold text-slate-800">
                        Khusus Pelatihan yang Ditugaskan ({assignedTrainingEntries.length} Program)
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 leading-relaxed">
                      Anda hanya dapat melihat dan mengelola peserta pada pelatihan yang ditugaskan kepada Anda (pelatihan lain tidak ditampilkan). Anda dapat mengelola aktivasi peserta, presensi, Penugasan Wajib 1 &amp; 2, serta evaluasi &amp; piagam, namun penghapusan peserta dinonaktifkan.
                    </p>
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {assignedTrainingEntries.map((entry, idx) => (
                        <span
                          key={entry.activity?.id || idx}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white border border-amber-200 text-xs font-semibold text-slate-800"
                        >
                          <span>{entry.activity?.namaKegiatan || entry.activity?.jenisPelatihan}</span>
                          {entry.activity?.lokasiPelatihan || entry.activity?.lokasi ? (
                            <span className="text-slate-400 font-normal">
                              · {entry.activity?.lokasiPelatihan || entry.activity?.lokasi}
                            </span>
                          ) : null}
                          <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 text-[10px] font-bold">
                            {entry.roleInTraining}
                          </span>
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* 2 MAIN TABS */}
              <div className={cn("grid gap-3 print:hidden", isPelatihOnly ? "grid-cols-1" : "grid-cols-1 sm:grid-cols-2")}>
                <button
                  type="button"
                  onClick={() => setTrainingMainTab('peserta_evaluasi')}
                  className={cn(
                    "px-4 py-4 rounded-2xl text-left transition-all duration-150 cursor-pointer border flex items-center gap-3.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600",
                    trainingMainTab === 'peserta_evaluasi'
                      ? "bg-gradient-to-br from-emerald-800 via-emerald-700 to-teal-700 text-white border-emerald-600 ring-2 ring-emerald-400/35 shadow-md"
                      : "bg-white text-slate-800 border-slate-200 hover:border-emerald-300 hover:bg-emerald-50/40 hover:-translate-y-0.5 shadow-2xs"
                  )}
                >
                  <div
                    className={cn(
                      "w-11 h-11 rounded-xl flex items-center justify-center shrink-0 transition-colors",
                      trainingMainTab === 'peserta_evaluasi'
                        ? "bg-white text-emerald-800 shadow-xs"
                        : "bg-emerald-600 text-white shadow-xs"
                    )}
                  >
                    <UserCheck size={20} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={cn(
                          "text-[11px] font-bold tracking-wide",
                          trainingMainTab === 'peserta_evaluasi' ? "text-emerald-100" : "text-emerald-700"
                        )}
                      >
                        {isPelatihOnly ? 'Dasbor Pengelolaan Tim Pelatih' : 'Tab 1 · Operasional Peserta'}
                      </span>
                      {trainingMainTab === 'peserta_evaluasi' && (
                        <span className="text-[10px] font-bold bg-white/20 text-white px-2 py-0.5 rounded-md">
                          Aktif
                        </span>
                      )}
                    </div>
                    <div
                      className={cn(
                        "text-sm font-bold leading-snug mt-0.5 truncate",
                        trainingMainTab === 'peserta_evaluasi' ? "text-white" : "text-slate-900"
                      )}
                    >
                      Peserta &amp; Evaluasi Pelatihan
                    </div>
                    <div
                      className={cn(
                        "text-[11px] mt-0.5 leading-snug truncate tabular-nums",
                        trainingMainTab === 'peserta_evaluasi' ? "text-emerald-50/90" : "text-slate-500"
                      )}
                    >
                      {scopedTrainingApps.length} Peserta · Presensi, Penugasan Wajib 1 &amp; 2, Piagam
                    </div>
                  </div>
                </button>

                {!isPelatihOnly && (
                  <button
                    type="button"
                    onClick={() => setTrainingMainTab('manajemen_pelatihan')}
                    className={cn(
                      "px-4 py-4 rounded-2xl text-left transition-all duration-150 cursor-pointer border flex items-center gap-3.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600",
                      trainingMainTab === 'manajemen_pelatihan'
                        ? "bg-gradient-to-br from-teal-800 via-cyan-700 to-sky-700 text-white border-teal-600 ring-2 ring-teal-400/35 shadow-md"
                        : "bg-white text-slate-800 border-slate-200 hover:border-teal-300 hover:bg-sky-50/40 hover:-translate-y-0.5 shadow-2xs"
                    )}
                  >
                    <div
                      className={cn(
                        "w-11 h-11 rounded-xl flex items-center justify-center shrink-0 transition-colors",
                        trainingMainTab === 'manajemen_pelatihan'
                          ? "bg-white text-teal-800 shadow-xs"
                          : "bg-teal-600 text-white shadow-xs"
                      )}
                    >
                      <GraduationCap size={20} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={cn(
                            "text-[11px] font-bold tracking-wide",
                            trainingMainTab === 'manajemen_pelatihan' ? "text-sky-100" : "text-teal-700"
                          )}
                        >
                          Tab 2 · Konfigurasi Program
                        </span>
                        {trainingMainTab === 'manajemen_pelatihan' && (
                          <span className="text-[10px] font-bold bg-white/20 text-white px-2 py-0.5 rounded-md">
                            Aktif
                          </span>
                        )}
                      </div>
                      <div
                        className={cn(
                          "text-sm font-bold leading-snug mt-0.5 truncate",
                          trainingMainTab === 'manajemen_pelatihan' ? "text-white" : "text-slate-900"
                        )}
                      >
                        Manajemen Pelatihan
                      </div>
                      <div
                        className={cn(
                          "text-[11px] mt-0.5 leading-snug truncate tabular-nums",
                          trainingMainTab === 'manajemen_pelatihan' ? "text-sky-50/90" : "text-slate-500"
                        )}
                      >
                        {allTrainingActivitiesList.length} Program · Jenis, Jenjang, Kurikulum, Pelatih &amp; Biaya
                      </div>
                    </div>
                  </button>
                )}
              </div>

              {/* TAB 1: PESERTA & EVALUASI */}
              {trainingMainTab === 'peserta_evaluasi' && (
                <div className="space-y-4">
                  {(() => {
                    const activeTrainingApps = scopedTrainingApps.filter((t) => {
                      const st = String(t?.status || '').toLowerCase();
                      return st === 'approved' || st === 'aktif' || st === 'terverifikasi' || st === 'disetujui';
                    });
                    const testedCount = activeTrainingApps.filter(
                      (t) => getAppPreTestScore(t) !== null || getAppPostTestScore(t) !== null
                    ).length;
                    const pw2FullCount = activeTrainingApps.filter(
                      (t) => extractPenugasanWajib2(t).scores.overall >= 100
                    ).length;
                    const piagamIssuedCount = activeTrainingApps.filter(
                      (t) => t.validasiPiagam === true || t.validasiPiagam === 'true' || t.statusKelulusan === 'Lulus'
                    ).length;

                    const subMenus = [
                      {
                        id: 'peserta',
                        title: '1. Data Peserta',
                        sub: `${scopedTrainingApps.length} Terdaftar · ${activeTrainingApps.length} Aktif`,
                        icon: Users,
                        iconBg: 'bg-emerald-600',
                        hoverClass: 'hover:border-emerald-300 hover:bg-emerald-50/40'
                      },
                      {
                        id: 'presensi',
                        title: '2. Rekap Presensi',
                        sub: `Kehadiran ${activeTrainingApps.length} Peserta Live`,
                        icon: CheckCircle2,
                        iconBg: 'bg-teal-600',
                        hoverClass: 'hover:border-teal-300 hover:bg-teal-50/40'
                      },
                      {
                        id: 'ujian',
                        title: '3. Penugasan Wajib 1',
                        sub: `Pre/Post Test · ${testedCount} Peserta`,
                        icon: FileText,
                        iconBg: 'bg-blue-600',
                        hoverClass: 'hover:border-blue-300 hover:bg-blue-50/40'
                      },
                      {
                        id: 'tugas2',
                        title: '4. Penugasan Wajib 2',
                        sub: `Syiar, Refleksi, RTL & Penilaian · ${pw2FullCount} Lengkap`,
                        icon: ClipboardList,
                        iconBg: 'bg-indigo-600',
                        hoverClass: 'hover:border-indigo-300 hover:bg-indigo-50/40'
                      },
                      ...(!isPelatihOnly || assignedTrainingEntries.some((e) => e.isPelatih)
                        ? [
                            {
                              id: 'penilaian_pelatih',
                              title: isPelatihOnly ? '5. Penilaian Saya' : '5. Penilaian Pelatih',
                              sub: isPelatihOnly ? 'Evaluasi Peserta untuk Anda' : 'Rekap, Grafik & Ekspor',
                              icon: Star,
                              iconBg: 'bg-emerald-700',
                              hoverClass: 'hover:border-emerald-300 hover:bg-emerald-50/40'
                            }
                          ]
                        : []),
                      ...(!isPelatihOnly
                        ? [
                            {
                              id: 'penilaian_pelatihan',
                              title: '6. Penilaian Pelatihan',
                              sub: '38 Indikator · Grafik & Ekspor',
                              icon: ClipboardCheck,
                              iconBg: 'bg-teal-700',
                              hoverClass: 'hover:border-teal-300 hover:bg-teal-50/40'
                            },
                            {
                              id: 'penilaian_peserta',
                              title: '7. Penilaian Peserta',
                              sub: 'Peer Assessment · 23 Indikator & Rekap',
                              icon: Users,
                              iconBg: 'bg-emerald-800',
                              hoverClass: 'hover:border-emerald-300 hover:bg-emerald-50/40'
                            }
                          ]
                        : []),
                      {
                        id: 'evaluasi',
                        title: !isPelatihOnly
                          ? '8. Evaluasi & Piagam'
                          : assignedTrainingEntries.some((e) => e.isPelatih)
                            ? '6. Evaluasi & Piagam'
                            : '5. Evaluasi & Piagam',
                        sub: `Nilai Akhir · ${piagamIssuedCount} Piagam Terbit`,
                        icon: Award,
                        iconBg: 'bg-amber-600',
                        hoverClass: 'hover:border-amber-300 hover:bg-amber-50/40'
                      },
                      {
                        id: 'form_supervisor',
                        title: !isPelatihOnly ? '9. Form Supervisor Pelatihan' : '8. Form Supervisor Pelatihan',
                        sub: 'Monitoring, Administrasi & Cetak',
                        icon: FileCheck2,
                        iconBg: 'bg-slate-800',
                        hoverClass: 'hover:border-slate-300 hover:bg-slate-50/70'
                      },
                      {
                        id: 'buku_bepergian',
                        title: '10. Buku Bepergian Peserta',
                        sub: 'Pencatatan Izin Keluar-Masuk Zona Pelatihan, Durasi, Alasan, Persetujuan dan Riwayat Peserta',
                        icon: BookOpen,
                        iconBg: 'bg-blue-800',
                        hoverClass: 'hover:border-blue-300 hover:bg-blue-50/40'
                      }
                    ];

                    return (
                      <div className="space-y-2 print:hidden">
                        <div className="flex items-center justify-between px-1 text-xs">
                          <span className="font-semibold text-slate-600">
                            Menu Peserta &amp; Evaluasi Pelatihan
                          </span>
                          <span className="text-slate-500 tabular-nums">
                            {subMenus.length} Menu · Sinkron Realtime
                          </span>
                        </div>
                        <div
                          className={cn(
                            'grid grid-cols-2 sm:grid-cols-3 gap-3',
                            subMenus.length >= 7
                              ? 'lg:grid-cols-4'
                              : subMenus.length >= 6
                                ? 'lg:grid-cols-6'
                                : 'lg:grid-cols-5'
                          )}
                        >
                          {subMenus.map((sub) => {
                            const Icon = sub.icon;
                            const isActive = trainingSubTab === sub.id;
                            return (
                              <button
                                key={sub.id}
                                type="button"
                                onClick={() => setTrainingSubTab(sub.id as any)}
                                className={cn(
                                  "p-4 rounded-2xl border text-left transition-all duration-150 cursor-pointer flex flex-col justify-between gap-3 group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600",
                                  isActive
                                    ? "bg-gradient-to-br from-emerald-800 via-emerald-700 to-teal-700 text-white border-emerald-500 ring-2 ring-emerald-400/40 shadow-md"
                                    : `bg-white text-slate-800 border-slate-200 shadow-2xs hover:-translate-y-0.5 hover:shadow-sm ${sub.hoverClass}`
                                )}
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <div
                                    className={cn(
                                      "w-9 h-9 rounded-xl flex items-center justify-center shrink-0 transition-transform duration-150 group-hover:scale-105",
                                      isActive ? "bg-white text-emerald-900 shadow-xs" : `${sub.iconBg} text-white shadow-xs`
                                    )}
                                  >
                                    <Icon size={17} />
                                  </div>
                                  {isActive && (
                                    <span className="text-[10px] font-bold bg-white/20 text-white px-2 py-0.5 rounded-md">
                                      Aktif
                                    </span>
                                  )}
                                </div>
                                <div className="min-w-0">
                                  <div
                                    className={cn(
                                      "text-xs sm:text-[13px] font-bold leading-snug truncate",
                                      isActive ? "text-white" : "text-slate-900"
                                    )}
                                  >
                                    {sub.title}
                                  </div>
                                  <div
                                    className={cn(
                                      "text-[11px] font-medium mt-0.5 truncate tabular-nums",
                                      isActive ? "text-emerald-100" : "text-slate-500"
                                    )}
                                  >
                                    {sub.sub}
                                  </div>
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })()}

                  {trainingSubTab === 'peserta' && (
                    <DataPesertaPelatihanPanel
                      trainingApps={scopedTrainingApps}
                      memberLookupMap={trainingMemberLookupMap}
                      settings={scopedSettings}
                      isSuperAdmin={isSuperAdminAccount}
                      canDeleteParticipant={!isPelatihOnly}
                      canMoveTraining={!isPelatihOnly}
                      onOpenTestViewer={(app) => setViewingTestApp(app)}
                      onOpenParticipantDashboard={(app) => {
                        if (!isSuperAdminAccount || !app?.id) return;
                        const identity = getUnifiedParticipantIdentity(app, trainingMemberLookupMap);
                        const enrichedSnapshot = {
                          ...app,
                          nama: identity.nama || app.nama || app.namaLengkap || '',
                          namaLengkap: identity.nama || app.namaLengkap || app.nama || '',
                          noKta: identity.noKta || app.noKta || app.nomorKta || '',
                          nomorKta: identity.noKta || app.nomorKta || app.noKta || '',
                          email: identity.email || app.email || '',
                          noWa: identity.noWa || app.noWa || app.noHp || '',
                          asalDaerah: identity.asalDaerah || app.asalDaerah || '',
                          qabilah: identity.qabilah || app.qabilah || '',
                          photo: identity.photo || app.photo || ''
                        };
                        try {
                          sessionStorage.setItem(
                            'hw_superadmin_preview_training_app',
                            JSON.stringify(enrichedSnapshot)
                          );
                        } catch {
                          // ignore sessionStorage error
                        }
                        navigate(`/pelatihan?previewAppId=${encodeURIComponent(String(app.id))}`);
                      }}
                      onOpenAddModal={() => {
                        setAddParticipantMode('select');
                        const createdOptions = getCreatedTrainingProgramOptions();
                        const defaultProg = createdOptions[0];
                        setAddParticipantForm((prev) => ({
                          ...prev,
                          activityId: defaultProg?.id || '',
                          jenisPelatihan: defaultProg?.jenisPelatihan || '',
                          pelatihanAkanDiikuti: defaultProg?.name || '',
                          lokasiPelatihan: defaultProg?.location || '',
                          tanggalPelatihan: defaultProg?.date || '',
                          biayaPelatihan: defaultProg?.fee || prev.biayaPelatihan,
                          rekeningPembiayaan: defaultProg?.rekening || prev.rekeningPembiayaan
                        }));
                        setIsAddParticipantModalOpen(true);
                      }}
                      onOpenEditModal={(app) => {
                        const linkedMember =
                          (app.userId && trainingMemberLookupMap.get(`id:${app.userId}`)) ||
                          (app.email && trainingMemberLookupMap.get(`email:${String(app.email).toLowerCase().trim()}`)) ||
                          null;
                        setEditingTrainingApp({
                          ...app,
                          nama: app.nama || app.namaLengkap || linkedMember?.namaLengkap || '',
                          namaLengkap: app.namaLengkap || app.nama || linkedMember?.namaLengkap || '',
                          noKta: app.noKta || app.nomorKta || app.nbm || linkedMember?.noKta || (linkedMember as any)?.nbm || '',
                          nomorKta: app.nomorKta || app.noKta || app.nbm || linkedMember?.noKta || (linkedMember as any)?.nbm || '',
                          nbm: app.nbm || app.noKta || app.nomorKta || linkedMember?.noKta || (linkedMember as any)?.nbm || '',
                          email: app.email || linkedMember?.email || '',
                          noWa: app.noWa || app.noHp || linkedMember?.noHp || '',
                          tempatLahir: app.tempatLahir || linkedMember?.tempatLahir || '',
                          tanggalLahir: app.tanggalLahir || linkedMember?.tanggalLahir || '',
                          jenisKelamin: app.jenisKelamin || linkedMember?.jenisKelamin || 'L',
                          asalDaerah: app.asalDaerah || linkedMember?.asalKwarda || '',
                          qabilah: app.qabilah || linkedMember?.qabilah || '',
                          pelatihGolongan: app.pelatihGolongan || linkedMember?.golongan || 'Tunas Athfal'
                        });
                        setIsEditTrainingModalOpen(true);
                      }}
                      onApprove={(app) => handleApproveTraining(app.id)}
                      onSetPending={(app) => handlePendingTraining(app.id)}
                      onReject={(app) => handleOpenRejectTraining(app.id)}
                      onTogglePayment={async (app) => {
                        const payStr = String(app.statusPembayaran || '').toLowerCase();
                        const isCurrentlyLunas = payStr.includes('lunas') && !payStr.includes('belum');
                        const nextPay: 'Lunas' | 'Belum Lunas' = isCurrentlyLunas ? 'Belum Lunas' : 'Lunas';
                        const updatedApp = { ...app, statusPembayaran: nextPay, updatedAt: new Date().toISOString() };
                        setTrainingApps(prev =>
                          prev.map(x => (String(x.id) === String(app.id) ? updatedApp : x))
                        );
                        try {
                          await sheetsService.bulkUpdateTrainingPayment([updatedApp], nextPay);
                          showToast('success', `Status pembayaran diubah menjadi ${nextPay} & tersimpan ke Spreadsheet.`);
                        } catch (err: any) {
                          showToast('error', `Gagal menyimpan status pembayaran: ${err?.message || 'Cek koneksi internet'}`);
                        }
                      }}
                      onDelete={(app) => handleDeleteTrainingParticipant(app.id, app.nama || app.namaLengkap)}
                      onBulkUpdateStatus={async (apps, nextStatus, onProgress) => {
                        setBackgroundProcessingText(`Memperbarui status 0/${apps.length} peserta pelatihan...`);
                        try {
                          const nowIso = new Date().toISOString();
                          const updatesMap = new Map<string, any>();
                          apps.forEach(a => {
                            updatesMap.set(String(a.id), { ...a, status: nextStatus, updatedAt: nowIso });
                          });
                          setTrainingApps(prev => prev.map(x => updatesMap.get(String(x.id)) || x));

                          const res = await sheetsService.bulkUpdateTrainingStatus(apps, nextStatus, (done, total) => {
                            setBackgroundProcessingText(`Memperbarui status ${done}/${total} peserta pelatihan...`);
                            onProgress?.(done, total);
                          });

                          if (nextStatus === 'approved') {
                            const mData = await sheetsService.getMembers().catch(() => null);
                            if (Array.isArray(mData) && mData.length > 0) {
                              setMembers(mData);
                            }
                          }
                          if (res.failedCount > 0) {
                            showToast(
                              'info',
                              `${res.syncedCount}/${res.total} peserta berhasil diperbarui (${res.failedCount} gagal disinkronkan, silakan coba ulang).`
                            );
                          } else {
                            showToast(
                              'success',
                              nextStatus === 'approved'
                                ? `${res.total} peserta pelatihan disetujui & tersimpan ke Spreadsheet!`
                                : `${res.total} peserta pelatihan berhasil diubah menjadi Menunggu & tersimpan!`
                            );
                          }
                        } catch (err: any) {
                          showToast('error', `Gagal memperbarui status massal: ${err?.message || 'Cek koneksi'}`);
                        } finally {
                          setBackgroundProcessingText(null);
                        }
                      }}
                      onBulkUpdatePayment={async (apps, nextPayment, onProgress) => {
                        setBackgroundProcessingText(`Memperbarui pembayaran ${apps.length} peserta menjadi ${nextPayment}...`);
                        try {
                          const nowIso = new Date().toISOString();
                          const updatesMap = new Map<string, any>();
                          apps.forEach(a => {
                            updatesMap.set(String(a.id), { ...a, statusPembayaran: nextPayment, updatedAt: nowIso });
                          });
                          setTrainingApps(prev => prev.map(x => updatesMap.get(String(x.id)) || x));

                          await sheetsService.bulkUpdateTrainingPayment(apps, nextPayment, (done, total) => {
                            setBackgroundProcessingText(`Menyimpan pembayaran ${done}/${total} peserta (${nextPayment})...`);
                            onProgress?.(done, total);
                          });

                          showToast('success', `Pembayaran ${apps.length} peserta diubah menjadi ${nextPayment} & tersimpan permanen ke Spreadsheet!`);
                        } catch (err: any) {
                          showToast('error', `Gagal memperbarui status pembayaran massal: ${err?.message || 'Cek koneksi'}`);
                        } finally {
                          setBackgroundProcessingText(null);
                        }
                      }}
                      onBulkMoveTraining={isPelatihOnly ? undefined : async (apps, targetActivity, onProgress) => {
                        setBackgroundProcessingText(`Memindahkan 0/${apps.length} peserta ke ${targetActivity.namaKegiatan}...`);
                        try {
                          const nowIso = new Date().toISOString();
                          const updatesMap = new Map<string, any>();
                          apps.forEach(a => {
                            updatesMap.set(String(a.id), {
                              ...a,
                              activityId: targetActivity.id || a.activityId,
                              pelatihanAkanDiikuti: targetActivity.namaKegiatan || a.pelatihanAkanDiikuti,
                              jenisPelatihan: targetActivity.jenisPelatihan || a.jenisPelatihan,
                              lokasiPelatihan: targetActivity.lokasi || a.lokasiPelatihan,
                              tanggalPelatihan: targetActivity.tanggal || a.tanggalPelatihan,
                              biayaPelatihan: targetActivity.biaya || a.biayaPelatihan,
                              updatedAt: nowIso
                            });
                          });
                          setTrainingApps(prev => prev.map(x => updatesMap.get(String(x.id)) || x));

                          const res = await sheetsService.bulkMoveTrainingParticipants(apps, targetActivity, (done, total) => {
                            setBackgroundProcessingText(`Memindahkan ${done}/${total} peserta ke ${targetActivity.namaKegiatan}...`);
                            onProgress?.(done, total);
                          });

                          if (res.failedCount > 0) {
                            showToast('info', `${res.syncedCount}/${res.total} peserta berhasil dipindahkan (${res.failedCount} gagal disinkronkan).`);
                          } else {
                            showToast('success', `${res.total} peserta berhasil dipindahkan ke "${targetActivity.namaKegiatan}"!`);
                          }
                        } catch (err: any) {
                          showToast('error', `Gagal memindahkan peserta massal: ${err?.message || 'Cek koneksi'}`);
                        } finally {
                          setBackgroundProcessingText(null);
                        }
                      }}
                      onBulkDelete={isPelatihOnly ? undefined : async (apps, onProgress) => {
                        if (isPelatihOnly) {
                          showToast('error', 'Pelatih dan Asisten Pelatih tidak diizinkan menghapus peserta pelatihan.');
                          return;
                        }
                        setBackgroundProcessingText(`Menghapus 0/${apps.length} peserta pelatihan...`);
                        try {
                          const delIds = new Set(apps.map(a => String(a.id)));
                          setTrainingApps(prev =>
                            prev.filter(x => !delIds.has(String(x.id)) && !apps.some(a => isSameTrainingParticipant(x, a)))
                          );

                          const res = await sheetsService.bulkDeleteTrainingParticipants(apps, (done, total) => {
                            setBackgroundProcessingText(`Menghapus ${done}/${total} peserta pelatihan...`);
                            onProgress?.(done, total);
                          });

                          const [tApps, mData] = await Promise.all([
                            sheetsService.getTrainingApplications(true).catch(() => null),
                            sheetsService.getMembers(true).catch(() => null)
                          ]);
                          if (Array.isArray(tApps)) setTrainingApps(tApps);
                          if (Array.isArray(mData)) setMembers(mData);

                          if (res.failedCount > 0) {
                            showToast('info', `${res.syncedCount}/${res.total} peserta berhasil dihapus (${res.failedCount} gagal dihapus dari Spreadsheet).`);
                          } else {
                            showToast('success', `${res.total} peserta pelatihan berhasil dihapus!`);
                          }
                        } catch (err: any) {
                          showToast('error', `Gagal menghapus peserta massal: ${err?.message || 'Cek koneksi'}`);
                        } finally {
                          setBackgroundProcessingText(null);
                        }
                      }}
                      onSendWaTagihan={(app) => setWaTagihanApp(app)}
                      onExportExcel={(rows) => exportTrainingParticipantsToExcel(rows)}
                      onExportPdf={(rows) => exportTrainingParticipantsToPDF(rows)}
                    />
                  )}

                  {trainingSubTab === 'presensi' && (
                    <RekapPresensiPanel
                      trainingApps={scopedTrainingApps}
                      memberLookupMap={trainingMemberLookupMap}
                      settings={scopedSettings}
                      onUpdateAttendance={handleStructuredAttendanceUpdate}
                      onSaveSettings={async (updatedSettings) => {
                        const nextFullSettings = isPelatihOnly
                          ? {
                              ...settings,
                              ...(updatedSettings?.trainingCurricula
                                ? { trainingCurricula: updatedSettings.trainingCurricula }
                                : {})
                            }
                          : updatedSettings;
                        await sheetsService.saveSettings(nextFullSettings);
                        setSettings(nextFullSettings);
                      }}
                      onRefreshLive={async () => {
                        const fresh = await sheetsService.getTrainingApplications(true);
                        if (Array.isArray(fresh)) {
                          setTrainingApps(fresh.filter(t => isValidTrainingApp(t)));
                        }
                      }}
                      onExportExcel={(rows, label) => exportTrainingAttendanceToExcel(rows, label)}
                      onExportPdf={(rows, label) => exportTrainingAttendanceToPDF(rows, label)}
                      showToast={showToast}
                    />
                  )}

                  {trainingSubTab === 'ujian' && (
                    <TestManagementPanel
                      settings={scopedSettings}
                      applications={scopedTrainingApps}
                      memberLookupMap={trainingMemberLookupMap}
                      isPelatihScoped={isPelatihOnly}
                      actor={user}
                      onViewTestApp={(app) => setViewingTestApp(app)}
                      onRefreshLive={async () => {
                        const fresh = await sheetsService.getTrainingApplications(true);
                        if (Array.isArray(fresh)) {
                          setTrainingApps(fresh.filter(t => isValidTrainingApp(t)));
                        }
                      }}
                      onSaveSettings={async (updatedSettings) => {
                        const nextFullSettings = isPelatihOnly
                          ? {
                              ...settings,
                              ...(updatedSettings?.testConfigsByTarget ? { testConfigsByTarget: updatedSettings.testConfigsByTarget } : {}),
                              ...(updatedSettings?.testAccessByTarget ? { testAccessByTarget: updatedSettings.testAccessByTarget } : {}),
                              ...(updatedSettings?.testSettingsUpdatedAt ? { testSettingsUpdatedAt: updatedSettings.testSettingsUpdatedAt } : {})
                            }
                          : updatedSettings;
                        await sheetsService.saveSettings(nextFullSettings);
                        setSettings(nextFullSettings);
                      }}
                      onRestoreCompleted={(result) => {
                        if (Array.isArray(result.nextTrainingApps)) {
                          setTrainingApps(result.nextTrainingApps.filter(t => isValidTrainingApp(t)));
                        }
                        if (result.restoredTestSettings && result.nextSettings && !isPelatihOnly) {
                          setSettings(result.nextSettings);
                        }
                      }}
                      showToast={showToast}
                    />
                  )}

                  {trainingSubTab === 'tugas2' && (
                    <AdminPenugasanWajib2Panel
                      trainingApps={scopedTrainingApps}
                      memberLookupMap={trainingMemberLookupMap}
                      settings={scopedSettings}
                      actor={user}
                      isPelatihScoped={isPelatihOnly}
                      onRefreshLive={async () => {
                        const fresh = await sheetsService.getTrainingApplications(true);
                        if (Array.isArray(fresh)) {
                          setTrainingApps(fresh.filter(t => isValidTrainingApp(t)));
                        }
                      }}
                      onSaveSettings={async (updatedSettings) => {
                        const nextFullSettings = isPelatihOnly
                          ? {
                              ...settings,
                              ...(updatedSettings?.testConfigsByTarget ? { testConfigsByTarget: updatedSettings.testConfigsByTarget } : {}),
                              ...(updatedSettings?.testAccessByTarget ? { testAccessByTarget: updatedSettings.testAccessByTarget } : {}),
                              ...(updatedSettings?.testSettingsUpdatedAt ? { testSettingsUpdatedAt: updatedSettings.testSettingsUpdatedAt } : {})
                            }
                          : updatedSettings;
                        await sheetsService.saveSettings(nextFullSettings);
                        setSettings(nextFullSettings);
                      }}
                      onRestoreCompleted={(result) => {
                        if (Array.isArray(result.nextTrainingApps)) {
                          setTrainingApps(result.nextTrainingApps.filter(t => isValidTrainingApp(t)));
                        }
                        if (result.restoredTestSettings && result.nextSettings && !isPelatihOnly) {
                          setSettings(result.nextSettings);
                        }
                      }}
                      onOpenSubmissionViewer={(app) => setViewingTestApp(app)}
                      showToast={showToast}
                      trainerEvaluationContent={
                        isPelatihOnly ? (
                          assignedTrainingEntries.some((e) => e.isPelatih) ? (
                            <TrainerSelfEvaluationDashboard
                              user={user}
                              assignedTrainingEntries={assignedTrainingEntries}
                              scopedTrainingApps={scopedTrainingApps}
                              allTrainingActivities={allTrainingActivitiesList}
                            />
                          ) : undefined
                        ) : (
                          <AdminTrainerEvaluationPanel
                            trainingApps={scopedTrainingApps}
                            trainingActivities={scopedTrainingActivities}
                            memberLookupMap={trainingMemberLookupMap}
                            members={members}
                            settings={scopedSettings}
                            showToast={showToast}
                          />
                        )
                      }
                      trainingEvaluationContent={
                        !isPelatihOnly ? (
                          <AdminTrainingEvaluationPanel
                            trainingApps={scopedTrainingApps}
                            trainingActivities={scopedTrainingActivities}
                            memberLookupMap={trainingMemberLookupMap}
                            showToast={showToast}
                          />
                        ) : undefined
                      }
                      peerEvaluationContent={
                        !isPelatihOnly ? (
                          <AdminPeerEvaluationPanel
                            trainingApps={scopedTrainingApps}
                            trainingActivities={scopedTrainingActivities}
                            memberLookupMap={trainingMemberLookupMap}
                            actor={user}
                            showToast={showToast}
                          />
                        ) : undefined
                      }
                    />
                  )}

                  {trainingSubTab === 'penilaian_pelatih' && (
                    isPelatihOnly ? (
                      <TrainerSelfEvaluationDashboard
                        user={user}
                        assignedTrainingEntries={assignedTrainingEntries}
                        scopedTrainingApps={scopedTrainingApps}
                        allTrainingActivities={allTrainingActivitiesList}
                      />
                    ) : (
                      <AdminTrainerEvaluationPanel
                        trainingApps={scopedTrainingApps}
                        trainingActivities={scopedTrainingActivities}
                        memberLookupMap={trainingMemberLookupMap}
                        members={members}
                        settings={scopedSettings}
                        showToast={showToast}
                      />
                    )
                  )}

                  {trainingSubTab === 'penilaian_pelatihan' && !isPelatihOnly && (
                    <AdminTrainingEvaluationPanel
                      trainingApps={scopedTrainingApps}
                      trainingActivities={scopedTrainingActivities}
                      memberLookupMap={trainingMemberLookupMap}
                      showToast={showToast}
                    />
                  )}

                  {trainingSubTab === 'penilaian_peserta' && !isPelatihOnly && (
                    <AdminPeerEvaluationPanel
                      trainingApps={scopedTrainingApps}
                      trainingActivities={scopedTrainingActivities}
                      memberLookupMap={trainingMemberLookupMap}
                      actor={user}
                      showToast={showToast}
                    />
                  )}

                  {trainingSubTab === 'evaluasi' && (
                    <RekapEvaluasiPanel
                      trainingApps={scopedTrainingApps}
                      memberLookupMap={trainingMemberLookupMap}
                      settings={scopedSettings}
                      onOpenSubmissionViewer={(app) => setViewingTestApp(app)}
                      onOpenGradingModal={(app) => handleOpenGradingModal(app)}
                      onOpenPiagamModal={(app) => {
                        setPiagamParticipant(app);
                        setIsPiagamModalOpen(true);
                      }}
                      onTogglePiagamValidation={(app, nextValidated, finalScore) =>
                        handleTogglePiagamValidation(app, nextValidated, finalScore)
                      }
                      onRefreshLive={async () => {
                        const fresh = await sheetsService.getTrainingApplications(true);
                        if (Array.isArray(fresh)) {
                          setTrainingApps(fresh.filter(t => isValidTrainingApp(t)));
                        }
                      }}
                      onExportExcel={(rows) => exportTrainingGraduationToExcel(rows)}
                      onExportPdf={(rows) => exportTrainingGraduationToPDF(rows)}
                    />
                  )}

                  {trainingSubTab === 'form_supervisor' && (
                    <TrainingSupervisorFormPanel
                      user={user}
                      assignedTrainingEntries={assignedTrainingEntries}
                      trainingActivities={scopedTrainingActivities}
                      allTrainingActivities={allTrainingActivitiesList}
                      trainingApps={scopedTrainingApps}
                      members={members}
                      memberLookupMap={trainingMemberLookupMap}
                      settings={settings}
                      onRefreshLive={async () => {
                        const [freshApps, freshMembers, freshSettings] = await Promise.all([
                          sheetsService.getTrainingApplications(true),
                          sheetsService.getMembers(true),
                          sheetsService.getSettings()
                        ]);
                        if (Array.isArray(freshApps)) {
                          setTrainingApps(freshApps.filter((t) => isValidTrainingApp(t)));
                        }
                        if (Array.isArray(freshMembers)) {
                          setMembers(freshMembers);
                        }
                        if (freshSettings && typeof freshSettings === 'object') {
                          setSettings(freshSettings);
                        }
                      }}
                      showToast={showToast}
                    />
                  )}

                  {trainingSubTab === 'buku_bepergian' && (
                    <AdminTravelBookPanel
                      trainingApps={scopedTrainingApps}
                      trainingActivities={scopedTrainingActivities}
                      memberLookupMap={trainingMemberLookupMap}
                      actor={user}
                      isPelatihOnly={isPelatihOnly}
                      assignedTrainingEntries={assignedTrainingEntries}
                      settings={settings}
                      onSaveSettings={
                        !isPelatihOnly
                          ? async (updatedSettings) => {
                              await sheetsService.saveSettings(updatedSettings);
                              setSettings(updatedSettings);
                            }
                          : undefined
                      }
                      showToast={showToast}
                    />
                  )}
                </div>
              )}

              {/* TAB 2: MANAJEMEN PELATIHAN */}
              {trainingMainTab === 'manajemen_pelatihan' && !isPelatihOnly && (
                <ManajemenPelatihanPanel
                  settings={settings}
                  allTrainingActivities={allTrainingActivitiesList}
                  trainingApps={trainingApps}
                  detectedJari1Members={detectedJayaMatahari1Members}
                  detectedJati2Members={detectedJayaMelati2Members}
                  onSaveSettings={async (updatedSettings) => {
                    await sheetsService.saveSettings(updatedSettings);
                    setSettings(updatedSettings);
                  }}
                  onOpenNewActivityModal={() => handleOpenPelatihanModal()}
                  onOpenEditActivityModal={(act) => handleOpenPelatihanModal(act)}
                  onDeleteActivity={async (act) => {
                    if (isPanduAdmin) {
                      showToast('error', 'Admin Pandu tidak memiliki hak akses untuk menghapus pelatihan yang sudah ada.');
                      return;
                    }
                    const filtered = (settings.trainingActivities || []).filter((item: any) => item?.id !== act?.id);
                    const updatedSettings = { ...settings, trainingActivities: filtered };
                    setSettings(updatedSettings);
                    try {
                      setLoading(true);
                      await sheetsService.saveSettings(updatedSettings);
                      await sheetsService.deleteActivity(
                        act.id || '',
                        act.namaPelatihan || act.namaKegiatan || act.title || act.jenisPelatihan
                      );
                      showToast('success', 'Program pelatihan berhasil dihapus.');
                    } catch (e: any) {
                      showToast('error', 'Gagal menghapus program pelatihan: ' + (e?.message || 'Error'));
                    } finally {
                      setLoading(false);
                    }
                  }}
                  onBulkAssignActivity={async (actName) => {
                    const target = allTrainingActivitiesList.find(
                      (a: any) => a.namaKegiatan === actName || a.namaPelatihan === actName
                    );
                    await handleSetAllToActivity(target);
                  }}
                  onExportActivitiesExcel={exportTrainingActivitiesToExcel}
                  onExportActivitiesPdf={exportTrainingActivitiesToPDF}
                  canDeleteTraining={!isPanduAdmin}
                  showToast={showToast}
                />
              )}
            </div>
          )}

          {/* KEGIATAN TAB */}
          {activeTab === 'kegiatan' && !isBendaharaAdmin && (
            <div className="p-4 sm:p-6 md:p-8 space-y-5 sm:space-y-6">
              {/* Header */}
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 bg-gradient-to-r from-hw-dark to-slate-900 p-5 sm:p-6 rounded-3xl text-white">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <Calendar className="text-emerald-400 shrink-0" size={18} />
                    <span className="text-[11px] font-bold tracking-wide text-emerald-400">Resmi HW Jateng</span>
                  </div>
                  <h3 className="text-base sm:text-lg font-black font-display mt-0.5">Manajemen Kegiatan HW Jateng</h3>
                  <p className="text-xs text-slate-300 mt-0.5">Input dan kelola agenda kegiatan kepanduan wilayah Jawa Tengah</p>
                </div>

                <button
                  type="button"
                  onClick={() => handleOpenActivityModal()}
                  className="w-full sm:w-auto px-4 sm:px-5 py-2.5 sm:py-3 bg-hw-green hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition-all shadow-lg shadow-hw-green/20 flex items-center justify-center gap-2 cursor-pointer shrink-0 whitespace-nowrap"
                >
                  <Plus size={16} /> Tambah Kegiatan Baru
                </button>
              </div>

              {/* Sub-tab Navigation - Responsive Boxy Menu Tiles */}
              <div className="space-y-2">
                <div className="flex items-center justify-between px-1 text-xs">
                  <span className="font-semibold text-slate-600">Menu Manajemen Kegiatan</span>
                  <span className="text-slate-500 tabular-nums">4 Menu</span>
                </div>
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3">
                  {[
                    {
                      id: 'kegiatan',
                      title: 'Daftar Kegiatan',
                      sub: `${activitiesList.filter(a => !isOnlyTrainingActivity(a)).length} Agenda Aktif`,
                      icon: Calendar,
                      iconBg: 'bg-emerald-600',
                      hoverClass: 'hover:border-emerald-300 hover:bg-emerald-50/40'
                    },
                    {
                      id: 'jenis',
                      title: 'Jenis Kegiatan',
                      sub: `${activityCategoriesList.length} Kategori`,
                      icon: Tag,
                      iconBg: 'bg-teal-600',
                      hoverClass: 'hover:border-teal-300 hover:bg-teal-50/40'
                    },
                    {
                      id: 'peserta',
                      title: 'Peserta Terdaftar',
                      sub: `${validActivityApplications.length} Peserta`,
                      icon: Users,
                      iconBg: 'bg-blue-600',
                      hoverClass: 'hover:border-blue-300 hover:bg-blue-50/40'
                    },
                    {
                      id: 'presensi',
                      title: 'Rekap Presensi',
                      sub: 'Scan QR & Daftar Hadir',
                      icon: QrCode,
                      iconBg: 'bg-indigo-600',
                      hoverClass: 'hover:border-indigo-300 hover:bg-indigo-50/40'
                    }
                  ].map((item) => {
                    const Icon = item.icon;
                    const isActive = activitySubTab === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setActivitySubTab(item.id as any)}
                        className={cn(
                          "p-3.5 sm:p-4 rounded-2xl border text-left transition-all duration-150 cursor-pointer flex flex-col justify-between gap-2.5 sm:gap-3 group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600",
                          isActive
                            ? "bg-gradient-to-br from-emerald-800 via-emerald-700 to-teal-700 text-white border-emerald-500 ring-2 ring-emerald-400/40 shadow-md"
                            : `bg-white text-slate-800 border-slate-200 shadow-2xs hover:-translate-y-0.5 hover:shadow-sm ${item.hoverClass}`
                        )}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div
                            className={cn(
                              "w-9 h-9 rounded-xl flex items-center justify-center shrink-0 transition-transform duration-150 group-hover:scale-105",
                              isActive ? "bg-white text-emerald-900 shadow-xs" : `${item.iconBg} text-white shadow-xs`
                            )}
                          >
                            <Icon size={17} />
                          </div>
                          {isActive && (
                            <span className="text-[10px] font-bold bg-white/20 text-white px-2 py-0.5 rounded-md">
                              Aktif
                            </span>
                          )}
                        </div>
                        <div className="min-w-0">
                          <div
                            className={cn(
                              "text-xs sm:text-[13px] font-bold leading-snug truncate",
                              isActive ? "text-white" : "text-slate-900"
                            )}
                          >
                            {item.title}
                          </div>
                          <div
                            className={cn(
                              "text-[11px] font-medium mt-0.5 truncate tabular-nums",
                              isActive ? "text-emerald-100" : "text-slate-500"
                            )}
                          >
                            {item.sub}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* SUB TAB: JENIS KEGIATAN */}
              {activitySubTab === 'jenis' && (
                <div className="space-y-6">
                  <div className="bg-white p-6 rounded-3xl border border-gray-150 shadow-xs space-y-4">
                    <h4 className="text-sm font-extrabold text-gray-800">Tambah Jenis / Kategori Kegiatan Baru</h4>
                    <p className="text-xs text-gray-500">
                      Jenis kegiatan ini tersimpan secara permanen di Google Spreadsheet dan langsung tersinkron ke seluruh perangkat.
                    </p>
                    <form
                      onSubmit={async (e) => {
                        e.preventDefault();
                        const trimmed = newCategoryInput.trim();
                        if (!trimmed || isSavingCategory) return;
                        setIsSavingCategory(true);
                        try {
                          const updated = await sheetsService.saveActivityCategory(trimmed);
                          if (Array.isArray(updated)) setActivityCategoriesList(updated);
                          setNewCategoryInput('');
                          const fresh = await sheetsService.getActivityCategories(true);
                          if (Array.isArray(fresh)) setActivityCategoriesList(fresh);
                          showToast('success', `Jenis kegiatan "${trimmed}" berhasil ditambahkan dan tersinkron ke Spreadsheet!`);
                        } catch (err: any) {
                          showToast('error', 'Gagal menambahkan jenis kegiatan: ' + (err?.message || err));
                        } finally {
                          setIsSavingCategory(false);
                        }
                      }}
                      className="flex gap-2 max-w-md"
                    >
                      <input
                        type="text"
                        value={newCategoryInput || ''}
                        onChange={(e) => setNewCategoryInput(e.target.value)}
                        placeholder="Contoh: Rapat HW, Bakti Sosial, Lomba,..."
                        className="flex-1 bg-gray-50 border border-gray-200 rounded-2xl px-4 py-3 text-xs font-bold text-gray-800 outline-none focus:ring-2 focus:ring-hw-green/20 focus:border-hw-green"
                      />
                      <button
                        type="submit"
                        disabled={isSavingCategory || !newCategoryInput.trim()}
                        className="px-5 py-3 bg-hw-green hover:bg-emerald-700 disabled:opacity-50 text-white font-extrabold text-xs rounded-2xl transition-all shadow-md shadow-hw-green/20 flex items-center gap-1.5 cursor-pointer shrink-0"
                      >
                        <Plus size={16} /> Tambah
                      </button>
                    </form>
                  </div>

                  <div className="bg-white p-6 rounded-3xl border border-gray-150 shadow-xs space-y-4">
                    <h4 className="text-sm font-extrabold text-gray-800">Daftar Jenis Kegiatan Terdaftar ({activityCategoriesList.length})</h4>
                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                      {activityCategoriesList.map((cat, idx) => {
                        const isEditingThis = editingCategoryName === cat;
                        return (
                          <div key={`${cat}-${idx}`} className="flex items-center justify-between gap-2 p-3.5 bg-gray-50 rounded-2xl border border-gray-200">
                            {isEditingThis ? (
                              <input
                                type="text"
                                value={editingCategoryValue}
                                onChange={(e) => setEditingCategoryValue(e.target.value)}
                                onKeyDown={async (e) => {
                                  if (e.key === 'Escape') {
                                    setEditingCategoryName(null);
                                    setEditingCategoryValue('');
                                  } else if (e.key === 'Enter') {
                                    e.preventDefault();
                                    const nextVal = editingCategoryValue.trim();
                                    if (!nextVal || isSavingCategory) return;
                                    setIsSavingCategory(true);
                                    try {
                                      const updated = await sheetsService.saveActivityCategory(nextVal, cat);
                                      if (Array.isArray(updated)) setActivityCategoriesList(updated);
                                      setEditingCategoryName(null);
                                      setEditingCategoryValue('');
                                      const fresh = await sheetsService.getActivityCategories(true);
                                      if (Array.isArray(fresh)) setActivityCategoriesList(fresh);
                                      showToast('success', `Jenis kegiatan "${cat}" diperbarui menjadi "${nextVal}" di Spreadsheet!`);
                                    } catch (err: any) {
                                      showToast('error', 'Gagal memperbarui jenis kegiatan: ' + (err?.message || err));
                                    } finally {
                                      setIsSavingCategory(false);
                                    }
                                  }
                                }}
                                autoFocus
                                className="flex-1 min-w-0 bg-white border border-hw-green rounded-xl px-3 py-1.5 text-xs font-bold text-gray-800 outline-none focus:ring-2 focus:ring-hw-green/20"
                              />
                            ) : (
                              <span className="text-xs font-black text-gray-800 truncate">{cat}</span>
                            )}
                            <div className="flex items-center gap-1 shrink-0">
                              {isEditingThis ? (
                                <>
                                  <button
                                    type="button"
                                    disabled={isSavingCategory || !editingCategoryValue.trim()}
                                    onClick={async () => {
                                      const nextVal = editingCategoryValue.trim();
                                      if (!nextVal || isSavingCategory) return;
                                      setIsSavingCategory(true);
                                      try {
                                        const updated = await sheetsService.saveActivityCategory(nextVal, cat);
                                        if (Array.isArray(updated)) setActivityCategoriesList(updated);
                                        setEditingCategoryName(null);
                                        setEditingCategoryValue('');
                                        const fresh = await sheetsService.getActivityCategories(true);
                                        if (Array.isArray(fresh)) setActivityCategoriesList(fresh);
                                        showToast('success', `Jenis kegiatan "${cat}" diperbarui menjadi "${nextVal}" di Spreadsheet!`);
                                      } catch (err: any) {
                                        showToast('error', 'Gagal memperbarui jenis kegiatan: ' + (err?.message || err));
                                      } finally {
                                        setIsSavingCategory(false);
                                      }
                                    }}
                                    className="p-1.5 text-emerald-600 hover:text-emerald-800 hover:bg-emerald-50 disabled:opacity-50 rounded-xl transition-colors cursor-pointer"
                                    title="Simpan perubahan"
                                  >
                                    <Check size={16} />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditingCategoryName(null);
                                      setEditingCategoryValue('');
                                    }}
                                    className="p-1.5 text-gray-400 hover:text-gray-700 hover:bg-gray-200/70 rounded-xl transition-colors cursor-pointer"
                                    title="Batal"
                                  >
                                    <X size={16} />
                                  </button>
                                </>
                              ) : (
                                <>
                                  <button
                                    type="button"
                                    disabled={isSavingCategory}
                                    onClick={() => {
                                      setEditingCategoryName(cat);
                                      setEditingCategoryValue(cat);
                                    }}
                                    className="p-1.5 text-amber-600 hover:text-amber-800 hover:bg-amber-50 rounded-xl transition-colors cursor-pointer"
                                    title="Edit jenis kegiatan"
                                  >
                                    <Pencil size={15} />
                                  </button>
                                  {!isPanduAdmin && (
                                    <button
                                      type="button"
                                      disabled={isSavingCategory}
                                      onClick={async () => {
                                        if (!window.confirm(`Hapus jenis kegiatan "${cat}"?`)) return;
                                        setIsSavingCategory(true);
                                        try {
                                          const updated = await sheetsService.deleteActivityCategory(cat);
                                          if (Array.isArray(updated)) setActivityCategoriesList(updated);
                                          const fresh = await sheetsService.getActivityCategories(true);
                                          if (Array.isArray(fresh)) setActivityCategoriesList(fresh);
                                          showToast('success', `Jenis kegiatan "${cat}" berhasil dihapus dari Spreadsheet!`);
                                        } catch (err: any) {
                                          showToast('error', 'Gagal menghapus jenis kegiatan: ' + (err?.message || err));
                                        } finally {
                                          setIsSavingCategory(false);
                                        }
                                      }}
                                      className="p-1.5 text-rose-500 hover:text-rose-700 hover:bg-rose-50 rounded-xl transition-colors cursor-pointer"
                                      title="Hapus jenis kegiatan"
                                    >
                                      <Trash2 size={16} />
                                    </button>
                                  )}
                                </>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}

              {/* SUB TAB 1: DAFTAR KEGIATAN */}
              {activitySubTab === 'kegiatan' && (
                <div>
                  {activitiesList.filter(a => !isOnlyTrainingActivity(a)).length === 0 ? (
                    <div className="py-12 text-center text-gray-400 space-y-3 bg-gray-50/50 rounded-3xl border border-dashed border-gray-200">
                      <Calendar size={40} className="mx-auto text-gray-300" />
                      <p className="text-xs font-bold">Belum ada kegiatan yang diinputkan.</p>
                      <button
                        onClick={() => handleOpenActivityModal()}
                        className="px-4 py-2 bg-hw-green text-white rounded-xl text-xs font-bold"
                      >
                        + Tambah Kegiatan Pertama
                      </button>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                      {activitiesList.filter(a => !isOnlyTrainingActivity(a)).map((act) => {
                        const isExt = isExternalRegistration(act);
                        const extLinks = getExternalLinks(act);
                        const isEventOpen = String(act.status || 'Buka').trim().toLowerCase() !== 'tutup';
                        return (
                          <div key={act.id} className="bg-white rounded-3xl border border-gray-200/90 overflow-hidden shadow-sm hover:shadow-md transition-all flex flex-col justify-between">
                            <div>
                              <div className="relative h-52 sm:h-56 bg-gray-100 overflow-hidden">
                                <img src={getCorsSafeUrl(act.gambarUrl, act.updatedAt || act.id) || 'https://images.unsplash.com/photo-1510312305653-8ed496efae75?auto=format&fit=crop&q=80&w=800'} alt={act.namaKegiatan} className="w-full h-full object-cover" />
                                <div className="absolute top-3 left-3 flex flex-wrap gap-1.5">
                                  <span className="bg-hw-dark/80 backdrop-blur-md text-white text-[10px] font-black uppercase tracking-wider px-3 py-1 rounded-full">
                                    {act.kategori}
                                  </span>
                                  {isExt ? (
                                    <span className="bg-purple-600/90 backdrop-blur-md text-white text-[10px] font-black uppercase tracking-wider px-2.5 py-1 rounded-full flex items-center gap-1">
                                      <LinkIcon size={10} /> Eksternal ({extLinks.length} link)
                                    </span>
                                  ) : (
                                    <span className="bg-emerald-600/90 backdrop-blur-md text-white text-[10px] font-black uppercase tracking-wider px-2.5 py-1 rounded-full flex items-center gap-1">
                                      <CheckCircle2 size={10} /> Internal App
                                    </span>
                                  )}
                                </div>
                                <span className={`absolute top-3 right-3 text-[10px] font-black uppercase tracking-wider px-3 py-1 rounded-full ${
                                  act.status === 'Tutup' ? 'bg-rose-500 text-white' : 'bg-emerald-500 text-white'
                                }`}>
                                  {act.status || 'Buka'}
                                </span>
                              </div>

                              <div className="p-5 space-y-3.5">
                                <div>
                                  <h4 className="font-display font-black text-base sm:text-lg text-gray-900 leading-snug">{act.namaKegiatan}</h4>
                                  <p className="text-xs sm:text-sm text-gray-500 line-clamp-2 mt-1.5 leading-relaxed">{act.deskripsi}</p>
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs font-bold text-gray-600 bg-gray-50 p-3.5 rounded-2xl border border-gray-100">
                                  <div className="break-words leading-snug">📅 {act.tanggal}</div>
                                  <div className="break-words leading-snug">📍 {act.lokasi}</div>
                                  {hasActivityFee(act) && (
                                    <div className="break-words leading-snug">💰 {act.biaya}</div>
                                  )}
                                  <div className="break-words leading-snug">👥 {act.kuota || 'Terbuka'}</div>
                                </div>
                              </div>
                            </div>

                            <div className="p-4 bg-gray-50/90 border-t border-gray-100 space-y-2">
                              {/* Baris 1: Cek Peserta - Share WA - Rekap WA - Edit (- Hapus) */}
                              <div
                                className={`grid gap-1.5 w-full ${
                                  !isExt
                                    ? isPanduAdmin
                                      ? 'grid-cols-2 sm:grid-cols-4 xl:grid-cols-[1.35fr_1fr_1fr_0.9fr]'
                                      : 'grid-cols-2 sm:grid-cols-3 xl:grid-cols-[1.35fr_1fr_1fr_0.8fr_0.85fr]'
                                    : isPanduAdmin
                                    ? 'grid-cols-3'
                                    : 'grid-cols-2 sm:grid-cols-4'
                                }`}
                              >
                                {!isExt ? (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setSelectedActivityForParticipants(act.id);
                                      setActivitySubTab('peserta');
                                    }}
                                    className="w-full px-2 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-[11px] font-bold flex items-center justify-center gap-1 shadow-xs transition-all cursor-pointer whitespace-nowrap"
                                    title="Lihat pendaftar kegiatan ini"
                                  >
                                    <Users size={13} className="shrink-0" />
                                    <span className="truncate">Cek Peserta ({activityParticipantCountMap[act.id] || 0})</span>
                                  </button>
                                ) : (
                                  <div className="w-full flex items-center justify-center gap-1 text-[11px] text-purple-800 font-bold bg-purple-50 px-2 py-2.5 rounded-xl border border-purple-100 whitespace-nowrap">
                                    <ExternalLink size={13} className="text-purple-600 shrink-0" />
                                    <span className="truncate">{extLinks.length} Link</span>
                                  </div>
                                )}

                                <a
                                  href={buildActivityShareWhatsAppUrl(act)}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="w-full px-2 py-2.5 bg-emerald-50 border border-emerald-200 text-emerald-700 hover:bg-emerald-100 rounded-xl text-[11px] font-bold flex items-center justify-center gap-1 cursor-pointer transition-colors shadow-2xs whitespace-nowrap"
                                  title="Bagikan link pendaftaran kegiatan ke WhatsApp"
                                >
                                  <Share2 size={13} className="shrink-0" />
                                  <span>Share WA</span>
                                </a>

                                {!isExt && (
                                  <button
                                    type="button"
                                    onClick={() => handleOpenShareRecapModal(act.id)}
                                    className="w-full px-2 py-2.5 bg-teal-50 border border-teal-200 text-teal-800 hover:bg-teal-100 rounded-xl text-[11px] font-bold flex items-center justify-center gap-1 cursor-pointer transition-colors shadow-2xs whitespace-nowrap"
                                    title="Bagikan rekap daftar peserta kegiatan ini ke WhatsApp"
                                  >
                                    <MessageCircle size={13} className="shrink-0" />
                                    <span>Rekap WA</span>
                                  </button>
                                )}

                                <button
                                  type="button"
                                  onClick={() => handleOpenActivityModal(act)}
                                  className="w-full px-2 py-2.5 bg-white border border-gray-200 text-gray-700 hover:bg-gray-100 rounded-xl text-[11px] font-bold flex items-center justify-center gap-1 cursor-pointer transition-colors shadow-2xs whitespace-nowrap"
                                >
                                  <Edit size={13} className="shrink-0" />
                                  <span>Edit</span>
                                </button>

                                {!isPanduAdmin && (
                                  <button
                                    type="button"
                                    onClick={() => setPendingDeleteActivity({ id: act.id, title: act.namaKegiatan || act.title || act.jenisPelatihan || 'Kegiatan ini' })}
                                    className="w-full px-2 py-2.5 bg-rose-50 border border-rose-200 text-rose-600 hover:bg-rose-100 rounded-xl text-[11px] font-bold flex items-center justify-center gap-1 cursor-pointer transition-colors shadow-2xs whitespace-nowrap col-span-2 sm:col-span-1"
                                  >
                                    <Trash2 size={13} className="shrink-0" />
                                    <span>Hapus</span>
                                  </button>
                                )}
                              </div>

                              {/* Baris 2: Preview - Presensi - Scan Presensi */}
                              <div className={`grid gap-1.5 w-full ${isEventOpen ? 'grid-cols-1 sm:grid-cols-3' : 'grid-cols-1 sm:grid-cols-2'}`}>
                                <button
                                  type="button"
                                  onClick={() => handlePreviewActivity(act)}
                                  className="w-full px-3.5 py-2.5 bg-emerald-50 border border-emerald-200 text-emerald-700 hover:bg-emerald-100 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors shadow-2xs whitespace-nowrap"
                                  title="Preview Tampilan Lengkap Kegiatan"
                                >
                                  <Eye size={14} className="shrink-0" />
                                  <span>Preview</span>
                                </button>

                                <button
                                  type="button"
                                  onClick={() => {
                                    setSelectedActivityForParticipants(act.id);
                                    setActivitySubTab('presensi');
                                  }}
                                  className="w-full px-3.5 py-2.5 bg-cyan-50 border border-cyan-200 text-cyan-800 hover:bg-cyan-100 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors shadow-2xs whitespace-nowrap"
                                  title="Lihat rekap presensi QR kegiatan ini"
                                >
                                  <CheckCircle2 size={14} className="shrink-0" />
                                  <span>Presensi</span>
                                </button>

                                {isEventOpen && (
                                  <button
                                    type="button"
                                    onClick={() => setScannerActivity(act)}
                                    className="w-full px-3.5 py-2.5 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white rounded-xl text-xs font-black flex items-center justify-center gap-1.5 shadow-sm transition-all cursor-pointer whitespace-nowrap"
                                    title="Buka kamera scanner QR Code untuk presensi kegiatan ini"
                                  >
                                    <QrCode size={14} className="shrink-0" />
                                    <span>Scan Presensi</span>
                                  </button>
                                )}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* SUB TAB 2: PESERTA TERDAFTAR / DAFTAR HADIR */}
              {activitySubTab === 'peserta' && (
                <div className="space-y-4">
                  {/* Filter, Search & Boxy Action Menu - Non-Overlapping & Fully Responsive */}
                  <div className="bg-slate-50/80 p-4 sm:p-5 rounded-2xl border border-slate-200/80 space-y-4">
                    {/* Row 1: Activity Selector & Search Bar */}
                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
                      <div className="lg:col-span-5 min-w-0 space-y-1.5">
                        <label
                          htmlFor="activity-participant-filter"
                          className="block text-[11px] font-semibold text-slate-600"
                        >
                          Pilih Kegiatan
                        </label>
                        <select
                          id="activity-participant-filter"
                          value={selectedActivityForParticipants || 'semua'}
                          onChange={(e) => setSelectedActivityForParticipants(e.target.value)}
                          className="w-full min-w-0 max-w-full bg-white border border-slate-200 rounded-xl px-3 py-2.5 text-xs font-semibold text-slate-800 outline-none focus:ring-2 focus:ring-hw-green/20 focus:border-hw-green transition-all truncate"
                        >
                          <option value="semua">Semua Kegiatan ({validActivityApplications.length} Peserta)</option>
                          {nonTrainingActivities.map(a => (
                            <option key={a.id} value={a.id}>{a.namaKegiatan} ({activityParticipantCountMap[a.id] || 0} Peserta)</option>
                          ))}
                        </select>
                      </div>

                      <div className="lg:col-span-7 min-w-0 space-y-1.5">
                        <div className="flex items-center justify-between gap-2 text-[11px]">
                          <label
                            htmlFor="activity-participant-search"
                            className="font-semibold text-slate-600"
                          >
                            Cari Peserta Kegiatan
                          </label>
                          {activityParticipantSearchQuery.trim() && (
                            <span className="font-semibold text-emerald-700 tabular-nums">
                              Ditemukan {displayedActivityApplications.length} peserta
                            </span>
                          )}
                        </div>
                        <div className="relative min-w-0">
                          <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                          <input
                            id="activity-participant-search"
                            type="text"
                            value={activityParticipantSearchQuery}
                            onChange={(e) => setActivityParticipantSearchQuery(e.target.value)}
                            placeholder="Cari nama peserta, Nomor KTA HW Jateng, unsur/Kwarda, jabatan, No. WA..."
                            className="w-full pl-9 pr-9 py-2.5 bg-white border border-slate-200 rounded-xl text-xs font-medium text-slate-800 placeholder:text-slate-400 outline-none focus:ring-2 focus:ring-hw-green/20 focus:border-hw-green transition-all"
                          />
                          {activityParticipantSearchQuery && (
                            <button
                              type="button"
                              onClick={() => setActivityParticipantSearchQuery('')}
                              aria-label="Hapus pencarian peserta kegiatan"
                              title="Hapus pencarian"
                              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
                            >
                              <X size={14} />
                            </button>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Row 2: Boxy Action Menu Grid (2x2 on Mobile/Tablet, 4x1 on Desktop) */}
                    <div className="pt-3 border-t border-slate-200/80 space-y-2">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="font-semibold text-slate-600">Menu Aksi Peserta</span>
                        <span className="text-slate-500 tabular-nums">
                          {displayedActivityApplications.length} Peserta Ditampilkan
                        </span>
                      </div>
                      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
                        <button
                          type="button"
                          onClick={handleOpenAddActivityParticipantModal}
                          className="p-3 rounded-xl bg-white border border-emerald-200 hover:border-emerald-400 hover:bg-emerald-50/60 text-left flex items-center gap-2.5 sm:gap-3 transition-all active:scale-[0.98] cursor-pointer shadow-2xs group min-w-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
                          title="Tambah Peserta Kegiatan Baru"
                        >
                          <div className="w-9 h-9 rounded-lg bg-hw-green text-white flex items-center justify-center shrink-0 shadow-xs group-hover:scale-105 transition-transform">
                            <UserPlus size={16} />
                          </div>
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-slate-900 truncate">Tambah Peserta</div>
                            <div className="text-[11px] text-slate-500 truncate">Input data baru</div>
                          </div>
                        </button>

                        <button
                          type="button"
                          onClick={() => handleOpenShareRecapModal()}
                          className="p-3 rounded-xl bg-white border border-teal-200 hover:border-teal-400 hover:bg-teal-50/60 text-left flex items-center gap-2.5 sm:gap-3 transition-all active:scale-[0.98] cursor-pointer shadow-2xs group min-w-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600"
                          title="Bagikan rekap daftar peserta kegiatan ke WhatsApp"
                        >
                          <div className="w-9 h-9 rounded-lg bg-teal-600 text-white flex items-center justify-center shrink-0 shadow-xs group-hover:scale-105 transition-transform">
                            <MessageCircle size={16} />
                          </div>
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-slate-900 truncate">Share Rekap WA</div>
                            <div className="text-[11px] text-slate-500 truncate">Kirim ke WhatsApp</div>
                          </div>
                        </button>

                        <button
                          type="button"
                          onClick={exportActivityParticipantsToExcel}
                          className="p-3 rounded-xl bg-white border border-green-200 hover:border-green-400 hover:bg-green-50/60 text-left flex items-center gap-2.5 sm:gap-3 transition-all active:scale-[0.98] cursor-pointer shadow-2xs group min-w-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-600"
                          title="Export Daftar Hadir ke Excel (.xlsx)"
                        >
                          <div className="w-9 h-9 rounded-lg bg-emerald-600 text-white flex items-center justify-center shrink-0 shadow-xs group-hover:scale-105 transition-transform">
                            <FileSpreadsheet size={16} />
                          </div>
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-slate-900 truncate">Export Excel</div>
                            <div className="text-[11px] text-slate-500 truncate">Unduh format Excel (.xlsx)</div>
                          </div>
                        </button>

                        <button
                          type="button"
                          onClick={exportActivityParticipantsToPDF}
                          className="p-3 rounded-xl bg-white border border-rose-200 hover:border-rose-400 hover:bg-rose-50/60 text-left flex items-center gap-2.5 sm:gap-3 transition-all active:scale-[0.98] cursor-pointer shadow-2xs group min-w-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-600"
                          title="Export Daftar Hadir ke PDF"
                        >
                          <div className="w-9 h-9 rounded-lg bg-rose-600 text-white flex items-center justify-center shrink-0 shadow-xs group-hover:scale-105 transition-transform">
                            <FileText size={16} />
                          </div>
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-slate-900 truncate">Export PDF</div>
                            <div className="text-[11px] text-slate-500 truncate">Cetak daftar hadir</div>
                          </div>
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Bulk Action Bar for Activity Participants */}
                  {(() => {
                    const existingAppIds = new Set(activityApplicationsList.map(a => String(a.id)));
                    const activeSelectedActIds = selectedActivityParticipantIds.filter(id => existingAppIds.has(id));
                    if (activeSelectedActIds.length === 0) return null;
                    return (
                      <div className="bg-emerald-50/90 border border-emerald-200 rounded-2xl p-3.5 space-y-3 shadow-xs">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                          <div className="flex flex-wrap items-center gap-2 text-xs">
                            <span className="px-2.5 py-1 rounded-lg bg-emerald-700 text-white font-bold tabular-nums">
                              {activeSelectedActIds.length} peserta dipilih
                            </span>
                            {displayedActivityApplications.length > paginatedActivityApps.length && activeSelectedActIds.length < displayedActivityApplications.length && (
                              <button
                                type="button"
                                onClick={() => setSelectedActivityParticipantIds(displayedActivityApplications.map((a: any) => String(a.id)))}
                                className="text-emerald-800 hover:underline font-bold cursor-pointer"
                              >
                                Pilih semua {displayedActivityApplications.length} peserta
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => setSelectedActivityParticipantIds([])}
                              className="text-slate-600 hover:text-slate-900 font-semibold cursor-pointer"
                            >
                              Batal Pilih
                            </button>
                          </div>

                          <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2">
                            <button
                              type="button"
                              disabled={bulkActivityBusy}
                              onClick={() => void handleBulkDirectCheckInParticipants()}
                              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-bold cursor-pointer disabled:opacity-50 whitespace-nowrap"
                              title="Catat hadir langsung tanpa scan QR (otomatis cocokkan KTA HW Jateng)"
                            >
                              <UserCheck size={13} className="shrink-0" /> Presensi Hadir ({activeSelectedActIds.length})
                            </button>
                            <button
                              type="button"
                              disabled={bulkActivityBusy}
                              onClick={() => handleBulkUpdateActivityParticipantsStatus('approved')}
                              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-[11px] font-bold cursor-pointer disabled:opacity-50 whitespace-nowrap"
                            >
                              <CheckCircle2 size={13} className="shrink-0" /> Setujui
                            </button>
                            <button
                              type="button"
                              disabled={bulkActivityBusy}
                              onClick={() => handleBulkUpdateActivityParticipantsStatus('pending')}
                              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-[11px] font-bold cursor-pointer disabled:opacity-50 whitespace-nowrap"
                            >
                              <Clock size={13} className="shrink-0" /> Pending
                            </button>
                            <button
                              type="button"
                              disabled={bulkActivityBusy}
                              onClick={handleBulkDeleteActivityParticipants}
                              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-bold cursor-pointer disabled:opacity-50 whitespace-nowrap"
                            >
                              <Trash2 size={13} className="shrink-0" /> Hapus ({activeSelectedActIds.length})
                            </button>
                          </div>
                        </div>

                        {nonTrainingActivities.length > 0 && (
                          <div className="flex flex-col sm:flex-row sm:items-center gap-2 pt-2.5 border-t border-emerald-200/70 text-xs">
                            <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-900 shrink-0">
                              <ArrowRightLeft size={13} /> Pindahkan ke Kegiatan:
                            </span>
                            <select
                              value={bulkTargetActivityId}
                              onChange={(e) => setBulkTargetActivityId(e.target.value)}
                              className="w-full sm:w-auto sm:max-w-xs min-w-0 px-3 py-2 bg-white border border-emerald-200 rounded-xl text-xs font-semibold text-slate-800 outline-none truncate"
                            >
                              <option value="">-- Pilih Kegiatan Tujuan --</option>
                              {nonTrainingActivities.map((act: any) => (
                                <option key={act.id} value={String(act.id)}>
                                  {act.namaKegiatan}
                                </option>
                              ))}
                            </select>
                            <button
                              type="button"
                              disabled={bulkActivityBusy || !bulkTargetActivityId}
                              onClick={handleBulkMoveActivityParticipants}
                              className="w-full sm:w-auto px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-bold cursor-pointer disabled:opacity-40 shrink-0"
                            >
                              Pindahkan
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })()}

                  {/* Responsive Container - Zero Horizontal Scroll */}
                  <div className="bg-white rounded-3xl border border-slate-200/90 overflow-hidden shadow-xs">
                    {/* 1. Mobile & Tablet Card Grid View (< xl, zero horizontal scroll) */}
                    <div className="block xl:hidden">
                      {paginatedActivityApps.length === 0 ? (
                        <div className="py-12 px-4 text-center space-y-2">
                          <Users size={28} className="mx-auto text-slate-300" />
                          <p className="text-sm font-bold text-slate-700">Belum ada peserta yang sesuai</p>
                          <p className="text-xs text-slate-500">Ubah filter kegiatan atau kata kunci pencarian, atau tambahkan peserta baru.</p>
                        </div>
                      ) : (
                        <>
                          <div className="px-4 py-3 bg-slate-50 border-b border-slate-200/80 flex flex-wrap items-center justify-between gap-2 text-xs">
                            <label className="inline-flex items-center gap-2 font-bold text-slate-700 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={paginatedActivityApps.every((a: any) => selectedActivityParticipantIds.includes(String(a.id)))}
                                onChange={() => {
                                  const pageIds = paginatedActivityApps.map((a: any) => String(a.id));
                                  const allChecked = pageIds.every((id: string) => selectedActivityParticipantIds.includes(id));
                                  if (allChecked) {
                                    setSelectedActivityParticipantIds(prev => prev.filter(id => !pageIds.includes(id)));
                                  } else {
                                    setSelectedActivityParticipantIds(prev => Array.from(new Set([...prev, ...pageIds])));
                                  }
                                }}
                                className="w-4 h-4 rounded border-slate-300 text-emerald-700 cursor-pointer accent-emerald-700"
                              />
                              <span>Pilih Semua di Halaman Ini</span>
                            </label>
                            <span className="text-[11px] font-semibold text-slate-500 tabular-nums">
                              {paginatedActivityApps.length} dari {displayedActivityApplications.length} peserta
                            </span>
                          </div>

                          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 p-3 sm:p-4 bg-slate-50/40">
                            {paginatedActivityApps.map((app, index) => {
                              const itemIndex = (activityPage - 1) * activityPageSize + index;
                              const appIdStr = String(app.id);
                              const isAppSelected = selectedActivityParticipantIds.includes(appIdStr);
                              const attRow = getParticipantAttendanceRow(app);
                              const isPresent = attRow?.attendanceStatus === 'HADIR';
                              const isBusyChecking = directCheckInBusyId === appIdStr;
                              const canViewWaContact = Boolean(
                                (isAuthenticated && user) ||
                                isAdminPortalUser(user) ||
                                isSuperAdminUser(user)
                              );
                              const rawWa = String(app.noHp || app.noWa || '').trim();
                              const waDigits = buildWaDigits(rawWa);
                              return (
                                <div
                                  key={app.id || index}
                                  className={`rounded-2xl border p-3.5 sm:p-4 flex flex-col justify-between gap-3 transition-colors shadow-2xs ${
                                    isAppSelected
                                      ? 'bg-emerald-50/70 border-emerald-300 ring-1 ring-emerald-200'
                                      : 'bg-white border-slate-200/90 hover:border-slate-300'
                                  }`}
                                >
                                  {/* Card Top: Checkbox, Avatar, Name, Status */}
                                  <div className="flex items-start justify-between gap-2.5">
                                    <div className="flex items-start gap-2.5 min-w-0">
                                      <input
                                        type="checkbox"
                                        checked={isAppSelected}
                                        onChange={() =>
                                          setSelectedActivityParticipantIds(prev =>
                                            prev.includes(appIdStr) ? prev.filter(x => x !== appIdStr) : [...prev, appIdStr]
                                          )
                                        }
                                        aria-label={`Pilih ${app.namaLengkap || app.nama || 'peserta'}`}
                                        className="mt-1 w-4 h-4 rounded border-slate-300 text-emerald-700 cursor-pointer accent-emerald-700 shrink-0"
                                      />
                                      <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-800 border border-emerald-200 overflow-hidden flex items-center justify-center font-black shrink-0">
                                        <SmartAvatarImg
                                          src={app.photo || app.foto}
                                          alt={app.namaLengkap || app.nama || 'Peserta'}
                                          fallback={(app.namaLengkap || app.nama || 'P').charAt(0).toUpperCase()}
                                        />
                                      </div>
                                      <div className="min-w-0 space-y-0.5">
                                        <div className="flex items-center gap-1.5 text-[11px] font-bold text-emerald-700 tabular-nums">
                                          <span>#{itemIndex + 1}</span>
                                          <span aria-hidden="true">·</span>
                                          <span className="truncate">{app.namaKegiatan || 'Kegiatan HW'}</span>
                                        </div>
                                        <h4 className="text-sm font-bold text-slate-900 leading-snug break-words">
                                          {app.namaLengkap || app.nama || 'Peserta Tanpa Nama'}
                                        </h4>
                                        {(app.noKta || app.nomorKta || app.nbm) && (
                                          <div className="text-[11px] font-mono font-semibold text-teal-700 tabular-nums break-all">
                                            KTA: {app.noKta || app.nomorKta || app.nbm}
                                          </div>
                                        )}
                                        {app.email && (
                                          <div className="text-[11px] text-slate-500 font-mono truncate">
                                            {app.email}
                                          </div>
                                        )}
                                      </div>
                                    </div>

                                    <div className="flex flex-col items-end gap-1 shrink-0">
                                      {isPresent ? (
                                        <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-800 bg-emerald-100 border border-emerald-200 px-2 py-0.5 rounded-lg whitespace-nowrap">
                                          <CheckCircle2 size={10} /> HADIR
                                        </span>
                                      ) : (
                                        <span className="text-[10px] font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-lg whitespace-nowrap">
                                          {app.status || 'Terdaftar'}
                                        </span>
                                      )}
                                      {app.tanggalDaftar && (
                                        <span className="text-[10px] text-slate-400 font-mono tabular-nums">
                                          {new Date(app.tanggalDaftar).toLocaleDateString('id-ID')}
                                        </span>
                                      )}
                                    </div>
                                  </div>

                                  {/* Card Middle: Unsur / Utusan & Jabatan */}
                                  <div className="grid grid-cols-2 gap-2.5 text-xs pt-2.5 border-t border-slate-100">
                                    <div className="min-w-0">
                                      <span className="text-[10px] font-semibold text-slate-400 block">Unsur / Utusan</span>
                                      <p className="font-bold text-slate-800 break-words">{app.unsur || app.asalKwarda || '-'}</p>
                                      {(app.utusan || app.qabilahPtma) && (
                                        <p className="text-[11px] text-emerald-700 font-semibold break-words mt-0.5">
                                          {app.utusan || app.qabilahPtma}
                                        </p>
                                      )}
                                    </div>

                                    <div className="min-w-0">
                                      <span className="text-[10px] font-semibold text-slate-400 block">Jabatan</span>
                                      <p className="font-bold text-slate-800 break-words">{app.jabatan || '-'}</p>
                                      {app.kategoriUndangan && app.kategoriUndangan !== 'Tidak Ada / Umum' && (
                                        <span className="inline-block text-[10px] bg-emerald-50 text-emerald-800 px-1.5 py-0.5 rounded-md font-semibold border border-emerald-200 mt-0.5 break-words">
                                          {app.kategoriUndangan}
                                        </span>
                                      )}
                                    </div>
                                  </div>

                                  {/* Card Footer: WA Contact & Action Buttons */}
                                  <div className="pt-2.5 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs">
                                    {canViewWaContact ? (
                                      waDigits ? (
                                        <a
                                          href={`https://wa.me/${waDigits}`}
                                          target="_blank"
                                          rel="noopener noreferrer"
                                          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 font-mono font-bold text-xs transition-colors tabular-nums"
                                          title={`Chat WhatsApp ${app.namaLengkap || app.nama || 'Peserta'}`}
                                        >
                                          <MessageCircle size={13} className="text-emerald-600 shrink-0" />
                                          <span>{rawWa}</span>
                                        </a>
                                      ) : (
                                        <span className="font-mono font-bold text-slate-400">-</span>
                                      )
                                    ) : (
                                      <span className="inline-flex items-center gap-1 text-[11px] text-slate-400 italic">
                                        <Lock size={11} /> Khusus Login / Admin
                                      </span>
                                    )}

                                    <div className="flex flex-wrap items-center gap-1.5 ml-auto">
                                      {!isPresent && (
                                        <button
                                          type="button"
                                          disabled={isBusyChecking}
                                          onClick={() => void handleDirectCheckInRegisteredParticipant(app)}
                                          className="px-2.5 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-bold text-[11px] inline-flex items-center gap-1 cursor-pointer disabled:opacity-50 whitespace-nowrap"
                                          title="Presensi langsung tanpa scan QR"
                                        >
                                          {isBusyChecking ? <Loader2 size={12} className="animate-spin" /> : <UserCheck size={12} />} Presensi
                                        </button>
                                      )}
                                      <button
                                        type="button"
                                        onClick={() => handleOpenEditActivityParticipantModal(app)}
                                        className="px-2.5 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 rounded-xl border border-emerald-200 font-bold text-[11px] inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                                      >
                                        <Pencil size={12} /> Edit
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => handleDeleteActivityParticipant(app.id)}
                                        className="px-2.5 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 rounded-xl border border-rose-200 font-bold text-[11px] inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                                      >
                                        <Trash2 size={12} /> Hapus
                                      </button>
                                    </div>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </>
                      )}
                    </div>

                    {/* 2. Large Desktop Table View (>= xl, fluid width without forced overflow) */}
                    <div className="hidden xl:block">
                      {paginatedActivityApps.length === 0 ? (
                        <div className="py-14 px-6 text-center space-y-2">
                          <Users size={30} className="mx-auto text-slate-300" />
                          <p className="text-sm font-bold text-slate-700">Belum ada peserta yang sesuai</p>
                          <p className="text-xs text-slate-500">Ubah filter kegiatan atau kata kunci pencarian, atau tambahkan peserta baru.</p>
                        </div>
                      ) : (
                        <table className="w-full text-left border-collapse table-auto">
                          <thead>
                            <tr className="bg-slate-50 border-b border-slate-200/80 text-[10px] font-bold uppercase text-slate-500 tracking-wider">
                              <th className="py-3.5 pl-4 pr-2 w-10">
                                <input
                                  type="checkbox"
                                  checked={
                                    paginatedActivityApps.length > 0 &&
                                    paginatedActivityApps.every((a: any) => selectedActivityParticipantIds.includes(String(a.id)))
                                  }
                                  onChange={() => {
                                    const pageIds = paginatedActivityApps.map((a: any) => String(a.id));
                                    const allChecked = pageIds.every((id: string) => selectedActivityParticipantIds.includes(id));
                                    if (allChecked) {
                                      setSelectedActivityParticipantIds(prev => prev.filter(id => !pageIds.includes(id)));
                                    } else {
                                      setSelectedActivityParticipantIds(prev => Array.from(new Set([...prev, ...pageIds])));
                                    }
                                  }}
                                  aria-label="Pilih semua peserta kegiatan di halaman ini"
                                  className="w-4 h-4 rounded border-slate-300 text-emerald-700 cursor-pointer accent-emerald-700"
                                />
                              </th>
                              <th className="py-3.5 px-2 w-10 text-center">No</th>
                              <th className="py-3.5 px-3">Peserta Kegiatan</th>
                              <th className="py-3.5 px-3">Unsur / Utusan</th>
                              <th className="py-3.5 px-3">Jabatan</th>
                              <th className="py-3.5 px-3">Kontak / No WA</th>
                              <th className="py-3.5 px-3 text-center">Status</th>
                              <th className="py-3.5 pl-3 pr-4 text-right">Tindakan</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 text-xs font-semibold text-slate-700">
                            {paginatedActivityApps.map((app: any, index: number) => {
                              const itemIndex = (activityPage - 1) * activityPageSize + index;
                              const appIdStr = String(app.id);
                              const isAppSelected = selectedActivityParticipantIds.includes(appIdStr);
                              const attRow = getParticipantAttendanceRow(app);
                              const isPresent = attRow?.attendanceStatus === 'HADIR';
                              const isBusyChecking = directCheckInBusyId === appIdStr;
                              const canViewWaContact = Boolean(
                                (isAuthenticated && user) ||
                                isAdminPortalUser(user) ||
                                isSuperAdminUser(user)
                              );
                              const rawWa = String(app.noHp || app.noWa || '').trim();
                              const waDigits = buildWaDigits(rawWa);
                              return (
                                <tr key={app.id || index} className={`${isAppSelected ? 'bg-emerald-50/50' : 'hover:bg-slate-50/80'} transition-colors`}>
                                  <td className="py-3.5 pl-4 pr-2">
                                    <input
                                      type="checkbox"
                                      checked={isAppSelected}
                                      onChange={() =>
                                        setSelectedActivityParticipantIds(prev =>
                                          prev.includes(appIdStr) ? prev.filter(x => x !== appIdStr) : [...prev, appIdStr]
                                        )
                                      }
                                      aria-label={`Pilih ${app.namaLengkap || app.nama || 'peserta'}`}
                                      className="w-4 h-4 rounded border-slate-300 text-emerald-700 cursor-pointer accent-emerald-700"
                                    />
                                  </td>
                                  <td className="py-3.5 px-2 text-center font-bold text-slate-400 tabular-nums">
                                    {itemIndex + 1}
                                  </td>
                                  <td className="py-3.5 px-3 max-w-[260px]">
                                    <div className="flex items-center gap-2.5 min-w-0">
                                      <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-800 border border-emerald-200 overflow-hidden flex items-center justify-center font-black shrink-0">
                                        <SmartAvatarImg
                                          src={app.photo || app.foto}
                                          alt={app.namaLengkap || app.nama || 'Peserta'}
                                          fallback={(app.namaLengkap || app.nama || 'P').charAt(0).toUpperCase()}
                                        />
                                      </div>
                                      <div className="min-w-0">
                                        <div className="font-bold text-slate-900 leading-snug truncate">{app.namaLengkap || app.nama || 'Peserta Tanpa Nama'}</div>
                                        {(app.noKta || app.nomorKta || app.nbm) && (
                                          <div className="text-[10px] text-teal-700 font-mono font-bold tabular-nums truncate">KTA: {app.noKta || app.nomorKta || app.nbm}</div>
                                        )}
                                        <div className="text-[10px] text-slate-400 font-mono truncate">{app.email || '-'}</div>
                                      </div>
                                    </div>
                                  </td>
                                  <td className="py-3.5 px-3 max-w-[180px]">
                                    <div className="font-bold text-slate-800 truncate">{app.unsur || app.asalKwarda || '-'}</div>
                                    {(app.utusan || app.qabilahPtma) && (
                                      <div className="text-[10px] text-emerald-700 font-bold truncate">{app.utusan || app.qabilahPtma}</div>
                                    )}
                                  </td>
                                  <td className="py-3.5 px-3 max-w-[150px]">
                                    <div className="font-bold text-slate-800 truncate">{app.jabatan || '-'}</div>
                                    {app.kategoriUndangan && app.kategoriUndangan !== 'Tidak Ada / Umum' && (
                                      <span className="inline-block text-[9px] bg-emerald-50 text-emerald-800 px-1.5 py-0.5 rounded-md font-bold border border-emerald-200 mt-0.5 truncate max-w-full">
                                        {app.kategoriUndangan}
                                      </span>
                                    )}
                                  </td>
                                  <td className="py-3.5 px-3">
                                    {canViewWaContact ? (
                                      waDigits ? (
                                        <a
                                          href={`https://wa.me/${waDigits}`}
                                          target="_blank"
                                          rel="noopener noreferrer"
                                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 font-mono font-bold text-xs whitespace-nowrap transition-colors tabular-nums"
                                          title={`Chat WhatsApp ${app.namaLengkap || app.nama || 'Peserta'}`}
                                        >
                                          <MessageCircle size={13} className="text-emerald-600 shrink-0" />
                                          <span>{rawWa}</span>
                                        </a>
                                      ) : (
                                        <span className="font-mono font-bold text-slate-400">-</span>
                                      )
                                    ) : (
                                      <span className="inline-flex items-center gap-1 text-[11px] text-slate-400 italic whitespace-nowrap">
                                        <Lock size={11} /> Khusus Login / Admin
                                      </span>
                                    )}
                                  </td>
                                  <td className="py-3.5 px-3 text-center">
                                    {isPresent ? (
                                      <div className="inline-flex flex-col items-center gap-0.5">
                                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[10px] font-bold uppercase tracking-wider bg-emerald-100 text-emerald-800 border border-emerald-300 whitespace-nowrap">
                                          <CheckCircle2 size={11} /> HADIR
                                        </span>
                                        {attRow?.accountMatched && (
                                          <span className="text-[9px] font-bold text-teal-700 whitespace-nowrap">Akun HW Valid</span>
                                        )}
                                      </div>
                                    ) : (
                                      <span className="px-2.5 py-1 rounded-lg text-[10px] font-bold uppercase tracking-wider bg-emerald-50 text-emerald-800 border border-emerald-200 whitespace-nowrap">
                                        {app.status || 'Terdaftar'}
                                      </span>
                                    )}
                                  </td>
                                  <td className="py-3.5 pl-3 pr-4 text-right">
                                    <div className="flex items-center justify-end gap-1.5">
                                      {!isPresent && (
                                        <button
                                          type="button"
                                          disabled={isBusyChecking}
                                          onClick={() => void handleDirectCheckInRegisteredParticipant(app)}
                                          className="px-2.5 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-[11px] font-bold inline-flex items-center gap-1 transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
                                          title="Catat presensi langsung tanpa scan QR (otomatis cocokkan KTA HW Jateng)"
                                        >
                                          {isBusyChecking ? <Loader2 size={12} className="animate-spin" /> : <UserCheck size={12} />}
                                          Presensi
                                        </button>
                                      )}
                                      <button
                                        type="button"
                                        onClick={() => handleOpenEditActivityParticipantModal(app)}
                                        className="p-1.5 bg-slate-50 hover:bg-emerald-50 text-slate-600 hover:text-emerald-800 rounded-lg border border-slate-200 transition-colors cursor-pointer"
                                        title="Edit Data Peserta"
                                      >
                                        <Pencil size={13} />
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => handleDeleteActivityParticipant(app.id)}
                                        className="p-1.5 bg-slate-50 hover:bg-rose-50 text-slate-600 hover:text-rose-700 rounded-lg border border-slate-200 transition-colors cursor-pointer"
                                        title="Hapus Peserta"
                                      >
                                        <Trash2 size={13} />
                                      </button>
                                    </div>
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      )}
                    </div>

                    {/* Pagination */}
                    {totalActivityPages > 1 && (
                      <div className="flex items-center justify-between p-4 border-t border-slate-100 bg-slate-50/50">
                        <div className="text-xs font-bold text-slate-500 tabular-nums">
                          Halaman {activityPage} dari {totalActivityPages}
                        </div>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => setActivityPage(p => Math.max(1, p - 1))}
                            disabled={activityPage === 1}
                            className="p-2 rounded-xl border border-slate-200 bg-white text-slate-700 disabled:opacity-40 disabled:cursor-not-allowed hover:bg-slate-50 cursor-pointer"
                          >
                            <ChevronLeft size={16} />
                          </button>
                          <span className="px-3 py-1 text-xs font-bold text-slate-700 tabular-nums">
                            {activityPage} / {totalActivityPages}
                          </span>
                          <button
                            type="button"
                            onClick={() => setActivityPage(p => Math.min(totalActivityPages, p + 1))}
                            disabled={activityPage === totalActivityPages}
                            className="p-2 rounded-xl border border-slate-200 bg-white text-slate-700 disabled:opacity-40 disabled:cursor-not-allowed hover:bg-slate-50 cursor-pointer"
                          >
                            <ChevronRight size={16} />
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* SUB TAB 3: REKAP PRESENSI QR CODE */}
              {activitySubTab === 'presensi' && (
                <AdminAttendanceRecapPanel
                  activities={activitiesList.filter((a) => !isOnlyTrainingActivity(a))}
                  members={members}
                  initialEventId={selectedActivityForParticipants !== 'semua' ? selectedActivityForParticipants : undefined}
                  onOpenScanner={(act) => setScannerActivity(act)}
                  showToast={(type, text) => showToast(type, text)}
                />
              )}
            </div>
          )}

          {/* KWARDA & QABILAH PTMA TAB */}
          {activeTab === 'kwarda-ptma' && !isPanduAdmin && !isPelatihOnly && (
            <div className="p-4 sm:p-6">
              <KwardaPtmaPage />
            </div>
          )}

          {/* SKT HW – SISTEM UJIAN KENAIKAN TINGKAT TAB */}
          {activeTab === 'skt-hw' && !isBendaharaAdmin && !isPelatihOnly && (
            <div className="p-4 sm:p-6">
              <AdminSktWorkspace />
            </div>
          )}

          {/* AKUN SAYA TAB */}
          {activeTab === 'akun' && (
            <div className="p-4 sm:p-8 w-full">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-5 mb-6 border-b border-gray-100 bg-gradient-to-r from-rose-50 via-pink-50 to-orange-50 -mx-4 -mt-4 sm:-mx-8 sm:-mt-8 p-4 sm:p-6 rounded-t-[2.5rem]">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-rose-500 to-pink-600 text-white flex items-center justify-center font-bold shadow-md shadow-rose-500/20 shrink-0">
                    {isSuperAdminAccount ? <Lock size={22} /> : <UserIcon size={24} />}
                  </div>
                  <div>
                    <h3 className="text-base sm:text-lg font-display font-bold text-gray-800">
                      {isSuperAdminAccount ? 'Akun Super Admin — Ubah Password' : 'Profil & Akun Saya'}
                    </h3>
                    <p className="text-xs text-gray-500">
                      {isSuperAdminAccount
                        ? `Khusus Super Admin • Kelola keamanan password akun (${user?.namaLengkap || user?.email || 'Super Admin'})`
                        : `Kelola biodata diri, foto, keanggotaan, dan kredensial akun (${user?.namaLengkap || user?.email || 'Pengguna'})`}
                    </p>
                  </div>
                </div>
                {!isSuperAdminAccount && (
                  <button
                    type="button"
                    onClick={() => navigate('/profile')}
                    className="inline-flex items-center justify-center gap-1.5 px-4 py-2 bg-white hover:bg-rose-50 text-rose-700 border border-rose-200/80 rounded-xl text-xs font-bold transition-all shadow-xs active:scale-95 cursor-pointer"
                    title="Buka tampilan penuh di halaman profil terpisah"
                  >
                    <span>Buka Halaman Penuh</span>
                    <ExternalLink size={14} />
                  </button>
                )}
              </div>
              <div className="w-full">
                <ProfilePage />
              </div>
            </div>
          )}
        </motion.div>
      </AnimatePresence>

      {/* ========================================================================= */}
      {/* ALL MODALS                                                                */}
      {/* ========================================================================= */}

      {/* 1. TEST SUBMISSION VIEWER MODAL */}
      {viewingTestApp && (() => {
        const liveViewingApp =
          trainingApps.find((a) => String(a.id) === String(viewingTestApp.id)) || viewingTestApp;
        return (
          <TestSubmissionViewerModal
            isOpen={true}
            onClose={() => setViewingTestApp(null)}
            application={liveViewingApp}
            settings={settings}
            onUpdateApplication={(updatedApp) => {
              setTrainingApps(prev => {
                const updated = prev.map(a => a.id === updatedApp.id ? updatedApp : a);
                safeStorageSet('training_applications', consolidateTrainingApplications(updated));
                return updated;
              });
              setViewingTestApp(updatedApp);
            }}
          />
        );
      })()}

      {/* 1.5 PIAGAM CERTIFICATE PREVIEW & PRINT MODAL */}
      {isPiagamModalOpen && piagamParticipant && (() => {
        const livePiagamApp =
          trainingApps.find((a) => String(a.id) === String(piagamParticipant.id)) || piagamParticipant;
        const evalSummary = getCalculatedGrading(livePiagamApp);
        const piagamUnlocked = evalSummary.isPiagamValidated;

        const allTrainingActs = Array.isArray(settings?.trainingActivities) ? settings.trainingActivities : [];
        const matchedTrainingAct =
          allTrainingActs.find((act: any) => doesTrainingAppMatchActivity(livePiagamApp, act)) ||
          (activitiesList || []).find((act: any) => doesTrainingAppMatchActivity(livePiagamApp, act)) ||
          null;

        const unifiedIdn = getUnifiedParticipantIdentity(livePiagamApp, trainingMemberLookupMap);
        const initialPiagamData = buildDefaultPelatihanPiagamData(
          { ...livePiagamApp, nama: unifiedIdn.nama || livePiagamApp.nama || livePiagamApp.namaLengkap },
          matchedTrainingAct,
          unifiedIdn.nama
        );

        return (
          <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 overflow-y-auto">
            <div className="bg-white rounded-3xl max-w-5xl w-full shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[94vh] my-4">
              {/* Modal Header */}
              <div className="px-5 sm:px-6 py-4 bg-gradient-to-r from-emerald-900 via-teal-900 to-slate-900 text-white flex items-center justify-between gap-3 shrink-0">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-2xl bg-amber-400/20 border border-amber-300/40 text-amber-300 flex items-center justify-center shrink-0">
                    <Award size={20} />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-base sm:text-lg font-display font-black truncate">
                      Pratinjau &amp; Validasi Piagam Penghargaan Pelatihan
                    </h3>
                    <p className="text-xs text-emerald-100/90 truncate">
                      {unifiedIdn.nama.toUpperCase()} · KTA HW Jateng: <span className="font-mono font-bold">{unifiedIdn.noKta || '-'}</span> · Kwarda: {unifiedIdn.asalDaerah || '-'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setIsPiagamModalOpen(false);
                    setPiagamParticipant(null);
                  }}
                  className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white transition-colors cursor-pointer"
                  aria-label="Tutup"
                >
                  <X size={18} />
                </button>
              </div>

              {/* Modal Body */}
              <div className="flex-1 overflow-y-auto p-5 sm:p-6 bg-slate-50/70 space-y-5">
                {/* Ringkasan Nilai Evaluasi */}
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 text-[11px]">
                  <div className="bg-white border border-slate-200 rounded-xl p-2.5">
                    <div className="text-slate-500">Presensi ({EVALUATION_WEIGHTS.attendance}%)</div>
                    <div className="font-bold text-slate-900 tabular-nums mt-0.5">
                      {evalSummary.attendancePercentage}% ({evalSummary.attendedSessions}/{evalSummary.totalSessions})
                    </div>
                  </div>
                  <div className="bg-white border border-slate-200 rounded-xl p-2.5">
                    <div className="text-slate-500">Pre Test ({EVALUATION_WEIGHTS.preTest}%)</div>
                    <div className="font-bold text-slate-900 tabular-nums mt-0.5">{evalSummary.preTestScore ?? '-'}</div>
                  </div>
                  <div className="bg-white border border-slate-200 rounded-xl p-2.5">
                    <div className="text-slate-500">Post Test ({EVALUATION_WEIGHTS.postTest}%)</div>
                    <div className="font-bold text-slate-900 tabular-nums mt-0.5">
                      {evalSummary.postTestScore ?? '-'} (KKM {evalSummary.kkm})
                    </div>
                  </div>
                  <div className="bg-white border border-slate-200 rounded-xl p-2.5">
                    <div className="text-slate-500">PW2 ({EVALUATION_WEIGHTS.pw2}%)</div>
                    <div className="font-bold text-slate-900 tabular-nums mt-0.5">
                      {evalSummary.pw2Percentage}% ({evalSummary.pw2Scores.completedCount}/4)
                    </div>
                  </div>
                  <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-2.5 col-span-2 sm:col-span-1">
                    <div className="text-emerald-700 font-semibold">Nilai Akhir</div>
                    <div className="font-black text-emerald-900 tabular-nums mt-0.5">
                      {evalSummary.finalPercentage}% · {evalSummary.calculatedStatus}
                    </div>
                  </div>
                </div>

                {/* Live Certificate Preview & 5 Editable Fields */}
                <PelatihanPiagamView
                  initialData={initialPiagamData}
                  editable={true}
                  compact={true}
                  showToast={showToast}
                />
              </div>

              {/* Modal Footer */}
              <div className="px-5 sm:px-6 py-3.5 bg-white border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => handleTogglePiagamValidation(livePiagamApp, !piagamUnlocked, evalSummary.finalPercentage)}
                  className={`px-4 py-2 rounded-xl text-xs font-bold cursor-pointer transition-colors ${
                    piagamUnlocked
                      ? 'bg-rose-50 border border-rose-200 text-rose-700 hover:bg-rose-100'
                      : 'bg-amber-600 hover:bg-amber-700 text-white shadow-xs'
                  }`}
                >
                  {piagamUnlocked ? 'Batalkan Validasi Piagam' : 'Validasi & Terbitkan Piagam ke Peserta'}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setIsPiagamModalOpen(false);
                    setPiagamParticipant(null);
                  }}
                  className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold cursor-pointer"
                >
                  Tutup
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* 1.6 WHATSAPP TAGIHAN / KONFIRMASI PREVIEW MODAL */}
      {waTagihanApp && (() => {
        const waDigits = String(waTagihanApp.noWa || waTagihanApp.noHp || '').replace(/[^0-9]/g, '').replace(/^0/, '62');
        const msgText = `Assalamu'alaikum Sdr/i ${waTagihanApp.nama || waTagihanApp.namaLengkap || ''}, konfirmasi pendaftaran pelatihan ${waTagihanApp.pelatihanAkanDiikuti || 'HW Jateng'}.\n\nLokasi: ${waTagihanApp.lokasiPelatihan || 'Pusdiklat HW Jateng'}\nTanggal: ${waTagihanApp.tanggalPelatihan || 'Jadwal Reguler'}\nBiaya: ${waTagihanApp.biayaPelatihan || 'Rp 50.000'}\nStatus Pembayaran: ${waTagihanApp.statusPembayaran || (waTagihanApp.status === 'approved' ? 'Lunas' : 'Belum Lunas')}\nRekening: ${waTagihanApp.rekeningPembiayaan || 'Bank BSI 7307427448 a.n. Kwarwil HW Jateng'}\n\nMohon konfirmasi pembayarannya. Terima kasih.`;
        const waHref = waDigits ? `https://wa.me/${waDigits}?text=${encodeURIComponent(msgText)}` : '';
        return (
          <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl border border-slate-200 space-y-4">
              <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                <h3 className="text-sm font-bold text-slate-900">Konfirmasi WhatsApp Peserta</h3>
                <button
                  type="button"
                  onClick={() => setWaTagihanApp(null)}
                  className="p-1 rounded-lg text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  <X size={16} />
                </button>
              </div>
              <div className="text-xs text-slate-600 space-y-2">
                <div>
                  Penerima: <span className="font-semibold text-slate-900">{waTagihanApp.nama || waTagihanApp.namaLengkap}</span> ({waTagihanApp.noWa || waTagihanApp.noHp || 'No. WA belum diisi'})
                </div>
                <textarea
                  readOnly
                  rows={7}
                  value={msgText}
                  className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-700"
                />
              </div>
              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(msgText);
                    showToast('success', 'Pesan tagihan berhasil disalin.');
                  }}
                  className="px-3.5 py-2 rounded-lg bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-semibold cursor-pointer"
                >
                  Salin Pesan
                </button>
                {waHref && (
                  <a
                    href={waHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => setWaTagihanApp(null)}
                    className="px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    Buka WhatsApp
                  </a>
                )}
              </div>
            </div>
          </div>
        );
      })()}

      {/* 2. GRADING MODAL */}
      {isGradingModalOpen && selectedTrainingApp && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-gray-100 space-y-4">
            <div className="flex items-center justify-between border-b border-gray-100 pb-3">
              <div>
                <span className="text-[10px] font-black uppercase tracking-wider text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full">
                  Form Penilaian & Kelulusan
                </span>
                <h3 className="text-base font-black text-gray-900 mt-1">{selectedTrainingApp.nama || selectedTrainingApp.namaLengkap}</h3>
              </div>
              <button onClick={() => setIsGradingModalOpen(false)} className="p-1 rounded-lg text-gray-400 hover:text-gray-700 cursor-pointer">
                <X size={18} />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="text-xs font-bold text-gray-700 block mb-1">Nilai Akhir (0-100)</label>
                <input
                  type="number"
                  min="0"
                  max="100"
                  value={gradeInput}
                  onChange={(e) => setGradeInput(e.target.value)}
                  placeholder="Contoh: 85"
                  className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-xl text-xs font-bold"
                />
              </div>

              <div>
                <label className="text-xs font-bold text-gray-700 block mb-1">Status Kelulusan</label>
                <select
                  value={graduationStatusInput}
                  onChange={(e) => setGraduationStatusInput(e.target.value)}
                  className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-xl text-xs font-bold"
                >
                  <option value="Lulus">Lulus</option>
                  <option value="Lulus Bersyarat">Lulus Bersyarat</option>
                  <option value="Tidak Lulus">Tidak Lulus</option>
                </select>
              </div>

              <div>
                <label className="text-xs font-bold text-gray-700 block mb-1">Catatan / Evaluasi Pelatih</label>
                <textarea
                  rows={3}
                  value={remarkInput}
                  onChange={(e) => setRemarkInput(e.target.value)}
                  placeholder="Masukkan catatan penilaian..."
                  className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-xl text-xs font-medium"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-gray-100">
              <button
                onClick={() => setIsGradingModalOpen(false)}
                className="px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-xl text-xs font-bold uppercase cursor-pointer"
              >
                Batal
              </button>
              <button
                onClick={handleSaveGradeAndRemark}
                className="px-5 py-2 bg-emerald-800 hover:bg-emerald-900 text-white rounded-xl text-xs font-black uppercase flex items-center gap-1.5 cursor-pointer"
              >
                <Save size={14} /> Simpan Penilaian
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 3. ADD PARTICIPANT MODAL */}
      {isAddParticipantModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl max-w-xl w-full p-6 shadow-2xl border border-gray-100 space-y-4 my-8">
            <div className="flex items-center justify-between border-b border-gray-100 pb-3">
              <h3 className="text-base font-black text-gray-900 flex items-center gap-2">
                <UserPlus size={18} className="text-emerald-700" />
                Tambah Peserta Pelatihan
              </h3>
              <button onClick={() => setIsAddParticipantModalOpen(false)} className="p-1 rounded-lg text-gray-400 hover:text-gray-700 cursor-pointer">
                <X size={18} />
              </button>
            </div>

            <div className="flex gap-2 border-b border-gray-100 pb-2">
              <button
                type="button"
                onClick={() => setAddParticipantMode('select')}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer ${addParticipantMode === 'select' ? 'bg-emerald-800 text-white' : 'bg-gray-100 text-gray-600'}`}
              >
                Pilih dari Anggota
              </button>
              <button
                type="button"
                onClick={() => setAddParticipantMode('manual')}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer ${addParticipantMode === 'manual' ? 'bg-emerald-800 text-white' : 'bg-gray-100 text-gray-600'}`}
              >
                Input Manual
              </button>
            </div>

            <div className="space-y-3 max-h-[60vh] overflow-y-auto pr-1">
              {addParticipantMode === 'select' ? (
                <div>
                  <label className="text-xs font-bold text-gray-700 block mb-1">Cari & Pilih Anggota</label>
                  <input
                    type="text"
                    placeholder="Ketik nama atau Nomor KTA HW Jateng anggota..."
                    value={addParticipantSearchQuery}
                    onChange={(e) => setAddParticipantSearchQuery(e.target.value)}
                    className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-xl text-xs font-medium mb-2"
                  />
                  <div className="max-h-40 overflow-y-auto border border-gray-200 rounded-xl divide-y divide-gray-100">
                    {members
                      .filter((m: any) => {
                        const q = safeLower(addParticipantSearchQuery).trim();
                        const name = safeLower(m.namaLengkap || m.nama);
                        const kta = safeLower(m.noKta || m.nomorKta || m.nbm);
                        return !q || name.includes(q) || kta.includes(q);
                      })
                      .slice(0, 15)
                      .map((m: any) => (
                        <div
                          key={m.id}
                          onClick={() => {
                            setAddParticipantSelectedMemberId(m.id);
                            setAddParticipantForm(prev => ({
                              ...prev,
                              nama: m.namaLengkap || m.nama || '',
                              nbm: m.noKta || m.nomorKta || m.nbm || '',
                              email: m.email || '',
                              noWa: m.noHp || m.noWa || '',
                              tempatLahir: m.tempatLahir || '',
                              tanggalLahir: m.tanggalLahir || '',
                              jenisKelamin: m.jenisKelamin || 'L',
                              asalDaerah: m.asalKwarda || m.asalDaerah || '',
                              qabilah: m.qabilah || ''
                            }));
                          }}
                          className={`p-2.5 text-xs flex items-center justify-between cursor-pointer hover:bg-emerald-50 transition-colors ${addParticipantSelectedMemberId === m.id ? 'bg-emerald-100 font-black text-emerald-900' : 'text-gray-700'}`}
                        >
                          <div>
                            <div className="font-bold">{m.namaLengkap || m.nama}</div>
                            <div className="text-[10px] text-gray-400">{m.noKta || m.nomorKta || m.nbm || m.email}</div>
                          </div>
                          {addParticipantSelectedMemberId === m.id && <Check size={14} className="text-emerald-700" />}
                        </div>
                      ))}
                  </div>
                </div>
              ) : null}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-bold text-gray-700 block mb-1">Nama Lengkap</label>
                  <input
                    type="text"
                    value={addParticipantForm.nama}
                    onChange={(e) => setAddParticipantForm(f => ({ ...f, nama: e.target.value }))}
                    className="w-full p-2 bg-gray-50 border border-gray-200 rounded-xl text-xs"
                    placeholder="Nama Lengkap"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-gray-700 block mb-1">Nomor KTA HW Jateng</label>
                  <input
                    type="text"
                    value={addParticipantForm.nbm}
                    onChange={(e) => setAddParticipantForm(f => ({ ...f, nbm: e.target.value }))}
                    className="w-full p-2 bg-gray-50 border border-gray-200 rounded-xl text-xs font-mono"
                    placeholder="Contoh: 11.33.0001"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-gray-700 block mb-1">Email</label>
                  <input
                    type="email"
                    value={addParticipantForm.email}
                    onChange={(e) => setAddParticipantForm(f => ({ ...f, email: e.target.value }))}
                    className="w-full p-2 bg-gray-50 border border-gray-200 rounded-xl text-xs"
                    placeholder="email@example.com"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-gray-700 block mb-1">No WhatsApp</label>
                  <input
                    type="text"
                    value={addParticipantForm.noWa}
                    onChange={(e) => setAddParticipantForm(f => ({ ...f, noWa: e.target.value }))}
                    className="w-full p-2 bg-gray-50 border border-gray-200 rounded-xl text-xs"
                    placeholder="0812..."
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-gray-700 block mb-1">Program Pelatihan</label>
                  <select
                    value={addParticipantForm.pelatihanAkanDiikuti}
                    onChange={(e) => handleAddParticipantTrainingChange(e.target.value)}
                    className="w-full p-2 bg-gray-50 border border-gray-200 rounded-xl text-xs font-bold"
                  >
                    {getCreatedTrainingProgramOptions().length === 0 ? (
                      <option value="">Belum ada Program Pelatihan yang dibuat</option>
                    ) : (
                      getCreatedTrainingProgramOptions().map((opt) => (
                        <option key={opt.id} value={opt.name}>{opt.label}</option>
                      ))
                    )}
                  </select>
                </div>
                <div>
                  <label className="text-xs font-bold text-gray-700 block mb-1">Golongan Pelatih</label>
                  <select
                    value={addParticipantForm.pelatihGolongan}
                    onChange={(e) => setAddParticipantForm(f => ({ ...f, pelatihGolongan: e.target.value }))}
                    className="w-full p-2 bg-gray-50 border border-gray-200 rounded-xl text-xs font-bold"
                  >
                    <option value="Tunas Athfal">Tunas Athfal</option>
                    <option value="Athfal">Athfal</option>
                    <option value="Pengenal">Pengenal</option>
                    <option value="Penghela">Penghela</option>
                    <option value="Penuntun">Penuntun</option>
                  </select>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-gray-100">
              <button
                type="button"
                onClick={() => setIsAddParticipantModalOpen(false)}
                className="px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-xl text-xs font-bold uppercase cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleAddParticipant}
                disabled={isSubmittingAddParticipant}
                className="px-5 py-2 bg-emerald-800 hover:bg-emerald-900 text-white rounded-xl text-xs font-black uppercase flex items-center gap-1.5 shadow-xs cursor-pointer"
              >
                <Save size={14} /> {isSubmittingAddParticipant ? 'Menyimpan...' : 'Simpan Peserta'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 4. EDIT TRAINING APPLICATION MODAL */}
      {isEditTrainingModalOpen && editingTrainingApp && (() => {
        const createdPrograms = getCreatedTrainingProgramOptions();
        const currentProgName = String(editingTrainingApp.pelatihanAkanDiikuti || '').trim();
        const hasCurrentInCreated = createdPrograms.some(
          (opt) => opt.name.toLowerCase() === currentProgName.toLowerCase()
        );

        return (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <form onSubmit={handleSaveEditTraining} className="bg-white rounded-3xl max-w-2xl w-full p-6 shadow-2xl border border-gray-100 space-y-4 my-8">
            <div className="flex items-center justify-between border-b border-gray-100 pb-3">
              <div>
                <h3 className="text-base font-black text-gray-900 flex items-center gap-2">
                  <Pencil size={18} className="text-emerald-700" />
                  Edit Data Peserta Pelatihan
                </h3>
                <p className="text-[11px] text-gray-500 mt-0.5">
                  Perbarui data diri peserta, program pelatihan yang diikuti, dan hasil evaluasi
                </p>
              </div>
              <button type="button" onClick={() => setIsEditTrainingModalOpen(false)} className="p-1 rounded-lg text-gray-400 hover:text-gray-700 cursor-pointer">
                <X size={18} />
              </button>
            </div>

            <div className="space-y-4 max-h-[65vh] overflow-y-auto pr-1">
              {/* Program Pelatihan yang Diikuti */}
              <div className="p-3.5 rounded-2xl bg-emerald-50/70 border border-emerald-200 space-y-2">
                <label className="text-xs font-black text-emerald-900 block uppercase tracking-wider">
                  Program Pelatihan yang Diikuti
                </label>
                <select
                  value={currentProgName}
                  onChange={(e) => handleEditParticipantTrainingChange(e.target.value)}
                  className="w-full p-2.5 bg-white border border-emerald-300 rounded-xl text-xs font-bold text-slate-800 outline-none focus:ring-2 focus:ring-emerald-500/20"
                >
                  {!hasCurrentInCreated && currentProgName && (
                    <option value={currentProgName}>{currentProgName} (Program Terdaftar)</option>
                  )}
                  {createdPrograms.length === 0 ? (
                    !currentProgName ? <option value="">Belum ada Program Pelatihan yang dibuat</option> : null
                  ) : (
                    createdPrograms.map((opt) => (
                      <option key={opt.id} value={opt.name}>{opt.label}</option>
                    ))
                  )}
                </select>
                {(editingTrainingApp.lokasiPelatihan || editingTrainingApp.tanggalPelatihan) && (
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-emerald-800 font-medium pt-0.5">
                    {editingTrainingApp.lokasiPelatihan && (
                      <span>Lokasi: <strong>{editingTrainingApp.lokasiPelatihan}</strong></span>
                    )}
                    {editingTrainingApp.tanggalPelatihan && (
                      <span>Tanggal: <strong>{editingTrainingApp.tanggalPelatihan}</strong></span>
                    )}
                  </div>
                )}
              </div>

              {/* Data Diri Peserta */}
              <div className="space-y-3">
                <div className="text-[11px] font-black uppercase tracking-wider text-slate-500 border-b border-slate-100 pb-1">
                  Data Diri Peserta
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs font-bold text-gray-700 block mb-1">Nama Lengkap</label>
                    <input
                      type="text"
                      value={editingTrainingApp.nama || editingTrainingApp.namaLengkap || ''}
                      onChange={(e) => setEditingTrainingApp((prev: any) => ({ ...prev, nama: e.target.value, namaLengkap: e.target.value }))}
                      className="w-full p-2 bg-gray-50 border border-gray-200 rounded-xl text-xs font-bold"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-bold text-gray-700 block mb-1">Nomor KTA HW Jateng</label>
                    <input
                      type="text"
                      value={editingTrainingApp.noKta || editingTrainingApp.nomorKta || editingTrainingApp.nbm || ''}
                      onChange={(e) => setEditingTrainingApp((prev: any) => ({ ...prev, noKta: e.target.value, nomorKta: e.target.value, nbm: e.target.value }))}
                      placeholder="Contoh: 11.33.0001"
                      className="w-full p-2 bg-gray-50 border border-gray-200 rounded-xl text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-bold text-gray-700 block mb-1">Email</label>
                    <input
                      type="email"
                      value={editingTrainingApp.email || ''}
                      onChange={(e) => setEditingTrainingApp((prev: any) => ({ ...prev, email: e.target.value }))}
                      placeholder="email@example.com"
                      className="w-full p-2 bg-gray-50 border border-gray-200 rounded-xl text-xs"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-bold text-gray-700 block mb-1">No WhatsApp</label>
                    <input
                      type="text"
                      value={editingTrainingApp.noWa || ''}
                      onChange={(e) => setEditingTrainingApp((prev: any) => ({ ...prev, noWa: e.target.value, noHp: e.target.value }))}
                      placeholder="0812..."
                      className="w-full p-2 bg-gray-50 border border-gray-200 rounded-xl text-xs"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-bold text-gray-700 block mb-1">Tempat Lahir</label>
                    <input
                      type="text"
                      value={editingTrainingApp.tempatLahir || ''}
                      onChange={(e) => setEditingTrainingApp((prev: any) => ({ ...prev, tempatLahir: e.target.value }))}
                      placeholder="Kota/Kabupaten lahir"
                      className="w-full p-2 bg-gray-50 border border-gray-200 rounded-xl text-xs"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-bold text-gray-700 block mb-1">Tanggal Lahir</label>
                    <input
                      type="date"
                      value={editingTrainingApp.tanggalLahir || ''}
                      onChange={(e) => setEditingTrainingApp((prev: any) => ({ ...prev, tanggalLahir: e.target.value }))}
                      className="w-full p-2 bg-gray-50 border border-gray-200 rounded-xl text-xs"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-bold text-gray-700 block mb-1">Jenis Kelamin</label>
                    <select
                      value={editingTrainingApp.jenisKelamin === 'P' || editingTrainingApp.jenisKelamin === 'Perempuan' ? 'P' : 'L'}
                      onChange={(e) => setEditingTrainingApp((prev: any) => ({ ...prev, jenisKelamin: e.target.value }))}
                      className="w-full p-2 bg-gray-50 border border-gray-200 rounded-xl text-xs font-bold"
                    >
                      <option value="L">Laki-laki</option>
                      <option value="P">Perempuan</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-xs font-bold text-gray-700 block mb-1">Golongan Pelatih</label>
                    <select
                      value={editingTrainingApp.pelatihGolongan || 'Tunas Athfal'}
                      onChange={(e) => setEditingTrainingApp((prev: any) => ({ ...prev, pelatihGolongan: e.target.value }))}
                      className="w-full p-2 bg-gray-50 border border-gray-200 rounded-xl text-xs font-bold"
                    >
                      <option value="Tunas Athfal">Tunas Athfal</option>
                      <option value="Athfal">Athfal</option>
                      <option value="Pengenal">Pengenal</option>
                      <option value="Penghela">Penghela</option>
                      <option value="Penuntun">Penuntun</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-xs font-bold text-gray-700 block mb-1">Asal Kwarda / Daerah</label>
                    <input
                      type="text"
                      value={editingTrainingApp.asalDaerah || ''}
                      onChange={(e) => setEditingTrainingApp((prev: any) => ({ ...prev, asalDaerah: e.target.value }))}
                      placeholder="Contoh: Kwarda Kota Semarang"
                      className="w-full p-2 bg-gray-50 border border-gray-200 rounded-xl text-xs"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-bold text-gray-700 block mb-1">Qabilah / Pangkalan</label>
                    <input
                      type="text"
                      value={editingTrainingApp.qabilah || ''}
                      onChange={(e) => setEditingTrainingApp((prev: any) => ({ ...prev, qabilah: e.target.value }))}
                      placeholder="Nama Qabilah / Sekolah / PTMA"
                      className="w-full p-2 bg-gray-50 border border-gray-200 rounded-xl text-xs"
                    />
                  </div>
                </div>
              </div>

              {/* Evaluasi & Kelulusan */}
              <div className="space-y-2.5 pt-1">
                <div className="text-[11px] font-black uppercase tracking-wider text-slate-500 border-b border-slate-100 pb-1">
                  Nilai &amp; Status Kelulusan
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="text-xs font-bold text-gray-700 block mb-1">Nilai Pre-Test</label>
                    <input
                      type="number"
                      min="0"
                      max="100"
                      value={editingTrainingApp.preTestScore ?? ''}
                      onChange={(e) => setEditingTrainingApp((prev: any) => ({ ...prev, preTestScore: e.target.value }))}
                      className="w-full p-2 bg-gray-50 border border-gray-200 rounded-xl text-xs tabular-nums"
                      placeholder="0-100"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-bold text-gray-700 block mb-1">Nilai Post-Test</label>
                    <input
                      type="number"
                      min="0"
                      max="100"
                      value={editingTrainingApp.postTestScore ?? ''}
                      onChange={(e) => setEditingTrainingApp((prev: any) => ({ ...prev, postTestScore: e.target.value }))}
                      className="w-full p-2 bg-gray-50 border border-gray-200 rounded-xl text-xs tabular-nums"
                      placeholder="0-100"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-bold text-gray-700 block mb-1">Status Kelulusan</label>
                    <select
                      value={editingTrainingApp.statusKelulusan || 'Proses Pelatihan'}
                      onChange={(e) => setEditingTrainingApp((prev: any) => ({ ...prev, statusKelulusan: e.target.value }))}
                      className="w-full p-2 bg-gray-50 border border-gray-200 rounded-xl text-xs font-bold"
                    >
                      <option value="Proses Pelatihan">Proses Pelatihan</option>
                      <option value="Lulus">Lulus</option>
                      <option value="Lulus Bersyarat">Lulus Bersyarat</option>
                      <option value="Tidak Lulus">Tidak Lulus</option>
                    </select>
                  </div>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-gray-100">
              <button
                type="button"
                onClick={() => setIsEditTrainingModalOpen(false)}
                className="px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-xl text-xs font-bold uppercase cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                className="px-5 py-2 bg-emerald-800 hover:bg-emerald-900 text-white rounded-xl text-xs font-black uppercase flex items-center gap-1.5 cursor-pointer"
              >
                <Save size={14} /> Simpan Perubahan
              </button>
            </div>
          </form>
        </div>
        );
      })()}

      {/* 5. EDIT ACTIVITY PARTICIPANT MODAL */}
      {/* 5A. ADD ACTIVITY PARTICIPANT MODAL (WITH REGISTERED MEMBER REFERENCE) */}
      {isAddActivityParticipantModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
          <form
            onSubmit={handleAddActivityParticipant}
            className="bg-white rounded-3xl max-w-xl w-full p-5 sm:p-6 shadow-2xl border border-gray-100 space-y-4 my-auto max-h-[92vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between border-b border-gray-100 pb-3">
              <div>
                <h3 className="text-base font-black text-gray-900 flex items-center gap-2">
                  <UserPlus size={18} className="text-emerald-700" />
                  Tambah Peserta Kegiatan
                </h3>
                <p className="text-[11px] text-gray-500 mt-0.5">
                  Pilih referensi dari anggota terdaftar atau masukkan data peserta kegiatan secara manual
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsAddActivityParticipantModalOpen(false)}
                className="p-1.5 rounded-lg text-gray-400 hover:text-gray-700 cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            {/* Mode Switch: Referensi Anggota Terdaftar vs Input Manual */}
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setAddActivityParticipantMode('select')}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                  addActivityParticipantMode === 'select'
                    ? 'bg-emerald-700 text-white shadow-xs'
                    : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                }`}
              >
                Referensi Anggota Terdaftar
              </button>
              <button
                type="button"
                onClick={() => {
                  setAddActivityParticipantMode('manual');
                  setSelectedActivityMemberRefId('');
                }}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                  addActivityParticipantMode === 'manual'
                    ? 'bg-emerald-700 text-white shadow-xs'
                    : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                }`}
              >
                Input Manual
              </button>
            </div>

            {/* Registered Member Reference Picker */}
            {addActivityParticipantMode === 'select' && (
              <div className="p-3 bg-emerald-50/50 border border-emerald-200/80 rounded-2xl space-y-2">
                <label className="text-[11px] font-black uppercase tracking-wider text-emerald-800 block">
                  Cari &amp; Pilih Referensi Anggota Terdaftar
                </label>
                <input
                  type="text"
                  value={addActivityMemberSearchQuery}
                  onChange={(e) => setAddActivityMemberSearchQuery(e.target.value)}
                  placeholder="Ketik nama, Nomor KTA HW Jateng, atau asal Kwarda anggota..."
                  className="w-full p-2.5 bg-white border border-emerald-200 rounded-xl text-xs outline-none focus:ring-2 focus:ring-emerald-500/20"
                />
                <div className="max-h-36 overflow-y-auto divide-y divide-gray-100 bg-white border border-gray-200 rounded-xl">
                  {(members || [])
                    .filter((m) => {
                      const q = addActivityMemberSearchQuery.trim().toLowerCase();
                      if (!q) return true;
                      return (
                        String(m.namaLengkap || m.nama || '').toLowerCase().includes(q) ||
                        String((m as any).noKta || (m as any).nbm || '').toLowerCase().includes(q) ||
                        String(m.asalKwarda || m.qabilah || '').toLowerCase().includes(q) ||
                        String(m.email || '').toLowerCase().includes(q)
                      );
                    })
                    .slice(0, 50)
                    .map((m, idx) => {
                      const isPicked = selectedActivityMemberRefId === String(m.id || '');
                      return (
                        <button
                          key={m.id || idx}
                          type="button"
                          onClick={() => handleSelectMemberRefForActivity(m)}
                          className={`w-full text-left px-3 py-2 text-xs transition-colors flex items-center justify-between gap-2 cursor-pointer ${
                            isPicked ? 'bg-emerald-100/80 text-emerald-950' : 'hover:bg-gray-50'
                          }`}
                        >
                          <div className="min-w-0">
                            <p className="font-bold text-gray-900 truncate">{m.namaLengkap || m.nama}</p>
                            <p className="text-[10px] text-gray-500 truncate">
                              {(m as any).noKta || (m as any).nbm || '-'} • {m.asalKwarda || m.qabilah || 'HW Jateng'}
                            </p>
                          </div>
                          {isPicked && (
                            <span className="text-[10px] font-black text-emerald-700 shrink-0">Dipilih ✓</span>
                          )}
                        </button>
                      );
                    })}
                </div>
              </div>
            )}

            {/* Activity Registration Form Fields */}
            <div className="space-y-3">
              <div>
                <label className="text-[10px] font-black uppercase tracking-wider text-gray-600 block mb-1">
                  Pilih Kegiatan *
                </label>
                <select
                  value={addActivityParticipantForm.activityId}
                  onChange={(e) => {
                    const actId = e.target.value;
                    const found = (activitiesList || []).find((a: any) => String(a.id) === String(actId));
                    setAddActivityParticipantForm((prev) => ({
                      ...prev,
                      activityId: actId,
                      namaKegiatan: found?.namaKegiatan || found?.title || prev.namaKegiatan
                    }));
                  }}
                  className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-xl text-xs font-bold outline-none focus:ring-2 focus:ring-emerald-500/20 cursor-pointer"
                >
                  {(activitiesList || [])
                    .filter((a: any) => !isOnlyTrainingActivity(a))
                    .map((act: any) => (
                      <option key={act.id} value={act.id}>
                        {act.namaKegiatan || act.title}
                      </option>
                    ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-[10px] font-black uppercase tracking-wider text-gray-600 block mb-1">
                    Nama Lengkap *
                  </label>
                  <input
                    type="text"
                    required
                    value={addActivityParticipantForm.namaLengkap}
                    onChange={(e) => setAddActivityParticipantForm((prev) => ({ ...prev, namaLengkap: e.target.value }))}
                    placeholder="Nama lengkap sesuai identitas"
                    className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-xl text-xs font-bold outline-none focus:ring-2 focus:ring-emerald-500/20"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-black uppercase tracking-wider text-gray-600 block mb-1">
                    Nomor KTA HW Jateng *
                  </label>
                  <input
                    type="text"
                    required
                    value={addActivityParticipantForm.noKta}
                    onChange={(e) => setAddActivityParticipantForm((prev) => ({ ...prev, noKta: e.target.value }))}
                    placeholder="Contoh: 11.33.0001"
                    className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-xl text-xs font-mono outline-none focus:ring-2 focus:ring-emerald-500/20"
                  />
                  <p className="mt-1 text-[10px] text-gray-500 leading-relaxed">
                    Jika belum punya KTA HW Jateng, silahkan mendaftar melalui link:{' '}
                    <a
                      href="https://kta.hwjateng.org"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-bold text-hw-green hover:text-emerald-700 underline underline-offset-2"
                    >
                      https://kta.hwjateng.org
                    </a>
                  </p>
                </div>
              </div>

              <div>
                <label className="text-[10px] font-black uppercase tracking-wider text-gray-600 block mb-1">
                  Unsur *
                </label>
                <select
                  value={addActivityParticipantForm.unsur}
                  onChange={(e) => setAddActivityParticipantForm((prev) => ({ ...prev, unsur: e.target.value }))}
                  className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-xl text-xs font-bold outline-none focus:ring-2 focus:ring-emerald-500/20 cursor-pointer"
                >
                  {withCurrentOption(ACTIVITY_UNSUR_OPTIONS, addActivityParticipantForm.unsur).map((opt) => (
                    <option key={opt} value={opt}>{opt}</option>
                  ))}
                </select>
              </div>

              {addActivityParticipantForm.unsur === 'Kwarda HW' && (
                <div>
                  <label className="text-[10px] font-black uppercase tracking-wider text-emerald-700 block mb-1">
                    Utusan Kwarda HW (Se-Jawa Tengah) *
                  </label>
                  <select
                    value={addActivityParticipantForm.utusan}
                    onChange={(e) => setAddActivityParticipantForm((prev) => ({ ...prev, utusan: e.target.value }))}
                    className="w-full p-2.5 bg-emerald-50/60 border border-emerald-200 rounded-xl text-xs font-bold text-emerald-900 outline-none focus:ring-2 focus:ring-emerald-500/20 cursor-pointer"
                  >
                    {withCurrentOption(ACTIVITY_KWARDA_OPTIONS, addActivityParticipantForm.utusan).map((k) => (
                      <option key={k} value={k}>{k}</option>
                    ))}
                  </select>
                </div>
              )}

              {addActivityParticipantForm.unsur === 'Qabilah PTMA' && (
                <div>
                  <label className="text-[10px] font-black uppercase tracking-wider text-emerald-700 block mb-1">
                    Daftar Qabilah PTMA (Se-Jawa Tengah) *
                  </label>
                  <select
                    value={addActivityParticipantForm.qabilahPtma}
                    onChange={(e) => setAddActivityParticipantForm((prev) => ({ ...prev, qabilahPtma: e.target.value }))}
                    className="w-full p-2.5 bg-emerald-50/60 border border-emerald-200 rounded-xl text-xs font-bold text-emerald-900 outline-none focus:ring-2 focus:ring-emerald-500/20 cursor-pointer"
                  >
                    {withCurrentOption(ACTIVITY_QABILAH_PTMA_OPTIONS, addActivityParticipantForm.qabilahPtma).map((q) => (
                      <option key={q} value={q}>{q}</option>
                    ))}
                  </select>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-[10px] font-black uppercase tracking-wider text-gray-600 block mb-1">
                    Jabatan *
                  </label>
                  <select
                    value={addActivityParticipantForm.jabatan}
                    onChange={(e) => setAddActivityParticipantForm((prev) => ({ ...prev, jabatan: e.target.value }))}
                    className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-xl text-xs font-bold outline-none focus:ring-2 focus:ring-emerald-500/20 cursor-pointer"
                  >
                    {withCurrentOption(ACTIVITY_JABATAN_OPTIONS, addActivityParticipantForm.jabatan).map((j) => (
                      <option key={j} value={j}>{j}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-[10px] font-black uppercase tracking-wider text-gray-600 block mb-1">
                    Kategori Undangan *
                  </label>
                  <select
                    value={addActivityParticipantForm.kategoriUndangan}
                    onChange={(e) => setAddActivityParticipantForm((prev) => ({ ...prev, kategoriUndangan: e.target.value }))}
                    className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-xl text-xs font-bold outline-none focus:ring-2 focus:ring-emerald-500/20 cursor-pointer"
                  >
                    {withCurrentOption(ACTIVITY_KATEGORI_UNDANGAN_OPTIONS, addActivityParticipantForm.kategoriUndangan).map((cat) => (
                      <option key={cat} value={cat}>{cat}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-[10px] font-black uppercase tracking-wider text-gray-600 block mb-1">
                    Nomor WhatsApp *
                  </label>
                  <input
                    type="text"
                    required
                    value={addActivityParticipantForm.noHp}
                    onChange={(e) => setAddActivityParticipantForm((prev) => ({ ...prev, noHp: e.target.value }))}
                    placeholder="Contoh: 081234567890"
                    className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-xl text-xs font-bold outline-none focus:ring-2 focus:ring-emerald-500/20"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-black uppercase tracking-wider text-gray-600 block mb-1">
                    Email (Opsional)
                  </label>
                  <input
                    type="email"
                    value={addActivityParticipantForm.email}
                    onChange={(e) => setAddActivityParticipantForm((prev) => ({ ...prev, email: e.target.value }))}
                    placeholder="email@example.com"
                    className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-xl text-xs outline-none focus:ring-2 focus:ring-emerald-500/20"
                  />
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-gray-100">
              <button
                type="button"
                onClick={() => setIsAddActivityParticipantModalOpen(false)}
                className="px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-xl text-xs font-bold uppercase cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={isSavingActivityParticipant}
                className="px-5 py-2 bg-emerald-800 hover:bg-emerald-900 text-white rounded-xl text-xs font-black uppercase flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                <Save size={14} /> {isSavingActivityParticipant ? 'Menyimpan...' : 'Simpan Peserta Kegiatan'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* 5B. EDIT ACTIVITY PARTICIPANT MODAL (FULL ACTIVITY REGISTRATION DROPDOWNS) */}
      {isEditActivityParticipantModalOpen && editingActivityParticipant && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
          <form
            onSubmit={handleSaveActivityParticipant}
            className="bg-white rounded-3xl max-w-lg w-full p-5 sm:p-6 shadow-2xl border border-gray-100 space-y-4 my-auto max-h-[92vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between border-b border-gray-100 pb-3">
              <div>
                <h3 className="text-base font-black text-gray-900 flex items-center gap-2">
                  <Pencil size={18} className="text-emerald-700" />
                  Edit Peserta Kegiatan
                </h3>
                <p className="text-[11px] text-gray-500 mt-0.5">
                  Perbarui data peserta sesuai pilihan formulir pendaftaran kegiatan
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsEditActivityParticipantModalOpen(false)}
                className="p-1.5 rounded-lg text-gray-400 hover:text-gray-700 cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="text-[10px] font-black uppercase tracking-wider text-gray-600 block mb-1">
                  Kegiatan
                </label>
                <select
                  value={editingActivityParticipant.activityId || ''}
                  onChange={(e) => {
                    const actId = e.target.value;
                    const found = (activitiesList || []).find((a: any) => String(a.id) === String(actId));
                    setEditingActivityParticipant((prev: any) => ({
                      ...prev,
                      activityId: actId,
                      namaKegiatan: found?.namaKegiatan || found?.title || prev.namaKegiatan
                    }));
                  }}
                  className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-xl text-xs font-bold outline-none focus:ring-2 focus:ring-emerald-500/20 cursor-pointer"
                >
                  {(activitiesList || [])
                    .filter((a: any) => !isOnlyTrainingActivity(a))
                    .map((act: any) => (
                      <option key={act.id} value={act.id}>
                        {act.namaKegiatan || act.title}
                      </option>
                    ))}
                  {editingActivityParticipant.activityId &&
                    !(activitiesList || []).some((a: any) => String(a.id) === String(editingActivityParticipant.activityId)) && (
                      <option value={editingActivityParticipant.activityId}>
                        {editingActivityParticipant.namaKegiatan || editingActivityParticipant.activityId}
                      </option>
                    )}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-[10px] font-black uppercase tracking-wider text-gray-600 block mb-1">
                    Nama Lengkap *
                  </label>
                  <input
                    type="text"
                    required
                    value={editingActivityParticipant.namaLengkap || editingActivityParticipant.nama || ''}
                    onChange={(e) =>
                      setEditingActivityParticipant((prev: any) => ({
                        ...prev,
                        nama: e.target.value,
                        namaLengkap: e.target.value
                      }))
                    }
                    className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-xl text-xs font-bold outline-none focus:ring-2 focus:ring-emerald-500/20"
                  />
                </div>

                <div>
                  <label className="text-[10px] font-black uppercase tracking-wider text-gray-600 block mb-1">
                    Nomor KTA HW Jateng *
                  </label>
                  <input
                    type="text"
                    required
                    value={editingActivityParticipant.noKta || editingActivityParticipant.nomorKta || ''}
                    onChange={(e) =>
                      setEditingActivityParticipant((prev: any) => ({
                        ...prev,
                        noKta: e.target.value,
                        nomorKta: e.target.value
                      }))
                    }
                    placeholder="Contoh: 11.33.0001"
                    className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-xl text-xs font-mono outline-none focus:ring-2 focus:ring-emerald-500/20"
                  />
                  <p className="mt-1 text-[10px] text-gray-500 leading-relaxed">
                    Jika belum punya KTA HW Jateng, silahkan mendaftar melalui link:{' '}
                    <a
                      href="https://kta.hwjateng.org"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-bold text-hw-green hover:text-emerald-700 underline underline-offset-2"
                    >
                      https://kta.hwjateng.org
                    </a>
                  </p>
                </div>
              </div>

              <div>
                <label className="text-[10px] font-black uppercase tracking-wider text-gray-600 block mb-1">
                  Unsur *
                </label>
                <select
                  value={editingActivityParticipant.unsur || 'Kwarwil HW Jateng'}
                  onChange={(e) => {
                    const nextUnsur = e.target.value;
                    setEditingActivityParticipant((prev: any) => ({
                      ...prev,
                      unsur: nextUnsur,
                      utusan:
                        nextUnsur === 'Kwarda HW'
                          ? prev.utusan && ACTIVITY_KWARDA_OPTIONS.includes(prev.utusan)
                            ? prev.utusan
                            : ACTIVITY_KWARDA_OPTIONS[0]
                          : nextUnsur === 'Qabilah PTMA'
                            ? prev.qabilahPtma || ACTIVITY_QABILAH_PTMA_OPTIONS[0]
                            : nextUnsur,
                      qabilahPtma:
                        nextUnsur === 'Qabilah PTMA'
                          ? prev.qabilahPtma || ACTIVITY_QABILAH_PTMA_OPTIONS[0]
                          : ''
                    }));
                  }}
                  className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-xl text-xs font-bold outline-none focus:ring-2 focus:ring-emerald-500/20 cursor-pointer"
                >
                  {withCurrentOption(ACTIVITY_UNSUR_OPTIONS, editingActivityParticipant.unsur).map((opt) => (
                    <option key={opt} value={opt}>{opt}</option>
                  ))}
                </select>
              </div>

              {editingActivityParticipant.unsur === 'Kwarda HW' && (
                <div>
                  <label className="text-[10px] font-black uppercase tracking-wider text-emerald-700 block mb-1">
                    Utusan Kwarda HW (Se-Jawa Tengah) *
                  </label>
                  <select
                    value={editingActivityParticipant.utusan || ACTIVITY_KWARDA_OPTIONS[0]}
                    onChange={(e) =>
                      setEditingActivityParticipant((prev: any) => ({
                        ...prev,
                        utusan: e.target.value,
                        asalKwarda: e.target.value
                      }))
                    }
                    className="w-full p-2.5 bg-emerald-50/60 border border-emerald-200 rounded-xl text-xs font-bold text-emerald-900 outline-none focus:ring-2 focus:ring-emerald-500/20 cursor-pointer"
                  >
                    {withCurrentOption(ACTIVITY_KWARDA_OPTIONS, editingActivityParticipant.utusan).map((k) => (
                      <option key={k} value={k}>{k}</option>
                    ))}
                  </select>
                </div>
              )}

              {editingActivityParticipant.unsur === 'Qabilah PTMA' && (
                <div>
                  <label className="text-[10px] font-black uppercase tracking-wider text-emerald-700 block mb-1">
                    Daftar Qabilah PTMA (Se-Jawa Tengah) *
                  </label>
                  <select
                    value={editingActivityParticipant.qabilahPtma || ACTIVITY_QABILAH_PTMA_OPTIONS[0]}
                    onChange={(e) =>
                      setEditingActivityParticipant((prev: any) => ({
                        ...prev,
                        qabilahPtma: e.target.value,
                        utusan: e.target.value,
                        asalKwarda: e.target.value
                      }))
                    }
                    className="w-full p-2.5 bg-emerald-50/60 border border-emerald-200 rounded-xl text-xs font-bold text-emerald-900 outline-none focus:ring-2 focus:ring-emerald-500/20 cursor-pointer"
                  >
                    {withCurrentOption(ACTIVITY_QABILAH_PTMA_OPTIONS, editingActivityParticipant.qabilahPtma).map((q) => (
                      <option key={q} value={q}>{q}</option>
                    ))}
                  </select>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-[10px] font-black uppercase tracking-wider text-gray-600 block mb-1">
                    Jabatan *
                  </label>
                  <select
                    value={editingActivityParticipant.jabatan || 'Anggota'}
                    onChange={(e) => setEditingActivityParticipant((prev: any) => ({ ...prev, jabatan: e.target.value }))}
                    className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-xl text-xs font-bold outline-none focus:ring-2 focus:ring-emerald-500/20 cursor-pointer"
                  >
                    {withCurrentOption(ACTIVITY_JABATAN_OPTIONS, editingActivityParticipant.jabatan).map((j) => (
                      <option key={j} value={j}>{j}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="text-[10px] font-black uppercase tracking-wider text-gray-600 block mb-1">
                    Kategori Undangan *
                  </label>
                  <select
                    value={editingActivityParticipant.kategoriUndangan || 'Tidak Ada / Umum'}
                    onChange={(e) =>
                      setEditingActivityParticipant((prev: any) => ({
                        ...prev,
                        kategoriUndangan: e.target.value,
                        kategori: e.target.value
                      }))
                    }
                    className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-xl text-xs font-bold outline-none focus:ring-2 focus:ring-emerald-500/20 cursor-pointer"
                  >
                    {withCurrentOption(ACTIVITY_KATEGORI_UNDANGAN_OPTIONS, editingActivityParticipant.kategoriUndangan).map((cat) => (
                      <option key={cat} value={cat}>{cat}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-[10px] font-black uppercase tracking-wider text-gray-600 block mb-1">
                    Nomor WhatsApp *
                  </label>
                  <input
                    type="text"
                    required
                    value={editingActivityParticipant.noHp || ''}
                    onChange={(e) => setEditingActivityParticipant((prev: any) => ({ ...prev, noHp: e.target.value, noWa: e.target.value }))}
                    className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-xl text-xs font-bold outline-none focus:ring-2 focus:ring-emerald-500/20"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-black uppercase tracking-wider text-gray-600 block mb-1">
                    Email (Opsional)
                  </label>
                  <input
                    type="email"
                    value={editingActivityParticipant.email || ''}
                    onChange={(e) => setEditingActivityParticipant((prev: any) => ({ ...prev, email: e.target.value }))}
                    placeholder="email@example.com"
                    className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-xl text-xs outline-none focus:ring-2 focus:ring-emerald-500/20"
                  />
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-gray-100">
              <button
                type="button"
                onClick={() => setIsEditActivityParticipantModalOpen(false)}
                className="px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-xl text-xs font-bold uppercase cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={isSavingActivityParticipant}
                className="px-5 py-2 bg-emerald-800 hover:bg-emerald-900 text-white rounded-xl text-xs font-black uppercase flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                <Save size={14} /> {isSavingActivityParticipant ? 'Menyimpan...' : 'Simpan'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* 6. TRAINING REJECT MODAL */}
      {isTrainingRejectModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-gray-100 space-y-4">
            <h3 className="text-base font-black text-rose-700 flex items-center gap-2">
              <AlertCircle size={18} />
              Tolak Pendaftaran Pelatihan
            </h3>
            <div>
              <label className="text-xs font-bold text-gray-700 block mb-1">Alasan Penolakan</label>
              <textarea
                rows={3}
                value={trainingRejectReason}
                onChange={(e) => setTrainingRejectReason(e.target.value)}
                placeholder="Masukkan alasan penolakan berkas..."
                className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-xl text-xs font-medium"
              />
            </div>
            <div className="flex items-center justify-end gap-2 pt-2 border-t border-gray-100">
              <button
                onClick={() => setIsTrainingRejectModalOpen(false)}
                className="px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-xl text-xs font-bold uppercase cursor-pointer"
              >
                Batal
              </button>
              <button
                onClick={handleRejectTraining}
                className="px-5 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-black uppercase cursor-pointer"
              >
                Konfirmasi Tolak
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 10. STAFF ADMIN MODAL */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl max-w-xl w-full p-6 shadow-2xl border border-gray-100 space-y-4 my-8">
            <div className="flex items-center justify-between border-b border-gray-100 pb-3">
              <h3 className="text-base font-black text-gray-900">
                {activeTab === 'admin'
                  ? (editingMember ? 'Edit Data Staff Admin' : 'Tambah Staff Admin Baru')
                  : (editingMember ? 'Edit Data Anggota' : 'Tambah Anggota Baru')}
              </h3>
              <button onClick={() => setIsModalOpen(false)} className="p-1 rounded-lg text-gray-400 hover:text-gray-700 cursor-pointer">
                <X size={18} />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-[60vh] overflow-y-auto pr-1">
              <div className="col-span-1 sm:col-span-2 flex items-center gap-3 p-3 bg-gray-50 rounded-2xl border border-gray-200">
                <div className="w-14 h-16 rounded-xl bg-white border border-gray-200 overflow-hidden shrink-0 flex items-center justify-center">
                  <SmartAvatarImg
                    src={formData.photo}
                    alt={formData.namaLengkap || 'Foto Anggota'}
                    fallback={<UserIcon size={22} className="text-gray-400" />}
                  />
                </div>
                <div className="flex-1 min-w-0 space-y-1.5">
                  <label className="text-xs font-bold text-gray-700 block">
                    {activeTab === 'admin' ? 'Foto Profil Staff (Google Drive)' : 'Foto Profil Anggota (Google Drive)'}
                  </label>
                  <div className="flex items-center gap-2 flex-wrap">
                    <input
                      ref={memberPhotoInputRef}
                      type="file"
                      accept="image/*"
                      onChange={handleMemberPhotoChange}
                      className="hidden"
                    />
                    <button
                      type="button"
                      onClick={() => memberPhotoInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl text-[11px] font-bold transition-all cursor-pointer"
                    >
                      <Upload size={12} /> Unggah ke Google Drive
                    </button>
                    {formData.photo && (
                      <button
                        type="button"
                        onClick={() => setFormData(f => ({ ...f, photo: '' }))}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-rose-50 text-rose-600 border border-rose-200 rounded-xl text-[11px] font-bold cursor-pointer"
                      >
                        <Trash2 size={12} /> Hapus
                      </button>
                    )}
                  </div>
                </div>
              </div>
              <div>
                <label className="text-xs font-bold text-gray-700 block mb-1">Nama Lengkap</label>
                <input
                  type="text"
                  value={formData.namaLengkap}
                  onChange={(e) => setFormData(f => ({ ...f, namaLengkap: e.target.value }))}
                  className="w-full p-2 bg-gray-50 border border-gray-200 rounded-xl text-xs font-bold"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-gray-700 block mb-1">Email / Username</label>
                <input
                  type="email"
                  value={formData.email}
                  onChange={(e) => setFormData(f => ({ ...f, email: e.target.value }))}
                  className="w-full p-2 bg-gray-50 border border-gray-200 rounded-xl text-xs"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-gray-700 block mb-1">Password {editingMember ? '(Kosongkan jika tetap)' : ''}</label>
                <input
                  type="password"
                  value={formData.password}
                  onChange={(e) => setFormData(f => ({ ...f, password: e.target.value }))}
                  placeholder={editingMember ? 'Biarkan kosong jika tidak ubah' : 'Masukkan password...'}
                  className="w-full p-2 bg-gray-50 border border-gray-200 rounded-xl text-xs"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-gray-700 block mb-1">No WhatsApp / HP</label>
                <input
                  type="text"
                  value={formData.noHp}
                  onChange={(e) => setFormData(f => ({ ...f, noHp: e.target.value }))}
                  className="w-full p-2 bg-gray-50 border border-gray-200 rounded-xl text-xs"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-gray-700 block mb-1">Golongan</label>
                <select
                  value={formData.golongan === 'Pelatih' ? 'Dewasa' : (formData.golongan || 'Penghela')}
                  onChange={(e) => setFormData(f => ({ ...f, golongan: e.target.value }))}
                  className="w-full p-2 bg-gray-50 border border-gray-200 rounded-xl text-xs font-bold"
                >
                  <option value="Tunas Athfal">Tunas Athfal</option>
                  <option value="Athfal">Athfal</option>
                  <option value="Pengenal">Pengenal</option>
                  <option value="Penghela">Penghela</option>
                  <option value="Penuntun">Penuntun</option>
                  <option value="Dewasa">Dewasa</option>
                </select>
              </div>
              <div>
                <label className="text-xs font-bold text-gray-700 block mb-1">Asal Kwarda / Qabilah PTMA</label>
                {(() => {
                  const rawVal = (formData.asalKwarda || '').trim();
                  const exactMatch = KWARDA_QABILAH_JATENG.find(
                    item => item.name.toLowerCase() === rawVal.toLowerCase()
                  );
                  const selectValue = exactMatch ? exactMatch.name : (formData.asalKwarda || '');
                  const hasCustomLegacy = Boolean(rawVal && !exactMatch);
                  return (
                    <select
                      value={selectValue}
                      onChange={(e) => setFormData(f => ({ ...f, asalKwarda: e.target.value }))}
                      className="w-full p-2 bg-gray-50 border border-gray-200 rounded-xl text-xs font-semibold text-gray-700 outline-none focus:ring-2 focus:ring-hw-green/20 cursor-pointer"
                    >
                      <option value="">-- Pilih Asal Kwarda / Qabilah PTMA --</option>
                      {hasCustomLegacy && (
                        <option value={formData.asalKwarda}>{formData.asalKwarda}</option>
                      )}
                      <optgroup label="1. Kwarda (Kabupaten / Kota)">
                        {KWARDA_QABILAH_JATENG.slice(0, 35).map(item => (
                          <option key={item.code} value={item.name}>
                            {parseInt(item.code, 10)}. {item.name}
                          </option>
                        ))}
                      </optgroup>
                      <optgroup label="2. Qabilah PTMA (Perguruan Tinggi Muhammadiyah 'Aisyiyah)">
                        {KWARDA_QABILAH_JATENG.slice(35).map(item => (
                          <option key={item.code} value={item.name}>
                            {parseInt(item.code, 10)}. {item.name}
                          </option>
                        ))}
                      </optgroup>
                    </select>
                  );
                })()}
              </div>

              {/* Nomor KTA HW Jateng */}
              <div className="col-span-1 sm:col-span-2 bg-teal-50/60 p-3 rounded-2xl border border-teal-200/70 space-y-1.5">
                <label className="text-xs font-bold text-teal-900 block">Nomor KTA HW Jateng</label>
                <input
                  type="text"
                  value={formData.noKta || ''}
                  onChange={(e) => setFormData(f => ({ ...f, noKta: e.target.value }))}
                  placeholder="Contoh: 11.33.0001"
                  className="w-full p-2 bg-white border border-teal-200 rounded-xl text-xs font-mono font-bold text-gray-800 focus:ring-2 focus:ring-teal-300 outline-none"
                />
                <p className="text-[11px] text-teal-800">
                  Bagi yang belum mempunyai KTA HW Jateng dapat membuat melalui link:{' '}
                  <a
                    href="https://kta.hwjateng.org"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-black text-teal-700 underline hover:text-teal-900"
                  >
                    https://kta.hwjateng.org
                  </a>
                </p>
              </div>

              {/* SEKSI ROLE & HAK AKSES (KHUSUS ADMIN / SUPER ADMIN) */}
              <div className="col-span-1 sm:col-span-2 bg-emerald-50/60 p-3.5 rounded-2xl border border-emerald-200/80 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5 text-xs font-black text-emerald-900 uppercase tracking-wider">
                    <Shield size={14} className="text-emerald-700" />
                    <span>Role & Hak Akses Materi (Kendali Admin)</span>
                  </div>
                  <span className="text-[10px] font-bold text-emerald-700 bg-emerald-100/90 px-2 py-0.5 rounded-md border border-emerald-200">
                    Real-time Spreadsheet
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="text-[11px] font-bold text-gray-700 block mb-1">
                      Role Utama (Tampilan & Akses Utama)
                    </label>
                    <select
                      value={formData.role || 'umum'}
                      onChange={(e) => {
                        const newPrimaryRole = e.target.value;
                        const currentRoles = Array.isArray(formData.roles) ? formData.roles : [formData.role || 'umum'];
                        const updatedRoles = Array.from(new Set([...currentRoles, newPrimaryRole]));
                        const synced = syncRolesAndPelatihan(updatedRoles, formData.pelatihan || [], newPrimaryRole, true);
                        setFormData((f: any) => ({
                          ...f,
                          role: synced.primaryRole,
                          roles: synced.roles,
                          pelatihan: synced.pelatihan
                        }));
                      }}
                      className="w-full p-2 bg-white border border-emerald-200 rounded-xl text-xs font-bold text-gray-800 focus:ring-2 focus:ring-emerald-300 outline-none"
                    >
                      {ROLE_OPTIONS.filter(opt => isSuperAdminAccount || (opt.value !== 'superadmin' && opt.value !== 'admin' && opt.value !== 'admin_pandu' && opt.value !== 'admin_bendahara')).map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="text-[11px] font-bold text-gray-700 block mb-1">
                      Golongan Pelatih (Jika Pelatih)
                    </label>
                    <select
                      value={formData.golonganPelatih || formData.golongan || 'Penghela'}
                      onChange={(e) => setFormData((f: any) => ({ ...f, golonganPelatih: e.target.value }))}
                      className="w-full p-2 bg-white border border-gray-200 rounded-xl text-xs font-bold text-gray-800 focus:ring-2 focus:ring-emerald-300 outline-none"
                    >
                      <option value="Tunas Athfal">Tunas Athfal</option>
                      <option value="Athfal">Athfal</option>
                      <option value="Pengenal">Pengenal</option>
                      <option value="Penghela">Penghela</option>
                      <option value="Penuntun">Penuntun</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="text-[11px] font-bold text-gray-700 block mb-1.5">
                    Pilihan Hak Akses &amp; Kualifikasi (Multi-Role):
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {ROLE_OPTIONS.filter(opt => isSuperAdminAccount || (opt.value !== 'superadmin' && opt.value !== 'admin' && opt.value !== 'admin_pandu' && opt.value !== 'admin_bendahara')).map((opt) => {
                      const isChecked = Array.isArray(formData.roles)
                        ? formData.roles.includes(opt.value)
                        : formData.role === opt.value;
                      return (
                        <button
                          type="button"
                          key={opt.value}
                          onClick={() => {
                            const currentRoles = Array.isArray(formData.roles) ? [...formData.roles] : [formData.role || 'umum'];
                            let nextRoles: string[];
                            if (isChecked) {
                              nextRoles = currentRoles.filter(r => r !== opt.value);
                              if (nextRoles.length === 0) nextRoles = ['umum'];
                            } else {
                              nextRoles = Array.from(new Set([...currentRoles, opt.value]));
                            }
                            const nextExplicitPrimary = nextRoles.includes(formData.role) ? formData.role : undefined;
                            const synced = syncRolesAndPelatihan(nextRoles, formData.pelatihan || [], nextExplicitPrimary, true);
                            setFormData((f: any) => ({
                              ...f,
                              role: synced.primaryRole,
                              roles: synced.roles,
                              pelatihan: synced.pelatihan
                            }));
                          }}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-all cursor-pointer flex items-center gap-1 ${
                            isChecked
                              ? 'bg-emerald-700 text-white border-emerald-800 shadow-2xs'
                              : 'bg-white text-gray-600 border-gray-200 hover:bg-gray-50'
                          }`}
                        >
                          <span className={`w-1.5 h-1.5 rounded-full ${isChecked ? 'bg-amber-300' : 'bg-gray-300'}`} />
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Info Akses Materi yang Terbuka */}
                <div className="bg-white/90 p-2.5 rounded-xl border border-emerald-100 text-[10px] text-gray-600">
                  <span className="font-bold text-emerald-900 block mb-1">Materi & Fitur yang Dapat Diakses Anggota:</span>
                  <div className="flex flex-wrap gap-1">
                    {['umum', ...(Array.isArray(formData.roles) ? formData.roles : [formData.role || 'umum'])].filter((v, i, a) => a.indexOf(v) === i).map(r => (
                      <span key={r} className="bg-emerald-50 text-emerald-800 border border-emerald-200 px-1.5 py-0.5 rounded font-bold uppercase tracking-wider text-[9px]">
                        {ROLE_LABELS[r] || r}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-gray-100">
              <button
                onClick={() => setIsModalOpen(false)}
                className="px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-xl text-xs font-bold uppercase cursor-pointer"
              >
                Batal
              </button>
              <button
                onClick={handleSaveMember}
                className="px-5 py-2 bg-emerald-800 hover:bg-emerald-900 text-white rounded-xl text-xs font-black uppercase flex items-center gap-1.5 cursor-pointer"
              >
                <Save size={14} /> Simpan
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 10B. APPOINT STAFF ADMIN MODAL (SUPER ADMIN ONLY — MEMBER PICKER) */}
      {isAppointAdminModalOpen && isSuperAdminAccount && (() => {
        const registeredPanduAdmins = Array.isArray((settings as any)?.panduAdminAccounts)
          ? (settings as any).panduAdminAccounts
          : readLocalPanduAdminAccounts();
        const registeredBendaharaAdmins = Array.isArray((settings as any)?.bendaharaAdminAccounts)
          ? (settings as any).bendaharaAdminAccounts
          : readLocalBendaharaAdminAccounts();
        const candidateMembers = deduplicatedMembers.filter(m => {
          const rArr = parseRolesField(m.roles, m.role);
          const alreadyAdmin =
            rArr.includes('superadmin') ||
            rArr.includes('admin') ||
            rArr.includes('admin_pandu') ||
            rArr.includes('admin_bendahara') ||
            m.role === 'superadmin' ||
            m.role === 'admin' ||
            m.role === 'admin_pandu' ||
            m.role === 'admin_bendahara' ||
            isMatchedInPanduAdminList(m, registeredPanduAdmins) ||
            isMatchedInBendaharaAdminList(m, registeredBendaharaAdmins);
          if (alreadyAdmin) return false;
          if (!appointAdminSearch.trim()) return true;
          const q = appointAdminSearch.trim().toLowerCase();
          return (
            String(m.namaLengkap || '').toLowerCase().includes(q) ||
            String(m.email || '').toLowerCase().includes(q) ||
            String(m.asalKwarda || '').toLowerCase().includes(q) ||
            String(m.noKta || (m as any).nomorKta || '').toLowerCase().includes(q)
          );
        });
        return (
          <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
            <div className="bg-white rounded-3xl max-w-2xl w-full p-5 sm:p-6 shadow-2xl border border-gray-100 space-y-4 my-8 max-h-[90vh] flex flex-col">
              <div className="flex items-center justify-between border-b border-gray-100 pb-3 shrink-0">
                <div>
                  <h3 className="text-base sm:text-lg font-black text-gray-900 font-display flex items-center gap-2">
                    <Shield size={18} className="text-red-600" />
                    Tambah Staff Admin dari Anggota
                  </h3>
                  <p className="text-[11px] text-gray-500 mt-0.5">
                    Pilih nama anggota terdaftar untuk diangkat menjadi Admin Pandu, Admin Bendahara, Admin Petugas, atau Super Admin.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setIsAppointAdminModalOpen(false)}
                  className="p-1.5 hover:bg-gray-100 rounded-xl text-gray-400 cursor-pointer"
                >
                  <X size={18} />
                </button>
              </div>

              {/* Search Member */}
              <div className="space-y-2 shrink-0">
                <label className="text-[11px] font-black text-gray-600 uppercase tracking-wider block">
                  1. Cari &amp; Pilih Nama Anggota
                </label>
                <div className="relative">
                  <Search size={15} className="absolute left-3.5 top-3 text-gray-400" />
                  <input
                    type="text"
                    value={appointAdminSearch}
                    onChange={(e) => setAppointAdminSearch(e.target.value)}
                    placeholder="Ketik nama anggota, email, atau asal Kwarda..."
                    className="w-full pl-9 pr-4 py-2.5 bg-gray-50 border border-gray-200 rounded-2xl text-xs font-semibold focus:bg-white focus:border-red-400 outline-none"
                  />
                </div>
              </div>

              {/* Candidate Member List */}
              <div className="overflow-y-auto flex-1 min-h-[160px] max-h-[240px] border border-gray-100 rounded-2xl divide-y divide-gray-100 bg-gray-50/40">
                {candidateMembers.length === 0 ? (
                  <div className="py-10 text-center text-xs text-gray-400 font-semibold">
                    Tidak ada anggota ditemukan yang cocok.
                  </div>
                ) : (
                  candidateMembers.slice(0, 50).map((m, idx) => {
                    const isPicked = selectedMemberToAppoint?.id === m.id;
                    return (
                      <button
                        type="button"
                        key={`pick-admin-${m.id || m.email || 'member'}-${idx}`}
                        onClick={() => setSelectedMemberToAppoint(m)}
                        className={`w-full text-left px-3.5 py-2.5 flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                          isPicked ? 'bg-red-50 border-l-4 border-l-red-600' : 'hover:bg-white'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className={`text-xs font-bold truncate ${isPicked ? 'text-red-700' : 'text-gray-800'}`}>
                            {m.namaLengkap || 'Tanpa Nama'}
                          </div>
                          <div className="text-[10px] text-gray-500 truncate">
                            {m.email || 'Tanpa Email'}{m.asalKwarda ? ` • ${m.asalKwarda}` : ''}
                          </div>
                        </div>
                        {isPicked && (
                          <span className="px-2 py-0.5 bg-red-600 text-white text-[10px] font-black rounded-lg shrink-0">
                            Dipilih
                          </span>
                        )}
                      </button>
                    );
                  })
                )}
              </div>

              {/* Role Selection */}
              <div className="space-y-2 shrink-0 pt-1">
                <label className="text-[11px] font-black text-gray-600 uppercase tracking-wider block">
                  2. Pilih Peran Staff Admin
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setAppointAdminRole('admin_pandu')}
                    className={`p-3 rounded-2xl border-2 text-left transition-all cursor-pointer ${
                      appointAdminRole === 'admin_pandu'
                        ? 'border-emerald-700 bg-emerald-700 text-white shadow-md'
                        : 'border-gray-200 bg-white text-gray-700 hover:border-emerald-300'
                    }`}
                  >
                    <div className="text-xs font-black">Admin Pandu</div>
                    <div className={`text-[10px] mt-0.5 leading-snug ${appointAdminRole === 'admin_pandu' ? 'text-emerald-100' : 'text-gray-500'}`}>
                      Bantu input data &amp; presensi. Hanya kelola Kegiatan, Pelatihan, Konten &amp; Akun Saya.
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => setAppointAdminRole('admin_bendahara')}
                    className={`p-3 rounded-2xl border-2 text-left transition-all cursor-pointer ${
                      appointAdminRole === 'admin_bendahara'
                        ? 'border-amber-600 bg-amber-600 text-white shadow-md'
                        : 'border-gray-200 bg-white text-gray-700 hover:border-amber-300'
                    }`}
                  >
                    <div className="text-xs font-black">Admin Bendahara</div>
                    <div className={`text-[10px] mt-0.5 leading-snug ${appointAdminRole === 'admin_bendahara' ? 'text-amber-50' : 'text-gray-500'}`}>
                      Hanya buka akses Kwarda / PTMA khusus pengelolaan Keuangan &amp; Akun Saya.
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => setAppointAdminRole('admin')}
                    className={`p-3 rounded-2xl border-2 text-left transition-all cursor-pointer ${
                      appointAdminRole === 'admin'
                        ? 'border-slate-900 bg-slate-900 text-white shadow-md'
                        : 'border-gray-200 bg-white text-gray-700 hover:border-gray-300'
                    }`}
                  >
                    <div className="text-xs font-black">Admin Petugas</div>
                    <div className={`text-[10px] mt-0.5 leading-snug ${appointAdminRole === 'admin' ? 'text-slate-300' : 'text-gray-500'}`}>
                      Kelola Anggota, Pelatihan, Kegiatan, Kwarda/PTMA, Materi, Konten &amp; Artikel.
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => setAppointAdminRole('superadmin')}
                    className={`p-3 rounded-2xl border-2 text-left transition-all cursor-pointer ${
                      appointAdminRole === 'superadmin'
                        ? 'border-red-600 bg-red-600 text-white shadow-md'
                        : 'border-gray-200 bg-white text-gray-700 hover:border-red-300'
                    }`}
                  >
                    <div className="text-xs font-black">Super Admin</div>
                    <div className={`text-[10px] mt-0.5 leading-snug ${appointAdminRole === 'superadmin' ? 'text-red-100' : 'text-gray-500'}`}>
                      Akses penuh termasuk Manajemen Admin &amp; Pengaturan Aplikasi.
                    </div>
                  </button>
                </div>
              </div>

              {/* Selected Summary & Footer */}
              {selectedMemberToAppoint && (
                <div className="px-3.5 py-2.5 bg-emerald-50 border border-emerald-200 rounded-xl text-[11px] text-emerald-900 shrink-0">
                  Anggota dipilih: <strong>{selectedMemberToAppoint.namaLengkap}</strong> akan ditambahkan sebagai{' '}
                  <strong>{getStaffAdminRoleLabel(appointAdminRole)}</strong>.
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-gray-100 shrink-0">
                <button
                  type="button"
                  onClick={() => setIsAppointAdminModalOpen(false)}
                  className="px-4 py-2.5 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-xl text-xs font-bold uppercase cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="button"
                  disabled={!selectedMemberToAppoint || isAppointingAdmin}
                  onClick={handleAppointStaffAdmin}
                  className="px-5 py-2.5 bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white rounded-xl text-xs font-black uppercase flex items-center gap-1.5 cursor-pointer"
                >
                  {isAppointingAdmin ? <Loader2 size={14} className="animate-spin" /> : <Plus size={14} />}
                  Tambahkan Staff Admin
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* 11. MATERI MODAL */}
      {isMateriModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl max-w-lg w-full p-5 sm:p-6 shadow-2xl border border-gray-100 space-y-4 my-8 max-h-[90vh] flex flex-col">
            <div className="flex items-center justify-between border-b border-gray-100 pb-3 shrink-0">
              <div>
                <h3 className="text-base sm:text-lg font-black text-gray-900 font-display flex items-center gap-2">
                  <BookOpen className="text-hw-green" size={20} />
                  {editingMateri ? 'Edit Materi Pelatihan' : 'Tambah Materi Pelatihan'}
                </h3>
                <p className="text-xs text-gray-500">Kelola silabus, modul berkas Drive, dan materi kurikulum HW</p>
              </div>
              <button 
                type="button"
                onClick={() => setIsMateriModalOpen(false)} 
                className="p-1.5 rounded-xl text-gray-400 hover:text-gray-700 hover:bg-gray-100 transition-colors cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <div className="space-y-3.5 overflow-y-auto pr-1 flex-1 scrollbar-thin">
              <div>
                <label className="text-xs font-bold text-gray-700 block mb-1">Judul Materi / Modul</label>
                <input
                  type="text"
                  required
                  placeholder="Contoh: Modul Kepanduan HW Dasar, Silabus Jaya Melati 1..."
                  value={materiFormData.judul}
                  onChange={(e) => setMateriFormData(f => ({ ...f, judul: e.target.value }))}
                  className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-xl text-xs font-semibold focus:outline-none focus:border-hw-green"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-bold text-gray-700 block mb-1">Kategori / Tingkat</label>
                  <select
                    value={materiFormData.kategori}
                    onChange={(e) => setMateriFormData(f => ({ ...f, kategori: e.target.value }))}
                    className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-xl text-xs font-semibold focus:outline-none focus:border-hw-green cursor-pointer"
                  >
                    <option value="umum">Umum (Semua Tingkat)</option>
                    <option value="umum_pandu">Umum Pandu (Khusus anggota dengan Nomor KTA HW Jateng)</option>
                    <option value="jati1">Jaya Melati 1 (Jati 1)</option>
                    <option value="jati2">Jaya Melati 2 (Jati 2)</option>
                    <option value="jari1">Jaya Matahari 1 (Jari 1)</option>
                    <option value="jawi">Jaya Pertiwi (Jawi)</option>
                    <option value="sugli">Dewan Sugli</option>
                    <option value="kwarda">Kwarda / PTMA</option>
                  </select>
                </div>
                <div>
                  <label className="text-xs font-bold text-gray-700 block mb-1">Link Google Drive / Berkas</label>
                  <input
                    type="text"
                    value={materiFormData.driveUrl}
                    onChange={(e) => setMateriFormData(f => ({ ...f, driveUrl: e.target.value }))}
                    placeholder="https://drive.google.com/..."
                    className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-xl text-xs focus:outline-none focus:border-hw-green"
                  />
                </div>
              </div>

              <div>
                <label className="text-xs font-bold text-gray-700 block mb-1">Ringkasan & Isi Silabus Materi</label>
                <textarea
                  rows={4}
                  value={materiFormData.konten}
                  onChange={(e) => setMateriFormData(f => ({ ...f, konten: e.target.value }))}
                  placeholder="Tuliskan silabus materi, pokok bahasan pelatihan, atau panduan belajar..."
                  className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-xl text-xs focus:outline-none focus:border-hw-green"
                />
              </div>

              <div>
                <label className="text-xs font-bold text-gray-700 block mb-1">Cover / Thumbnail Materi (Otomatis ke Google Drive)</label>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={materiFormData.coverImage}
                    onChange={(e) => setMateriFormData(f => ({ ...f, coverImage: e.target.value }))}
                    placeholder="https://... atau unggah langsung ke Google Drive"
                    className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-xl text-xs focus:outline-none focus:border-hw-green"
                  />
                  <label className="inline-flex items-center gap-1.5 px-3 py-2.5 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl text-xs font-bold cursor-pointer shrink-0">
                    <Upload size={13} /> Upload
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        e.target.value = '';
                        handleAdminDriveImageUpload(
                          file,
                          { prefix: 'Materi', folder: 'Materi', nameHint: materiFormData.judul || 'Cover', maxDim: 900 },
                          (url) => setMateriFormData(f => ({ ...f, coverImage: url }))
                        );
                      }}
                    />
                  </label>
                  {materiFormData.coverImage && (
                    <img 
                      src={getCorsSafeUrl(materiFormData.coverImage)} 
                      alt="Preview" 
                      className="w-9 h-9 rounded-lg object-cover border border-gray-200 shrink-0" 
                      referrerPolicy="no-referrer"
                      onError={(e) => { (e.target as any).style.display = 'none'; }}
                    />
                  )}
                </div>
              </div>

              <div>
                <label className="text-xs font-bold text-gray-700 block mb-1">Link Eksternal / Video YouTube (Opsional)</label>
                <input
                  type="text"
                  value={materiFormData.linkExternal}
                  onChange={(e) => setMateriFormData(f => ({ ...f, linkExternal: e.target.value }))}
                  placeholder="https://youtube.com/watch?v=... atau link web"
                  className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-xl text-xs focus:outline-none focus:border-hw-green"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-gray-100 shrink-0">
              <button
                type="button"
                onClick={() => setIsMateriModalOpen(false)}
                className="px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-xl text-xs font-bold uppercase cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleSaveMateri}
                className="px-5 py-2 bg-emerald-800 hover:bg-emerald-900 text-white rounded-xl text-xs font-black uppercase cursor-pointer shadow-md hover:shadow-lg transition-all"
              >
                Simpan Materi
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 12. KEGIATAN / ACTIVITY MODAL */}
      {isKegiatanModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
          <form onSubmit={handleSaveActivity} className="bg-white rounded-3xl max-w-2xl w-full p-5 sm:p-6 shadow-2xl border border-gray-100 space-y-4 my-8 max-h-[90vh] flex flex-col">
            <div className="flex items-center justify-between border-b border-gray-100 pb-3 shrink-0">
              <div>
                <h3 className="text-base sm:text-lg font-black text-gray-900 font-display flex items-center gap-2">
                  <Calendar className="text-hw-green" size={20} />
                  {editingKegiatan ? 'Edit Agenda Kegiatan' : 'Tambah Agenda Kegiatan'}
                </h3>
                <p className="text-xs text-gray-500">Kelola informasi kegiatan dan metode pendaftaran peserta</p>
              </div>
              <button 
                type="button" 
                onClick={() => {
                  setIsKegiatanModalOpen(false);
                  setEditingKegiatan(null);
                }} 
                className="p-1.5 rounded-xl text-gray-400 hover:text-gray-700 hover:bg-gray-100 transition-colors cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <div className="space-y-4 overflow-y-auto pr-1 flex-1 scrollbar-thin">
              {/* Nama & Kategori */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="sm:col-span-2">
                  <label className="text-xs font-bold text-gray-700 block mb-1">
                    Nama Kegiatan <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={kegiatanFormData.namaKegiatan}
                    onChange={(e) => setKegiatanFormData(f => ({ ...f, namaKegiatan: e.target.value }))}
                    placeholder="Contoh: Silaturahmi & Rapat Kerja Wilayah HW Jateng"
                    className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-xl text-xs font-bold text-gray-900 focus:ring-2 focus:ring-hw-green/20"
                  />
                </div>

                <div>
                  <label className="text-xs font-bold text-gray-700 block mb-1">Kategori Kegiatan</label>
                  <select
                    value={kegiatanFormData.kategori}
                    onChange={(e) => setKegiatanFormData(f => ({ ...f, kategori: e.target.value }))}
                    className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-xl text-xs font-bold text-gray-800"
                  >
                    {activityCategoriesList.map((cat, idx) => (
                      <option key={idx} value={cat}>{cat}</option>
                    ))}
                    {!activityCategoriesList.includes(kegiatanFormData.kategori) && (
                      <option value={kegiatanFormData.kategori}>{kegiatanFormData.kategori}</option>
                    )}
                  </select>
                </div>

                <div>
                  <label className="text-xs font-bold text-gray-700 block mb-1">Status Kegiatan</label>
                  <select
                    value={kegiatanFormData.status}
                    onChange={(e) => setKegiatanFormData(f => ({ ...f, status: e.target.value }))}
                    className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-xl text-xs font-bold text-gray-800"
                  >
                    <option value="Buka">Buka (Menerima Pendaftaran & Tampil Publik)</option>
                    <option value="Tutup">Tutup (Pendaftaran Ditutup - Hanya Akses Admin)</option>
                    <option value="Selesai">Selesai (Acara Selesai - Hanya Akses Admin)</option>
                  </select>
                </div>
              </div>

              {/* DUAL-MODE REGISTRATION TYPE SELECTOR */}
              <div className="p-4 bg-emerald-50/50 rounded-2xl border border-emerald-100 space-y-3">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-black text-emerald-950 uppercase tracking-wider flex items-center gap-1.5">
                    <Sparkles size={14} className="text-hw-green" />
                    Mode Jenis Pendaftaran
                  </label>
                  <span className="text-[10px] font-bold text-emerald-700 bg-emerald-100/70 px-2 py-0.5 rounded-full">
                    Pilihan Akses
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <label className={`flex items-start gap-3 p-3 rounded-xl border-2 cursor-pointer transition-all ${
                    kegiatanFormData.registrationType === 'internal'
                      ? 'bg-white border-hw-green shadow-xs'
                      : 'bg-white/60 border-gray-200 hover:border-gray-300'
                  }`}>
                    <input
                      type="radio"
                      name="adminRegType"
                      checked={kegiatanFormData.registrationType === 'internal'}
                      onChange={() => setKegiatanFormData(f => ({ ...f, registrationType: 'internal' }))}
                      className="mt-0.5 text-hw-green focus:ring-hw-green"
                    />
                    <div>
                      <span className="block text-xs font-black text-gray-900">Link Internal (Aplikasi)</span>
                      <span className="block text-[10px] text-gray-500 mt-0.5 leading-tight">
                        Pendaftaran langsung di aplikasi HW Jateng & melihat rekap nama pendaftar di menu Peserta.
                      </span>
                    </div>
                  </label>

                  <label className={`flex items-start gap-3 p-3 rounded-xl border-2 cursor-pointer transition-all ${
                    kegiatanFormData.registrationType === 'external'
                      ? 'bg-white border-purple-600 shadow-xs'
                      : 'bg-white/60 border-gray-200 hover:border-gray-300'
                  }`}>
                    <input
                      type="radio"
                      name="adminRegType"
                      checked={kegiatanFormData.registrationType === 'external'}
                      onChange={() => setKegiatanFormData(f => ({ ...f, registrationType: 'external' }))}
                      className="mt-0.5 text-purple-600 focus:ring-purple-600"
                    />
                    <div>
                      <span className="block text-xs font-black text-purple-900">Link Eksternal (Google Form)</span>
                      <span className="block text-[10px] text-gray-500 mt-0.5 leading-tight">
                        Menggunakan tautan formulir pihak ketiga (Google Form, dll). Bisa ditambah lebih dari 1 link.
                      </span>
                    </div>
                  </label>
                </div>

                {/* Dynamic External Links Manager */}
                {kegiatanFormData.registrationType === 'external' && (
                  <div className="mt-3 pt-3 border-t border-emerald-100/80 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-black text-purple-900 flex items-center gap-1.5">
                        <LinkIcon size={14} className="text-purple-600" />
                        Daftar Tautan Pendaftaran Eksternal
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setKegiatanFormData(f => ({
                            ...f,
                            externalLinks: [
                              ...(f.externalLinks || []),
                              { id: String(Date.now()), label: `Link Pendaftaran ${(f.externalLinks?.length || 0) + 1}`, url: '' }
                            ]
                          }));
                        }}
                        className="px-2.5 py-1 bg-purple-600 hover:bg-purple-700 text-white rounded-lg text-[11px] font-black flex items-center gap-1 transition-all cursor-pointer shadow-xs"
                      >
                        <Plus size={12} /> Tambah Link
                      </button>
                    </div>

                    <div className="space-y-2.5">
                      {(kegiatanFormData.externalLinks || []).map((lnk, idx) => (
                        <div key={lnk.id || idx} className="p-3 bg-white rounded-xl border border-purple-100 shadow-xs space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[10px] font-black uppercase tracking-wider text-purple-700">
                              Link #{idx + 1}
                            </span>
                            {(kegiatanFormData.externalLinks || []).length > 1 && (
                              <button
                                type="button"
                                onClick={() => {
                                  setKegiatanFormData(f => ({
                                    ...f,
                                    externalLinks: f.externalLinks.filter((_, i) => i !== idx)
                                  }));
                                }}
                                className="text-rose-500 hover:text-rose-700 p-1 rounded-lg hover:bg-rose-50 transition-colors cursor-pointer text-xs flex items-center gap-0.5"
                                title="Hapus Link Ini"
                              >
                                <Trash2 size={12} /> Hapus
                              </button>
                            )}
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                            <div className="sm:col-span-1">
                              <label className="text-[10px] font-bold text-gray-600 block mb-0.5">Nama Pendaftaran</label>
                              <input
                                type="text"
                                value={lnk.label}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  setKegiatanFormData(f => ({
                                    ...f,
                                    externalLinks: f.externalLinks.map((item, i) => i === idx ? { ...item, label: val } : item)
                                  }));
                                }}
                                placeholder="Contoh: Form Google Form Peserta"
                                className="w-full p-2 bg-gray-50 border border-gray-200 rounded-lg text-xs font-bold text-gray-800"
                              />
                            </div>
                            <div className="sm:col-span-2">
                              <label className="text-[10px] font-bold text-gray-600 block mb-0.5">Isian Link URL</label>
                              <input
                                type="url"
                                value={lnk.url}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  setKegiatanFormData(f => ({
                                    ...f,
                                    externalLinks: f.externalLinks.map((item, i) => i === idx ? { ...item, url: val } : item)
                                  }));
                                }}
                                placeholder="https://forms.gle/... atau https://docs.google.com/forms/..."
                                className="w-full p-2 bg-gray-50 border border-gray-200 rounded-lg text-xs text-gray-800 font-mono"
                              />
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Tanggal & Lokasi & Kuota & Biaya */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-bold text-gray-700 block mb-1">Tanggal Kegiatan</label>
                  <input
                    type="text"
                    value={kegiatanFormData.tanggal}
                    onChange={(e) => setKegiatanFormData(f => ({ ...f, tanggal: e.target.value }))}
                    placeholder="Contoh: 15 - 17 September 2026"
                    className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-xl text-xs font-bold text-gray-800"
                  />
                </div>

                <div>
                  <label className="text-xs font-bold text-gray-700 block mb-1">Lokasi Kegiatan</label>
                  <input
                    type="text"
                    value={kegiatanFormData.lokasi}
                    onChange={(e) => setKegiatanFormData(f => ({ ...f, lokasi: e.target.value }))}
                    placeholder="Contoh: Balai Diklat HW Surakarta"
                    className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-xl text-xs font-bold text-gray-800"
                  />
                </div>

                <div>
                  <label className="text-xs font-bold text-gray-700 block mb-1">Biaya Pendaftaran</label>
                  <input
                    type="text"
                    value={kegiatanFormData.biaya}
                    onChange={(e) => setKegiatanFormData(f => ({ ...f, biaya: e.target.value }))}
                    placeholder="Contoh: Gratis / Rp 150.000,-"
                    className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-xl text-xs font-bold text-gray-800"
                  />
                </div>

                <div>
                  <label className="text-xs font-bold text-gray-700 block mb-1">Kuota Peserta</label>
                  <input
                    type="text"
                    value={kegiatanFormData.kuota}
                    onChange={(e) => setKegiatanFormData(f => ({ ...f, kuota: e.target.value }))}
                    placeholder="Contoh: 100 Peserta / Terbuka"
                    className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-xl text-xs font-bold text-gray-800"
                  />
                </div>
              </div>

              {/* Deskripsi Kegiatan */}
              <div>
                <label className="text-xs font-bold text-gray-700 block mb-1">Deskripsi / Penjelasan Kegiatan</label>
                <textarea
                  rows={3}
                  value={kegiatanFormData.deskripsi}
                  onChange={(e) => setKegiatanFormData(f => ({ ...f, deskripsi: e.target.value }))}
                  placeholder="Tuliskan gambaran umum, syarat keikutsertaan, agenda, atau arahan untuk peserta..."
                  className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-xl text-xs font-medium text-gray-800"
                />
              </div>

              {/* Poster / Gambar URL */}
              <div>
                <label className="text-xs font-bold text-gray-700 block mb-1">Gambar / Poster Kegiatan (Otomatis ke Google Drive)</label>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={kegiatanFormData.gambarUrl}
                    onChange={(e) => setKegiatanFormData(f => ({ ...f, gambarUrl: e.target.value }))}
                    placeholder="https://... atau unggah langsung ke Google Drive"
                    className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-xl text-xs text-gray-800"
                  />
                  <label className="inline-flex items-center gap-1.5 px-3 py-2.5 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl text-xs font-bold cursor-pointer shrink-0">
                    <Upload size={13} /> Upload
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        e.target.value = '';
                        handleAdminDriveImageUpload(
                          file,
                          { prefix: 'Kegiatan', folder: 'Kegiatan', nameHint: kegiatanFormData.namaKegiatan || 'Poster', maxDim: 1080 },
                          (url) => setKegiatanFormData(f => ({ ...f, gambarUrl: url }))
                        );
                      }}
                    />
                  </label>
                  {kegiatanFormData.gambarUrl && (
                    <img
                      src={getCorsSafeUrl(kegiatanFormData.gambarUrl)}
                      alt="Poster"
                      className="w-9 h-9 rounded-lg object-cover border border-gray-200 shrink-0"
                      referrerPolicy="no-referrer"
                      onError={(e) => { (e.target as any).style.display = 'none'; }}
                    />
                  )}
                </div>
              </div>

              {/* Penyelenggara & Kontak Panitia & Rekening */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-bold text-gray-700 block mb-1">Penyelenggara</label>
                  <input
                    type="text"
                    value={kegiatanFormData.penyelenggara}
                    onChange={(e) => setKegiatanFormData(f => ({ ...f, penyelenggara: e.target.value }))}
                    placeholder="Kwartir Wilayah HW Jawa Tengah"
                    className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-xl text-xs font-bold text-gray-800"
                  />
                </div>

                <div>
                  <label className="text-xs font-bold text-gray-700 block mb-1">No WhatsApp Panitia / Konfirmasi</label>
                  <input
                    type="text"
                    value={kegiatanFormData.noWhatsappPanitia}
                    onChange={(e) => setKegiatanFormData(f => ({ ...f, noWhatsappPanitia: e.target.value }))}
                    placeholder="Contoh: 089688754000"
                    className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-xl text-xs font-bold text-gray-800"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="text-xs font-bold text-gray-700 block mb-1">Rekening Pembayaran / Pembiayaan</label>
                  <input
                    type="text"
                    value={kegiatanFormData.rekeningPembiayaan}
                    onChange={(e) => setKegiatanFormData(f => ({ ...f, rekeningPembiayaan: e.target.value }))}
                    placeholder="Contoh: Bank Syariah Indonesia (BSI) 7307427448 a.n. Kwarwil HW Jateng"
                    className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-xl text-xs font-bold text-gray-800"
                  />
                </div>
              </div>

              {/* Link YouTube, Theme Song, Link Proposal */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-gray-100">
                <div>
                  <label className="text-xs font-bold text-gray-700 block mb-1">Link Video YouTube (Opsional)</label>
                  <input
                    type="text"
                    value={kegiatanFormData.youtubeUrl}
                    onChange={(e) => setKegiatanFormData(f => ({ ...f, youtubeUrl: e.target.value }))}
                    placeholder="https://www.youtube.com/watch?v=..."
                    className="w-full p-2 bg-gray-50 border border-gray-200 rounded-xl text-xs text-gray-800"
                  />
                </div>

                <div>
                  <label className="text-xs font-bold text-gray-700 block mb-1">Link Theme Song / Audio (Opsional)</label>
                  <input
                    type="text"
                    value={kegiatanFormData.themeSongUrl}
                    onChange={(e) => setKegiatanFormData(f => ({ ...f, themeSongUrl: e.target.value }))}
                    placeholder="https://... mp3 / audio link"
                    className="w-full p-2 bg-gray-50 border border-gray-200 rounded-xl text-xs text-gray-800"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="text-xs font-bold text-gray-700 block mb-1">Link Dokumen Surat/ Proposal Kegiatan (Opsional)</label>
                  <input
                    type="text"
                    value={kegiatanFormData.proposalUrl}
                    onChange={(e) => setKegiatanFormData(f => ({ ...f, proposalUrl: e.target.value }))}
                    placeholder="https://drive.google.com/... atau link berkas"
                    className="w-full p-2 bg-gray-50 border border-gray-200 rounded-xl text-xs text-gray-800"
                  />
                </div>

                <div>
                  <label className="text-xs font-bold text-gray-700 block mb-1">Nomor Surat Piagam (Opsional)</label>
                  <input
                    type="text"
                    value={kegiatanFormData.nomorSuratPiagam}
                    onChange={(e) => setKegiatanFormData(f => ({ ...f, nomorSuratPiagam: e.target.value }))}
                    placeholder="Contoh: 001/PIAGAM/KW.11/A/XII/2026"
                    className="w-full p-2 bg-gray-50 border border-gray-200 rounded-xl text-xs text-gray-800"
                  />
                </div>

                <div>
                  <label className="text-xs font-bold text-gray-700 block mb-1">Link Sumber Master Template Piagam (Google Drive)</label>
                  <input
                    type="text"
                    value={kegiatanFormData.piagamTemplateUrl}
                    onChange={(e) => setKegiatanFormData(f => ({ ...f, piagamTemplateUrl: e.target.value }))}
                    placeholder="https://drive.google.com/file/d/.../view (PNG/JPG)"
                    className="w-full p-2 bg-gray-50 border border-gray-200 rounded-xl text-xs text-gray-800"
                  />
                  <p className="text-[10px] text-gray-500 mt-1">
                    Kosongkan untuk memakai template resmi bawaan Kwarwil HW Jateng. Jika memakai Google Drive, atur akses file ke publik.
                  </p>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-gray-100 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setIsKegiatanModalOpen(false);
                  setEditingKegiatan(null);
                }}
                className="px-4 py-2.5 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-xl text-xs font-bold uppercase transition-colors cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={isSavingActivity}
                className="px-6 py-2.5 bg-hw-green hover:bg-emerald-700 disabled:opacity-50 disabled:cursor-not-allowed text-white rounded-xl text-xs font-black uppercase tracking-wider transition-all shadow-md shadow-hw-green/20 flex items-center gap-2 cursor-pointer"
              >
                {isSavingActivity ? (
                  <>
                    <Loader2 size={14} className="animate-spin" />
                    Menyimpan...
                  </>
                ) : (
                  'Simpan Kegiatan'
                )}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* 12.1. PELATIHAN MODAL (TERPISAH KHUSUS DIKLAT & TRAINING) */}
      {isPelatihanModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
          <form onSubmit={handleSavePelatihan} className="bg-white rounded-3xl max-w-2xl w-full p-5 sm:p-6 shadow-2xl border border-gray-100 space-y-4 my-8 max-h-[90vh] flex flex-col">
            <div className="flex items-center justify-between border-b border-gray-100 pb-3 shrink-0">
              <div>
                <h3 className="text-base sm:text-lg font-black text-gray-900 font-display flex items-center gap-2">
                  <Award className="text-hw-green" size={20} />
                  {editingPelatihanId ? 'Edit Program Pelatihan' : 'Tambah Program Pelatihan Baru'}
                </h3>
                <p className="text-xs text-gray-500">Kelola kurikulum diklat kepanduan, tim instruktur, jadwal, dan kuota peserta</p>
              </div>
              <button 
                type="button" 
                onClick={() => {
                  setIsPelatihanModalOpen(false);
                  setEditingPelatihanId(null);
                }} 
                className="p-1.5 rounded-xl text-gray-400 hover:text-gray-700 hover:bg-gray-100 transition-colors cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <div className="space-y-4 overflow-y-auto pr-1 flex-1 scrollbar-thin">
              {/* Nama Pelatihan & Jenis Diklat */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-3">
                  <label className="text-xs font-bold text-gray-700 block mb-1">
                    Nama Program Pelatihan <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={pelatihanForm.namaPelatihan}
                    onChange={(e) => setPelatihanForm(f => ({ ...f, namaPelatihan: e.target.value }))}
                    placeholder="Contoh: Pelatihan Jaya Melati 1 HW Solo Raya 2026"
                    className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-xl text-xs font-bold text-gray-900 focus:ring-2 focus:ring-hw-green/20"
                  />
                </div>

                <div>
                  <label className="text-xs font-bold text-gray-700 block mb-1">
                    Tingkat / Jenis Pelatihan <span className="text-rose-500">*</span>
                  </label>
                  <select
                    value={pelatihanForm.jenisPelatihan}
                    onChange={(e) => setPelatihanForm(f => ({ ...f, jenisPelatihan: e.target.value }))}
                    className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-xl text-xs font-bold text-gray-800"
                  >
                    {Array.from(
                      new Set([
                        ...(Array.isArray(settings?.trainingTypes) ? settings.trainingTypes : []),
                        ...(Array.isArray(settings?.trainingJenjangs) ? settings.trainingJenjangs : DEFAULT_JENJANG_CONFIGS).map((j: any) => j.name),
                        'Jaya Melati 1',
                        'Jaya Melati 2',
                        'Jaya Pertiwi',
                        'Jaya Matahari 1',
                        'Jaya Matahari 2'
                      ])
                    ).filter(Boolean).map((typ: string, i: number) => (
                      <option key={i} value={typ}>{typ}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="text-xs font-bold text-gray-700 block mb-1">
                    Jenjang / Golongan Sasaran
                  </label>
                  <select
                    value={pelatihanForm.jenjangGolongan}
                    onChange={(e) => setPelatihanForm(f => ({ ...f, jenjangGolongan: e.target.value }))}
                    className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-xl text-xs font-bold text-gray-800"
                  >
                    <option value="Athfal">Pandu Athfal (SD/MI)</option>
                    <option value="Pengenal">Pandu Pengenal (SMP/MTs)</option>
                    <option value="Penghela">Pandu Penghela (SMA/SMK/MA)</option>
                    <option value="Penuntun">Pandu Penuntun (PTMA / Dewasa Muda)</option>
                    <option value="Pembina">Pembina Satuan HW</option>
                    <option value="Pelatih">Pelatih / Pimpinan Kwarda</option>
                  </select>
                </div>

                <div>
                  <label className="text-xs font-bold text-gray-700 block mb-1">
                    Status Pendaftaran Diklat
                  </label>
                  <select
                    value={pelatihanForm.status}
                    onChange={(e) => setPelatihanForm(f => ({ ...f, status: e.target.value as any }))}
                    className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-xl text-xs font-bold text-gray-800"
                  >
                    <option value="Buka">Buka (Pendaftaran Aktif)</option>
                    <option value="Berjalan">Sedang Berjalan</option>
                    <option value="Selesai">Selesai</option>
                    <option value="Tutup">Tutup (Pendaftaran Ditutup)</option>
                  </select>
                </div>
              </div>

              {/* Jadwal, Lokasi & Kuota */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-1">
                  <label className="text-xs font-bold text-gray-700 block mb-1">
                    Jadwal / Tanggal Pelatihan
                  </label>
                  <input
                    type="text"
                    value={pelatihanForm.tanggalPelatihan}
                    onChange={(e) => setPelatihanForm(f => ({ ...f, tanggalPelatihan: e.target.value }))}
                    placeholder="Contoh: 22-23 Agust & 11-13 Sept 2026"
                    className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-xl text-xs font-semibold text-gray-800"
                  />
                </div>
                <div className="sm:col-span-1">
                  <label className="text-xs font-bold text-gray-700 block mb-1">
                    Tempat / Lokasi Diklat
                  </label>
                  <input
                    type="text"
                    value={pelatihanForm.lokasiPelatihan}
                    onChange={(e) => setPelatihanForm(f => ({ ...f, lokasiPelatihan: e.target.value }))}
                    placeholder="Contoh: Pusdiklat Delingan"
                    className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-xl text-xs font-semibold text-gray-800"
                  />
                </div>
                <div className="sm:col-span-1">
                  <label className="text-xs font-bold text-gray-700 block mb-1">
                    Kuota Peserta
                  </label>
                  <input
                    type="text"
                    value={pelatihanForm.kuota}
                    onChange={(e) => setPelatihanForm(f => ({ ...f, kuota: e.target.value }))}
                    placeholder="Contoh: 40 Peserta"
                    className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-xl text-xs font-semibold text-gray-800"
                  />
                </div>
              </div>

              {/* Tim Pelatih & Pendamping Diklat (Sesuai Aturan: Tim Pelatih = Jaya Matahari 1, Asisten = Jaya Melati 2) */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 bg-gray-50/80 p-4 rounded-2xl border border-gray-200">
                {/* 1. Tim Pelatih - KHUSUS JAYA MATAHARI 1 */}
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-1 flex-wrap">
                    <div className="flex items-center gap-1.5">
                      <UserCheck size={15} className="text-emerald-700" />
                      <span className="text-xs font-black text-gray-800 uppercase tracking-wider">
                        Tim Pelatih / Instruktur
                      </span>
                    </div>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-300 flex items-center gap-1">
                      <Shield size={11} className="text-emerald-700" />
                      Khusus Jaya Matahari 1 ({detectedJayaMatahari1Members.length})
                    </span>
                  </div>

                  <p className="text-[10px] text-gray-500 leading-tight">
                    Hanya anggota yang terdaftar dengan role <strong>Jaya Matahari 1 (Jari 1)</strong> yang dapat dipilih sebagai Instruktur Diklat.
                  </p>

                  {/* Input Pencarian Pelatih JM 1 */}
                  {detectedJayaMatahari1Members.length > 0 && (
                    <div className="relative">
                      <Search size={12} className="text-gray-400 absolute left-2.5 top-2.5" />
                      <input
                        type="text"
                        value={trainerSearchQuery}
                        onChange={(e) => setTrainerSearchQuery(e.target.value)}
                        placeholder="Cari nama pelatih Jari 1 / Kwarda..."
                        className="w-full pl-8 pr-7 py-1.5 bg-white border border-gray-200 rounded-xl text-xs text-gray-800 placeholder:text-gray-400 focus:ring-2 focus:ring-emerald-400/20 focus:border-emerald-500 outline-none"
                      />
                      {trainerSearchQuery && (
                        <button
                          type="button"
                          onClick={() => setTrainerSearchQuery('')}
                          className="absolute right-2 top-2 text-gray-400 hover:text-gray-600 cursor-pointer"
                        >
                          <X size={12} />
                        </button>
                      )}
                    </div>
                  )}

                  {detectedJayaMatahari1Members.length > 0 ? (
                    <div className="bg-white border border-emerald-100 rounded-xl p-2.5 space-y-2 shadow-xs">
                      {(() => {
                        const q = trainerSearchQuery.toLowerCase().trim();
                        const filtered = detectedJayaMatahari1Members.filter(m => {
                          if (!q) return true;
                          const name = (m.namaLengkap || m.nama || '').toLowerCase();
                          const kwarda = (m.asalKwarda || '').toLowerCase();
                          const nbmVal = (m.nbm || '').toLowerCase();
                          return name.includes(q) || kwarda.includes(q) || nbmVal.includes(q);
                        });

                        const currentList = Array.isArray(pelatihanForm.pelatih) 
                          ? pelatihanForm.pelatih 
                          : (typeof pelatihanForm.pelatih === 'string' && pelatihanForm.pelatih ? pelatihanForm.pelatih.split(',').map(s => s.trim()).filter(Boolean) : []);

                        return (
                          <>
                            <div className="flex items-center justify-between text-[11px] pb-1 border-b border-gray-100">
                              <span className="text-[11px] font-bold text-emerald-900 flex items-center gap-1">
                                <Users size={12} className="text-emerald-600" />
                                {currentList.length} Dipilih {q ? `(${filtered.length} cocok)` : `(Total ${detectedJayaMatahari1Members.length})`}
                              </span>
                              <div className="flex items-center gap-1">
                                {filtered.length > 0 && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const names = filtered.map(m => (m.namaLengkap || m.nama || '').trim()).filter(Boolean);
                                      setPelatihanForm(f => {
                                        const current = Array.isArray(f.pelatih) ? f.pelatih : (typeof f.pelatih === 'string' && f.pelatih ? f.pelatih.split(',').map(s => s.trim()).filter(Boolean) : []);
                                        const combined = Array.from(new Set([...current, ...names]));
                                        return { ...f, pelatih: combined };
                                      });
                                    }}
                                    className="text-[10px] font-bold px-2 py-0.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-md transition-colors cursor-pointer"
                                  >
                                    + Pilih {filtered.length > 1 ? `Semua (${filtered.length})` : ''}
                                  </button>
                                )}
                                {currentList.length > 0 && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setPelatihanForm(f => ({ ...f, pelatih: [] }));
                                    }}
                                    className="text-[10px] font-bold px-1.5 py-0.5 text-gray-500 hover:text-rose-600 hover:bg-rose-50 rounded transition-colors cursor-pointer"
                                  >
                                    Reset
                                  </button>
                                )}
                              </div>
                            </div>

                            {/* Daftar Instruktur Terpilih */}
                            {currentList.length > 0 && (
                              <div className="bg-emerald-50/70 p-1.5 rounded-lg border border-emerald-200/80">
                                <span className="text-[10px] font-bold text-emerald-900 block mb-1">
                                  Instruktur Ditugaskan:
                                </span>
                                <div className="flex flex-wrap gap-1">
                                  {currentList.map((cName: string, i: number) => (
                                    <span
                                      key={i}
                                      className="inline-flex items-center gap-1 bg-emerald-700 text-white px-2 py-0.5 rounded-md text-[10px] font-bold shadow-2xs"
                                    >
                                      <span>{cName}</span>
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setPelatihanForm(f => {
                                            const curr = Array.isArray(f.pelatih) ? f.pelatih : (typeof f.pelatih === 'string' && f.pelatih ? f.pelatih.split(',').map(s => s.trim()).filter(Boolean) : []);
                                            return { ...f, pelatih: curr.filter(n => n.toLowerCase() !== cName.toLowerCase()) };
                                          });
                                        }}
                                        className="hover:bg-emerald-800 rounded p-0.5 cursor-pointer"
                                        title="Hapus pelatih ini"
                                      >
                                        <X size={10} />
                                      </button>
                                    </span>
                                  ))}
                                </div>
                              </div>
                            )}

                            {/* Pill Pemilihan Pelatih JM 1 */}
                            {filtered.length > 0 ? (
                              <div className="flex flex-wrap gap-1.5 max-h-32 overflow-y-auto pr-1 scrollbar-thin">
                                {filtered.map((m, idx) => {
                                  const name = (m.namaLengkap || m.nama || '').trim();
                                  const isSelected = currentList.some(n => n.toLowerCase() === name.toLowerCase());

                                  return (
                                    <button
                                      key={m.id || idx}
                                      type="button"
                                      onClick={() => {
                                        setPelatihanForm(f => {
                                          const curr = Array.isArray(f.pelatih) 
                                            ? f.pelatih 
                                            : (typeof f.pelatih === 'string' && f.pelatih ? f.pelatih.split(',').map(s => s.trim()).filter(Boolean) : []);
                                          if (isSelected) {
                                            return { ...f, pelatih: curr.filter(n => n.toLowerCase() !== name.toLowerCase()) };
                                          } else {
                                            return { ...f, pelatih: [...curr, name] };
                                          }
                                        });
                                      }}
                                      className={`text-[11px] px-2 py-1 rounded-lg font-medium flex items-center gap-1 transition-all cursor-pointer border ${
                                        isSelected 
                                          ? 'bg-emerald-600 text-white border-emerald-700 shadow-xs' 
                                          : 'bg-gray-50 text-gray-700 border-gray-200 hover:bg-emerald-50 hover:border-emerald-300'
                                      }`}
                                      title={m.asalKwarda ? `Kwarda: ${m.asalKwarda}` : undefined}
                                    >
                                      {isSelected ? <Check size={11} className="stroke-[3]" /> : <Plus size={11} className="text-emerald-600" />}
                                      <span>{name}</span>
                                      {m.asalKwarda && <span className={`text-[9px] ${isSelected ? 'text-emerald-100' : 'text-gray-400'}`}>({m.asalKwarda})</span>}
                                    </button>
                                  );
                                })}
                              </div>
                            ) : (
                              <div className="text-[10px] text-gray-500 italic p-1">
                                Tidak ada pelatih Jaya Matahari 1 yang sesuai dengan pencarian &quot;{trainerSearchQuery}&quot;.
                              </div>
                            )}
                          </>
                        );
                      })()}
                    </div>
                  ) : (
                    <div className="text-[11px] text-amber-800 bg-amber-50 p-2.5 rounded-xl border border-amber-200 flex items-start gap-2">
                      <AlertCircle size={15} className="text-amber-600 shrink-0 mt-0.5" />
                      <div className="text-[10px] leading-tight">
                        <span className="font-bold block">Belum ada anggota ber-role Jaya Matahari 1</span>
                        Silakan atur role anggota menjadi <strong>Jaya Matahari 1 (Pelatih Utama)</strong> pada tab Manajemen Anggota agar dapat dipilih di sini.
                      </div>
                    </div>
                  )}
                </div>

                {/* 2. Asisten Pelatih - KHUSUS JAYA MELATI 2 */}
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-1 flex-wrap">
                    <div className="flex items-center gap-1.5">
                      <UserPlus size={15} className="text-blue-700" />
                      <span className="text-xs font-black text-gray-800 uppercase tracking-wider">
                        Asisten Pelatih / Pendamping Diklat
                      </span>
                    </div>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-100 text-blue-800 border border-blue-300 flex items-center gap-1">
                      <Shield size={11} className="text-blue-700" />
                      Khusus Jaya Melati 2 ({detectedJayaMelati2Members.length})
                    </span>
                  </div>

                  <p className="text-[10px] text-gray-500 leading-tight">
                    Hanya anggota yang terdaftar dengan role <strong>Jaya Melati 2 (Jati 2)</strong> yang dapat dipilih sebagai Asisten Pelatih / Pendamping (role Jaya Matahari 1 tidak masuk di sini).
                  </p>

                  {/* Input Pencarian Pendamping Jati 2 */}
                  {detectedJayaMelati2Members.length > 0 && (
                    <div className="relative">
                      <Search size={12} className="text-gray-400 absolute left-2.5 top-2.5" />
                      <input
                        type="text"
                        value={assistantSearchQuery}
                        onChange={(e) => setAssistantSearchQuery(e.target.value)}
                        placeholder="Cari nama pendamping Jati 2 / Kwarda..."
                        className="w-full pl-8 pr-7 py-1.5 bg-white border border-gray-200 rounded-xl text-xs text-gray-800 placeholder:text-gray-400 focus:ring-2 focus:ring-blue-400/20 focus:border-blue-500 outline-none"
                      />
                      {assistantSearchQuery && (
                        <button
                          type="button"
                          onClick={() => setAssistantSearchQuery('')}
                          className="absolute right-2 top-2 text-gray-400 hover:text-gray-600 cursor-pointer"
                        >
                          <X size={12} />
                        </button>
                      )}
                    </div>
                  )}

                  {detectedJayaMelati2Members.length > 0 ? (
                    <div className="bg-white border border-blue-100 rounded-xl p-2.5 space-y-2 shadow-xs">
                      {(() => {
                        const q = assistantSearchQuery.toLowerCase().trim();
                        const filtered = detectedJayaMelati2Members.filter(m => {
                          if (!q) return true;
                          const name = (m.namaLengkap || m.nama || '').toLowerCase();
                          const kwarda = (m.asalKwarda || '').toLowerCase();
                          const nbmVal = (m.nbm || '').toLowerCase();
                          return name.includes(q) || kwarda.includes(q) || nbmVal.includes(q);
                        });

                        const currentList = Array.isArray(pelatihanForm.asistenPelatih) 
                          ? pelatihanForm.asistenPelatih 
                          : (typeof pelatihanForm.asistenPelatih === 'string' && pelatihanForm.asistenPelatih ? pelatihanForm.asistenPelatih.split(',').map(s => s.trim()).filter(Boolean) : []);

                        return (
                          <>
                            <div className="flex items-center justify-between text-[11px] pb-1 border-b border-gray-100">
                              <span className="text-[11px] font-bold text-blue-900 flex items-center gap-1">
                                <Users size={12} className="text-blue-600" />
                                {currentList.length} Dipilih {q ? `(${filtered.length} cocok)` : `(Total ${detectedJayaMelati2Members.length})`}
                              </span>
                              <div className="flex items-center gap-1">
                                {filtered.length > 0 && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const names = filtered.map(m => (m.namaLengkap || m.nama || '').trim()).filter(Boolean);
                                      setPelatihanForm(f => {
                                        const current = Array.isArray(f.asistenPelatih) ? f.asistenPelatih : (typeof f.asistenPelatih === 'string' && f.asistenPelatih ? f.asistenPelatih.split(',').map(s => s.trim()).filter(Boolean) : []);
                                        const combined = Array.from(new Set([...current, ...names]));
                                        return { ...f, asistenPelatih: combined };
                                      });
                                    }}
                                    className="text-[10px] font-bold px-2 py-0.5 bg-blue-600 hover:bg-blue-700 text-white rounded-md transition-colors cursor-pointer"
                                  >
                                    + Pilih {filtered.length > 1 ? `Semua (${filtered.length})` : ''}
                                  </button>
                                )}
                                {currentList.length > 0 && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setPelatihanForm(f => ({ ...f, asistenPelatih: [] }));
                                    }}
                                    className="text-[10px] font-bold px-1.5 py-0.5 text-gray-500 hover:text-rose-600 hover:bg-rose-50 rounded transition-colors cursor-pointer"
                                  >
                                    Reset
                                  </button>
                                )}
                              </div>
                            </div>

                            {/* Daftar Pendamping Terpilih */}
                            {currentList.length > 0 && (
                              <div className="bg-blue-50/70 p-1.5 rounded-lg border border-blue-200/80">
                                <span className="text-[10px] font-bold text-blue-900 block mb-1">
                                  Pendamping Ditugaskan:
                                </span>
                                <div className="flex flex-wrap gap-1">
                                  {currentList.map((cName: string, i: number) => (
                                    <span
                                      key={i}
                                      className="inline-flex items-center gap-1 bg-blue-700 text-white px-2 py-0.5 rounded-md text-[10px] font-bold shadow-2xs"
                                    >
                                      <span>{cName}</span>
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setPelatihanForm(f => {
                                            const curr = Array.isArray(f.asistenPelatih) ? f.asistenPelatih : (typeof f.asistenPelatih === 'string' && f.asistenPelatih ? f.asistenPelatih.split(',').map(s => s.trim()).filter(Boolean) : []);
                                            return { ...f, asistenPelatih: curr.filter(n => n.toLowerCase() !== cName.toLowerCase()) };
                                          });
                                        }}
                                        className="hover:bg-blue-800 rounded p-0.5 cursor-pointer"
                                        title="Hapus pendamping ini"
                                      >
                                        <X size={10} />
                                      </button>
                                    </span>
                                  ))}
                                </div>
                              </div>
                            )}

                            {/* Pill Pemilihan Pendamping JM 2 */}
                            {filtered.length > 0 ? (
                              <div className="flex flex-wrap gap-1.5 max-h-32 overflow-y-auto pr-1 scrollbar-thin">
                                {filtered.map((m, idx) => {
                                  const name = (m.namaLengkap || m.nama || '').trim();
                                  const isSelected = currentList.some(n => n.toLowerCase() === name.toLowerCase());

                                  return (
                                    <button
                                      key={m.id || idx}
                                      type="button"
                                      onClick={() => {
                                        setPelatihanForm(f => {
                                          const curr = Array.isArray(f.asistenPelatih) 
                                            ? f.asistenPelatih 
                                            : (typeof f.asistenPelatih === 'string' && f.asistenPelatih ? f.asistenPelatih.split(',').map(s => s.trim()).filter(Boolean) : []);
                                          if (isSelected) {
                                            return { ...f, asistenPelatih: curr.filter(n => n.toLowerCase() !== name.toLowerCase()) };
                                          } else {
                                            return { ...f, asistenPelatih: [...curr, name] };
                                          }
                                        });
                                      }}
                                      className={`text-[11px] px-2 py-1 rounded-lg font-medium flex items-center gap-1 transition-all cursor-pointer border ${
                                        isSelected 
                                          ? 'bg-blue-600 text-white border-blue-700 shadow-xs' 
                                          : 'bg-gray-50 text-gray-700 border-gray-200 hover:bg-blue-50 hover:border-blue-300'
                                      }`}
                                      title={m.asalKwarda ? `Kwarda: ${m.asalKwarda}` : undefined}
                                    >
                                      {isSelected ? <Check size={11} className="stroke-[3]" /> : <Plus size={11} className="text-blue-600" />}
                                      <span>{name}</span>
                                      {m.asalKwarda && <span className={`text-[9px] ${isSelected ? 'text-blue-100' : 'text-gray-400'}`}>({m.asalKwarda})</span>}
                                    </button>
                                  );
                                })}
                              </div>
                            ) : (
                              <div className="text-[10px] text-gray-500 italic p-1">
                                Tidak ada asisten Jaya Melati 2 yang sesuai dengan pencarian &quot;{assistantSearchQuery}&quot;.
                              </div>
                            )}
                          </>
                        );
                      })()}
                    </div>
                  ) : (
                    <div className="text-[11px] text-amber-800 bg-amber-50 p-2.5 rounded-xl border border-amber-200 flex items-start gap-2">
                      <AlertCircle size={15} className="text-amber-600 shrink-0 mt-0.5" />
                      <div className="text-[10px] leading-tight">
                        <span className="font-bold block">Belum ada anggota ber-role Jaya Melati 2</span>
                        Silakan atur role anggota menjadi <strong>Jaya Melati 2 (Pelatih Lanjutan)</strong> pada tab Manajemen Anggota agar dapat dipilih di sini.
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Biaya, Rekening & Kontak */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="text-xs font-bold text-gray-700 block mb-1">Biaya Investasi Diklat</label>
                  <input
                    type="text"
                    value={pelatihanForm.biayaPelatihan}
                    onChange={(e) => setPelatihanForm(f => ({ ...f, biayaPelatihan: e.target.value }))}
                    placeholder="Contoh: Rp 150.000 / peserta"
                    className="w-full p-2 bg-gray-50 border border-gray-200 rounded-xl text-xs text-gray-800"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-gray-700 block mb-1">Rekening Pembayaran</label>
                  <input
                    type="text"
                    value={pelatihanForm.rekeningPembiayaan}
                    onChange={(e) => setPelatihanForm(f => ({ ...f, rekeningPembiayaan: e.target.value }))}
                    placeholder="Bank BSI 7307427448 a.n. Kwarwil HW Jateng"
                    className="w-full p-2 bg-gray-50 border border-gray-200 rounded-xl text-xs text-gray-800"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-gray-700 block mb-1">No. WhatsApp Panitia</label>
                  <input
                    type="text"
                    value={pelatihanForm.noWhatsappPanitia}
                    onChange={(e) => setPelatihanForm(f => ({ ...f, noWhatsappPanitia: e.target.value }))}
                    placeholder="089688754000"
                    className="w-full p-2 bg-gray-50 border border-gray-200 rounded-xl text-xs text-gray-800"
                  />
                </div>
              </div>

              {/* Persyaratan Peserta Diklat */}
              <div>
                <label className="text-xs font-bold text-gray-700 block mb-1">
                  Persyaratan & Ketentuan Pendaftaran Diklat
                </label>
                <textarea
                  rows={3}
                  value={pelatihanForm.persyaratan}
                  onChange={(e) => setPelatihanForm(f => ({ ...f, persyaratan: e.target.value }))}
                  placeholder="1. Anggota aktif Hizbul Wathan terdaftar&#10;2. Surat Rekomendasi/Tugas Kwarda atau Qabilah&#10;3. Berpakaian seragam resmi Hizbul Wathan lengkap"
                  className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-xl text-xs text-gray-800"
                />
              </div>

              {/* Kurikulum & Deskripsi */}
              <div>
                <label className="text-xs font-bold text-gray-700 block mb-1">
                  Deskripsi, Kurikulum & Tujuan Pelatihan
                </label>
                <textarea
                  rows={3}
                  value={pelatihanForm.deskripsi}
                  onChange={(e) => setPelatihanForm(f => ({ ...f, deskripsi: e.target.value }))}
                  placeholder="Jelaskan kompetensi kelulusan diklat, silabus materi utama, dan target capaian peserta..."
                  className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-xl text-xs text-gray-800"
                />
              </div>

              {/* Banner Poster Resmi */}
              <div>
                <label className="text-xs font-bold text-gray-700 block mb-1">Banner / Poster Resmi Pelatihan (Otomatis ke Google Drive)</label>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={pelatihanForm.gambarUrl}
                    onChange={(e) => setPelatihanForm(f => ({ ...f, gambarUrl: e.target.value }))}
                    placeholder="https://... atau unggah langsung ke Google Drive"
                    className="w-full p-2 bg-gray-50 border border-gray-200 rounded-xl text-xs text-gray-800"
                  />
                  <label className="inline-flex items-center gap-1.5 px-3 py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl text-xs font-bold cursor-pointer shrink-0">
                    <Upload size={13} /> Upload
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        e.target.value = '';
                        handleAdminDriveImageUpload(
                          file,
                          { prefix: 'Pelatihan', folder: 'Pelatihan', nameHint: pelatihanForm.namaPelatihan || 'Poster', maxDim: 1080 },
                          (url) => setPelatihanForm(f => ({ ...f, gambarUrl: url }))
                        );
                      }}
                    />
                  </label>
                  {pelatihanForm.gambarUrl && (
                    <img
                      src={getCorsSafeUrl(pelatihanForm.gambarUrl)}
                      alt="Poster Pelatihan"
                      className="w-9 h-9 rounded-lg object-cover border border-gray-200 shrink-0"
                      referrerPolicy="no-referrer"
                      onError={(e) => { (e.target as any).style.display = 'none'; }}
                    />
                  )}
                </div>
              </div>

              {/* Dokumen & Berkas Pelatihan (Surat/Proposal & Jadwal Pelatihan) */}
              <div className="p-3.5 bg-emerald-50/50 border border-emerald-200/70 rounded-2xl space-y-2.5">
                <div>
                  <p className="text-xs font-extrabold text-emerald-900">
                    Dokumen Unduhan Peserta (Opsional)
                  </p>
                  <p className="text-[11px] text-emerald-700/80">
                    Link yang diisi akan muncul sebagai tombol download di sebelah kanan judul pelatihan pada dasbor peserta. Jika kosong, tombol tidak ditampilkan.
                  </p>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div>
                    <label className="text-[11px] font-bold text-gray-700 block mb-1">
                      Link Surat / Proposal Pelatihan (Opsional)
                    </label>
                    <input
                      type="url"
                      value={pelatihanForm.proposalUrl}
                      onChange={(e) => setPelatihanForm(f => ({ ...f, proposalUrl: e.target.value }))}
                      placeholder="https://drive.google.com/... (Surat / Proposal)"
                      className="w-full p-2.5 bg-white border border-gray-200 rounded-xl text-xs text-gray-800 focus:border-emerald-500 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-bold text-gray-700 block mb-1">
                      Link Jadwal Pelatihan (Opsional)
                    </label>
                    <input
                      type="url"
                      value={pelatihanForm.jadwalUrl}
                      onChange={(e) => setPelatihanForm(f => ({ ...f, jadwalUrl: e.target.value }))}
                      placeholder="https://drive.google.com/... (Jadwal Pelatihan)"
                      className="w-full p-2.5 bg-white border border-gray-200 rounded-xl text-xs text-gray-800 focus:border-emerald-500 focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              {/* Pengaturan Piagam Penghargaan Pelatihan */}
              <div className="p-3.5 bg-amber-50/60 border border-amber-200/80 rounded-2xl space-y-3">
                <div>
                  <p className="text-xs font-extrabold text-amber-900 flex items-center gap-1.5">
                    <Award size={14} className="text-amber-700" />
                    Pengaturan Piagam Penghargaan Pelatihan
                  </p>
                  <p className="text-[11px] text-amber-800/85 mt-0.5">
                    Nomor surat, penyelenggara, tanggal &amp; lokasi pelatihan otomatis diisikan pada Master Template Piagam Penghargaan resmi (Nama peserta otomatis CAPSLOCK).
                  </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div>
                    <label className="text-[11px] font-bold text-gray-800 block mb-1">
                      Nomor Surat Piagam Penghargaan
                    </label>
                    <input
                      type="text"
                      value={pelatihanForm.nomorSuratPiagam}
                      onChange={(e) => setPelatihanForm(f => ({ ...f, nomorSuratPiagam: e.target.value }))}
                      placeholder="Contoh: 001/PIAGAM/KW.11/A/XII/2026"
                      className="w-full p-2.5 bg-white border border-amber-200 rounded-xl text-xs font-semibold text-gray-900 focus:border-amber-500 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-bold text-gray-800 block mb-1">
                      Penyelenggara Pelatihan (pada Piagam)
                    </label>
                    <input
                      type="text"
                      value={pelatihanForm.penyelenggaraPelatihan}
                      onChange={(e) => setPelatihanForm(f => ({ ...f, penyelenggaraPelatihan: e.target.value }))}
                      placeholder="Contoh: Kwartir Daerah Hizbul Wathan Kota Semarang"
                      className="w-full p-2.5 bg-white border border-amber-200 rounded-xl text-xs text-gray-900 focus:border-amber-500 focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="text-[11px] font-bold text-gray-800 block mb-1">
                    Link Master Template Piagam (Opsional)
                  </label>
                  <input
                    type="text"
                    value={pelatihanForm.piagamTemplateUrl}
                    onChange={(e) => setPelatihanForm(f => ({ ...f, piagamTemplateUrl: e.target.value }))}
                    placeholder={`Kosongkan untuk Master Template Resmi (${DEFAULT_PELATIHAN_PIAGAM_TEMPLATE_PATH})`}
                    className="w-full p-2.5 bg-white border border-amber-200 rounded-xl text-xs text-gray-800 focus:border-amber-500 focus:outline-none"
                  />
                  <p className="text-[10px] text-amber-800/75 mt-1">
                    Secara default sudah menggunakan Master Template Piagam Jaya Melati resmi HW Jateng. Isi link gambar PNG/JPG / Google Drive publik hanya jika ingin mengganti template.
                  </p>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-gray-100 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setIsPelatihanModalOpen(false);
                  setEditingPelatihanId(null);
                }}
                className="px-4 py-2.5 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-xl text-xs font-bold uppercase transition-colors cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={isSavingPelatihan}
                className="px-6 py-2.5 bg-hw-green hover:bg-emerald-700 disabled:opacity-50 disabled:cursor-not-allowed text-white rounded-xl text-xs font-black uppercase tracking-wider transition-all shadow-md shadow-hw-green/20 flex items-center gap-2 cursor-pointer"
              >
                {isSavingPelatihan ? (
                  <>
                    <Loader2 size={14} className="animate-spin" />
                    Menyimpan...
                  </>
                ) : (
                  'Simpan Program Pelatihan'
                )}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* 12.5. PREVIEW KEGIATAN MODAL */}
      <AnimatePresence>
        {isPreviewActivityModalOpen && previewActivity && (
          <div 
            className="fixed inset-0 z-[70] bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 overflow-y-auto"
            onClick={(e) => {
              if (e.target === e.currentTarget) setIsPreviewActivityModalOpen(false);
            }}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 12 }}
              transition={{ duration: 0.15, ease: 'easeOut' }}
              className="bg-white rounded-3xl sm:rounded-[2rem] border border-gray-100 shadow-2xl max-w-xl w-full overflow-hidden max-h-[calc(100dvh-4rem)] flex flex-col my-auto"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Banner Image / Poster Header */}
              <div className="relative h-48 sm:h-56 bg-gray-900 shrink-0">
                <img 
                  src={getCorsSafeUrl(previewActivity.gambarUrl || previewActivity.imageUrl || previewActivity.gambar, previewActivity.updatedAt || previewActivity.id) || 'https://images.unsplash.com/photo-1510312305653-8ed496efae75?auto=format&fit=crop&q=80&w=800'} 
                  alt={previewActivity.namaKegiatan || previewActivity.title} 
                  className="w-full h-full object-cover opacity-85"
                  onError={(e) => {
                    (e.target as HTMLImageElement).src = 'https://images.unsplash.com/photo-1510312305653-8ed496efae75?auto=format&fit=crop&q=80&w=800';
                  }}
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent" />
                
                {/* Close & Preview Tag Toolbar */}
                <div className="absolute top-3 left-3 right-3 flex items-center justify-between gap-2 z-10">
                  <span className="bg-emerald-600/90 backdrop-blur-md text-white text-[10px] font-black uppercase tracking-wider px-3 py-1 rounded-full shadow-md flex items-center gap-1.5 border border-emerald-400/30">
                    <Eye size={12} /> Mode Preview Kegiatan (Admin)
                  </span>
                  <button
                    type="button"
                    onClick={() => setIsPreviewActivityModalOpen(false)}
                    className="p-2 bg-black/60 hover:bg-black/80 text-white rounded-full shadow-lg transition-transform active:scale-90 cursor-pointer border border-white/20"
                    title="Tutup Preview"
                  >
                    <X size={16} />
                  </button>
                </div>

                <div className="absolute bottom-3 left-4 right-4 text-white space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="bg-hw-green text-[10px] font-black uppercase tracking-wider px-2.5 py-0.5 rounded-full shadow-xs">
                      {previewActivity.kategori || previewActivity.category || 'Silaturahmi'}
                    </span>
                    {isExternalRegistration(previewActivity) ? (
                      <span className="bg-purple-600/90 text-white text-[10px] font-black uppercase tracking-wider px-2.5 py-0.5 rounded-full shadow-xs flex items-center gap-1">
                        <LinkIcon size={10} /> Pendaftaran Eksternal ({getExternalLinks(previewActivity).length} Link)
                      </span>
                    ) : (
                      <span className="bg-emerald-600/90 text-white text-[10px] font-black uppercase tracking-wider px-2.5 py-0.5 rounded-full shadow-xs flex items-center gap-1">
                        <CheckCircle2 size={10} /> Pendaftaran Internal App
                      </span>
                    )}
                    <span className={`text-[10px] font-black uppercase tracking-wider px-2.5 py-0.5 rounded-full shadow-xs ${
                      (previewActivity.status === 'Tutup' || previewActivity.status === 'Selesai') ? 'bg-rose-600 text-white' : 'bg-emerald-600 text-white'
                    }`}>
                      {previewActivity.status || 'Buka'}
                    </span>
                  </div>
                  <h3 className="text-base sm:text-lg font-black font-display leading-tight line-clamp-2">
                    {previewActivity.namaKegiatan || previewActivity.title}
                  </h3>
                </div>
              </div>

              {/* Scrollable Content Body */}
              <div className="p-4 sm:p-6 overflow-y-auto space-y-4 sm:space-y-5 flex-1 overscroll-contain">
                {/* Key Facts Grid */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-gray-50 p-4 rounded-2xl border border-gray-150 text-xs">
                  <div>
                    <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block">Pelaksanaan</span>
                    <span className="font-black text-gray-800 flex items-start gap-1.5 mt-1 leading-snug break-words">
                      <Calendar size={14} className="text-hw-green shrink-0 mt-0.5" />
                      <span>{previewActivity.tanggal || previewActivity.startDate || '-'}</span>
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block">Lokasi & Tempat</span>
                    <span className="font-black text-gray-900 flex items-start gap-1.5 mt-1 leading-snug break-words">
                      <MapPin size={14} className="text-amber-600 shrink-0 mt-0.5" />
                      <span>{previewActivity.lokasi || previewActivity.location || '-'}</span>
                    </span>
                  </div>
                  {hasActivityFee(previewActivity) && (
                    <div>
                      <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block">Infaq / Biaya</span>
                      <span className="font-black text-purple-700 flex items-start gap-1.5 mt-1 leading-snug break-words">
                        <Tag size={14} className="shrink-0 mt-0.5" />
                        <span>{previewActivity.biaya}</span>
                      </span>
                    </div>
                  )}
                  <div>
                    <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block">Kapasitas / Kuota</span>
                    <span className="font-black text-emerald-800 flex items-start gap-1.5 mt-1 leading-snug break-words">
                      <Users size={14} className="shrink-0 mt-0.5" />
                      <span>{previewActivity.kuota || 'Terbuka'}</span>
                    </span>
                  </div>
                  <div className="sm:col-span-2">
                    <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block">Penyelenggara</span>
                    <span className="font-black text-blue-800 flex items-start gap-1.5 mt-1 leading-snug break-words">
                      <Award size={14} className="shrink-0 mt-0.5" />
                      <span>{previewActivity.penyelenggara || 'Kwartir Wilayah HW Jawa Tengah'}</span>
                    </span>
                  </div>
                </div>

                {/* Deskripsi Kegiatan */}
                <div className="space-y-2">
                  <h4 className="text-xs font-black uppercase tracking-wider text-gray-400">Deskripsi Kegiatan</h4>
                  <p className="text-xs text-gray-600 leading-relaxed font-medium bg-white p-4 rounded-2xl border border-gray-150">
                    {previewActivity.deskripsi || previewActivity.description || 'Tidak ada deskripsi tambahan.'}
                  </p>
                </div>

                {/* Themesong Player (Jika Ada) */}
                {(previewActivity.themeSongUrl || previewActivity.themeSong) && (
                  <div className="space-y-2">
                    <h4 className="text-xs font-black uppercase tracking-wider text-gray-400">Themesong & Audio</h4>
                    <ThemeSongPlayer
                      audioUrl={previewActivity.themeSongUrl || previewActivity.themeSong}
                      title={previewActivity.themeSongTitle || previewActivity.themeSongName || 'Mars / Themesong Kegiatan'}
                    />
                  </div>
                )}

                {/* YouTube Video (Jika Ada) */}
                {(() => {
                  const rawVideo = (previewActivity.youtubeUrl || previewActivity.videoUrl || previewActivity.youtube || previewActivity.linkYoutube || '').trim();
                  const videoId = extractYoutubeId(rawVideo);
                  if (!videoId) return null;
                  return (
                    <div className="bg-gradient-to-br from-rose-50 via-slate-50 to-amber-50 border border-rose-200/80 p-4 rounded-2xl space-y-3 shadow-xs">
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <div className="flex items-center gap-2">
                          <div className="p-2 bg-rose-600 text-white rounded-xl shadow-xs">
                            <Youtube size={18} />
                          </div>
                          <div>
                            <h5 className="text-xs font-black text-gray-900 font-display">Video Dokumentasi & Siaran Kegiatan</h5>
                            <p className="text-[10px] text-gray-500 font-medium">Video resmi terkait agenda kegiatan ini</p>
                          </div>
                        </div>
                        <a
                          href={`https://www.youtube.com/watch?v=${videoId}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="px-3 py-1.5 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-[11px] font-black flex items-center gap-1 shadow-xs transition-all cursor-pointer"
                        >
                          <ExternalLink size={12} /> Buka YouTube
                        </a>
                      </div>
                      <div className="relative w-full aspect-video rounded-xl overflow-hidden bg-black shadow-md border border-rose-200/60">
                        <iframe
                          src={`https://www.youtube.com/embed/${videoId}?rel=0&modestbranding=1`}
                          title={`Video ${previewActivity.namaKegiatan}`}
                          className="w-full h-full border-0"
                          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                          allowFullScreen
                        />
                      </div>
                    </div>
                  );
                })()}

                {/* Proposal Download (Jika Ada) */}
                {(() => {
                  const proposalLink = previewActivity.proposalUrl || previewActivity.proposal || previewActivity.linkProposal;
                  if (!proposalLink) return null;
                  return (
                    <div className="bg-gradient-to-r from-emerald-50 to-teal-50 border border-emerald-200/80 p-4 rounded-2xl space-y-2.5">
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <div className="flex items-center gap-2">
                          <div className="p-2 bg-emerald-600 text-white rounded-xl">
                            <FileText size={18} />
                          </div>
                          <div>
                            <h5 className="text-xs font-black text-gray-800">Surat/ Proposal Kegiatan</h5>
                            <p className="text-[10px] text-emerald-800 font-semibold">Berkas resmi surat / proposal pelaksanaan kegiatan</p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleDownloadDocument(proposalLink, previewActivity.namaKegiatan)}
                          className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-black flex items-center gap-1.5 shadow-sm transition-all cursor-pointer whitespace-nowrap shrink-0"
                        >
                          <Download size={14} /> Download
                        </button>
                      </div>
                    </div>
                  );
                })()}

                {/* Rekening Pembayaran & Info Konfirmasi WA (Hanya jika kegiatan memiliki infaq/biaya) */}
                {hasActivityFee(previewActivity) && (
                <div className="bg-slate-900 text-white p-4.5 rounded-2xl space-y-3.5 border border-slate-800 shadow-md">
                  <div className="flex items-center justify-between border-b border-slate-800 pb-2.5">
                    <div className="flex items-center gap-2">
                      <CreditCard size={18} className="text-emerald-400" />
                      <span className="text-xs font-black uppercase tracking-wider text-emerald-400">Info Rekening & Pembayaran</span>
                    </div>
                    <span className="text-[9px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 px-2 py-0.5 rounded-full">
                      Resmi HW Jateng
                    </span>
                  </div>

                  <div className="space-y-1.5">
                    <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block">Rekening Pembayaran</span>
                    <div className="bg-slate-800/90 border border-slate-700/80 p-3 rounded-xl flex items-center justify-between gap-2">
                      <span className="text-xs font-extrabold text-amber-300 font-mono leading-tight break-words">
                        {previewActivity.rekeningPembayaran || previewActivity.rekeningPembiayaan || previewActivity.nomorRekening || 'Bank Syariah Indonesia (BSI) 7307427448 a.n. Kwarwil HW Jateng'}
                      </span>
                      <CopyAccountButton 
                        accountNumber={String(previewActivity.rekeningPembayaran || previewActivity.rekeningPembiayaan || previewActivity.nomorRekening || '7307427448').replace(/[^0-9]/g, '') || '7307427448'} 
                        className="shrink-0"
                      />
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-3 pt-1">
                    <div>
                      <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block">Konfirmasi Pembayaran</span>
                      <span className="text-xs font-bold text-gray-200">
                        {previewActivity.konfirmasiPembayaran || previewActivity.noWhatsappPanitia || '089688754000'}
                      </span>
                    </div>
                    {(() => {
                      const rawContact = String(previewActivity.konfirmasiPembayaran || previewActivity.noWhatsappPanitia || '089688754000').replace(/[^0-9]/g, '');
                      const formattedContact = rawContact.startsWith('0') ? '62' + rawContact.slice(1) : (rawContact.startsWith('62') ? rawContact : '6289688754000');
                      const waText = encodeURIComponent(`Assalamu'alaikum Medkom/Panitia HW Jateng, saya mau konfirmasi pembayaran kegiatan: ${previewActivity.namaKegiatan}`);
                      return (
                        <a
                          href={`https://wa.me/${formattedContact}?text=${waText}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="px-3 py-2 bg-emerald-500 hover:bg-emerald-600 text-slate-950 font-black rounded-xl text-xs flex items-center gap-1.5 transition-all shadow-sm shrink-0"
                        >
                          <MessageCircle size={14} /> Konfirmasi WA
                        </a>
                      );
                    })()}
                  </div>
                </div>
                )}

                {/* Section Pendaftaran (Eksternal vs Internal) */}
                {isExternalRegistration(previewActivity) ? (
                  <div className="bg-purple-50/80 border-2 border-purple-200 rounded-3xl p-4 sm:p-5 space-y-4 shadow-xs">
                    <div className="flex items-center justify-between gap-2 flex-wrap pb-2 border-b border-purple-200">
                      <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 bg-purple-600 text-white rounded-xl flex items-center justify-center shadow-xs">
                          <Globe size={16} />
                        </div>
                        <div>
                          <h4 className="text-xs sm:text-sm font-black text-gray-900 font-display">Pendaftaran Link Eksternal</h4>
                          <p className="text-[10px] text-gray-500 font-medium">Tautan formulir pendaftaran eksternal yang aktif</p>
                        </div>
                      </div>
                      <span className="bg-purple-200/80 text-purple-900 font-black text-[10px] uppercase tracking-wider px-2.5 py-1 rounded-full">
                        {getExternalLinks(previewActivity).length} Link Tersedia
                      </span>
                    </div>

                    <div className="space-y-2.5">
                      {getExternalLinks(previewActivity).map((linkItem, idx) => (
                        <div key={linkItem.id || idx} className="bg-white p-3 sm:p-3.5 rounded-2xl border border-purple-100 flex items-center justify-between gap-3 shadow-xs">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div className="w-7 h-7 rounded-lg bg-purple-100 text-purple-700 flex items-center justify-center font-black text-xs shrink-0">
                              {idx + 1}
                            </div>
                            <div className="min-w-0">
                              <span className="font-extrabold text-xs text-gray-900 block truncate">{linkItem.label}</span>
                              <span className="text-[10px] text-gray-400 block truncate font-mono">{linkItem.url}</span>
                            </div>
                          </div>
                          <a
                            href={linkItem.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="px-3 py-1.5 bg-purple-600 hover:bg-purple-700 text-white rounded-xl text-xs font-black flex items-center gap-1.5 shrink-0 shadow-xs transition-all cursor-pointer"
                          >
                            <ExternalLink size={12} /> Buka Form
                          </a>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : (
                  <div className="bg-emerald-50/80 border-2 border-emerald-200 rounded-3xl p-4 sm:p-5 space-y-3 shadow-xs">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 bg-emerald-600 text-white rounded-xl flex items-center justify-center shadow-xs">
                          <Users size={16} />
                        </div>
                        <div>
                          <h4 className="text-xs sm:text-sm font-black text-gray-900 font-display">Pendaftaran Internal SuperApps</h4>
                          <p className="text-[10px] text-gray-500 font-medium">Peserta mendaftar langsung di dalam aplikasi HW Jateng</p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setIsPreviewActivityModalOpen(false);
                          setSelectedActivityForParticipants(previewActivity.id);
                          setActivitySubTab('peserta');
                        }}
                        className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-black flex items-center gap-1 shadow-xs transition-all cursor-pointer"
                      >
                        <Users size={13} /> Cek {activityParticipantCountMap[previewActivity.id] || 0} Peserta
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Modal Footer Actions */}
              <div className="p-4 bg-gray-50 border-t border-gray-150 flex flex-wrap items-center justify-between gap-2 shrink-0">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setIsPreviewActivityModalOpen(false);
                      navigate('/kegiatan', { state: { selectedActivityId: previewActivity.id, openDetail: true, activity: previewActivity } });
                    }}
                    className="px-3.5 py-2.5 bg-white border border-gray-200 hover:bg-gray-100 text-gray-700 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer shadow-2xs whitespace-nowrap"
                  >
                    <Globe size={14} /> Lihat di Halaman Publik
                  </button>
                  <a
                    href={buildActivityShareWhatsAppUrl(previewActivity)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-3.5 py-2.5 bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 text-emerald-800 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer shadow-2xs whitespace-nowrap"
                    title="Bagikan link pendaftaran kegiatan ini ke WhatsApp"
                  >
                    <Share2 size={14} className="text-emerald-600" /> Share WA
                  </a>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setIsPreviewActivityModalOpen(false);
                      handleOpenActivityModal(previewActivity);
                    }}
                    className="px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-black flex items-center gap-1.5 transition-all shadow-md shadow-emerald-600/20 cursor-pointer whitespace-nowrap"
                  >
                    <Edit size={14} /> Edit Kegiatan
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsPreviewActivityModalOpen(false)}
                    className="px-4 py-2.5 bg-gray-200 hover:bg-gray-300 text-gray-700 rounded-xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap"
                  >
                    Tutup
                  </button>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* 12B. SHARE REKAP PESERTA KEGIATAN KE WHATSAPP MODAL (SUPER ADMIN / ADMIN) */}
      <AnimatePresence>
        {isShareRecapModalOpen && (() => {
          const nonTrainingActs = (activitiesList || []).filter((a: any) => !isOnlyTrainingActivity(a));
          const targetActivityObj =
            shareRecapActivityId && shareRecapActivityId !== 'semua'
              ? nonTrainingActs.find((a: any) => String(a.id) === String(shareRecapActivityId)) ||
                activitiesList.find((a: any) => String(a.id) === String(shareRecapActivityId)) ||
                null
              : null;

          const matchedParticipants = sortActivityAppsByDate(
            (validActivityApplications || []).filter((app: any) =>
              targetActivityObj ? isParticipantOfActivity(app, targetActivityObj) : true
            ),
            true
          );

          const recapText = buildActivityParticipantsRecapText(targetActivityObj, matchedParticipants);
          const waShareHref = buildActivityParticipantsWhatsAppUrl(targetActivityObj, matchedParticipants);
          const directActivityUrl = buildActivityDirectUrl(targetActivityObj);

          const handleCopyRecap = async () => {
            try {
              await navigator.clipboard.writeText(recapText);
              setCopiedRecapText(true);
              showToast('success', 'Teks rekap peserta berhasil disalin.');
              setTimeout(() => setCopiedRecapText(false), 2500);
            } catch {
              const ta = document.createElement('textarea');
              ta.value = recapText;
              document.body.appendChild(ta);
              ta.select();
              document.execCommand('copy');
              document.body.removeChild(ta);
              setCopiedRecapText(true);
              showToast('success', 'Teks rekap peserta berhasil disalin.');
              setTimeout(() => setCopiedRecapText(false), 2500);
            }
          };

          return (
            <div
              className="fixed inset-0 z-[90] bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 overflow-y-auto"
              onClick={(e) => {
                if (e.target === e.currentTarget) setIsShareRecapModalOpen(false);
              }}
            >
              <motion.div
                initial={{ opacity: 0, scale: 0.96, y: 12 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.96, y: 12 }}
                transition={{ duration: 0.15, ease: 'easeOut' }}
                className="bg-white rounded-3xl border border-slate-200 shadow-2xl max-w-2xl w-full overflow-hidden flex flex-col max-h-[88vh] my-auto"
                onClick={(e) => e.stopPropagation()}
              >
                {/* Header */}
                <div className="p-4 sm:p-5 bg-gradient-to-r from-emerald-800 via-teal-800 to-sky-900 text-white flex items-center justify-between gap-3 shrink-0">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-xl bg-white/15 border border-white/20 flex items-center justify-center shrink-0">
                      <MessageCircle size={20} className="text-emerald-200" />
                    </div>
                    <div className="min-w-0">
                      <h3 className="font-display font-bold text-sm sm:text-base truncate">
                        Share Rekap Peserta ke WhatsApp
                      </h3>
                      <p className="text-[11px] text-emerald-100/90 truncate">
                        Rekap otomatis daftar pendaftar beserta tautan pendaftaran langsung
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsShareRecapModalOpen(false)}
                    className="p-2 text-white/75 hover:text-white hover:bg-white/10 rounded-full transition-colors cursor-pointer shrink-0"
                    title="Tutup"
                  >
                    <X size={18} />
                  </button>
                </div>

                {/* Body */}
                <div className="p-4 sm:p-5 space-y-4 overflow-y-auto flex-1">
                  {/* Activity Picker */}
                  <div className="space-y-1.5">
                    <label className="text-[11px] font-bold text-slate-700 block">
                      Pilih Jenis Kegiatan untuk Direkap
                    </label>
                    <select
                      value={shareRecapActivityId || 'semua'}
                      onChange={(e) => {
                        setShareRecapActivityId(e.target.value);
                        setCopiedRecapText(false);
                      }}
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs font-bold text-slate-800 outline-none focus:ring-2 focus:ring-emerald-500/25 focus:border-emerald-500"
                    >
                      {nonTrainingActs.map((a: any) => (
                        <option key={a.id} value={a.id}>
                          {a.namaKegiatan} ({activityParticipantCountMap[a.id] || 0} Peserta)
                        </option>
                      ))}
                      <option value="semua">
                        Semua Kegiatan ({validActivityApplications.length} Peserta)
                      </option>
                    </select>
                  </div>

                  {/* Meta summary */}
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 bg-slate-50 border border-slate-200/80 rounded-xl px-3.5 py-2.5">
                    <div className="flex items-center gap-2 min-w-0">
                      <Users size={14} className="text-emerald-600 shrink-0" />
                      <span className="font-semibold text-slate-800 tabular-nums">
                        {matchedParticipants.length} Peserta Terdaftar
                      </span>
                    </div>
                    <span className="text-[11px] text-teal-700 font-mono truncate max-w-full sm:max-w-[340px]" title={directActivityUrl}>
                      {directActivityUrl}
                    </span>
                  </div>

                  {/* Preview Textarea */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <label className="text-[11px] font-bold text-slate-700">
                        Pratinjau Pesan WhatsApp
                      </label>
                      <button
                        type="button"
                        onClick={handleCopyRecap}
                        className="text-[11px] font-bold text-teal-700 hover:text-teal-900 inline-flex items-center gap-1 cursor-pointer"
                      >
                        {copiedRecapText ? <Check size={13} className="text-emerald-600" /> : <Copy size={13} />}
                        <span>{copiedRecapText ? 'Tersalin' : 'Salin Teks'}</span>
                      </button>
                    </div>
                    <textarea
                      readOnly
                      rows={12}
                      value={recapText}
                      className="w-full bg-slate-50 border border-slate-200 rounded-2xl p-3.5 text-xs font-mono text-slate-800 leading-relaxed outline-none resize-none"
                    />
                  </div>
                </div>

                {/* Footer */}
                <div className="p-4 bg-slate-50 border-t border-slate-200/80 flex flex-wrap items-center justify-end gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setIsShareRecapModalOpen(false)}
                    className="px-4 py-2.5 bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 rounded-xl text-xs font-bold transition-colors cursor-pointer whitespace-nowrap"
                  >
                    Tutup
                  </button>
                  <button
                    type="button"
                    onClick={handleCopyRecap}
                    className="px-4 py-2.5 bg-slate-800 hover:bg-slate-900 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    {copiedRecapText ? <Check size={14} className="text-emerald-400" /> : <Copy size={14} />}
                    <span>{copiedRecapText ? 'Tersalin!' : 'Salin Teks Rekap'}</span>
                  </button>
                  <a
                    href={waShareHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-sm transition-all active:scale-95 whitespace-nowrap"
                  >
                    <MessageCircle size={15} />
                    <span>Bagikan ke WhatsApp</span>
                  </a>
                </div>
              </motion.div>
            </div>
          );
        })()}
      </AnimatePresence>

      {/* 13. CONTENT MODAL */}
      {isContentModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className={`bg-white rounded-3xl ${selectedContentSection === 'profil' ? 'max-w-4xl' : ['playlist', 'sosmed', 'kontak'].includes(selectedContentSection || '') ? 'max-w-lg' : 'max-w-md'} w-full p-6 shadow-2xl border border-gray-100 space-y-4 my-8`}>
            <div className="flex items-center justify-between border-b border-gray-100 pb-3">
              <h3 className="text-base font-black text-gray-900">
                {selectedContentSection === 'playlist'
                  ? (editingContent ? 'Edit Data & Lirik Lagu Playlist' : 'Tambah Lagu Baru ke Playlist')
                  : selectedContentSection === 'galeri'
                  ? (editingContent ? 'Edit Video Galeri' : 'Tambah Video Baru ke Galeri')
                  : selectedContentSection === 'sosmed'
                  ? 'Kelola Media Sosial Resmi'
                  : selectedContentSection === 'kontak'
                  ? 'Kelola Info Kontak & Sekretariat'
                  : selectedContentSection === 'profil'
                  ? 'Kelola Artikel Halaman Profil Hizbul Wathan'
                  : (editingContent ? 'Edit Konten' : 'Tambah Konten Baru')}
              </h3>
              <button onClick={() => setIsContentModalOpen(false)} className="p-1 rounded-lg text-gray-400 hover:text-gray-700 cursor-pointer">
                <X size={18} />
              </button>
            </div>
            <div className={`space-y-3 ${selectedContentSection === 'profil' ? 'max-h-[75vh]' : 'max-h-[68vh]'} overflow-y-auto pr-1`}>
              {selectedContentSection === 'playlist' ? (
                <>
                  <div>
                    <label className="text-xs font-bold text-gray-700 block mb-1">
                      Judul Lagu <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      placeholder="Contoh: Sahabat HW, Mars Hizbul Wathan, dll"
                      value={contentFormData.field2}
                      onChange={(e) => setContentFormData(f => ({ ...f, field2: e.target.value }))}
                      className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-xl text-xs font-bold focus:bg-white focus:border-hw-green outline-none"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-bold text-gray-700 block mb-1">
                      Pencipta Lagu <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      placeholder="Contoh: Muhammad Dzikron, H. Siradj Dahlan, dll"
                      value={contentFormData.field3}
                      onChange={(e) => setContentFormData(f => ({ ...f, field3: e.target.value }))}
                      className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-xl text-xs font-semibold text-emerald-800 focus:bg-white focus:border-hw-green outline-none"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-bold text-gray-700 block mb-1">
                      Vokalis / Penyanyi Lagu <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      placeholder="Contoh: HW Jateng, Paduan Suara HW, dll"
                      value={contentFormData.field4}
                      onChange={(e) => setContentFormData(f => ({ ...f, field4: e.target.value }))}
                      className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-xl text-xs font-semibold text-teal-800 focus:bg-white focus:border-hw-green outline-none"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-bold text-gray-700 block mb-1">
                      Link File Audio (Google Drive / MP3) <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      placeholder="Contoh: https://drive.google.com/file/d/... atau https://example.com/audio.mp3"
                      value={contentFormData.field1}
                      onChange={(e) => setContentFormData(f => ({ ...f, field1: e.target.value }))}
                      className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-xl text-xs font-mono text-gray-800 focus:bg-white focus:border-hw-green outline-none"
                    />
                    <p className="text-[10px] text-gray-400 mt-1">
                      Mendukung link share Google Drive terbuka (Viewers) maupun direct link MP3.
                    </p>
                  </div>
                  <div>
                    <label className="text-xs font-bold text-gray-700 block mb-1">
                      Lirik Lagu Lengkap
                    </label>
                    <textarea
                      rows={6}
                      placeholder="Tuliskan atau tempel bait-bait lirik lagu secara lengkap di sini..."
                      value={contentFormData.field5}
                      onChange={(e) => setContentFormData(f => ({ ...f, field5: e.target.value }))}
                      className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-xl text-xs focus:bg-white focus:border-hw-green outline-none leading-relaxed font-sans"
                    />
                  </div>
                </>
              ) : selectedContentSection === 'galeri' ? (
                <>
                  <div>
                    <label className="text-xs font-bold text-gray-700 block mb-1">
                      Link / URL Video YouTube <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      placeholder="Contoh: https://www.youtube.com/watch?v=... atau https://youtu.be/..."
                      value={contentFormData.field1}
                      onChange={(e) => setContentFormData(f => ({ ...f, field1: e.target.value }))}
                      className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-xl text-xs font-mono text-gray-800 focus:bg-white focus:border-hw-green outline-none"
                    />
                    {extractYoutubeId(contentFormData.field1) && (
                      <div className="mt-2 flex items-center gap-2 p-2 bg-emerald-50 rounded-xl border border-emerald-200 text-[11px] text-emerald-800">
                        <img 
                          src={`https://img.youtube.com/vi/${extractYoutubeId(contentFormData.field1)}/default.jpg`} 
                          alt="Thumbnail preview" 
                          className="w-12 h-9 object-cover rounded-lg shrink-0"
                        />
                        <div className="min-w-0">
                          <span className="font-bold block truncate">ID Video: {extractYoutubeId(contentFormData.field1)}</span>
                          <span className="text-[9px] text-emerald-600 block">Siap diputar di Galeri HW</span>
                        </div>
                      </div>
                    )}
                  </div>
                  <div>
                    <label className="text-xs font-bold text-gray-700 block mb-1">
                      Judul Video <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      placeholder="Contoh: Dokumentasi Apel Akbar Pandu HW, Mars HW, dll"
                      value={contentFormData.field2}
                      onChange={(e) => setContentFormData(f => ({ ...f, field2: e.target.value }))}
                      className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-xl text-xs font-bold focus:bg-white focus:border-hw-green outline-none"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-bold text-gray-700 block mb-1">
                      Kategori Video
                    </label>
                    <input
                      type="text"
                      placeholder="Contoh: Kegiatan HW, Pelatihan, Mars & Lagu, Profil HW"
                      value={contentFormData.field3}
                      onChange={(e) => setContentFormData(f => ({ ...f, field3: e.target.value }))}
                      className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-xl text-xs text-gray-800 focus:bg-white focus:border-hw-green outline-none"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-bold text-gray-700 block mb-1">
                      Deskripsi / Keterangan Singkat
                    </label>
                    <textarea
                      rows={3}
                      placeholder="Tuliskan ringkasan atau keterangan video ini..."
                      value={contentFormData.field5}
                      onChange={(e) => setContentFormData(f => ({ ...f, field5: e.target.value }))}
                      className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-xl text-xs focus:bg-white focus:border-hw-green outline-none leading-relaxed font-sans"
                    />
                  </div>
                </>
              ) : selectedContentSection === 'sosmed' ? (
                <>
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <label className="text-xs font-bold text-gray-700 block">Daftar Nama &amp; Link Media Sosial</label>
                        <p className="text-[10px] text-gray-400">Instagram, TikTok, YouTube, dan dapat ditambah custom sosmed lainnya</p>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setSosmedRows(prev => [
                            ...prev,
                            {
                              id: `sm-${Date.now()}-${prev.length}`,
                              platform: 'Lainnya',
                              name: '',
                              customLabel: '',
                              url: ''
                            }
                          ])
                        }
                        className="px-3 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 rounded-xl text-[11px] font-bold flex items-center gap-1 cursor-pointer shrink-0"
                      >
                        <Plus size={13} /> Tambah Sosmed
                      </button>
                    </div>

                    <div className="space-y-2.5 max-h-[340px] overflow-y-auto pr-1">
                      {sosmedRows.map((row, idx) => (
                        <div key={row.id} className="p-3 bg-gray-50 rounded-2xl border border-gray-200/80 space-y-2">
                          <div className="flex items-center gap-2">
                            <select
                              value={row.platform}
                              onChange={(e) => {
                                const val = e.target.value;
                                setSosmedRows(prev =>
                                  prev.map((r, rIdx) => {
                                    if (rIdx !== idx) return r;
                                    const nextName = val === 'Lainnya' ? (r.customLabel || '') : val;
                                    return { ...r, platform: val, name: nextName, customLabel: val === 'Lainnya' ? nextName : '' };
                                  })
                                );
                              }}
                              className="px-2.5 py-2 bg-white border border-gray-200 rounded-xl text-xs font-bold text-gray-800 outline-none cursor-pointer shrink-0"
                            >
                              {SOSMED_PLATFORM_OPTIONS.map(opt => (
                                <option key={opt} value={opt}>{opt === 'Lainnya' ? 'Custom / Lainnya' : opt}</option>
                              ))}
                            </select>
                            <input
                              type="text"
                              placeholder="Nama Sosmed (misal: Instagram, Facebook, Telegram...)"
                              value={row.name ?? (row.platform === 'Lainnya' ? (row.customLabel || '') : row.platform)}
                              onChange={(e) => {
                                const val = e.target.value;
                                setSosmedRows(prev =>
                                  prev.map((r, rIdx) =>
                                    rIdx === idx
                                      ? {
                                          ...r,
                                          name: val,
                                          customLabel: r.platform === 'Lainnya' ? val : r.customLabel
                                        }
                                      : r
                                  )
                                );
                              }}
                              className="flex-1 min-w-0 p-2 bg-white border border-gray-200 rounded-xl text-xs font-semibold text-gray-800 focus:border-emerald-500 outline-none"
                            />
                            <button
                              type="button"
                              onClick={() => setSosmedRows(prev => prev.filter((_, rIdx) => rIdx !== idx))}
                              disabled={sosmedRows.length <= 1}
                              className="p-2 text-gray-400 hover:text-rose-600 disabled:opacity-30 cursor-pointer shrink-0"
                              title="Hapus Baris"
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                          <input
                            type="text"
                            placeholder="Link Sosmed (contoh: https://www.instagram.com/hwjateng)"
                            value={row.url}
                            onChange={(e) => {
                              const val = e.target.value;
                              setSosmedRows(prev => prev.map((r, rIdx) => rIdx === idx ? { ...r, url: val } : r));
                            }}
                            className="w-full p-2.5 bg-white border border-gray-200 rounded-xl text-xs font-medium focus:border-emerald-500 outline-none"
                          />
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="pt-2 border-t border-gray-100">
                    <label className="text-xs font-bold text-gray-700 block mb-1">
                      Link Grup / Komunitas WhatsApp
                    </label>
                    <input
                      type="text"
                      placeholder="https://chat.whatsapp.com/..."
                      value={contentFormData.field4}
                      onChange={(e) => setContentFormData(f => ({ ...f, field4: e.target.value }))}
                      className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-xl text-xs focus:bg-white focus:border-hw-green outline-none"
                    />
                  </div>
                </>
              ) : selectedContentSection === 'kontak' ? (
                <>
                  <div>
                    <label className="text-xs font-bold text-gray-700 block mb-1">
                      Nama Kontak / Sekretariat
                    </label>
                    <input
                      type="text"
                      placeholder="Kwartir Wilayah HW Jawa Tengah"
                      value={contentFormData.field1}
                      onChange={(e) => setContentFormData(f => ({ ...f, field1: e.target.value }))}
                      className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-xl text-xs font-bold focus:bg-white focus:border-hw-green outline-none"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-bold text-gray-700 block mb-1">
                      Nomor WhatsApp (Otomatis Link Chat WA) <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      placeholder="Contoh: 6289688754000 atau 089688754000"
                      value={contentFormData.field2}
                      onChange={(e) => setContentFormData(f => ({ ...f, field2: e.target.value }))}
                      className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-xl text-xs font-bold focus:bg-white focus:border-hw-green outline-none"
                    />
                    {buildWaDigits(contentFormData.field2) && (
                      <p className="text-[10px] text-emerald-700 font-semibold mt-1">
                        Link WA Otomatis: https://wa.me/{buildWaDigits(contentFormData.field2)}
                      </p>
                    )}
                  </div>
                  <div>
                    <label className="text-xs font-bold text-gray-700 block mb-1">
                      Website Resmi
                    </label>
                    <input
                      type="text"
                      placeholder="https://hwjateng.com"
                      value={contentFormData.field3}
                      onChange={(e) => setContentFormData(f => ({ ...f, field3: e.target.value }))}
                      className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-xl text-xs focus:bg-white focus:border-hw-green outline-none"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-bold text-gray-700 block mb-1">
                      Alamat Kantor <span className="text-rose-500">*</span>
                    </label>
                    <textarea
                      rows={3}
                      placeholder="Jl. Singosari No.33, Wonodri, Kec. Semarang Sel., Kota Semarang, Jawa Tengah 50242"
                      value={contentFormData.field4}
                      onChange={(e) => setContentFormData(f => ({ ...f, field4: e.target.value }))}
                      className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-xl text-xs focus:bg-white focus:border-hw-green outline-none"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-bold text-gray-700 block mb-1">
                      Maps Kantor (Link Google Maps)
                    </label>
                    <input
                      type="text"
                      placeholder="https://maps.google.com/?q=..."
                      value={contentFormData.field5}
                      onChange={(e) => setContentFormData(f => ({ ...f, field5: e.target.value }))}
                      className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-xl text-xs font-mono focus:bg-white focus:border-hw-green outline-none"
                    />
                    <p className="text-[10px] text-gray-400 mt-1">
                      Jika dikosongkan, sistem akan otomatis membuat tautan pencarian Google Maps berdasarkan Alamat Kantor.
                    </p>
                  </div>
                </>
              ) : selectedContentSection === 'doa' ? (
                <>
                  <div>
                    <label className="text-xs font-bold text-gray-700 block mb-1">
                      Judul Doa <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      placeholder="Contoh: Doa Sebelum Belajar"
                      value={contentFormData.field2}
                      onChange={(e) => setContentFormData(f => ({ ...f, field2: e.target.value }))}
                      className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-xl text-xs font-bold focus:bg-white focus:border-hw-green outline-none"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-bold text-gray-700 block mb-1">
                      Teks Arab <span className="text-rose-500">*</span>
                    </label>
                    <textarea
                      rows={3}
                      dir="rtl"
                      placeholder="Tuliskan bacaan doa dalam huruf Arab..."
                      value={contentFormData.field1}
                      onChange={(e) => setContentFormData(f => ({ ...f, field1: e.target.value }))}
                      className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-xl text-base font-serif text-right focus:bg-white focus:border-hw-green outline-none"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-bold text-gray-700 block mb-1">
                      Teks Latin / Transliterasi
                    </label>
                    <textarea
                      rows={2}
                      placeholder="Contoh: Rabbi zidni ‘ilman warzuqni fahman."
                      value={contentFormData.field3}
                      onChange={(e) => setContentFormData(f => ({ ...f, field3: e.target.value }))}
                      className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-xl text-xs focus:bg-white focus:border-hw-green outline-none"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-bold text-gray-700 block mb-1">
                      Arti / Terjemahan Bahasa Indonesia
                    </label>
                    <textarea
                      rows={3}
                      placeholder="Tuliskan arti atau terjemahan doa..."
                      value={contentFormData.field4}
                      onChange={(e) => setContentFormData(f => ({ ...f, field4: e.target.value }))}
                      className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-xl text-xs focus:bg-white focus:border-hw-green outline-none leading-relaxed"
                    />
                  </div>
                </>
              ) : selectedContentSection === 'profil' ? (
                <>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div>
                      <label className="text-xs font-bold text-gray-700 block mb-1">
                        Judul Bagian Profil (Opsional)
                      </label>
                      <input
                        type="text"
                        placeholder="Contoh: Profil Gerakan Kepanduan"
                        value={contentFormData.field3}
                        onChange={(e) => setContentFormData(f => ({ ...f, field3: e.target.value }))}
                        className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-xl text-xs font-bold focus:bg-white focus:border-hw-green outline-none"
                      />
                    </div>
                    <div>
                      <label className="text-xs font-bold text-gray-700 block mb-1">
                        Gambar Sampul Banner (URL / Upload Drive)
                      </label>
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          placeholder="https://..."
                          value={contentFormData.field1}
                          onChange={(e) => setContentFormData(f => ({ ...f, field1: e.target.value }))}
                          className="flex-1 min-w-0 p-2.5 bg-gray-50 border border-gray-200 rounded-xl text-xs font-mono focus:bg-white focus:border-hw-green outline-none"
                        />
                        <label className="px-3 py-2.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-800 text-xs font-bold flex items-center gap-1.5 cursor-pointer shrink-0">
                          {uploadingProfilCover ? <Loader2 size={14} className="animate-spin" /> : <Upload size={14} />}
                          <span>{uploadingProfilCover ? 'Upload...' : 'Upload'}</span>
                          <input
                            type="file"
                            accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
                            className="hidden"
                            disabled={uploadingProfilCover}
                            onChange={async (e) => {
                              const file = e.target.files?.[0];
                              e.target.value = '';
                              if (!file) return;
                              setUploadingProfilCover(true);
                              try {
                                const uploaded = await articleService.uploadArticleImage(file, 'thumbnail', 'profil-hw');
                                setContentFormData(f => ({ ...f, field1: uploaded.url }));
                                showToast('success', 'Gambar sampul profil berhasil diunggah!');
                              } catch (err: any) {
                                showToast('error', err?.message || 'Gagal mengunggah gambar sampul.');
                              } finally {
                                setUploadingProfilCover(false);
                              }
                            }}
                          />
                        </label>
                      </div>
                    </div>
                  </div>

                  {contentFormData.field1 && isSafeHttpUrl(contentFormData.field1) && (
                    <div className="flex items-center gap-3 p-2.5 rounded-xl bg-gray-50 border border-gray-200">
                      <img
                        src={contentFormData.field1}
                        alt="Preview Sampul Profil"
                        referrerPolicy="no-referrer"
                        className="w-24 h-14 rounded-lg object-cover border border-gray-200 shrink-0"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="text-[11px] font-bold text-gray-700">Preview Gambar Sampul Banner</p>
                        <p className="text-[10px] font-mono text-gray-400 truncate">{contentFormData.field1}</p>
                      </div>
                    </div>
                  )}

                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label className="text-xs font-bold text-gray-700">
                        Isi Artikel Profil (Dapat Sisipkan Gambar &amp; Rata Kanan-Kiri) <span className="text-rose-500">*</span>
                      </label>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            setContentFormData(f => ({
                              ...f,
                              field2: applyJustifyToHtml(f.field2)
                            }))
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-teal-50 hover:bg-teal-100 border border-teal-200 text-teal-800 text-[11px] font-bold cursor-pointer"
                        >
                          <AlignJustify size={12} />
                          Rata Kanan-Kiri Semua
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setContentFormData(f => ({
                              ...f,
                              field2: plainTextToJustifiedHtml(DEFAULT_PROFIL_ARTICLE_TEXT)
                            }))
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-bold cursor-pointer"
                        >
                          <FileText size={12} />
                          Muat Teks Profil Default
                        </button>
                      </div>
                    </div>

                    <RichTextEditor
                      value={contentFormData.field2}
                      onChange={(html) => setContentFormData(f => ({ ...f, field2: html }))}
                      titleHint="profil-hizbul-wathan"
                      placeholder="Tulis artikel Profil Hizbul Wathan di sini. Gunakan ikon gambar untuk menyisipkan foto/ilustrasi dan tombol Rata Kanan-Kiri (Justify) untuk perataan paragraf..."
                    />
                    <p className="text-[10px] text-gray-500">
                      Gunakan ikon <strong>Gambar</strong> di toolbar untuk mengunggah foto dari perangkat atau memasukkan URL gambar (dengan pilihan ukuran &amp; posisi), serta tombol <strong>Rata Kanan-Kiri (Justify)</strong> untuk perataan teks.
                    </p>
                  </div>
                </>
              ) : (
                <>
                  <div>
                    <label className="text-xs font-bold text-gray-700 block mb-1">Judul / Teks 1</label>
                    <input
                      type="text"
                      value={contentFormData.field1}
                      onChange={(e) => setContentFormData(f => ({ ...f, field1: e.target.value }))}
                      className="w-full p-2 bg-gray-50 border border-gray-200 rounded-xl text-xs font-bold"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-bold text-gray-700 block mb-1">Keterangan / Teks 2</label>
                    <input
                      type="text"
                      value={contentFormData.field2}
                      onChange={(e) => setContentFormData(f => ({ ...f, field2: e.target.value }))}
                      className="w-full p-2 bg-gray-50 border border-gray-200 rounded-xl text-xs"
                    />
                  </div>
                </>
              )}
            </div>
            <div className="flex items-center justify-end gap-2 pt-3 border-t border-gray-100">
              <button
                onClick={() => setIsContentModalOpen(false)}
                className="px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-xl text-xs font-bold uppercase cursor-pointer"
              >
                Batal
              </button>
              <button
                onClick={handleSaveContent}
                className="px-5 py-2 bg-emerald-800 hover:bg-emerald-900 text-white rounded-xl text-xs font-black uppercase cursor-pointer"
              >
                Simpan
              </button>
            </div>
          </div>
        </div>
      )}

      {/* PLAYLIST LYRICS PREVIEW MODAL */}
      {selectedLyricsTrack && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 shadow-2xl space-y-4 max-h-[90vh] flex flex-col border border-gray-100">
            <div className="flex items-start justify-between pb-3 border-b border-gray-100 shrink-0">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-emerald-100 text-emerald-800 flex items-center justify-center font-bold shrink-0 shadow-2xs">
                  <Music size={20} />
                </div>
                <div>
                  <h3 className="font-display font-black text-gray-900 text-base leading-tight">
                    {selectedLyricsTrack.title}
                  </h3>
                  <div className="flex items-center gap-2 mt-1 flex-wrap text-xs text-gray-500">
                    {selectedLyricsTrack.creator && (
                      <span className="font-semibold text-emerald-800">
                        Cipt. {selectedLyricsTrack.creator}
                      </span>
                    )}
                    {selectedLyricsTrack.vocalist && (
                      <span className="text-teal-700 font-medium">
                        • Vokal: {selectedLyricsTrack.vocalist}
                      </span>
                    )}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedLyricsTrack(null)}
                className="p-2 hover:bg-gray-100 rounded-xl text-gray-400 hover:text-gray-700 transition-colors cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <div className="overflow-y-auto flex-1 pr-1">
              <div className="p-4 bg-emerald-50/40 rounded-2xl border border-emerald-100 font-sans text-xs text-gray-800 leading-relaxed whitespace-pre-line select-text">
                {selectedLyricsTrack.lyrics || 'Lirik lagu belum tersedia.'}
              </div>
            </div>

            <div className="flex items-center justify-between pt-3 border-t border-gray-100 shrink-0">
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard.writeText(selectedLyricsTrack.lyrics || '');
                  showToast('success', 'Lirik berhasil disalin!');
                }}
                className="px-4 py-2 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5"
              >
                Salin Lirik
              </button>
              <button
                type="button"
                onClick={() => setSelectedLyricsTrack(null)}
                className="px-5 py-2 bg-hw-dark hover:bg-black text-white rounded-xl text-xs font-bold transition-all cursor-pointer"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 14. ASSIGN TASK MODAL */}
      {showAssignTaskModal && assigningMateri && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-gray-100 space-y-4">
            <div className="flex items-center justify-between border-b border-gray-100 pb-3">
              <h3 className="text-base font-black text-gray-900">Tugaskan Materi ke Peserta</h3>
              <button onClick={() => setShowAssignTaskModal(false)} className="p-1 rounded-lg text-gray-400 hover:text-gray-700 cursor-pointer">
                <X size={18} />
              </button>
            </div>
            <p className="text-xs text-gray-600 font-medium">
              Materi: <span className="font-bold text-gray-900">{assigningMateri.judul}</span>
            </p>
            <div className="flex items-center justify-end gap-2 pt-3 border-t border-gray-100">
              <button
                onClick={() => setShowAssignTaskModal(false)}
                className="px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-xl text-xs font-bold uppercase cursor-pointer"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}

      {/* BULK ACTION CONFIRMATION MODAL */}
      {bulkConfirmModal && (
        <div className="fixed inset-0 z-[115] bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full border border-slate-200 shadow-2xl p-6 space-y-4 text-left">
            <div className="flex items-start gap-3">
              <div className="w-11 h-11 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
                <AlertTriangle size={22} />
              </div>
              <div>
                <h4 className="text-sm font-black text-slate-900">{bulkConfirmModal.title}</h4>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">{bulkConfirmModal.description}</p>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={bulkConfirmRunning}
                onClick={() => setBulkConfirmModal(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={bulkConfirmRunning}
                onClick={async () => {
                  setBulkConfirmRunning(true);
                  try {
                    await bulkConfirmModal.onConfirm();
                    setBulkConfirmModal(null);
                  } finally {
                    setBulkConfirmRunning(false);
                  }
                }}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
              >
                {bulkConfirmRunning ? 'Memproses...' : bulkConfirmModal.confirmLabel}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* FLOATING TOAST NOTIFICATION (ABOVE ALL MODALS) */}
      {toastNotification && (
        <div className="fixed bottom-5 right-4 sm:right-6 z-[120] max-w-sm w-[calc(100%-2rem)]">
          <div
            className={`px-4 py-3 rounded-2xl shadow-2xl border flex items-start gap-2.5 text-xs font-bold ${
              toastNotification.type === 'success'
                ? 'bg-emerald-900 text-white border-emerald-700'
                : toastNotification.type === 'error'
                  ? 'bg-rose-700 text-white border-rose-500'
                  : 'bg-slate-900 text-white border-slate-700'
            }`}
          >
            {toastNotification.type === 'success' ? (
              <CheckCircle2 size={16} className="text-emerald-300 shrink-0 mt-0.5" />
            ) : (
              <AlertCircle size={16} className="text-amber-300 shrink-0 mt-0.5" />
            )}
            <span className="flex-1 leading-snug">{toastNotification.message}</span>
            <button
              type="button"
              onClick={() => setToastNotification(null)}
              className="text-white/70 hover:text-white cursor-pointer shrink-0"
            >
              <X size={14} />
            </button>
          </div>
        </div>
      )}

      {/* Admin QR Attendance Scanner Modal */}
      <AdminQrScannerModal
        isOpen={Boolean(scannerActivity)}
        onClose={() => setScannerActivity(null)}
        activity={scannerActivity}
        onAttendanceRecorded={(res) => {
          if (res.ok && res.member?.memberName) {
            showToast('success', `Presensi berhasil: ${res.member.memberName} (${res.member.ktaNumber})`);
          }
        }}
      />

      {/* Konfirmasi Hapus Kegiatan (Ya / Tidak) */}
      {pendingDeleteActivity && (
        <div
          className="fixed inset-0 z-[9999] bg-slate-950/65 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setPendingDeleteActivity(null)}
          role="dialog"
          aria-modal="true"
          aria-label="Konfirmasi Hapus Kegiatan"
        >
          <div
            className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-slate-200 space-y-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start gap-3.5">
              <div className="w-11 h-11 rounded-2xl bg-rose-100 text-rose-600 flex items-center justify-center shrink-0">
                <AlertTriangle size={22} />
              </div>
              <div className="space-y-1 min-w-0">
                <h4 className="text-sm sm:text-base font-display font-black text-slate-900 leading-snug">
                  Apakah Anda yakin akan menghapus kegiatan ini?
                </h4>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Kegiatan <strong className="text-slate-900">"{pendingDeleteActivity.title}"</strong> akan dihapus dari daftar kegiatan dan disinkronkan ke Google Spreadsheet.
                </p>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setPendingDeleteActivity(null)}
                className="w-full py-3 px-4 rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-black transition-colors cursor-pointer"
              >
                Tidak
              </button>
              <button
                type="button"
                onClick={async () => {
                  const target = pendingDeleteActivity;
                  setPendingDeleteActivity(null);
                  await handleDeleteActivity(target.id, target.title, true);
                }}
                className="w-full py-3 px-4 rounded-2xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-black shadow-sm transition-colors cursor-pointer"
              >
                Ya
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
};

