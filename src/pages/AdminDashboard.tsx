import { safeStorageSet } from '../utils/safeStorage';
import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { KTACard } from '../components/KTACard';
import { printKtaAsPdf, downloadKtaPdfBlob } from '../utils/ktaPrintUtils';
import { formatTempatTanggalLahir, cleanTempatLahir, normalizeDateForInput } from '../lib/utils';
import { isOnlyTrainingActivity, isParticipantOfActivity, sortActivityAppsByDate, extractYoutubeId, isExternalRegistration, getExternalLinks, sortActivitiesNewestFirst, resolveVideoMetadata } from '../utils/activityUtils';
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
  isJayaMelati2Member
} from '../utils/trainingUtils';
import { DEFAULT_50_QUESTIONS } from '../data/trainingQuestions';
import { 
  getReadNotificationIds, 
  markNotificationAsRead, 
  markAllNotificationsAsRead, 
  buildAllNotifications 
} from '../utils/notificationUtils';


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

const DefaultSignatureKetua = () => (
  <svg viewBox="0 0 100 40" className="w-16 h-8 text-blue-700 opacity-80" stroke="currentColor" strokeWidth="2" fill="none" strokeLinecap="round" strokeLinejoin="round">
    <path d="M10 25c10-2 20-15 25-15s5 20 15 5c5-5 15-10 20-5c5 5-2 15 5 15c5 0 15-10 20-15" />
    <path d="M15 18c15 0 35 12 50 12" />
  </svg>
);

const DefaultSignatureSekretaris = () => (
  <svg viewBox="0 0 100 40" className="w-16 h-8 text-blue-700 opacity-80" stroke="currentColor" strokeWidth="2" fill="none" strokeLinecap="round" strokeLinejoin="round">
    <path d="M15 15c5 15 15 20 25 10c10-10 5-20 15-5s10 15 20 5s10-15 15-5" />
    <path d="M10 22c15 2 30-5 45-2" />
  </svg>
);

const DefaultStempel = ({ idSuffix }: { idSuffix: string }) => (
  <svg viewBox="0 0 100 100" className="w-10 h-10 text-blue-600/85 font-black uppercase tracking-wider relative rotate-[-12deg]">
    <circle cx="50" cy="50" r="46" fill="none" stroke="currentColor" strokeWidth="1.5" />
    <circle cx="50" cy="50" r="41" fill="none" stroke="currentColor" strokeWidth="0.75" />
    <g transform="translate(50,50) scale(0.65)">
      <circle cx="0" cy="0" r="10" fill="none" stroke="currentColor" strokeWidth="1" />
      {[...Array(12)].map((_, i) => (
        <path key={i} d="M0 -15 L3 -25 L0 -21 L-3 -25 Z" fill="currentColor" transform={`rotate(${i * 30})`} />
      ))}
    </g>
    <path id={`stamp-path-top-${idSuffix}`} d="M 12 50 A 38 38 0 1 1 88 50" fill="none" stroke="none" />
    <path id={`stamp-path-bottom-${idSuffix}`} d="M 88 50 A 38 38 0 1 1 12 50" fill="none" stroke="none" />
    <text className="text-[6.5px] fill-current font-bold" letterSpacing="1.2">
      <textPath href={`#stamp-path-top-${idSuffix}`} startOffset="50%" textAnchor="middle">KWARWIL JAWA TENGAH</textPath>
    </text>
    <text className="text-[6.5px] fill-current font-bold" letterSpacing="1.2">
      <textPath href={`#stamp-path-bottom-${idSuffix}`} startOffset="50%" textAnchor="middle">HIZBUL WATHAN</textPath>
    </text>
  </svg>
);
import { TRAINING_PROGRAMS, DEFAULT_JATI1_36_MATERI } from '../data/trainingData';

const getNormalizedLevelKey = (str?: string): 'jati1' | 'jati2' | 'jari1' => {
  if (!str) return 'jati1';
  const clean = str.toLowerCase().trim();
  if (clean.includes('jati 2') || clean.includes('jati2') || clean.includes('jaya melati 2')) return 'jati2';
  if (clean.includes('jari 1') || clean.includes('jari1') || clean.includes('jaya rintisan 1') || clean.includes('jaya matahari 1')) return 'jari1';
  if (clean.includes('jati 1') || clean.includes('jati1') || clean.includes('jaya melati 1')) return 'jati1';
  return 'jati1';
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
  XCircle,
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
  Volume2
} from 'lucide-react';
import KwardaPtmaPage from './KwardaPtmaPage';
import ProfilePage from './ProfilePage';
import { useAuthStore } from '../store/useAuthStore';
import { Navigate, Link, useSearchParams, useNavigate } from 'react-router-dom';
import { sheetsService } from '../services/sheetsService';
import { firestoreService, parseRolesField } from '../services/firestoreService';
import { invalidateMasterMembersCache } from '../services/masterMembersService';
import { User, Materi, Content } from '../types';
import LoadingPage from './LoadingPage';
import { cn, safeJsonParse, getDriveDirectLink, getCorsSafeUrl, safeHtml2Canvas, safeCanvasToDataURL } from '../lib/utils';
import { formatAudioUrl, handleAudioFileUpload } from '../utils/audioUtils';
import { handleDocumentFileUpload, handleDownloadDocument } from '../utils/documentUtils';
import { ThemeSongPlayer } from '../components/ThemeSongPlayer';
import { CopyAccountButton } from '../components/CopyAccountButton';
import { resolveTrackMetadata } from '../data/playlistCatalog';
import { codeGsText } from '../services/codeGsText';
import { KWARDA_QABILAH_JATENG, compareKtaNumbers, compareByKtaSequence, resequenceKtaNumbers, ensureUniqueKtaNumbers, deduplicateMembers, isMatchKwarda, getKwardaCode, resolveSingleCode, isValidKtaNumberFormat, generateNextKtaForRegion, detectKtaOrigin } from '../utils/ktaUtils';
import { DEFAULT_JM1_SOLO_ACTIVITY } from '../utils/trainingUtils';
import { DEFAULT_LOCAL_KTA_FRONT, DEFAULT_LOCAL_KTA_BACK, getSafeKtaFront, getSafeKtaBack } from '../assets/ktaTemplates';
import { TestManagementPanel } from '../components/training/TestManagementPanel';
import { TestSubmissionViewerModal } from '../components/training/TestSubmissionViewerModal';
export { KWARDA_QABILAH_JATENG };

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

const StatCard = ({ label, value, icon: Icon, color, subValue }: { label: string, value: string | number, icon: any, color: string, subValue?: string }) => (
  <div className="bg-white p-5 rounded-3xl border border-gray-100 shadow-sm flex items-center justify-between">
    <div className="space-y-1">
      <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">{label}</p>
      <h4 className="text-2xl font-display font-black text-gray-800">{value}</h4>
      {subValue && <p className="text-[9px] text-gray-400 font-medium">{subValue}</p>}
    </div>
    <div className={`p-3 rounded-2xl ${color} text-white`}>
      <Icon size={20} />
    </div>
  </div>
);

const DetailStatCard = ({ label, value, color, onClick }: { label: string, value: number, color: string, onClick?: () => void }) => (
  <button 
    onClick={onClick}
    className={`p-3 rounded-2xl border border-gray-100 flex flex-col items-center justify-center transition-all hover:scale-105 active:scale-95 text-center group bg-white ${onClick ? 'cursor-pointer hover:shadow-lg' : ''}`}
  >
    <div className={`w-8 h-8 rounded-xl ${color} flex items-center justify-center text-white mb-2 shadow-sm group-hover:rotate-12 transition-transform`}>
      <Users size={16} />
    </div>
    <span className="text-[10px] font-black text-gray-400 uppercase tracking-widest leading-tight">{label}</span>
    <span className="text-sm font-black text-gray-800">{value}</span>
  </button>
);

const ROLE_LABELS: Record<string, string> = {
  superadmin: 'Super Admin',
  admin: 'Admin Petugas',
  diklat: 'Admin Pelatih',
  admin_diklat: 'Admin Pelatih',
  kwarda: 'Kwarda HW',
  admin_kwarda: 'Kwarda HW',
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
  umum: 'Umum'
};

const ROLE_OPTIONS: { key: string; value: string; label: string }[] = [
  { key: 'superadmin', value: 'superadmin', label: 'Super Admin' },
  { key: 'admin', value: 'admin', label: 'Admin Petugas' },
  { key: 'diklat', value: 'diklat', label: 'Admin Pelatih' },
  { key: 'kwarda', value: 'kwarda', label: 'Kwarda HW' },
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
  return trimmed !== '' && trimmed !== 'tanpa nama' && trimmed !== '-' && trimmed !== 'null' && trimmed !== 'undefined' && trimmed !== 'kta-hw.jt.xxxx';
};

export default function AdminDashboard() {
  const { user, isAuthenticated } = useAuthStore();
  const memberPhotoInputRef = React.useRef<HTMLInputElement>(null);

  const handleMemberPhotoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (file.size > 10 * 1024 * 1024) {
        alert('Ukuran foto maksimal 10MB');
        return;
      }
      const reader = new FileReader();
      reader.onload = (event) => {
        const img = new Image();
        img.onload = () => {
          const canvas = document.createElement('canvas');
          let width = img.width;
          let height = img.height;
          
          const maxDim = 350;
          if (width > maxDim) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          }
          
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.drawImage(img, 0, 0, width, height);
            const compressedBase64 = canvas.toDataURL('image/jpeg', 0.7);
            setFormData(prev => ({ ...prev, photo: compressedBase64 }));
          } else {
            const base64String = event.target?.result as string;
            setFormData(prev => ({ ...prev, photo: base64String }));
          }
        };
        img.src = event.target?.result as string;
      };
      reader.readAsDataURL(file);
    }
  };

  const ktaPhotoInputRef = React.useRef<HTMLInputElement>(null);

  const handleKtaPhotoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (file.size > 10 * 1024 * 1024) {
        alert('Ukuran foto maksimal 10MB');
        return;
      }
      const reader = new FileReader();
      reader.onload = (event) => {
        const img = new Image();
        img.onload = () => {
          const canvas = document.createElement('canvas');
          let width = img.width;
          let height = img.height;
          
          const maxDim = 350;
          if (width > maxDim) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          }
          
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.drawImage(img, 0, 0, width, height);
            const compressedBase64 = canvas.toDataURL('image/jpeg', 0.7);
            setEditingKtaApp(prev => prev ? ({ ...prev, photo: compressedBase64 }) : null);
          } else {
            const base64String = event.target?.result as string;
            setEditingKtaApp(prev => prev ? ({ ...prev, photo: base64String }) : null);
          }
        };
        img.src = event.target?.result as string;
      };
      reader.readAsDataURL(file);
    }
  };

  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const isDiklatAdmin = (user as any)?.adminType === 'diklat' || user?.email === 'diklat' || user?.email === 'diklat@hwjateng.com' || user?.role === 'admin_diklat';

  const [settings, setSettings] = useState({
    appName: '',
    orgName: '',
    waConfirmation: '628',
    gSheetApiUrl: typeof window !== 'undefined' ? (localStorage.getItem('VITE_GSHEET_API_URL') || import.meta.env.VITE_GSHEET_API_URL || '') : '',
    lastBackup: '-',
    ktaTemplateFront: DEFAULT_LOCAL_KTA_FRONT,
    ktaTemplateBack: DEFAULT_LOCAL_KTA_BACK,
    ktaKetuaNama: 'TAUFIQ',
    ktaKetuaNbm: 'NBM 1015096',
    ktaSekretarisNama: 'MUHAMMAD DZIKRON',
    ktaSekretarisNbm: 'NBM 1029863',
    ktaKotaPenerbit: 'Semarang',
    ktaTandaTanganKetua: '',
    ktaTandaTanganSekretaris: '',
    ktaStempelImage: '',
    trainingTypes: ['Jaya Melati 1', 'Jaya Melati 2', 'Jaya Matahari 1', 'Jaya Matahari 2'] as string[],
    trainingActivities: [] as any[],
    trainingLocations: [] as string[],
    trainingDates: [] as string[],
    upgradeFees: [
      { id: 'sugli', label: 'Dewan Sugli', value: 'Rp 0', note: 'Ajuan + SK via WhatsApp' },
      { id: 'kwarda', label: 'Kwarda', value: 'Rp 0', note: 'Ajuan + SK via WhatsApp' },
      { id: 'jati1', label: 'Jaya Melati 1', value: 'Rp 50.000', note: 'Konfirmasi Bayar' },
      { id: 'jati2', label: 'Jaya Melati 2', value: 'Rp 50.000', note: 'Konfirmasi Bayar' },
      { id: 'jari1', label: 'Jaya Matahari 1', value: 'Rp 50.000', note: 'Konfirmasi Bayar' },
    ],
    assignedTasks: [] as any[]
  });

  const userRolesList = [
    ...(Array.isArray(user?.roles) ? user.roles : []),
    user?.role,
    ...(Array.isArray(user?.pelatihan) ? user.pelatihan : [user?.pelatihan]),
    (user as any)?.golonganPelatih,
    (user as any)?.tingkatan
  ].filter(Boolean).map(r => String(r).toLowerCase().trim());

  const jayaMatahariIdentifiers = [
    'jari1', 'jari2', 'jari 1', 'jari 2',
    'jaya_matahari_1', 'jaya_matahari_2', 'jaya matahari 1', 'jaya matahari 2', 'jaya matahari',
    'pelatih', 'pelatih_nasional', 'pelatih nasional'
  ];

  const isJayaMatahariRole = userRolesList.some(r => 
    jayaMatahariIdentifiers.some(tr => r.includes(tr) || tr.includes(r)) ||
    r.includes('matahari') || r.includes('jari')
  );

  let cachedActsList: any[] = [];
  try {
    const rawLs = localStorage.getItem('hw_settings');
    if (rawLs) {
      const parsedLs = JSON.parse(rawLs);
      if (Array.isArray(parsedLs?.trainingActivities)) {
        cachedActsList = parsedLs.trainingActivities;
      }
    }
  } catch (e) {}

  const rawActsList = [
    ...(Array.isArray(settings?.trainingActivities) ? settings.trainingActivities : []),
    ...cachedActsList,
    ...(Array.isArray((window as any)?.hw_settings?.trainingActivities) ? (window as any).hw_settings.trainingActivities : [])
  ];

  const userEmailStr = safeLower(user?.email).trim();
  const userNameStr = safeLower(user?.namaLengkap || user?.nama || (user as any)?.name).trim();
  const userNbmStr = safeLower((user as any)?.nbm || (user as any)?.noNbm || (user as any)?.ktaNumber || (user as any)?.nomorKTA).trim();

  const isAssignedTrainerInAnyActivity = (Array.isArray(rawActsList) ? rawActsList : []).some((act: any) => {
    if (!act) return false;
    const parseList = (val: any) => {
      if (Array.isArray(val)) return val;
      if (typeof val === 'string' && val.trim()) return val.split(/[,;]/).map((s: string) => s.trim());
      return [];
    };
    const pelatihList = parseList(act.pelatih);
    const asistenList = parseList(act.asistenPelatih);
    const allTrainers = [...pelatihList, ...asistenList].map((s: string) => String(s).toLowerCase().trim());

    return allTrainers.some((t: string) => {
      if (!t) return false;
      if (userNameStr && (t.includes(userNameStr) || userNameStr.includes(t))) return true;
      if (userNbmStr && userNbmStr.length >= 4 && t.includes(userNbmStr)) return true;
      if (userEmailStr && userEmailStr.length >= 4) {
        const emailPrefix = userEmailStr.split('@')[0];
        if (emailPrefix && emailPrefix.length >= 3 && t.includes(emailPrefix)) return true;
      }
      const nameWords = userNameStr.split(/\s+/).filter(w => w.length >= 3);
      if (nameWords.length > 0) {
        const matchingWords = nameWords.filter(w => t.includes(w) || w.includes(t));
        if (nameWords.length >= 2 && matchingWords.length >= 2) return true;
        if (nameWords.length === 1 && matchingWords.length === 1 && nameWords[0].length >= 4) return true;
      }
      return false;
    });
  });

  const isRealAdmin = user?.role === 'admin' || user?.role === 'superadmin' || user?.role === 'sugli' || user?.role === 'kwarda' || isDiklatAdmin;
  const isAppointedJayaMatahariTrainer = !isRealAdmin && isJayaMatahariRole && isAssignedTrainerInAnyActivity;
  const isPelatihOnly = isAppointedJayaMatahariTrainer;
  const isPelatihUser = isRealAdmin || isAppointedJayaMatahariTrainer;

  const [activeTab, setActiveTabState] = useState(() => {
    const tabParam = searchParams.get('tab');
    if (tabParam === 'akun') return 'akun';
    if (isDiklatAdmin || isPelatihOnly) return 'pelatihan';
    if (tabParam === 'pendaftaran' || tabParam === 'upgrade') return 'anggota';
    if (tabParam === 'tugas') return 'pelatihan';
    if (['anggota', 'materi', 'konten', 'admin', 'pengaturan', 'kta', 'pelatihan', 'kegiatan', 'kwarda-ptma'].includes(tabParam || '')) {
      return tabParam!;
    }
    return 'anggota';
  });
  const [searchQuery, setSearchQuery] = useState(() => searchParams.get('search') || '');

  const setActiveTab = (tab: string) => {
    setActiveTabState(tab);
    setSearchParams({ tab });
  };

  useEffect(() => {
    const tab = searchParams.get('tab');
    const search = searchParams.get('search');
    const subtab = searchParams.get('subtab');

    if (isPelatihOnly && activeTab !== 'pelatihan' && activeTab !== 'akun') {
      setActiveTabState('pelatihan');
      return;
    }
    if (isDiklatAdmin && activeTab !== 'pelatihan' && activeTab !== 'akun') {
      setActiveTabState('pelatihan');
      return;
    }

    if (!tab) return;

    if (tab === 'pendaftaran') {
      setActiveTabState('anggota');
      setSelectedFilters(['Pending Verifikasi']);
      if (search) setSearchQuery(search);
    } else if (tab === 'upgrade') {
      setActiveTabState('anggota');
      setSelectedFilters(['Kenaikan Tingkat']);
      setIsUpgradeModalOpen(true);
      if (search) setSearchQuery(search);
    } else if (tab === 'kta') {
      setActiveTabState('kta');
      if (subtab && (subtab === 'summary' || subtab === 'stats' || subtab === 'kwarda' || subtab === 'template')) {
        setActiveKtaSubTab(subtab);
      }
      if (search) {
        setAntreanSearch(search);
        setKtaSearchQuery(search);
      }
    } else if (tab === 'pelatihan') {
      setActiveTabState('pelatihan');
      if (search) setTrainingSearchQuery(search);
    } else if (tab === 'tugas') {
      setActiveTabState('pelatihan');
      if (search) setTrainingSearchQuery(search);
    } else if (['anggota', 'materi', 'konten', 'admin', 'pengaturan', 'kegiatan', 'kwarda-ptma', 'akun'].includes(tab)) {
      if (activeTab !== tab) {
        setActiveTabState(tab);
      }
      if (search) setSearchQuery(search);
    } else {
      setActiveTabState('anggota');
    }
  }, [searchParams, isDiklatAdmin, isPelatihOnly, activeTab]);
  const [selectedFilters, setSelectedFilters] = useState<string[]>(['Semua']);
  const [loading, setLoading] = useState(false);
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
  const [members, setMembers] = useState<any[]>([]);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isUpgradeModalOpen, setIsUpgradeModalOpen] = useState(false);
  const [isNotificationModalOpen, setIsNotificationModalOpen] = useState(false);
  const [notifActiveTab, setNotifActiveTab] = useState<'pendaftaran' | 'upgrade' | 'kta' | 'pelatihan' | 'tugas'>('pendaftaran');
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
    statusKta: 'approved',
    ktaNumber: '',
    jenisKta: 'Reguler'
  });

  const [materiList, setMateriList] = useState<Materi[]>([]);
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
  const [activitiesList, setActivitiesList] = useState<any[]>([]);
  const [activityApplicationsList, setActivityApplicationsList] = useState<any[]>([]);
  const [activityCategoriesList, setActivityCategoriesList] = useState<string[]>(['Rapat HW', 'Silaturahmi', 'Perkemahan', 'Musyawarah']);
  const [newCategoryInput, setNewCategoryInput] = useState('');
  const [activitySubTab, setActivitySubTab] = useState<'kegiatan' | 'jenis' | 'peserta'>('kegiatan');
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
    registrationType: 'internal' as 'internal' | 'external',
    externalLinks: [{ id: '1', label: 'Formulir Pendaftaran', url: '' }]
  });
  const [isSavingActivity, setIsSavingActivity] = useState(false);
  const [selectedActivityForParticipants, setSelectedActivityForParticipants] = useState<string>('semua');
  const [previewActivity, setPreviewActivity] = useState<any | null>(null);
  const [isPreviewActivityModalOpen, setIsPreviewActivityModalOpen] = useState(false);

  const handlePreviewActivity = (act: any) => {
    setPreviewActivity(act);
    setIsPreviewActivityModalOpen(true);
  };

  const activityParticipantCountMap = useMemo(() => {
    const map: Record<string, number> = {};
    if (!activityApplicationsList?.length) return map;
    for (const app of activityApplicationsList) {
      const actId = String(app.activityId || app.activity_id || app.kegiatanId || app.idKegiatan || '').trim().toLowerCase();
      if (actId) {
        map[actId] = (map[actId] || 0) + 1;
        if (actId === 'keg-1') map['keg-silaturahmi-pelatih'] = (map['keg-silaturahmi-pelatih'] || 0) + 1;
        if (actId === 'keg-silaturahmi-pelatih') map['keg-1'] = (map['keg-1'] || 0) + 1;
      }
    }
    return map;
  }, [activityApplicationsList]);

  const displayedActivityApplications = useMemo(() => {
    if (!activityApplicationsList?.length) return [];
    if (selectedActivityForParticipants === 'semua') {
      return sortActivityAppsByDate(activityApplicationsList, true);
    }
    const targetAct = activitiesList.find(a => a.id === selectedActivityForParticipants) || { id: selectedActivityForParticipants };
    const filtered = activityApplicationsList.filter(app => isParticipantOfActivity(app, targetAct));
    return sortActivityAppsByDate(filtered, true);
  }, [activityApplicationsList, selectedActivityForParticipants, activitiesList]);

  const [selectedContentSection, setSelectedContentSection] = useState<string | null>(null);
  const [contents, setContents] = useState<Content[]>([]);
  const [contentList, setContentList] = useState<Content[]>([]);
  const [isContentModalOpen, setIsContentModalOpen] = useState(false);
  const [editingContent, setEditingContent] = useState<Content | null>(null);
  const [selectedLyricsTrack, setSelectedLyricsTrack] = useState<{ title: string; lyrics: string; creator?: string; vocalist?: string } | null>(null);
  const [playlistSearchQuery, setPlaylistSearchQuery] = useState('');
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
        field3: creator || 'Pandu Hizbul Wathan',
        field4: vocalist || 'Paduan Suara HW',
        field5: lyrics,
        judul: title,
        title: title,
        pencipta: creator || 'Pandu Hizbul Wathan',
        creator: creator || 'Pandu Hizbul Wathan',
        vokalis: vocalist || 'Paduan Suara HW',
        vocalist: vocalist || 'Paduan Suara HW',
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
  
  const ktaFrontBg = getSafeKtaFront(settings.ktaTemplateFront);
  const ktaBackBg = getSafeKtaBack(settings.ktaTemplateBack);
  const [isSavingSettings, setIsSavingSettings] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [showAppsScriptGuide, setShowAppsScriptGuide] = useState(false);
  const [copiedScript, setCopiedScript] = useState(false);

  // KTA Management States & Normalization
  const normalizeKtaApp = useCallback((k: any) => {
    if (!k) return k;
    const rawStatus = (k.status || '').toString().trim().toLowerCase();
    let normStatus: 'pending' | 'approved' | 'rejected' = 'pending';
    if (rawStatus === 'approved' || rawStatus === 'aktif' || rawStatus === 'disetujui' || rawStatus === 'sukses' || rawStatus === 'terbit' || rawStatus === 'active') {
      normStatus = 'approved';
    } else if (rawStatus === 'rejected' || rawStatus === 'ditolak') {
      normStatus = 'rejected';
    } else {
      normStatus = 'pending';
    }
    return { ...k, status: normStatus };
  }, []);

  const [ktaAppsRaw, setKtaAppsRaw] = useState<any[]>([]);
  const ktaApps = ktaAppsRaw;
  const setKtaApps = useCallback((data: any | ((prev: any[]) => any[])) => {
    if (typeof data === 'function') {
      setKtaAppsRaw(prev => (data(prev) || []).map(normalizeKtaApp));
    } else {
      setKtaAppsRaw((data || []).map(normalizeKtaApp));
    }
  }, [normalizeKtaApp]);
  const [ktaSearchQuery, setKtaSearchQuery] = useState('');
  const [ktaFilterStatus, setKtaFilterStatus] = useState('Semua');
  const [ktaFilterKwarda, setKtaFilterKwarda] = useState('Semua');
  const [ktaSortBy, setKtaSortBy] = useState<'kwarda' | 'ktaNumber' | 'nama' | 'tanggal' | 'status'>('kwarda');
  const [selectedKwardaModal, setSelectedKwardaModal] = useState<string | null>(null);
  const [kwardaModalSearch, setKwardaModalSearch] = useState('');
  const [rejectId, setRejectId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [isRejectModalOpen, setIsRejectModalOpen] = useState(false);
  const [activeKtaSubTab, setActiveKtaSubTab] = useState<'summary' | 'stats' | 'kwarda' | 'template'>('summary');
  const [editingKtaApp, setEditingKtaApp] = useState<any | null>(null);
  const [isEditKtaModalOpen, setIsEditKtaModalOpen] = useState(false);
  const [editModalSide, setEditModalSide] = useState<'front' | 'back'>('front');
  const [isResequencingKta, setIsResequencingKta] = useState(false);
  const [previewFlipped, setPreviewFlipped] = useState(false);
  const [isViewKtaModalOpen, setIsViewKtaModalOpen] = useState(false);
  const [viewingKtaApp, setViewingKtaApp] = useState<any | null>(null);
  const [flippedAdmin, setFlippedAdmin] = useState(false);
  const [isGeneratingPdfAdmin, setIsGeneratingPdfAdmin] = useState(false);

  // Antrean Verifikasi KTA Filtering & Pagination States
  const [antreanSearch, setAntreanSearch] = useState('');
  const [antreanFilterKwarda, setAntreanFilterKwarda] = useState('Semua');
  const [antreanPage, setAntreanPage] = useState(1);
  const [antreanPageSize, setAntreanPageSize] = useState(10);
  const [isSyncingMemberQueue, setIsSyncingMemberQueue] = useState(false);
  const [isApprovingAllKta, setIsApprovingAllKta] = useState(false);

  const handleDeleteKtaApp = async (id: string, name: string) => {
    if (window.confirm(`Apakah Anda yakin ingin menghapus pengajuan KTA untuk ${name}? Tindakan ini tidak dapat dibatalkan.`)) {
      try {
        setBackgroundProcessingText(`Menghapus pengajuan KTA untuk ${name}...`);
        setKtaApps(prev => prev.filter(k => String(k.id) !== String(id)));
        const res = await sheetsService.deleteKTAApplication(id);
        if (res.success || !res.error) {
          showToast('success', `Berhasil menghapus pengajuan KTA untuk ${name}.`);
        } else {
          showToast('error', 'Gagal menghapus pengajuan: ' + (res.message || 'Error'));
        }
        await fetchData();
      } catch (e: any) {
        console.error(e);
        showToast('error', 'Gagal menghapus pengajuan: ' + (e.message || 'Error'));
      } finally {
        setBackgroundProcessingText(null);
      }
    }
  };

  // Dynamic aggregations for Kwarda & Qabilah
  const kwardaStats = React.useMemo(() => {
    const counts: { [key: string]: { approved: number; pending: number; total: number } } = {};
    
    // Pre-populate with all 35 Kwardas from KWARDA_QABILAH_JATENG (code '01' to '35')
    KWARDA_QABILAH_JATENG.slice(0, 35).forEach(item => {
      counts[item.name] = { approved: 0, pending: 0, total: 0 };
    });

    ktaApps.forEach(app => {
      const matchedKwarda = KWARDA_QABILAH_JATENG.slice(0, 35).find(k => isMatchKwarda(app, k.name));
      if (matchedKwarda && counts[matchedKwarda.name]) {
        if (app.status === 'approved') counts[matchedKwarda.name].approved++;
        else if (app.status === 'pending') counts[matchedKwarda.name].pending++;
        counts[matchedKwarda.name].total++;
      }
    });
    return Object.entries(counts)
      .map(([name, data]) => ({ name, ...data }))
      .sort((a, b) => {
        const itemA = KWARDA_QABILAH_JATENG.find(item => item.name === a.name);
        const itemB = KWARDA_QABILAH_JATENG.find(item => item.name === b.name);
        const codeA = itemA ? parseInt(itemA.code, 10) : 999;
        const codeB = itemB ? parseInt(itemB.code, 10) : 999;
        return codeA - codeB;
      });
  }, [ktaApps]);

  const qabilahStats = React.useMemo(() => {
    const counts: { [key: string]: { approved: number; pending: number; total: number } } = {};
    
    // Pre-populate with all PTMA Qabilahs (code '36' onwards)
    KWARDA_QABILAH_JATENG.slice(35).forEach(item => {
      counts[item.name] = { approved: 0, pending: 0, total: 0 };
    });

    ktaApps.forEach(app => {
      const matchedQabilah = KWARDA_QABILAH_JATENG.slice(35).find(q => isMatchKwarda(app, q.name));
      if (matchedQabilah && counts[matchedQabilah.name]) {
        if (app.status === 'approved') counts[matchedQabilah.name].approved++;
        else if (app.status === 'pending') counts[matchedQabilah.name].pending++;
        counts[matchedQabilah.name].total++;
      }
    });
    return Object.entries(counts)
      .map(([name, data]) => ({ name, ...data }))
      .sort((a, b) => {
        const itemA = KWARDA_QABILAH_JATENG.find(item => item.name === a.name);
        const itemB = KWARDA_QABILAH_JATENG.find(item => item.name === b.name);
        const codeA = itemA ? parseInt(itemA.code, 10) : 999;
        const codeB = itemB ? parseInt(itemB.code, 10) : 999;
        return codeA - codeB;
      });
  }, [ktaApps]);

  // Filtered and Sorted KTA Applications
  const filteredKtaApps = React.useMemo(() => {
    const appsWithNumbers = ensureUniqueKtaNumbers([...(ktaApps || [])]);
    return appsWithNumbers
      .filter(app => {
        const query = safeLower(ktaSearchQuery).trim();
        const matchSearch = !query ||
          safeLower(app?.nama).includes(query) ||
          safeLower(app?.namaLengkap).includes(query) ||
          safeLower(app?.email).includes(query) ||
          safeLower(app?.asalDaerah).includes(query) ||
          safeLower(app?.asalKwarda).includes(query) ||
          safeLower(app?.qabilah).includes(query) ||
          safeLower(app?.ktaNumber).includes(query) ||
          safeLower(app?.nomorKTA).includes(query);

        const matchStatus = ktaFilterStatus === 'Semua' || safeLower(app?.status).trim() === safeLower(ktaFilterStatus).trim();
        const matchKwarda = isMatchKwarda(app, ktaFilterKwarda);

        return matchSearch && matchStatus && matchKwarda;
      })
      .sort((a, b) => {
        if (ktaSortBy === 'kwarda') {
          return compareKtaNumbers(a, b);
        } else if (ktaSortBy === 'ktaNumber') {
          return compareByKtaSequence(a, b);
        } else if (ktaSortBy === 'nama') {
          return (a.nama || a.namaLengkap || '').localeCompare(b.nama || b.namaLengkap || '');
        } else if (ktaSortBy === 'tanggal') {
          const dateA = new Date(a.tanggalAjuan || a.createdAt || 0).getTime();
          const dateB = new Date(b.tanggalAjuan || b.createdAt || 0).getTime();
          return dateB - dateA;
        } else if (ktaSortBy === 'status') {
          return (a.status || '').localeCompare(b.status || '');
        }
        return 0;
      });
  }, [ktaApps, ktaSearchQuery, ktaFilterStatus, ktaFilterKwarda, ktaSortBy]);

  // Unified, Comprehensive Antrean Verifikasi KTA Queue
  // Merges explicit pending KTA applications with all registered members who need KTA verification
  const allPendingKtaQueue = React.useMemo(() => {
    const queueMap = new Map<string, any>();

    // 1. All pending applications from ktaApps
    (ktaApps || []).forEach(k => {
      if (!k || !isValidName(k.nama || k.namaLengkap)) return;
      const s = (k.status || '').toString().trim().toLowerCase();
      if (s === 'pending' || s === 'menunggu' || s === 'diproses' || s === 'belum verifikasi' || s === '') {
        // Check if this application belongs to an already verified member in members state
        const matchedMember = (members || []).find(m => {
          const mEmail = (m.email || '').toLowerCase().trim();
          const kEmail = (k.email || '').toLowerCase().trim();
          const mId = m.id ? String(m.id).toLowerCase() : '';
          const kUserId = k.userId ? String(k.userId).toLowerCase() : '';
          const kId = k.id ? String(k.id).toLowerCase() : '';
          return (mEmail && kEmail && mEmail === kEmail) || (mId && (mId === kUserId || mId === kId));
        });

        // If member is already verified and not pending, skip legacy record
        if (matchedMember && matchedMember.isVerified === true && matchedMember.status !== 'pending' && (matchedMember as any).statusKta !== 'pending') {
          return;
        }

        const detected = detectKtaOrigin(k, matchedMember);
        const key = (k.email || k.id || k.userId || k.nama).toString().toLowerCase().trim();
        queueMap.set(key, {
          ...k,
          asalDaerah: detected.name,
          asalKwarda: detected.name,
          qabilah: k.qabilah || matchedMember?.qabilah || detected.qabilah,
          originType: detected.type,
          isPtma: detected.isPtma,
          kwardaCode: detected.code,
          sourceType: k.sourceType || 'Pengajuan KTA',
          status: 'pending'
        });
      }
    });

    // 2. Scan all members in members state: any member who registered and awaits KTA verification / activation
    (members || []).forEach(m => {
      if (!m || !isValidName(m.namaLengkap || (m as any).nama)) return;
      if (m.role === 'superadmin' || m.role === 'admin') return;

      const s = (m.status || '').toString().trim().toLowerCase();
      const ktaStatus = (m.statusKta || '').toString().trim().toLowerCase();
      const mKta = (m.ktaNumber || m.nomorKTA || '').toString().trim();

      // Only genuine unverified registrants, members with pending status, or members without an official KTA are in the queue
      const isPending = m.isVerified === false || s === 'pending' || s === 'menunggu' || s === 'belum verifikasi' || ktaStatus === 'pending' || !isValidKtaNumberFormat(mKta);

      if (isPending) {
        // Check if member already has an approved KTA application in ktaApps
        const hasApprovedKta = (ktaApps || []).some(k => {
          const kStatus = (k.status || '').toLowerCase().trim();
          if (kStatus !== 'approved' && kStatus !== 'aktif' && kStatus !== 'terbit') return false;
          const kId = k.id ? String(k.id).toLowerCase() : '';
          const kUserId = k.userId ? String(k.userId).toLowerCase() : '';
          const mId = m.id ? String(m.id).toLowerCase() : '';
          const kEmail = k.email ? k.email.toLowerCase().trim() : '';
          const mEmail = m.email ? m.email.toLowerCase().trim() : '';
          return (mId && (mId === kId || mId === kUserId)) || (mEmail && kEmail && mEmail === kEmail);
        });

        if (!hasApprovedKta) {
          const detected = detectKtaOrigin(m);
          const key = (m.email || m.id || m.uid || m.namaLengkap).toString().toLowerCase().trim();
          if (!queueMap.has(key)) {
            queueMap.set(key, {
              id: `kta-member-${m.id || Date.now()}`,
              userId: m.id || m.uid,
              nama: m.namaLengkap || (m as any).nama,
              namaLengkap: m.namaLengkap || (m as any).nama,
              email: m.email || '',
              noWa: m.noHp || (m as any).noWa || '',
              asalDaerah: detected.name,
              asalKwarda: detected.name,
              qabilah: m.qabilah || detected.qabilah,
              originType: detected.type,
              isPtma: detected.isPtma,
              kwardaCode: detected.code,
              tingkatan: m.golongan || (m as any).tingkatan || 'Dewasa',
              tempatLahir: m.tempatLahir || '',
              tanggalLahir: m.tanggalLahir || '',
              jenisKelamin: m.jenisKelamin || 'L',
              alamat: m.alamat || '',
              nbm: (m as any).nbm || '',
              photo: m.photo || '',
              status: 'pending',
              statusPembayaran: m.statusPembayaran || 'Belum Bayar',
              statusAktivasi: 'Belum Aktif',
              ktaNumber: mKta || '',
              nomorKTA: mKta || '',
              jenisKta: (m as any).jenisKta || 'Digital',
              tanggalAjuan: m.createdAt || m.tanggalDaftar || (m as any).tanggal || new Date().toISOString(),
              sourceType: 'Pendaftaran Anggota'
            });
          }
        }
      }
    });

    // Sort by submission date (newest first)
    return Array.from(queueMap.values()).sort((a, b) => {
      const dateA = new Date(a.tanggalAjuan || a.createdAt || 0).getTime();
      const dateB = new Date(b.tanggalAjuan || b.createdAt || 0).getTime();
      return dateB - dateA;
    });
  }, [ktaApps, members]);

  // Filtered & Paginated Antrean KTA
  const filteredAntreanKta = React.useMemo(() => {
    return allPendingKtaQueue.filter(app => {
      const q = safeLower(antreanSearch).trim();
      const matchSearch = !q ||
        safeLower(app?.nama || app?.namaLengkap).includes(q) ||
        safeLower(app?.email).includes(q) ||
        safeLower(app?.noWa).includes(q) ||
        safeLower(app?.asalDaerah).includes(q) ||
        safeLower(app?.asalKwarda).includes(q) ||
        safeLower(app?.qabilah).includes(q);

      const matchKwarda = isMatchKwarda(app, antreanFilterKwarda);
      return matchSearch && matchKwarda;
    });
  }, [allPendingKtaQueue, antreanSearch, antreanFilterKwarda]);

  const totalAntreanPages = Math.max(1, Math.ceil(filteredAntreanKta.length / (antreanPageSize || 10)));

  const paginatedAntreanKta = React.useMemo(() => {
    if (antreanPageSize <= 0) return filteredAntreanKta;
    const start = (antreanPage - 1) * antreanPageSize;
    return filteredAntreanKta.slice(start, start + antreanPageSize);
  }, [filteredAntreanKta, antreanPage, antreanPageSize]);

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
  const [trainingMainTab, setTrainingMainTab] = useState<'manajemen' | 'kelola_jenis'>('manajemen');
  const [trainingSubTab, setTrainingSubTab] = useState<'peserta' | 'presensi' | 'penugasan' | 'penilaian' | 'piagam'>('peserta');

  useEffect(() => {
    if (isPelatihOnly && trainingMainTab !== 'manajemen') {
      setTrainingMainTab('manajemen');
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
    pelatihanAkanDiikuti: 'Jati 1',
    pelatihGolongan: 'Tunas Athfal',
    golonganAnggota: 'Pengenal',
    lokasiPelatihan: '',
    tanggalPelatihan: '',
    biayaPelatihan: 'Rp 50.000',
    rekeningPembiayaan: 'Bank Syariah Indonesia (BSI) 7307427448 a.n. Kwarwil HW Jateng',
    status: 'approved',
    statusPembayaran: 'Lunas'
  });

  // Activity Participant Edit States
  const [editingActivityParticipant, setEditingActivityParticipant] = useState<any | null>(null);
  const [isEditActivityParticipantModalOpen, setIsEditActivityParticipantModalOpen] = useState(false);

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
    gambarUrl: ''
  });

  // Deteksi otomatis anggota ber-role Jaya Matahari 1 (untuk Tim Pelatih) & Jaya Melati 2 (untuk Asisten Pelatih)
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

  // Piagam Certificate Preview Modal
  const [isPiagamModalOpen, setIsPiagamModalOpen] = useState(false);
  const [piagamParticipant, setPiagamParticipant] = useState<any>(null);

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
      alert('Tugas berhasil diberikan!');
      setShowAssignTaskModal(false);
      setAssigningMateri(null);
      setAssignTaskInstruksi('');
      setAssignTaskDeadline('');
    } catch (error) {
      console.error('Gagal memberikan tugas:', error);
      alert('Gagal memberikan tugas.');
    }
  };

  const handleUnassignTask = async (level: string, materiId: string) => {
    if (!confirm('Apakah Anda yakin ingin menarik penugasan ini?')) return;
    try {
      const currentTasks = Array.isArray(settings.assignedTasks) ? settings.assignedTasks : [];
      const updatedTasks = currentTasks.filter(t => !(t.level === level && t.materiId === materiId));
      
      const payload = {
        ...settings,
        assignedTasks: updatedTasks
      };
      
      await sheetsService.saveSettings(payload);
      setSettings(prev => ({ ...prev, assignedTasks: updatedTasks }));
      alert('Penugasan berhasil ditarik.');
      setShowAssignTaskModal(false);
      setAssigningMateri(null);
      setAssignTaskInstruksi('');
      setAssignTaskDeadline('');
    } catch (error) {
      console.error('Gagal menarik tugas:', error);
      alert('Gagal menarik tugas.');
    }
  };

  const allTrainingActivitiesList = useMemo(() => {
    const map = new Map<string, any>();
    (settings.trainingActivities || []).filter(isOnlyTrainingActivity).forEach((a: any) => {
      if (a && a.id) map.set(a.id, a);
    });
    (activitiesList || []).filter(isOnlyTrainingActivity).forEach((a: any) => {
      if (a && a.id) {
        if (map.has(a.id)) {
          map.set(a.id, { ...map.get(a.id), ...a });
        } else {
          map.set(a.id, a);
        }
      }
    });
    return Array.from(map.values()).filter(isOnlyTrainingActivity);
  }, [settings.trainingActivities, activitiesList]);

  const getAvailableTrainingOptions = () => {
    const options: { id: string; name: string; label: string; act?: any; location?: string; date?: string; fee?: string }[] = [];
    const addedNames = new Set<string>();

    // 1. Registered training activities from settings & activitiesList (from "Kelola Jenis Pelatihan")
    allTrainingActivitiesList.forEach((act: any) => {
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

    // 2. Additional training types from settings or defaults
    const types = settings.trainingTypes || ['Jaya Melati 1', 'Jaya Melati 2', 'Jaya Matahari 1', 'Jaya Matahari 2', 'Jati 1', 'Jati 2', 'Jari 1', 'Jari 2'];
    types.forEach((t: string) => {
      if (!addedNames.has(t)) {
        addedNames.add(t);
        options.push({ id: t, name: t, label: t });
      }
    });

    return options;
  };

  const handleAddParticipantTrainingChange = (val: string) => {
    const activeActs = allTrainingActivitiesList.length > 0 ? allTrainingActivitiesList : (settings.trainingActivities || []);
    const matchingAct = activeActs.find((a: any) => 
      a.id === val || a.namaKegiatan === val || a.jenisPelatihan === val || (a.namaKegiatan && a.namaKegiatan.toLowerCase().trim() === val.toLowerCase().trim())
    ) || (activitiesList || []).find((a: any) => 
      a.id === val || a.namaKegiatan === val || a.jenisPelatihan === val
    );

    if (matchingAct) {
      setAddParticipantForm(prev => ({
        ...prev,
        pelatihanAkanDiikuti: matchingAct.namaKegiatan || matchingAct.jenisPelatihan || val,
        lokasiPelatihan: matchingAct.lokasiPelatihan || matchingAct.lokasi || (settings.trainingLocations || [])[0] || 'Pusdiklat HW Jateng',
        tanggalPelatihan: matchingAct.tanggalPelatihan || matchingAct.tanggal || (settings.trainingDates || [])[0] || 'Jadwal Reguler',
        biayaPelatihan: matchingAct.biayaPelatihan || matchingAct.biaya || 'Rp 50.000',
        rekeningPembiayaan: matchingAct.rekeningPembiayaan || matchingAct.rekeningPembayaran || 'Bank Syariah Indonesia (BSI) 7307427448 a.n. Kwarwil HW Jateng'
      }));
    } else {
      setAddParticipantForm(prev => ({
        ...prev,
        pelatihanAkanDiikuti: val,
        lokasiPelatihan: prev.lokasiPelatihan || (settings.trainingLocations || [])[0] || 'Pusdiklat HW Jateng',
        tanggalPelatihan: prev.tanggalPelatihan || (settings.trainingDates || [])[0] || 'Jadwal Reguler',
        biayaPelatihan: prev.biayaPelatihan || 'Rp 50.000'
      }));
    }
  };

  const handleEditParticipantTrainingChange = (val: string) => {
    const activeActs = allTrainingActivitiesList.length > 0 ? allTrainingActivitiesList : (settings.trainingActivities || []);
    const matchingAct = activeActs.find((a: any) => 
      a.id === val || a.namaKegiatan === val || a.jenisPelatihan === val || (a.namaKegiatan && a.namaKegiatan.toLowerCase().trim() === val.toLowerCase().trim())
    ) || (activitiesList || []).find((a: any) => 
      a.id === val || a.namaKegiatan === val || a.jenisPelatihan === val
    );

    if (matchingAct) {
      setEditingTrainingApp((prev: any) => ({
        ...prev,
        pelatihanAkanDiikuti: matchingAct.namaKegiatan || matchingAct.jenisPelatihan || val,
        lokasiPelatihan: matchingAct.lokasiPelatihan || matchingAct.lokasi || 'Kwarda HW Solo',
        tanggalPelatihan: matchingAct.tanggalPelatihan || matchingAct.tanggal || '22 - 23 Agustus dan 11 - 13 September 2026',
        biayaPelatihan: matchingAct.biayaPelatihan || matchingAct.biaya || prev?.biayaPelatihan || 'Rp 550.000',
        rekeningPembiayaan: matchingAct.rekeningPembiayaan || matchingAct.rekeningPembayaran || prev?.rekeningPembiayaan || 'BNI 0282085562 a.n. Laily Purnamawati'
      }));
    } else {
      setEditingTrainingApp((prev: any) => ({
        ...prev,
        pelatihanAkanDiikuti: val,
        lokasiPelatihan: prev?.lokasiPelatihan || 'Kwarda HW Solo',
        tanggalPelatihan: prev?.tanggalPelatihan || '22 - 23 Agustus dan 11 - 13 September 2026',
        biayaPelatihan: prev?.biayaPelatihan || 'Rp 550.000'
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
      alert('Silakan pilih anggota dari daftar terlebih dahulu.');
      return;
    }

    const nama = addParticipantMode === 'select' ? (member?.namaLengkap || member?.nama || addParticipantForm.nama) : addParticipantForm.nama;
    if (!nama.trim()) {
      alert('Nama lengkap peserta wajib diisi.');
      return;
    }

    // Auto-detect from ktaApps if member profile missing details
    const matchingKta = ktaApps.find(k => 
      (member && k.userId && String(k.userId) === String(member.id)) ||
      (member && k.email && member.email && String(k.email).toLowerCase().trim() === String(member.email).toLowerCase().trim()) ||
      (member && k.noWa && member.noHp && String(k.noWa).replace(/[^0-9]/g, '') === String(member.noHp).replace(/[^0-9]/g, '')) ||
      (member && k.nama && member.namaLengkap && String(k.nama).toLowerCase().trim() === String(member.namaLengkap).toLowerCase().trim())
    );

    const finalNbm = addParticipantForm.nbm || member?.nbm || (member as any)?.noNbm || matchingKta?.nbm || matchingKta?.ktaNumber || matchingKta?.nomorKTA || member?.ktaNumber || member?.nomorKTA || '';
    const finalTempatLahir = addParticipantForm.tempatLahir || member?.tempatLahir || matchingKta?.tempatLahir || '';
    const finalTanggalLahir = addParticipantForm.tanggalLahir || member?.tanggalLahir || matchingKta?.tanggalLahir || '';
    const finalJkRaw = addParticipantForm.jenisKelamin || member?.jenisKelamin || matchingKta?.jenisKelamin || 'L';
    const finalJenisKelamin = (finalJkRaw === 'Perempuan' || finalJkRaw === 'P') ? 'P' : 'L';
    const finalPhoto = addParticipantForm.photo || member?.photo || matchingKta?.photo || '';
    const finalAsalDaerah = addParticipantForm.asalDaerah || member?.asalKwarda || matchingKta?.asalDaerah || '';
    const finalQabilah = addParticipantForm.qabilah || member?.qabilah || matchingKta?.qabilah || '';
    const finalNoWa = addParticipantForm.noWa || member?.noHp || matchingKta?.noWa || '';
    const finalEmail = addParticipantForm.email || member?.email || matchingKta?.email || '';

    try {
      setIsSubmittingAddParticipant(true);
      
      const payload = {
        id: `training-${Date.now()}`,
        userId: member?.id || matchingKta?.userId || `user-manual-${Date.now()}`,
        nama: nama,
        nbm: finalNbm,
        noWa: finalNoWa,
        email: finalEmail,
        sosmed: member?.sosmed || matchingKta?.sosmed || '',
        golonganAnggota: addParticipantForm.golonganAnggota || member?.golongan || 'Pengenal',
        tingkatan: addParticipantForm.golonganAnggota || member?.golongan || 'Pengenal',
        pelatihGolongan: addParticipantForm.pelatihGolongan || addParticipantPelatihGolongan,
        asalDaerah: finalAsalDaerah,
        pelatihanAkanDiikuti: addParticipantForm.pelatihanAkanDiikuti || addParticipantLevel,
        lokasiPelatihan: addParticipantForm.lokasiPelatihan || addParticipantLokasi || (Array.isArray(settings.trainingLocations) && settings.trainingLocations[0]) || 'Pusdiklat HW Jateng',
        tanggalPelatihan: addParticipantForm.tanggalPelatihan || addParticipantTanggal || (Array.isArray(settings.trainingDates) && settings.trainingDates[0]) || 'Jadwal Reguler',
        biayaPelatihan: addParticipantForm.biayaPelatihan || 'Rp 50.000',
        rekeningPembiayaan: addParticipantForm.rekeningPembiayaan || 'Bank Syariah Indonesia (BSI) 7307427448 a.n. Kwarwil HW Jateng',
        tempatLahir: finalTempatLahir,
        tanggalLahir: finalTanggalLahir,
        jenisKelamin: finalJenisKelamin,
        qabilah: finalQabilah,
        pendidikan: addParticipantForm.pendidikan || member?.pendidikan || matchingKta?.pendidikan || '',
        photo: finalPhoto,
        status: addParticipantForm.status || 'approved',
        statusPembayaran: addParticipantForm.statusPembayaran || 'Lunas',
        agreeChecked: true,
        tanggalAjuan: new Date().toISOString()
      };

      const res = await sheetsService.saveTrainingApplicationAndSyncMember(payload);
      if (res.success || res.application || res.id) {
        const savedApp = res.application || payload;
        
        // Optimistic UI update so table immediately reflects the newly added participant
        setTrainingApps(prev => {
          const filtered = prev.filter(x => x && x.id !== savedApp.id);
          return [savedApp, ...filtered];
        });

        // Also update members list optimistically so new participant is immediately listed in members data
        setMembers(prev => {
          const isApprovedOrLunas = payload.status === 'approved' || payload.statusPembayaran === 'Lunas';
          const existingIdx = prev.findIndex(m => 
            (m.id && String(m.id) === String(payload.userId)) ||
            (m.email && payload.email && m.email.trim().toLowerCase() === payload.email.trim().toLowerCase()) ||
            (m.namaLengkap && payload.nama && m.namaLengkap.trim().toLowerCase() === payload.nama.trim().toLowerCase())
          );
          if (existingIdx >= 0) {
            const updated = [...prev];
            const m = updated[existingIdx];
            const pelList = Array.isArray(m.pelatihan) ? [...m.pelatihan] : [];
            if (payload.pelatihanAkanDiikuti && !pelList.includes(payload.pelatihanAkanDiikuti)) {
              pelList.push(payload.pelatihanAkanDiikuti);
            }
            updated[existingIdx] = {
              ...m,
              namaLengkap: payload.nama || m.namaLengkap,
              noHp: payload.noWa || m.noHp,
              email: payload.email || m.email,
              pelatihan: pelList,
              statusPembayaran: payload.statusPembayaran || (isApprovedOrLunas ? 'Lunas' : (m.statusPembayaran || 'Belum Bayar')),
              statusAktivasi: isApprovedOrLunas ? 'Aktif' : (m.statusAktivasi || 'Belum Aktif'),
              isVerified: isApprovedOrLunas ? true : m.isVerified
            };
            return updated;
          } else {
            const newM = {
              id: payload.userId || `user-manual-${Date.now()}`,
              namaLengkap: payload.nama,
              email: payload.email || '',
              noHp: payload.noWa || '',
              nbm: payload.nbm || '',
              tempatLahir: payload.tempatLahir || '',
              tanggalLahir: payload.tanggalLahir || '',
              jenisKelamin: payload.jenisKelamin || 'L',
              qabilah: payload.qabilah || '',
              asalKwarda: payload.asalDaerah || '',
              golongan: payload.golonganAnggota || 'Pengenal',
              pelatihan: payload.pelatihanAkanDiikuti ? [payload.pelatihanAkanDiikuti] : [],
              statusPembayaran: payload.statusPembayaran || (isApprovedOrLunas ? 'Lunas' : 'Belum Bayar'),
              statusAktivasi: isApprovedOrLunas ? 'Aktif' : 'Belum Aktif',
              isVerified: isApprovedOrLunas,
              statusKTA: 'Diproses',
              createdAt: new Date().toISOString()
            };
            return [newM, ...prev];
          }
        });

        alert('Berhasil mendaftarkan peserta ke pelatihan!');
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
        alert(res.message || 'Gagal mendaftarkan peserta.');
      }
    } catch (err: any) {
      console.error(err);
      alert(err.message || 'Gagal mendaftarkan peserta.');
    } finally {
      setIsSubmittingAddParticipant(false);
    }
  };

  const handleApproveKTA = async (appId: string) => {
    try {
      const nowIso = new Date().toISOString();
      const targetApp = (allPendingKtaQueue && allPendingKtaQueue.find(k => String(k.id) === String(appId) || (k.userId && String(k.userId) === String(appId))))
        || ktaApps.find(k => String(k.id) === String(appId) || (k.userId && String(k.userId) === String(appId)));
      const rawKta = (targetApp?.nomorKTA || targetApp?.ktaNumber || '').trim();
      const fallbackKtaNum = isValidKtaNumberFormat(rawKta)
        ? rawKta
        : generateNextKtaForRegion(targetApp?.asalDaerah || targetApp?.asalKwarda, targetApp?.qabilah, [...(ktaApps || []), ...(members || [])]);

      // 1. Optimistic instant local state update (0ms delay)
      setKtaApps(prev => {
        const found = prev.some(k => String(k.id) === String(appId) || (k.userId && String(k.userId) === String(appId)));
        if (found) {
          return prev.map(k => {
            if (String(k.id) === String(appId) || (k.userId && String(k.userId) === String(appId))) {
              return {
                ...k,
                status: 'approved',
                verifiedAt: nowIso,
                nomorKTA: k.nomorKTA || k.ktaNumber || fallbackKtaNum,
                ktaNumber: k.ktaNumber || k.nomorKTA || fallbackKtaNum
              };
            }
            return k;
          });
        } else if (targetApp) {
          return [
            {
              ...targetApp,
              status: 'approved',
              verifiedAt: nowIso,
              nomorKTA: targetApp.nomorKTA || targetApp.ktaNumber || fallbackKtaNum,
              ktaNumber: targetApp.ktaNumber || targetApp.nomorKTA || fallbackKtaNum
            },
            ...prev
          ];
        }
        return prev;
      });

      if (targetApp) {
        setMembers(prev => prev.map(m => {
          if ((targetApp.userId && String(m.id) === String(targetApp.userId)) ||
              (targetApp.email && m.email && m.email.trim().toLowerCase() === targetApp.email.trim().toLowerCase()) ||
              (targetApp.nama && (m.namaLengkap === targetApp.nama || m.nama === targetApp.nama))) {
            return {
              ...m,
              isVerified: true,
              status: 'approved',
              statusKta: 'approved',
              statusAktivasi: 'Aktif',
              ktaNumber: m.ktaNumber || targetApp.ktaNumber || fallbackKtaNum,
              nomorKTA: m.nomorKTA || targetApp.nomorKTA || fallbackKtaNum,
              verifiedAt: nowIso
            };
          }
          return m;
        }));
      }

      showToast('success', `Pengajuan KTA ${targetApp?.nama || 'Anggota'} berhasil disetujui!`);

      // 2. Perform backend synchronization non-blockingly in background
      (async () => {
        await sheetsService.updateKTAStatus(appId, 'approved', fallbackKtaNum, undefined, targetApp);
        const [ktaData, membersData] = await Promise.all([
          sheetsService.getKTAApplications(),
          sheetsService.getMembers()
        ]);
        if (ktaData?.length) setKtaApps(ktaData);
        if (membersData?.length) setMembers(membersData);
      })().catch(err => console.warn('Background KTA approve sync warning:', err));

    } catch (e: any) {
      console.error(e);
      showToast('error', 'Gagal menyetujui KTA: ' + (e.message || 'Cek koneksi'));
    }
  };

  const handleApproveAllKTA = async () => {
    const pendingCount = allPendingKtaQueue.length;
    if (pendingCount === 0) {
      showToast('info', 'Tidak ada antrean pendaftar KTA yang menunggu verifikasi.');
      return;
    }

    setIsApprovingAllKta(true);
    setBackgroundProcessingText(`Memproses persetujuan massal ${pendingCount} KTA...`);

    try {
      const nowIso = new Date().toISOString();
      const res = await sheetsService.bulkApproveKTA(allPendingKtaQueue);

      if (res && res.success) {
        const approvedResults = res.results || [];

        // 1. Optimistic instant state update for KTA applications
        let nextKtas: any[] = [];
        setKtaApps(prev => {
          const prevMap = new Map<string, any>();
          prev.forEach(k => prevMap.set(String(k.id), k));
          approvedResults.forEach((k: any) => prevMap.set(String(k.id), k));
          nextKtas = Array.from(prevMap.values());
          return nextKtas;
        });

        // 2. Optimistic instant state update for Members
        let nextMembers: any[] = [];
        setMembers(prev => {
          const memberMap = new Map<string, any>();
          prev.forEach(m => memberMap.set(String(m.id || m.uid), m));

          approvedResults.forEach((k: any) => {
            const key = String(k.userId || k.id);
            const ex = memberMap.get(key);
            if (ex) {
              memberMap.set(key, {
                ...ex,
                isVerified: true,
                status: 'approved',
                statusKta: 'approved',
                statusAktivasi: 'Aktif',
                statusPembayaran: 'Lunas',
                asalDaerah: k.asalDaerah || ex.asalDaerah || 'Kabupaten Pemalang',
                asalKwarda: k.asalKwarda || ex.asalKwarda || 'Kabupaten Pemalang',
                kwarda: k.asalKwarda || ex.kwarda || 'Kabupaten Pemalang',
                qabilah: k.qabilah || ex.qabilah || 'Qabilah Pemalang',
                nomorKTA: k.nomorKTA,
                ktaNumber: k.ktaNumber,
                verifiedAt: k.verifiedAt || nowIso
              });
            } else {
              const emailNorm = (k.email || '').toLowerCase().trim();
              if (emailNorm) {
                for (const [mid, mv] of memberMap.entries()) {
                  if (mv.email && mv.email.toLowerCase().trim() === emailNorm) {
                    memberMap.set(mid, {
                      ...mv,
                      isVerified: true,
                      status: 'approved',
                      statusKta: 'approved',
                      statusAktivasi: 'Aktif',
                      statusPembayaran: 'Lunas',
                      asalDaerah: k.asalDaerah || mv.asalDaerah || 'Kabupaten Pemalang',
                      asalKwarda: k.asalKwarda || mv.asalKwarda || 'Kabupaten Pemalang',
                      kwarda: k.asalKwarda || mv.kwarda || 'Kabupaten Pemalang',
                      qabilah: k.qabilah || mv.qabilah || 'Qabilah Pemalang',
                      nomorKTA: k.nomorKTA,
                      ktaNumber: k.ktaNumber,
                      verifiedAt: k.verifiedAt || nowIso
                    });
                    break;
                  }
                }
              }
            }
          });

          nextMembers = Array.from(memberMap.values());
          return nextMembers;
        });

        // 3. Save overrides to local storage and invalidate module cache
        try {
          const editsRaw = localStorage.getItem('member_custom_edits');
          const edits = editsRaw ? JSON.parse(editsRaw) : {};
          approvedResults.forEach((k: any) => {
            const uId = String(k.userId || k.id);
            const uEmail = (k.email || '').toLowerCase().trim();
            const uName = (k.nama || k.namaLengkap || '').toLowerCase().trim();
            const payload = {
              isVerified: true,
              status: 'approved',
              statusKta: 'approved',
              statusAktivasi: 'Aktif',
              statusPembayaran: 'Lunas',
              asalDaerah: k.asalDaerah || 'Kabupaten Pemalang',
              asalKwarda: k.asalKwarda || 'Kabupaten Pemalang',
              kwarda: k.asalKwarda || 'Kabupaten Pemalang',
              qabilah: k.qabilah || 'Qabilah Pemalang',
              nomorKTA: k.nomorKTA,
              ktaNumber: k.ktaNumber,
              verifiedAt: k.verifiedAt || nowIso
            };
            if (uId) edits[uId] = { ...(edits[uId] || {}), ...payload };
            if (uEmail) edits[uEmail] = { ...(edits[uEmail] || {}), ...payload };
            if (uName) edits[uName] = { ...(edits[uName] || {}), ...payload };
          });
          safeStorageSet('member_custom_edits', edits);
          safeStorageSet('kta_applications', nextKtas);
          safeStorageSet('mock_members', nextMembers);
        } catch (e) {}

        invalidateMasterMembersCache();

        showToast('success', `Berhasil menyetujui ${res.approvedCount || pendingCount} pengajuan KTA! Semua pendaftar kini resmi aktif.`);

        // Synchronize and refresh in background
        await sheetsService.getKTAApplications(true).then(refreshedKtas => {
          if (refreshedKtas && refreshedKtas.length > 0) setKtaApps(refreshedKtas);
        }).catch(() => {});
        await sheetsService.getMembers().then(refreshedMembers => {
          if (refreshedMembers && refreshedMembers.length > 0) setMembers(refreshedMembers);
        }).catch(() => {});
      } else {
        throw new Error(res?.message || 'Gagal memproses persetujuan massal');
      }
    } catch (err: any) {
      console.error('Approve all KTA error:', err);
      showToast('error', `Gagal memproses persetujuan massal: ${err.message || 'Error'}`);
    } finally {
      setIsApprovingAllKta(false);
      setBackgroundProcessingText('');
    }
  };

  const handleSyncAllMemberRegistrationsToKta = async () => {
    try {
      setIsSyncingMemberQueue(true);
      setBackgroundProcessingText('Menyinkronkan data pendaftar anggota ke Antrean KTA...');

      const existingKtas = [...ktaApps];
      const existingMap = new Map<string, any>();
      existingKtas.forEach(k => {
        const key = (k.email || k.id || k.userId || k.nama).toString().toLowerCase().trim();
        existingMap.set(key, k);
      });

      let addedCount = 0;
      allPendingKtaQueue.forEach(pendingItem => {
        const key = (pendingItem.email || pendingItem.id || pendingItem.userId || pendingItem.nama).toString().toLowerCase().trim();
        if (!existingMap.has(key)) {
          existingMap.set(key, pendingItem);
          addedCount++;
        }
      });

      const updatedKtas = ensureUniqueKtaNumbers(Array.from(existingMap.values()));
      safeStorageSet('kta_applications', updatedKtas);
      setKtaApps(updatedKtas);

      showToast('success', `Sinkronisasi berhasil! ${allPendingKtaQueue.length} pendaftar KTA kini ada di Antrean Verifikasi.`);
    } catch (e: any) {
      showToast('error', 'Gagal menyinkronkan: ' + (e.message || 'Terjadi kesalahan'));
    } finally {
      setIsSyncingMemberQueue(false);
      setBackgroundProcessingText(null);
    }
  };

  const handleOpenRejectKTA = (appId: string) => {
    setRejectId(appId);
    setRejectReason('');
    setIsRejectModalOpen(true);
  };

  const handleRejectKTA = async () => {
    if (!rejectId) return;
    try {
      const curId = rejectId;
      const curReason = rejectReason;

      // 1. Optimistic update
      setKtaApps(prev => {
        const exists = prev.some(k => String(k.id) === String(curId) || (k.userId && String(k.userId) === String(curId)));
        if (exists) {
          return prev.map(k => (String(k.id) === String(curId) || (k.userId && String(k.userId) === String(curId))) ? { ...k, status: 'rejected', remark: curReason } : k);
        }
        const targetApp = allPendingKtaQueue.find(k => String(k.id) === String(curId) || (k.userId && String(k.userId) === String(curId)));
        if (targetApp) {
          return [{ ...targetApp, status: 'rejected', remark: curReason }, ...prev];
        }
        return prev;
      });

      setMembers(prev => prev.map(m => {
        if (String(m.id) === String(curId) || String(m.uid) === String(curId) || `kta-member-${m.id}` === String(curId)) {
          return { ...m, status: 'rejected', statusKta: 'rejected' };
        }
        return m;
      }));
      setIsRejectModalOpen(false);
      setRejectId(null);
      setRejectReason('');
      showToast('success', 'Pengajuan KTA berhasil ditolak.');

      // 2. Background sync
      (async () => {
        await sheetsService.updateKTAStatus(curId, 'rejected', curReason);
        const [ktaData, membersData] = await Promise.all([
          sheetsService.getKTAApplications(),
          sheetsService.getMembers()
        ]);
        if (ktaData?.length) setKtaApps(ktaData);
        if (membersData?.length) setMembers(membersData);
      })().catch(err => console.warn('Background KTA reject sync warning:', err));

    } catch (e: any) {
      console.error(e);
      alert('Gagal menolak KTA: ' + (e.message || 'Cek koneksi'));
    }
  };

  const handleSaveEditKTA = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingKtaApp) return;
    try {
      const rawRoles = parseRolesField(editingKtaApp.roles, editingKtaApp.role || editingKtaApp.tingkatan);
      const rawPelatihan = editingKtaApp.pelatihan || [];
      const synced = syncRolesAndPelatihan(rawRoles, rawPelatihan, editingKtaApp.role, true);

      const appToSave = {
        ...editingKtaApp,
        role: synced.primaryRole,
        roles: synced.roles,
        pelatihan: synced.pelatihan,
        nama: (editingKtaApp.nama || editingKtaApp.namaLengkap || '').trim(),
        namaLengkap: (editingKtaApp.nama || editingKtaApp.namaLengkap || '').trim(),
        ktaNumber: (editingKtaApp.ktaNumber || editingKtaApp.nomorKTA || '').trim(),
        nomorKTA: (editingKtaApp.ktaNumber || editingKtaApp.nomorKTA || '').trim(),
        tempatLahir: (editingKtaApp.tempatLahir || '').trim(),
        tanggalLahir: (editingKtaApp.tanggalLahir || '').trim(),
        asalDaerah: (editingKtaApp.asalDaerah || editingKtaApp.asalKwarda || '').trim(),
        asalKwarda: (editingKtaApp.asalDaerah || editingKtaApp.asalKwarda || '').trim(),
        qabilah: (editingKtaApp.qabilah || '').trim(),
        tingkatan: editingKtaApp.tingkatan || editingKtaApp.golongan || 'Pandu Pengenal',
        golongan: editingKtaApp.tingkatan || editingKtaApp.golongan || 'Pandu Pengenal',
        alamat: (editingKtaApp.alamat || '').trim(),
        jenisKta: editingKtaApp.jenisKta || 'Digital',
        jenisKelamin: editingKtaApp.jenisKelamin || 'Laki-laki',
        noWa: (editingKtaApp.noWa || editingKtaApp.noHp || '').trim(),
        noHp: (editingKtaApp.noWa || editingKtaApp.noHp || '').trim(),
        email: (editingKtaApp.email || '').trim(),
        status: editingKtaApp.status || 'approved',
        photo: editingKtaApp.photo || editingKtaApp.foto || '',
        foto: editingKtaApp.photo || editingKtaApp.foto || '',
        nbm: (editingKtaApp.nbm || '').trim(),
        remark: (editingKtaApp.remark || editingKtaApp.rejectionReason || '').trim(),
        rejectionReason: (editingKtaApp.remark || editingKtaApp.rejectionReason || '').trim(),
        updatedAt: new Date().toISOString()
      };

      // 1. Optimistic update
      setKtaApps(prev => prev.map(k => String(k.id) === String(appToSave.id) ? appToSave : k));
      setIsEditKtaModalOpen(false);
      setEditingKtaApp(null);
      showToast('success', `Data KTA untuk ${appToSave.nama} berhasil diperbarui!`);

      // 2. Background save & sync
      (async () => {
        setBackgroundProcessingText('Menyimpan revisi data KTA di latar belakang...');
        try {
          await Promise.all([
            sheetsService.saveKTAApplication(appToSave).catch(err => console.error("Sync sheets KTA error:", err)),
            firestoreService.saveKTAApplication(appToSave).catch(err => console.error("Sync firestore KTA error:", err))
          ]);

          if (appToSave.email || appToSave.userId || appToSave.ktaNumber) {
            const matchingMember = members.find(m => 
              (appToSave.userId && m.id === appToSave.userId) || 
              (m.email && appToSave.email && m.email.toLowerCase().trim() === appToSave.email.toLowerCase().trim()) ||
              (appToSave.ktaNumber && (m.ktaNumber === appToSave.ktaNumber || m.nomorKTA === appToSave.ktaNumber))
            );
            if (matchingMember) {
              const updatedMember = {
                ...matchingMember,
                namaLengkap: appToSave.nama,
                nama: appToSave.nama,
                tempatLahir: appToSave.tempatLahir,
                tanggalLahir: appToSave.tanggalLahir,
                asalKwarda: appToSave.asalDaerah,
                qabilah: appToSave.qabilah,
                tingkatan: appToSave.tingkatan,
                golongan: appToSave.tingkatan,
                alamat: appToSave.alamat,
                jenisKelamin: appToSave.jenisKelamin,
                ktaNumber: appToSave.ktaNumber,
                nomorKTA: appToSave.ktaNumber,
                noHp: appToSave.noWa,
                noWa: appToSave.noWa,
                role: synced.primaryRole,
                roles: synced.roles,
                activeRole: synced.primaryRole,
                pelatihan: synced.pelatihan,
                isVerified: appToSave.status === 'approved',
                statusAktivasi: appToSave.status === 'approved' ? 'Aktif' : (matchingMember.statusAktivasi || 'Belum Aktif'),
                statusPembayaran: appToSave.status === 'approved' ? 'Lunas' : (matchingMember.statusPembayaran || 'Belum Bayar'),
                ...(appToSave.photo ? { photo: appToSave.photo, foto: appToSave.photo } : {})
              };

              // Persist locally in member_custom_edits
              try {
                const stored = localStorage.getItem('member_custom_edits') || '{}';
                const parsed = JSON.parse(stored);
                const idStr = String(updatedMember.id || '').trim();
                const idClean = idStr.replace(/^user-/, '');
                if (idStr) parsed[idStr] = updatedMember;
                if (idClean) parsed[idClean] = updatedMember;
                if (idClean) parsed[`user-${idClean}`] = updatedMember;
                if (updatedMember.email) parsed[updatedMember.email.toLowerCase().trim()] = updatedMember;
                if (updatedMember.ktaNumber) parsed[updatedMember.ktaNumber.trim()] = updatedMember;
                if (updatedMember.nomorKTA) parsed[updatedMember.nomorKTA.trim()] = updatedMember;
                localStorage.setItem('member_custom_edits', JSON.stringify(parsed));
              } catch (e) {}

              try {
                const storedMock = localStorage.getItem('mock_members');
                if (storedMock) {
                  let list = JSON.parse(storedMock);
                  if (Array.isArray(list)) {
                    const idx = list.findIndex((mem: any) => mem.id === updatedMember.id || (mem.email && updatedMember.email && mem.email.toLowerCase().trim() === updatedMember.email.toLowerCase().trim()));
                    if (idx >= 0) {
                      list[idx] = { ...list[idx], ...updatedMember };
                    } else {
                      list.unshift(updatedMember);
                    }
                    localStorage.setItem('mock_members', JSON.stringify(list));
                  }
                }
              } catch (e) {}

              // Update state optimistically
              setMembers(prev => prev.map(m => (m.id === updatedMember.id || (m.email && updatedMember.email && m.email.toLowerCase().trim() === updatedMember.email.toLowerCase().trim())) ? updatedMember : m));

              if (user && (user.id === updatedMember.id || (user.email && updatedMember.email && user.email.toLowerCase().trim() === updatedMember.email.toLowerCase().trim()))) {
                useAuthStore.getState().updateUser(updatedMember as Partial<User>);
              }

              await Promise.all([
                sheetsService.saveMember(updatedMember).catch(err => console.error("Sync member error:", err)),
                firestoreService.saveMember(updatedMember as User).catch(err => console.error("Sync firestore member error:", err))
              ]);
            }
          }
          const [ktaData, membersData] = await Promise.all([
            sheetsService.getKTAApplications(),
            sheetsService.getMembers()
          ]);
          if (ktaData?.length) setKtaApps(ktaData);
          if (membersData?.length) setMembers(membersData);
        } finally {
          setBackgroundProcessingText(null);
        }
      })().catch(err => console.warn('Background edit KTA sync warning:', err));

    } catch (err: any) {
      console.error(err);
      showToast('error', 'Gagal memperbarui data KTA: ' + (err.message || 'Cek koneksi'));
    }
  };

  const handleResequenceKTAs = async (specificKwardaName?: string) => {
    const confirmMsg = specificKwardaName
      ? `Apakah Anda yakin ingin merapikan dan menggeser urutan nomor KTA untuk ${specificKwardaName}?\n\nSemua nomor urut anggota akan dibuat berurutan rapat tanpa loncat (11.XX.0001, 11.XX.0002, ...) dan data dobel akan dibersihkan.`
      : "Apakah Anda yakin ingin merapikan dan menggeser urutan nomor KTA di seluruh Kwarda dan Qabilah PTMA?\n\nProses ini akan menggeser nomor urut KTA di tiap Kwarda/Qabilah sehingga semua nomor urut anggota lengkap berurutan dari yang terkecil (11.XX.0001, 11.XX.0002, 11.XX.0003...) tanpa ada nomor yang loncat dan tanpa data dobel.";

    if (!window.confirm(confirmMsg)) {
      return;
    }

    try {
      setIsResequencingKta(true);
      setBackgroundProcessingText(specificKwardaName ? `Merapikan nomor KTA ${specificKwardaName}...` : "Merapikan nomor KTA seluruh Kwarda & Qabilah...");

      // 1. Deduplicate and resequence KTA applications
      const resequencedKtas = ensureUniqueKtaNumbers([...ktaApps]);
      
      // Update members so their ktaNumber matches the newly resequenced KTA numbers
      const updatedMembers = members.map(m => {
        const matched = resequencedKtas.find(k => 
          (k.email && m.email && k.email.toLowerCase().trim() === m.email.toLowerCase().trim()) ||
          (k.userId && m.id && String(k.userId) === String(m.id)) ||
          (k.id && m.id && String(k.id) === String(m.id))
        );
        if (matched) {
          return {
            ...m,
            ktaNumber: matched.ktaNumber,
            nomorKTA: matched.nomorKTA,
            isVerified: matched.isVerified ?? m.isVerified,
            statusAktivasi: matched.statusAktivasi ?? m.statusAktivasi
          };
        }
        return m;
      });
      const resequencedMembers = ensureUniqueKtaNumbers(updatedMembers);

      setKtaApps(resequencedKtas);
      setMembers(resequencedMembers);

      safeStorageSet('kta_applications', resequencedKtas);
      safeStorageSet('mock_members', resequencedMembers);

      // 2. Sync to Firestore in background
      const synced = await firestoreService.resequenceAndSaveAllKTAs();
      if (synced && synced.length > 0) {
        setKtaApps(synced);
      }

      showToast('success', specificKwardaName 
        ? `Berhasil merapikan nomor KTA untuk ${specificKwardaName}!` 
        : "Berhasil merapikan dan menggeser nomor KTA seluruh Kwarda & Qabilah! Nomor urut kini rapat berurutan.");
    } catch (err: any) {
      console.error("Gagal merapikan nomor KTA:", err);
      showToast('error', "Gagal merapikan nomor KTA: " + (err?.message || "Terjadi kesalahan"));
    } finally {
      setIsResequencingKta(false);
      setBackgroundProcessingText(null);
    }
  };

  const handleSaveAsPdfAdmin = async () => {
    if (!viewingKtaApp || isGeneratingPdfAdmin) return;
    try {
      setIsGeneratingPdfAdmin(true);
      await printKtaAsPdf({
        application: viewingKtaApp,
        settings
      });
    } catch (err: any) {
      console.error('Error in Save As PDF Admin:', err);
      handleDownloadPdfDirectAdmin();
    } finally {
      setIsGeneratingPdfAdmin(false);
    }
  };

  const handleDownloadPdfDirectAdmin = async () => {
    if (!viewingKtaApp || isGeneratingPdfAdmin) return;
    setIsGeneratingPdfAdmin(true);
    try {
      await downloadKtaPdfBlob({
        application: viewingKtaApp,
        settings
      });
    } catch (err: any) {
      console.error('Error downloading KTA PDF:', err);
      alert('Gagal mengunduh KTA PDF: ' + (err?.message || 'Silakan coba tombol Save As PDF.'));
    } finally {
      setIsGeneratingPdfAdmin(false);
    }
  };

  const handleRejectMember = async (m: any) => {
    if (!window.confirm(`Apakah Anda yakin ingin menolak & menghapus pendaftaran anggota ${m.namaLengkap || 'ini'}?`)) return;
    try {
      // 1. Optimistic instant local removal
      setMembers(prev => prev.filter(mem => mem.id !== m.id));
      alert(`Pendaftaran ${m.namaLengkap || 'Anggota'} telah ditolak & dihapus dari antrean.`);

      // 2. Background delete & refresh
      (async () => {
        await sheetsService.deleteMember(m.id);
        const refreshed = await sheetsService.getMembers();
        if (refreshed?.length) setMembers(refreshed);
      })().catch(err => console.warn('Background delete member warning:', err));
    } catch (err: any) {
      console.error(err);
      alert('Gagal menolak pendaftaran: ' + (err.message || 'Error'));
    }
  };

  const handleApproveUpgrade = async (m: any, roleToApprove: string) => {
    try {
      let currentRoles: string[] = [];
      if (Array.isArray(m.roles)) {
        currentRoles = [...m.roles];
      } else if (m.role) {
        if (typeof m.role === 'string' && m.role.startsWith('[')) {
          try { currentRoles = JSON.parse(m.role); } catch { currentRoles = [m.role]; }
        } else {
          currentRoles = String(m.role).split(',').map((s: string) => s.trim()).filter(Boolean);
        }
      }
      if (!currentRoles.includes(roleToApprove)) {
        currentRoles.push(roleToApprove);
      }
      const synced = syncRolesAndPelatihan(currentRoles, m.pelatihan || [], roleToApprove, true);
      const remainingRequests = (Array.isArray(m.upgradeRequests) ? m.upgradeRequests : []).filter((r: string) => r !== roleToApprove);
      const updatedMember = {
        ...m,
        role: synced.primaryRole,
        roles: synced.roles,
        pelatihan: synced.pelatihan,
        upgradeRequests: remainingRequests
      };

      // 1. Instantly store in persistent custom edits and mock members
      try {
        const stored = localStorage.getItem('member_custom_edits') || '{}';
        const parsed = JSON.parse(stored);
        const idStr = String(updatedMember.id || '').trim();
        const idClean = idStr.replace(/^user-/, '');
        if (idStr) parsed[idStr] = updatedMember;
        if (idClean) parsed[idClean] = updatedMember;
        if (idClean) parsed[`user-${idClean}`] = updatedMember;
        if (updatedMember.email) parsed[updatedMember.email.toLowerCase().trim()] = updatedMember;
        if (updatedMember.ktaNumber) parsed[updatedMember.ktaNumber.trim()] = updatedMember;
        if (updatedMember.nomorKTA) parsed[updatedMember.nomorKTA.trim()] = updatedMember;
        localStorage.setItem('member_custom_edits', JSON.stringify(parsed));
      } catch (e) {}

      try {
        const storedMock = localStorage.getItem('mock_members');
        if (storedMock) {
          let list = JSON.parse(storedMock);
          if (Array.isArray(list)) {
            const idx = list.findIndex((mem: any) => mem.id === updatedMember.id || (mem.email && updatedMember.email && mem.email.toLowerCase().trim() === updatedMember.email.toLowerCase().trim()));
            if (idx >= 0) {
              list[idx] = { ...list[idx], ...updatedMember };
            } else {
              list.unshift(updatedMember);
            }
            localStorage.setItem('mock_members', JSON.stringify(list));
          }
        }
      } catch (e) {}

      // 2. Instantly update local members state
      setMembers(prev => prev.map(mem => mem.id === m.id ? updatedMember : mem));
      alert(`Permohonan upgrade ${ROLE_LABELS[roleToApprove] || roleToApprove} untuk ${m.namaLengkap || 'Anggota'} berhasil disetujui!`);

      // 3. Background save & refresh
      (async () => {
        await firestoreService.saveMember(updatedMember as User);
        await firestoreService.updateMember(m.id, updatedMember);
        await sheetsService.saveMember(updatedMember);
        const refreshed = await sheetsService.getMembers();
        if (refreshed?.length) setMembers(refreshed);
      })().catch(err => console.warn('Background approve upgrade sync warning:', err));

    } catch (err: any) {
      console.error(err);
      alert('Gagal menyetujui upgrade: ' + (err.message || 'Error'));
    }
  };

  const handleRejectUpgrade = async (m: any, roleToReject: string) => {
    try {
      const remainingRequests = (Array.isArray(m.upgradeRequests) ? m.upgradeRequests : []).filter((r: string) => r !== roleToReject);
      const updatedMember = {
        ...m,
        upgradeRequests: remainingRequests
      };

      // 1. Instantly update local members state
      setMembers(prev => prev.map(mem => mem.id === m.id ? updatedMember : mem));
      alert(`Permohonan upgrade ${ROLE_LABELS[roleToReject] || roleToReject} untuk ${m.namaLengkap || 'Anggota'} ditolak.`);

      // 2. Background save
      (async () => {
        await firestoreService.saveMember(updatedMember as User);
        await firestoreService.updateMember(m.id, updatedMember);
        await sheetsService.saveMember(updatedMember);
        const refreshed = await sheetsService.getMembers();
        if (refreshed?.length) setMembers(refreshed);
      })().catch(err => console.warn('Background reject upgrade sync warning:', err));

    } catch (err: any) {
      console.error(err);
      alert('Gagal menolak upgrade: ' + (err.message || 'Error'));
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
      if (targetApp) {
        setMembers(prev => prev.map(m => {
          if ((targetApp.userId && String(m.id) === String(targetApp.userId)) ||
              (targetApp.email && m.email && m.email.trim().toLowerCase() === targetApp.email.trim().toLowerCase())) {
            return {
              ...m,
              isVerified: true
            };
          }
          return m;
        }));
      }

      alert('Pendaftaran pelatihan berhasil disetujui!');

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
      alert('Gagal menyetujui pendaftaran: ' + (e.message || 'Cek koneksi'));
    }
  };

  const handlePendingTraining = async (appId: string) => {
    try {
      // 1. Optimistic update
      setTrainingApps(prev => prev.map(t => String(t.id) === String(appId) ? { ...t, status: 'pending' } : t));
      alert('Status pendaftaran dikembalikan ke Menunggu!');

      // 2. Background sync
      (async () => {
        await sheetsService.updateTrainingStatus(appId, 'pending');
        const tApps = await sheetsService.getTrainingApplications();
        if (tApps?.length) setTrainingApps(tApps);
      })().catch(err => console.warn('Background pending training sync warning:', err));

    } catch (e: any) {
      console.error(e);
      alert('Gagal mengubah status pendaftaran ke Menunggu: ' + (e.message || 'Cek koneksi'));
    }
  };

  const handleSaveEditTraining = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingTrainingApp) return;
    try {
      const appToSave = { ...editingTrainingApp };

      // 1. Optimistic update for both trainingApps AND members
      setTrainingApps(prev => prev.map(t => String(t.id) === String(appToSave.id) ? appToSave : t));
      setMembers(prev => prev.map(m => {
        if ((appToSave.userId && String(m.id) === String(appToSave.userId)) ||
            (appToSave.email && m.email && m.email.trim().toLowerCase() === appToSave.email.trim().toLowerCase()) ||
            (appToSave.nama && m.namaLengkap && m.namaLengkap.trim().toLowerCase() === appToSave.nama.trim().toLowerCase())) {
          const isApprovedOrLunas = appToSave.status === 'approved' || appToSave.statusPembayaran === 'Lunas';
          const pelList = Array.isArray(m.pelatihan) ? [...m.pelatihan] : [];
          if (appToSave.pelatihanAkanDiikuti && !pelList.includes(appToSave.pelatihanAkanDiikuti)) {
            pelList.push(appToSave.pelatihanAkanDiikuti);
          }
          return {
            ...m,
            namaLengkap: appToSave.nama || m.namaLengkap,
            noHp: appToSave.noWa || m.noHp,
            email: appToSave.email || m.email,
            pelatihan: pelList,
            statusPembayaran: appToSave.statusPembayaran || (isApprovedOrLunas ? 'Lunas' : (m.statusPembayaran || 'Belum Bayar')),
            statusAktivasi: isApprovedOrLunas ? 'Aktif' : (m.statusAktivasi || 'Belum Aktif'),
            isVerified: isApprovedOrLunas ? true : m.isVerified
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
    const confirmMsg = `Hapus pendaftaran peserta pelatihan ${participantName ? `"${participantName}"` : 'ini'}?\n\nCatatan: Data pelatihan ini akan dihapus dari daftar pelatihan, namun data anggota (KTA) tetap aman.`;
    if (!window.confirm(confirmMsg)) return;

    try {
      // 1. Optimistic UI update
      setTrainingApps(prev => prev.filter(t => String(t.id) !== String(appId)));
      showToast('success', `Data peserta ${participantName ? `"${participantName}"` : ''} berhasil dihapus.`);

      // 2. Background database deletion
      (async () => {
        setBackgroundProcessingText('Menghapus data peserta pelatihan...');
        try {
          await sheetsService.updateTrainingStatus(appId, 'deleted');
          const tApps = await sheetsService.getTrainingApplications();
          if (Array.isArray(tApps)) {
            setTrainingApps(tApps);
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
    if (!act) {
      // Find Jaya Melati 1 activity from settings / allTrainingActivitiesList (Kelola Jenis Pelatihan)
      act = acts.find((a: any) => 
        (a?.jenisPelatihan && a.jenisPelatihan.toLowerCase().includes('jaya melati 1')) ||
        (a?.namaKegiatan && a.namaKegiatan.toLowerCase().includes('jaya melati 1'))
      );
    }

    if (!act && acts.length > 0) {
      act = acts[0];
    }

    const activityName = act?.namaKegiatan || act?.jenisPelatihan || 'Pelatihan Jaya Melati 1 Solo';
    const activityJenis = act?.jenisPelatihan || 'Jaya Melati 1';
    const activityLokasi = act?.lokasiPelatihan || act?.lokasi || 'Kwarda HW Solo';
    const activityTanggal = act?.tanggalPelatihan || act?.tanggal || '22 - 23 Agustus dan 11 - 13 September 2026';
    const activityBiaya = act?.biayaPelatihan || act?.biaya || 'Rp 550.000';
    const activityRekening = act?.rekeningPembiayaan || act?.rekeningPembayaran || 'BNI 0282085562 a.n. Laily Purnamawati';
    const activityPelatih = act?.namaPelatih || act?.pelatih || 'Muhammad Dzikron, Eni Winarti, Wahyu Dewayanto, Dwi Suparwanto, Agus Dwi Setiawan, Puryadi';
    const activityAsisten = act?.asistenPelatih || 'Retiana Maharani';
    const activityId = act?.id || 'act-jm1-solo';

    const count = trainingApps.length;

    if (!window.confirm(`Ubah SEMUA data ${count} peserta pelatihan yang ada saat ini menjadi Peserta Pelatihan:\n\n• Nama Kegiatan: ${activityName}\n• Jenis: ${activityJenis}\n• Lokasi: ${activityLokasi}\n• Tanggal: ${activityTanggal}\n• Biaya: ${activityBiaya}\n• Rekening: ${activityRekening}\n• Pelatih: ${activityPelatih}\n• Asisten Pelatih: ${activityAsisten}\n\n(Catatan: Jenis/kegiatan pelatihan lain yang tidak sesuai akan dibersihkan agar sinkron).\n\nLanjutkan pembaruan ke semua peserta?`)) {
      return;
    }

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
        deskripsi: act?.deskripsi || 'Pelatihan Jaya Melati 1 Kwarda HW Solo'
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
        trainingLocations: [activityLokasi],
        trainingDates: [activityTanggal]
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

  const handleSetAllToJayaMelati1Solo = async () => {
    const jm1Act = (allTrainingActivitiesList || []).find((a: any) => 
      (a?.jenisPelatihan && a.jenisPelatihan.toLowerCase().includes('jaya melati 1')) ||
      (a?.namaKegiatan && a.namaKegiatan.toLowerCase().includes('jaya melati 1'))
    );
    return handleSetAllToActivity(jm1Act);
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

      // 4. Background persistence to Firestore and Sheets
      (async () => {
        for (const app of updatedApps) {
          if (app.preTestData) {
            try {
              const sub = typeof app.preTestData === 'string' ? JSON.parse(app.preTestData) : app.preTestData;
              await firestoreService.submitTestSubmission(app.id, sub, app);
              await sheetsService.submitTestSubmission(app.id, sub).catch(() => {});
            } catch (err) {
              console.warn('Syncing sample pre-test submission error:', err);
            }
          }
          if (app.postTestData) {
            try {
              const sub = typeof app.postTestData === 'string' ? JSON.parse(app.postTestData) : app.postTestData;
              await firestoreService.submitTestSubmission(app.id, sub, app);
              await sheetsService.submitTestSubmission(app.id, sub).catch(() => {});
            } catch (err) {
              console.warn('Syncing sample post-test submission error:', err);
            }
          }
          if (app.tugas) {
            try {
              await firestoreService.updateAssignmentGrade(app.id, app.tugas);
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

  const handleRestoreSolo70Participants = async () => {
    const confirmRestore = window.confirm(
      "Kembalikan data Pelatihan di Solo sejumlah 76 peserta resmi (Jaya Melati 1 Solo) dan hapus data pelatihan lainnya?"
    );
    if (!confirmRestore) return;

    setBackgroundProcessingText("Memulihkan 76 peserta resmi Pelatihan Jaya Melati 1 Solo...");
    try {
      const res = await sheetsService.restoreSolo70TrainingParticipants();
      const updatedApps = await sheetsService.getTrainingApplications(true);
      setTrainingApps(updatedApps);
      showToast("success", `Berhasil mengembalikan ${res.count || updatedApps.length} data peserta Pelatihan Jaya Melati 1 Solo!`);
    } catch (err: any) {
      console.error("Restore error:", err);
      showToast("error", "Gagal memulihkan data peserta Solo: " + (err?.message || err));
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
      alert('Pendaftaran pelatihan berhasil ditolak.');

      // 2. Background sync
      (async () => {
        await sheetsService.updateTrainingStatus(curId, 'rejected', curReason);
        const tApps = await sheetsService.getTrainingApplications();
        if (tApps?.length) setTrainingApps(tApps);
      })().catch(err => console.warn('Background reject training sync warning:', err));

    } catch (e: any) {
      console.error(e);
      alert('Gagal menolak pendaftaran: ' + (e.message || 'Cek koneksi'));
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
        gambarUrl: act.gambarUrl || act.imageUrl || act.gambar || act.posterUrl || 'https://images.unsplash.com/photo-1510312305653-8ed496efae75?auto=format&fit=crop&q=80&w=800'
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
        persyaratan: '1. Anggota aktif Hizbul Wathan (memiliki KTA Digital HW Jateng)\n2. Membawa Surat Tugas dari Kwarda / Qabilah\n3. Membayar biaya pendaftaran & konfirmasi bukti bayar',
        biayaPelatihan: 'Rp 50.000',
        rekeningPembiayaan: 'Bank Syariah Indonesia (BSI) 7307427448 a.n. Kwarwil HW Jateng',
        noWhatsappPanitia: '089688754000',
        proposalUrl: '',
        gambarUrl: 'https://images.unsplash.com/photo-1510312305653-8ed496efae75?auto=format&fit=crop&q=80&w=800'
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
      
      const pelatihList = Array.isArray(pelatihanForm.pelatih)
        ? pelatihanForm.pelatih
        : typeof pelatihanForm.pelatih === 'string' && (pelatihanForm.pelatih as string).trim()
          ? (pelatihanForm.pelatih as string).split(',').map(s => s.trim()).filter(Boolean)
          : [];
          
      const asistenList = Array.isArray(pelatihanForm.asistenPelatih)
        ? pelatihanForm.asistenPelatih
        : typeof pelatihanForm.asistenPelatih === 'string' && (pelatihanForm.asistenPelatih as string).trim()
          ? (pelatihanForm.asistenPelatih as string).split(',').map(s => s.trim()).filter(Boolean)
          : [];

      // Validasi aturan: Tim Pelatih hanya yang ber-role Jaya Matahari 1
      if (detectedJayaMatahari1Members.length > 0 && pelatihList.length > 0) {
        const jm1Names = new Set(detectedJayaMatahari1Members.map(m => (m.namaLengkap || m.nama || '').trim().toLowerCase()));
        const invalidPelatih = pelatihList.filter(name => !jm1Names.has(name.trim().toLowerCase()));
        if (invalidPelatih.length > 0) {
          showToast('error', `Instruktur "${invalidPelatih[0]}" belum ber-role Jaya Matahari 1. Tim Pelatih hanya untuk anggota ber-role Jaya Matahari 1.`);
          setIsSavingPelatihan(false);
          return;
        }
      }

      // Validasi aturan: Asisten Pelatih hanya yang ber-role Jaya Melati 2
      if (detectedJayaMelati2Members.length > 0 && asistenList.length > 0) {
        const jm2Names = new Set(detectedJayaMelati2Members.map(m => (m.namaLengkap || m.nama || '').trim().toLowerCase()));
        const invalidAsisten = asistenList.filter(name => !jm2Names.has(name.trim().toLowerCase()));
        if (invalidAsisten.length > 0) {
          showToast('error', `Asisten "${invalidAsisten[0]}" belum ber-role Jaya Melati 2. Asisten Pelatih hanya untuk anggota ber-role Jaya Melati 2.`);
          setIsSavingPelatihan(false);
          return;
        }
      }

      const payload = {
        id: trainId,
        namaKegiatan: pelatihanForm.namaPelatihan,
        namaPelatihan: pelatihanForm.namaPelatihan,
        title: pelatihanForm.namaPelatihan,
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
        proposalUrl: pelatihanForm.proposalUrl,
        silabusUrl: pelatihanForm.proposalUrl,
        linkProposal: pelatihanForm.proposalUrl,
        gambarUrl: pelatihanForm.gambarUrl,
        imageUrl: pelatihanForm.gambarUrl,
        deskripsi: pelatihanForm.deskripsi || '',
        description: pelatihanForm.deskripsi || '',
        kategori: 'Pelatihan',
        category: 'Pelatihan',
        isPelatihan: true,
        isPublished: true,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      };

      // 1. Update settings trainingActivities
      const currentActs = Array.isArray(settings.trainingActivities) ? [...settings.trainingActivities] : [];
      const filteredActs = currentActs.filter((a: any) => a && a.id !== trainId);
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

      const updatedSettings = {
        ...settings,
        trainingActivities: filteredActs,
        trainingLocations: locs,
        trainingDates: dts,
        trainingTypes: types
      };

      setSettings(updatedSettings);

      // 2. Persist to Firestore settings and activities collection
      await Promise.all([
        sheetsService.saveSettings(updatedSettings),
        sheetsService.saveActivity(payload).catch(err => console.warn('Activity sync warning:', err))
      ]);

      // 3. Update activitiesList
      setActivitiesList(prev => {
        const without = (prev || []).filter(a => a.id !== trainId);
        return sortActivitiesNewestFirst([payload, ...without]);
      });

      setIsPelatihanModalOpen(false);
      setEditingPelatihanId(null);
      showToast('success', editingPelatihanId ? 'Program pelatihan berhasil diperbarui!' : 'Program pelatihan baru berhasil ditambahkan!');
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
        registrationType: kegiatanFormData.registrationType,
        jenisPendaftaran: kegiatanFormData.registrationType,
        externalLinks: cleanedExternalLinks,
        linkEksternal: cleanedExternalLinks,
        isPelatihan: isPel,
        isPublished: true,
        createdAt: editingKegiatan?.createdAt || new Date().toISOString(),
        updatedAt: new Date().toISOString()
      };

      // Save directly to Cloud Firestore / Sheets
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

      // Sync activities in background
      try {
        const actData = await sheetsService.getActivities(true);
        if (actData && actData.length > 0) {
          setActivitiesList(sortActivitiesNewestFirst(actData));
        }
      } catch (e) {}

    } catch (err: any) {
      showToast('error', 'Gagal menyimpan kegiatan: ' + (err.message || err));
    } finally {
      setIsSavingActivity(false);
    }
  };

  const handleDeleteActivity = async (id: string, title?: string) => {
    if (!window.confirm('Apakah Anda yakin ingin menghapus kegiatan ini?')) return;
    try {
      // Optimistic update
      setActivitiesList(prev => prev.filter(a => a.id !== id));
      const filteredActs = (settings.trainingActivities || []).filter((a: any) => a.id !== id && (!title || (a.namaKegiatan || a.title) !== title));
      setSettings(prev => ({ ...prev, trainingActivities: filteredActs }));
      showToast('success', 'Kegiatan berhasil dihapus!');

      // Background delete
      (async () => {
        setBackgroundProcessingText('Menghapus kegiatan di latar belakang...');
        try {
          await sheetsService.deleteActivity(id, title);
          const actData = await sheetsService.getActivities();
          if (actData) setActivitiesList(actData);
        } finally {
          setBackgroundProcessingText(null);
        }
      })().catch(err => console.warn('Background delete activity warning:', err));

    } catch (err: any) {
      showToast('error', 'Gagal menghapus kegiatan: ' + (err.message || err));
    }
  };

  const handleOpenEditActivityParticipantModal = (participant: any) => {
    setEditingActivityParticipant({ ...participant });
    setIsEditActivityParticipantModalOpen(true);
  };

  const handleSaveActivityParticipant = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingActivityParticipant) return;
    try {
      const partToSave = { ...editingActivityParticipant };
      // Optimistic update
      setActivityApplicationsList(prev => prev.map(a => String(a.id) === String(partToSave.id) ? partToSave : a));
      setIsEditActivityParticipantModalOpen(false);
      setEditingActivityParticipant(null);
      showToast('success', 'Data peserta kegiatan berhasil diperbarui!');

      // Background save
      (async () => {
        setBackgroundProcessingText('Menyimpan data peserta kegiatan...');
        try {
          await sheetsService.registerActivity(partToSave);
          const updatedApps = await sheetsService.getActivityApplications();
          if (updatedApps) setActivityApplicationsList(updatedApps);
        } finally {
          setBackgroundProcessingText(null);
        }
      })().catch(err => console.warn('Background save activity participant warning:', err));

    } catch (err: any) {
      showToast('error', 'Gagal memperbarui data peserta: ' + (err.message || 'Cek koneksi'));
    }
  };

  const handleDeleteActivityParticipant = async (id: string) => {
    if (!window.confirm('Apakah Anda yakin ingin menghapus data peserta kegiatan ini?')) return;
    try {
      const strId = String(id);
      // Optimistic update
      setActivityApplicationsList(prev => prev.filter(a => String(a.id) !== strId));
      
      await sheetsService.deleteActivityApplication(strId);
      showToast('success', 'Data peserta berhasil dihapus!');

      const updatedApps = await sheetsService.getActivityApplications();
      if (updatedApps) setActivityApplicationsList(updatedApps);
    } catch (err: any) {
      showToast('error', 'Gagal menghapus data peserta: ' + (err.message || 'Cek koneksi'));
    }
  };

  const handleUpdateAttendance = async (appId: string, dayKey: string, isPresent: boolean) => {
    try {
      const app = trainingApps.find(a => String(a.id) === String(appId));
      if (!app) {
        throw new Error('Pendaftaran tidak ditemukan.');
      }
      
      let attObj: Record<string, any> = {};
      if (app.kehadiran) {
        attObj = safeJsonParse<Record<string, any>>(app.kehadiran, {});
      }
      
      const now = new Date();
      const dateStr = now.toLocaleDateString('id-ID', { day: '2-digit', month: '2-digit', year: 'numeric' });
      const timeStr = now.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });

      if (isPresent) {
        attObj[dayKey] = {
          status: 'hadir',
          timestamp: `${dateStr} pukul ${timeStr} (Admin/Pelatih)`
        };
      } else {
        attObj[dayKey] = {
          status: 'absen',
          timestamp: `${dateStr} pukul ${timeStr} (Admin/Pelatih)`
        };
      }
      
      const kehadiranStr = JSON.stringify(attObj);

      // Instant optimistic UI update
      setTrainingApps(prev => prev.map(a => (String(a.id) === String(appId) || isSameTrainingParticipant(a, app)) ? { ...a, kehadiran: kehadiranStr } : a));
      
      await Promise.all([
        sheetsService.updateAttendance(appId, kehadiranStr),
        firestoreService.updateAttendance(appId, kehadiranStr, app)
      ]);
    } catch (err: any) {
      alert('Gagal update kehadiran: ' + err.message);
    }
  };

  const getCalculatedGrading = (app: any) => {
    const targetKey = getNormalizedLevelKey(app.pelatihanAkanDiikuti || app.jenisPelatihan);
    const prog = TRAINING_PROGRAMS.find(p => getNormalizedLevelKey(p.id) === targetKey) || TRAINING_PROGRAMS[0];
    const sessions = prog ? prog.sessions.map(s => s.id) : ['Sesi 1', 'Sesi 2', 'Sesi 3'];

    const attObj = getAppAttendanceMap(app);
    const totalSessions = sessions.length;
    const attendedSessions = sessions.filter(sesi => isSessionPresent(attObj, sesi)).length;
    const attendancePercentage = totalSessions > 0 
      ? Math.round((attendedSessions / totalSessions) * 100) 
      : 0;

    const assignedTasksForLevel = settings.assignedTasks?.filter((t: any) => t.level === app.pelatihanAkanDiikuti) || [];
    const submittedTasks = getAppTasksList(app);

    const totalAssignedTasks = assignedTasksForLevel.length;
    const submittedAssignedCount = assignedTasksForLevel.filter((t: any) => 
      submittedTasks.some((sub: any) => String(sub.materiId) === String(t.materiId))
    ).length;

    const assignmentPercentage = totalAssignedTasks > 0 
      ? Math.round((submittedAssignedCount / totalAssignedTasks) * 100) 
      : (submittedTasks.length > 0 ? 100 : attendancePercentage);

    const preTestScore = getAppPreTestScore(app);
    const postTestScore = getAppPostTestScore(app);

    // Calculate final grade factoring in Post Test if available
    let finalPercentage = Math.round((attendancePercentage + assignmentPercentage) / 2);
    if (postTestScore !== null) {
      finalPercentage = Math.round((attendancePercentage * 0.3) + (assignmentPercentage * 0.3) + (postTestScore * 0.4));
    }

    let calculatedStatus = 'Tidak Lulus';
    if (finalPercentage >= 80) {
      calculatedStatus = 'Lulus';
    } else if (finalPercentage >= 51) {
      calculatedStatus = 'Lulus Bersyarat';
    }

    return {
      attendancePercentage,
      assignmentPercentage,
      preTestScore,
      postTestScore,
      finalPercentage,
      calculatedStatus,
      totalSessions,
      attendedSessions,
      totalAssignedTasks,
      submittedAssignedCount
    };
  };

  const handleOpenGradingModal = (app: any) => {
    setSelectedTrainingApp(app);
    const calc = getCalculatedGrading(app);
    setGradeInput(app.nilai || `${calc.finalPercentage}%`);
    const preText = calc.preTestScore !== null ? `Pre-Test: ${calc.preTestScore}, ` : '';
    const postText = calc.postTestScore !== null ? `Post-Test: ${calc.postTestScore}, ` : '';
    setRemarkInput(app.remark || `${preText}${postText}Presensi: ${calc.attendancePercentage}% (${calc.attendedSessions}/${calc.totalSessions} Sesi), Tugas: ${calc.assignmentPercentage}% (${calc.submittedAssignedCount}/${calc.totalAssignedTasks} Tugas)`);
    setGraduationStatusInput(app.statusKelulusan || calc.calculatedStatus);
    setIsGradingModalOpen(true);
  };

  const handleSaveGradeAndRemark = async () => {
    if (!selectedTrainingApp) return;
    try {
      const appId = selectedTrainingApp.id;
      const targetGrade = gradeInput;
      const targetRemark = remarkInput;
      const targetGradStatus = graduationStatusInput || selectedTrainingApp.statusKelulusan || 'Lulus';

      // Optimistic update
      setTrainingApps(prev => prev.map(a => String(a.id) === String(appId) ? {
        ...a,
        nilai: targetGrade,
        remark: targetRemark,
        statusKelulusan: targetGradStatus
      } : a));

      setIsGradingModalOpen(false);
      setSelectedTrainingApp(null);
      showToast('success', 'Nilai & ulasan penugasan berhasil disimpan!');

      // Background save
      (async () => {
        setBackgroundProcessingText('Menyimpan nilai & ulasan...');
        try {
          await sheetsService.updateGrade(appId, { 
            grade: targetGrade, 
            remark: targetRemark,
            statusKelulusan: targetGradStatus
          });
          const updated = await sheetsService.getTrainingApplications();
          if (updated) setTrainingApps(updated);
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

      // 2. Persist to Firestore & Sheets in background
      const extraUpdates: any = {};
      if (fields.preTestScore !== undefined) {
        extraUpdates.preTestScore = fields.preTestScore;
        if (fields.preTestScore !== null) {
          extraUpdates.preTestSubmittedAt = new Date().toISOString();
          extraUpdates.preTestData = JSON.stringify({ testType: 'pre_test', score: fields.preTestScore, answers: {}, submittedAt: new Date().toISOString() });
        }
      }
      if (fields.postTestScore !== undefined) {
        extraUpdates.postTestScore = fields.postTestScore;
        if (fields.postTestScore !== null) {
          extraUpdates.postTestSubmittedAt = new Date().toISOString();
          extraUpdates.postTestData = JSON.stringify({ testType: 'post_test', score: fields.postTestScore, answers: {}, submittedAt: new Date().toISOString() });
        }
      }

      await firestoreService.updateAssignmentGrade(
        appId,
        undefined,
        fields.nilai,
        fields.remark,
        fields.statusKelulusan,
        extraUpdates
      );

      if (fields.nilai !== undefined || fields.statusKelulusan !== undefined || fields.remark !== undefined || Object.keys(extraUpdates).length > 0) {
        await sheetsService.updateGrade(appId, {
          grade: fields.nilai,
          remark: fields.remark,
          statusKelulusan: fields.statusKelulusan,
          extraUpdates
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
      const kta = m.ktaNumber || '';
      return isValidName(name) || email !== '' || phone !== '' || kta !== '';
    };

    // 1. Instant cache pre-fill to render UI immediately without blank/spinner delay
    try {
      const cachedMembers = localStorage.getItem('mock_members');
      const cachedKtas = localStorage.getItem('kta_applications');
      const cachedTrainings = localStorage.getItem('training_applications');
      const cachedMateri = localStorage.getItem('materi');
      const cachedContents = localStorage.getItem('contents');
      const cachedActivities = localStorage.getItem('hw_activities');
      const cachedActRegs = localStorage.getItem('activity_applications');

      if (cachedMembers) { setMembers(safeJsonParse(cachedMembers, []).filter(isValidMember)); }
      if (cachedKtas) { setKtaApps(safeJsonParse(cachedKtas, []).filter((k: any) => isValidName(k?.nama || k?.namaLengkap))); }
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

    // Progressive background fetch so slow endpoints never block others
    sheetsService.getMembers().then(members => {
      if (Array.isArray(members) && members.length > 0) {
        setMembers(members.filter(isValidMember));
      }
    }).catch(e => console.warn('getMembers error:', e));

    sheetsService.getKTAApplications().then(ktas => {
      if (ktas) setKtaApps((ktas || []).filter(k => isValidName(k?.nama || k?.namaLengkap)));
    }).catch(e => console.warn('getKTAApplications error:', e));

    sheetsService.getTrainingApplications().then(trainings => {
      if (trainings) setTrainingApps((trainings || []).filter(t => isValidTrainingApp(t)));
    }).catch(e => console.warn('getTrainingApplications error:', e));

    sheetsService.getActivities().then(activities => {
      if (activities) setActivitiesList(activities || []);
    }).catch(e => console.warn('getActivities error:', e));

    // Stagger non-critical UI datasets by 400ms to preserve frame rate
    setTimeout(() => {
      sheetsService.getMateri('admin').then(materi => {
        if (materi) setMateriList(materi);
      }).catch(e => console.warn('getMateri error:', e));

      sheetsService.getContents().then(contents => {
        if (contents) setContents(contents);
      }).catch(e => console.warn('getContents error:', e));

      sheetsService.getActivityApplications().then(actRegs => {
        if (actRegs) setActivityApplicationsList(sortActivityAppsByDate(actRegs || [], true));
      }).catch(e => console.warn('getActivityApplications error:', e));

      sheetsService.getSettings().then(settingsData => {
        if (settingsData) {
          setSettings(prev => ({
            ...prev,
            ...settingsData,
            gSheetApiUrl: prev.gSheetApiUrl,
            trainingTypes: Array.isArray(settingsData.trainingTypes) ? settingsData.trainingTypes : ['Jaya Melati 1', 'Jaya Melati 2', 'Jaya Matahari 1', 'Jaya Matahari 2'],
            trainingActivities: (Array.isArray(settingsData.trainingActivities) ? settingsData.trainingActivities : []).filter(isOnlyTrainingActivity),
            trainingLocations: Array.isArray(settingsData.trainingLocations) ? settingsData.trainingLocations : [],
            trainingDates: Array.isArray(settingsData.trainingDates) ? settingsData.trainingDates : [],
            assignedTasks: Array.isArray(settingsData.assignedTasks) 
              ? settingsData.assignedTasks 
              : safeJsonParse<any[]>(settingsData.assignedTasks, [])
          }));
        }
      }).catch(e => console.warn('getSettings error:', e));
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
      setActivitiesList(acts || []);
      if (Array.isArray(acts) && acts.length > 0) {
        const trainActs = acts.filter(isOnlyTrainingActivity);
        if (trainActs.length > 0) {
          setSettings(prev => {
            const m = new Map<string, any>();
            (prev.trainingActivities || []).filter(isOnlyTrainingActivity).forEach((a: any) => { if (a && a.id) m.set(a.id, a); });
            trainActs.forEach((a: any) => {
              if (a && a.id) {
                if (m.has(a.id)) {
                  m.set(a.id, { ...m.get(a.id), ...a });
                } else {
                  m.set(a.id, a);
                }
              }
            });
            const allActs = Array.from(m.values()).filter(isOnlyTrainingActivity);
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
      if (Array.isArray(tApps) && tApps.length > 0) {
        setTrainingApps(tApps.filter(t => isValidTrainingApp(t)));
      }
    });

    const unsubKtaApps = sheetsService.subscribeToKTAApplications((ktas: any[]) => {
      if (Array.isArray(ktas) && ktas.length > 0) {
        setKtaApps(ktas.filter(k => isValidName(k?.nama || k?.namaLengkap)));
      }
    });

    const handleTrainingUpdated = () => {
      sheetsService.getTrainingApplications().then(trainings => {
        if (trainings) setTrainingApps((trainings || []).filter(t => isValidTrainingApp(t)));
      }).catch(e => console.warn('getTrainingApplications on event error:', e));
    };
    const handleKtaUpdated = () => {
      sheetsService.getKTAApplications().then(ktas => {
        if (ktas) setKtaApps((ktas || []).filter(k => isValidName(k?.nama || k?.namaLengkap)));
      }).catch(e => console.warn('getKTAApplications on event error:', e));
    };
    window.addEventListener('training_applications_updated', handleTrainingUpdated);
    window.addEventListener('kta_applications_updated', handleKtaUpdated);

    const unsubContents = sheetsService.subscribeToContents((freshContents: Content[]) => {
      if (Array.isArray(freshContents)) {
        setContents(freshContents);
        if (selectedContentSectionRef.current) {
          const target = selectedContentSectionRef.current;
          if (target === 'playlist') {
            setContentList(getAllPlaylistTracks(freshContents));
          } else {
            setContentList(freshContents.filter(c => isContentSectionMatch(c.section, target)));
          }
        }
      }
    });

    return () => {
      window.removeEventListener('training_applications_updated', handleTrainingUpdated);
      window.removeEventListener('kta_applications_updated', handleKtaUpdated);
      unsubMembers();
      unsubCategories();
      unsubActivities();
      unsubApps();
      unsubTrainingApps();
      unsubKtaApps();
      unsubContents();
    };
  }, []);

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
    return c === t;
  };

  const handleSelectSection = (section: string) => {
    setSelectedContentSection(section);
    if (section === 'playlist') {
      setContentList(getAllPlaylistTracks(contents));
      sheetsService.getContents('playlist').then(fresh => {
        if (fresh && fresh.length > 0) {
          setContents(prev => {
            const mergedMap = new Map<string, Content>();
            prev.forEach(p => mergedMap.set(String(p.id), p));
            fresh.forEach(f => mergedMap.set(String(f.id), { ...mergedMap.get(String(f.id)), ...f }));
            const merged = Array.from(mergedMap.values());
            setContentList(getAllPlaylistTracks(merged));
            return merged;
          });
        }
      }).catch(() => {});
    } else {
      setContentList(contents.filter(c => isContentSectionMatch(c.section, section)));
    }
  };

  const handleOpenContentModal = (content?: Content) => {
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
          field3: creator || (resolved ? resolved.creator : '') || 'Pandu Hizbul Wathan',
          field4: vocalist || (resolved ? resolved.vocalist : '') || 'Paduan Suara HW',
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
      } else {
        setContentFormData({
          field1: content.field1 || '',
          field2: content.field2 || '',
          field3: content.field3 || '',
          field4: content.field4 || '',
          field5: content.field5 || ''
        });
      }
    } else {
      setEditingContent(null);
      setContentFormData({
        field1: '',
        field2: '',
        field3: selectedContentSection === 'galeri' ? 'Galeri HW' : (selectedContentSection === 'playlist' ? 'Pandu Hizbul Wathan' : ''),
        field4: selectedContentSection === 'playlist' ? 'Paduan Suara HW' : '',
        field5: ''
      });
    }
    setIsContentModalOpen(true);
  };

    const handleSaveContent = async () => {
      if (!selectedContentSection) return;
      
      const isGal = selectedContentSection === 'galeri';
      const isPl = selectedContentSection === 'playlist';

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
      
      try {
        const isList = ['galeri', 'playlist'].includes(selectedContentSection);
        let f1 = (contentFormData.field1 || '').trim();
        let f2 = (contentFormData.field2 || '').trim();
        const f3 = (contentFormData.field3 || '').trim();
        const f4 = (contentFormData.field4 || '').trim();
        const f5 = (contentFormData.field5 || '').trim();

        // Detect swapped URL and Title
        const isUrl1 = f1.startsWith('http') || f1.includes('youtube.com') || f1.includes('youtu.be') || f1.endsWith('.mp3');
        const isUrl2 = f2.startsWith('http') || f2.includes('youtube.com') || f2.includes('youtu.be') || f2.endsWith('.mp3');
        if (!isUrl1 && isUrl2) {
          const temp = f1;
          f1 = f2;
          f2 = temp;
        }
      
        const payload: any = {
          section: selectedContentSection,
          type: isList ? 'list' : 'single',
          field1: f1,
          field2: f2,
          field3: f3,
          field4: f4,
          field5: f5,
          judul: f2,
          title: f2
        };

        if (isPl) {
          payload.audioUrl = f1;
          payload.audiourl = f1;
          payload.pencipta = f3 || 'Pandu Hizbul Wathan';
          payload.creator = f3 || 'Pandu Hizbul Wathan';
          payload.field3 = f3 || 'Pandu Hizbul Wathan';
          payload.vokalis = f4 || 'Paduan Suara HW';
          payload.vocalist = f4 || 'Paduan Suara HW';
          payload.field4 = f4 || 'Paduan Suara HW';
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
        } else {
          // For single types, check if we already have one
          if (!isList && contentList.length > 0) {
            payload.id = contentList[0].id;
          } else {
            payload.id = isPl ? `playlist-${Date.now()}` : (isGal ? `galeri-${Date.now()}` : Date.now().toString());
          }
        }

        const editTargetId = editingContent ? String(editingContent.id) : null;
        const editTargetTitle = editingContent ? (editingContent.field2 || (editingContent as any).judul || (editingContent as any).title || '').trim().toLowerCase() : null;

        const isMatchTarget = (c: any) => {
          if (!c) return false;
          const cId = String(c.id || '');
          if (payload.id && cId === String(payload.id)) return true;
          if (editTargetId && cId === editTargetId) return true;
          const cTitle = (c.field2 || c.judul || c.title || '').trim().toLowerCase();
          if (editTargetTitle && cTitle === editTargetTitle) return true;
          if (!editingContent && isPl && cTitle === payload.field2.trim().toLowerCase()) return true;
          return false;
        };

        // Optimistic update in state
        setContents(prev => {
          const idx = prev.findIndex(isMatchTarget);
          if (idx >= 0) {
            const next = [...prev];
            next[idx] = payload;
            return next;
          }
          return [payload, ...prev];
        });
        setContentList(prev => {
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
            const cIdx = parsedC.findIndex(isMatchTarget);
            if (cIdx >= 0) parsedC[cIdx] = payload;
            else parsedC.unshift(payload);
            localStorage.setItem('contents', JSON.stringify(parsedC));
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
        showToast('success', editingContent ? `${isPl ? 'Lagu' : (isGal ? 'Video' : 'Konten')} berhasil diperbarui!` : `${isPl ? 'Lagu baru' : (isGal ? 'Video baru' : 'Konten baru')} berhasil disimpan!`);

        // Dispatch real-time update event
        window.dispatchEvent(new CustomEvent('hw_contents_updated'));

        // Reset form
        setContentFormData({
          field1: '',
          field2: '',
          field3: '',
          field4: '',
          field5: ''
        });

        // Background save
        (async () => {
          setBackgroundProcessingText('Menyimpan konten...');
          try {
            await sheetsService.saveContent(payload);
            const allContents = await sheetsService.getContents();
            if (allContents) {
              setContents(allContents);
              if (isPl) {
                setContentList(getAllPlaylistTracks(allContents));
              } else {
                setContentList(allContents.filter(c => isContentSectionMatch(c.section, selectedContentSection)));
              }
            }
          } finally {
            setBackgroundProcessingText(null);
          }
        })().catch(err => console.warn('Background save content warning:', err));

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

      // Optimistic update in UI
      setContents(prev => prev.filter(c => String(c.id) !== cleanId));
      setContentList(prev => prev.filter(c => String(c.id) !== cleanId));

      // Mark in deletedContentIds immediately
      try {
        const s = localStorage.getItem('hw_settings');
        const parsedS = s ? JSON.parse(s) : {};
        const dIds: string[] = Array.isArray(parsedS.deletedContentIds) ? parsedS.deletedContentIds.map((x: any) => String(x)) : [];
        if (!dIds.includes(cleanId)) {
          parsedS.deletedContentIds = [...dIds, cleanId];
          localStorage.setItem('hw_settings', JSON.stringify(parsedS));
        }
      } catch (e) {}

      // Remove from hw_playlist and playlist
      if (isPl) {
        try {
          const storedPl = localStorage.getItem('hw_playlist') || '[]';
          const parsed = JSON.parse(storedPl);
          if (Array.isArray(parsed)) {
            localStorage.setItem('hw_playlist', JSON.stringify(parsed.filter((x: any) => String(x.id) !== cleanId)));
          }
          const storedPl2 = localStorage.getItem('playlist') || '[]';
          const parsed2 = JSON.parse(storedPl2);
          if (Array.isArray(parsed2)) {
            localStorage.setItem('playlist', JSON.stringify(parsed2.filter((x: any) => String(x.id) !== cleanId)));
          }
        } catch (e) {}
      }

      // Remove from hw_galeri & galeri
      if (isGal) {
        try {
          const storedGal = localStorage.getItem('hw_galeri') || '[]';
          const parsed = JSON.parse(storedGal);
          if (Array.isArray(parsed)) {
            localStorage.setItem('hw_galeri', JSON.stringify(parsed.filter((x: any) => String(x.id) !== cleanId)));
          }
        } catch (e) {}
        try {
          const storedGal2 = localStorage.getItem('galeri') || '[]';
          const parsed2 = JSON.parse(storedGal2);
          if (Array.isArray(parsed2)) {
            localStorage.setItem('galeri', JSON.stringify(parsed2.filter((x: any) => String(x.id) !== cleanId)));
          }
        } catch (e) {}
      }

      // Remove from contents
      try {
        const cStored = localStorage.getItem('contents') || '[]';
        const parsedC = JSON.parse(cStored);
        if (Array.isArray(parsedC)) {
          localStorage.setItem('contents', JSON.stringify(parsedC.filter((x: any) => String(x.id) !== cleanId)));
        }
      } catch (e) {}

      showToast('success', `${isPl ? 'Lagu' : (isGal ? 'Video' : 'Konten')} berhasil dihapus!`);

      // Dispatch event so PlaylistPage updates immediately
      window.dispatchEvent(new CustomEvent('hw_contents_updated'));

      // Background delete
      (async () => {
        setBackgroundProcessingText(`Menghapus ${itemName}...`);
        try {
          await sheetsService.deleteContent(cleanId);
          const allContents = await sheetsService.getContents();
          if (allContents) {
            setContents(allContents);
            if (isPl) {
              setContentList(getAllPlaylistTracks(allContents));
            } else {
              setContentList(allContents.filter(c => isContentSectionMatch(c.section, selectedContentSection)));
            }
          }
        } finally {
          setBackgroundProcessingText(null);
        }
      })().catch(err => console.warn('Background delete content warning:', err));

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

  const handleDeepScanMateri = async () => {
    setIsScanningMateri(true);
    setBackgroundProcessingText('Super Admin: Mendeteksi seluruh materi yang tersimpan...');
    try {
      const scanRes = await sheetsService.detectAllStoredMateri();
      if (scanRes && Array.isArray(scanRes.allMateri)) {
        setMateriList(scanRes.allMateri);
        showToast('success', `Super Admin: Terdeteksi ${scanRes.total} materi dari semua sumber (Firestore, Kwarda, PTMA, dan Kurikulum)!`);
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
        // Optimistic update
        setMateriList(prev => prev.filter(m => m.id !== id));
        showToast('success', 'Materi berhasil dihapus!');

        // Background delete
        (async () => {
          setBackgroundProcessingText('Menghapus materi...');
          try {
            await sheetsService.deleteMateri(id);
            const data = await sheetsService.getMateri('admin');
            if (data) setMateriList(data);
          } finally {
            setBackgroundProcessingText(null);
          }
        })().catch(err => console.warn('Background delete materi warning:', err));

      } catch (error: any) {
        showToast('error', 'Gagal menghapus materi: ' + (error?.message || 'Error'));
      }
    }
  };

  const handleOpenModal = (member?: any, defaultRole: string = 'umum') => {
    if (member) {
      setEditingMember(member);
      
      const matchingKta = ktaApps.find((app: any) => 
        (member.id && app.userId === member.id) || 
        (app.email && member.email && String(app.email).toLowerCase().trim() === String(member.email).toLowerCase().trim())
      );

      const rawRoles = parseRolesField(member.roles, member.role);
      const pelatihanArr = Array.isArray(member.pelatihan) ? member.pelatihan : (typeof member.pelatihan === 'string' ? member.pelatihan.split(',').map((s: string) => s.trim()).filter(Boolean) : []);
      const synced = syncRolesAndPelatihan(rawRoles, pelatihanArr, member.role);

      const rawTanggal = member.tanggalLahir || (member as any)?.tanggallahir || matchingKta?.tanggalLahir || (matchingKta as any)?.tanggallahir || '';
      const normTanggal = normalizeDateForInput(rawTanggal);
      const resolvedKtaNum = (matchingKta?.ktaNumber || matchingKta?.nomorKTA || member.nomorKTA || member.ktaNumber || member.nbm || (member as any)?.noNbm || '').trim();

      setFormData({
        email: member.email || matchingKta?.email || '',
        namaLengkap: member.namaLengkap || member.nama || matchingKta?.nama || '',
        role: member.role || synced.primaryRole,
        roles: synced.roles,
        jenisKelamin: member.jenisKelamin || matchingKta?.jenisKelamin || 'L',
        golongan: member.golongan || matchingKta?.tingkatan || 'Penghela',
        golonganPelatih: (member as any)?.golonganPelatih || (['Athfal', 'Pengenal', 'Penghela', 'Penuntun'].includes(member?.golongan || '') ? member.golongan : 'Penghela'),
        pelatihan: synced.pelatihan,
        pendidikan: member.pendidikan || 'SMA/SMK/MA',
        asalKwarda: member.asalKwarda || matchingKta?.asalDaerah || '',
        qabilah: member.qabilah || matchingKta?.qabilah || '',
        alamat: member.alamat || matchingKta?.alamat || '',
        noHp: member.noHp || matchingKta?.noWa || '',
        sosmed: member.sosmed || matchingKta?.sosmed || '',
        password: '', // Always empty when opening for security, only update if typed
        isVerified: member.isVerified !== undefined ? member.isVerified : (matchingKta?.status === 'approved'),
        upgradeRequests: Array.isArray(member.upgradeRequests) ? member.upgradeRequests : [],
        photo: member.photo || member.foto || matchingKta?.photo || '',
        tempatLahir: member.tempatLahir || (member as any)?.tempatlahir || matchingKta?.tempatLahir || '',
        tanggalLahir: normTanggal,
        statusKta: matchingKta?.status || (member.isVerified ? 'approved' : 'pending'),
        ktaNumber: resolvedKtaNum,
        jenisKta: matchingKta?.jenisKta || 'Reguler'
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
        statusKta: 'approved',
        ktaNumber: '',
        jenisKta: 'Reguler'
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
      const cleanTanggalLahir = normalizeDateForInput(formData.tanggalLahir || editingMember?.tanggalLahir || '');
      const cleanKtaNumber = (formData.ktaNumber || editingMember?.nomorKTA || editingMember?.ktaNumber || editingMember?.nbm || '').trim();

      const payload = editingMember 
        ? { 
            ...editingMember, 
            ...formData,
            id: memberId,
            nomorKTA: cleanKtaNumber || editingMember?.nomorKTA || editingMember?.ktaNumber || '',
            ktaNumber: cleanKtaNumber || editingMember?.ktaNumber || editingMember?.nomorKTA || '',
            nbm: cleanKtaNumber || editingMember?.nbm || '',
            role: primaryRole,
            roles: synced.roles && synced.roles.length > 0 ? synced.roles : [primaryRole],
            pelatihan: synced.pelatihan,
            photo: formData.photo || editingMember?.photo || (editingMember as any)?.foto || '',
            foto: formData.photo || (editingMember as any)?.foto || editingMember?.photo || '',
            noHp: formData.noHp || editingMember?.noHp || '',
            noWa: formData.noHp || (editingMember as any)?.noWa || editingMember?.noHp || '',
            asalKwarda: formData.asalKwarda || editingMember?.asalKwarda || '',
            asalDaerah: formData.asalKwarda || (editingMember as any)?.asalDaerah || editingMember?.asalKwarda || '',
            qabilah: formData.qabilah || editingMember?.qabilah || '',
            asalQabilah: formData.qabilah || (editingMember as any)?.asalQabilah || editingMember?.qabilah || '',
            alamat: formData.alamat || editingMember?.alamat || '',
            tempatLahir: formData.tempatLahir || editingMember?.tempatLahir || '',
            tanggalLahir: cleanTanggalLahir,
            jenisKelamin: formData.jenisKelamin || editingMember?.jenisKelamin || 'L',
            golongan: formData.golongan || editingMember?.golongan || 'Penghela',
            tingkatan: formData.golongan || (editingMember as any)?.tingkatan || editingMember?.golongan || 'Penghela',
            pendidikan: formData.pendidikan || editingMember?.pendidikan || 'SMA/SMK/MA',
            sosmed: formData.sosmed || editingMember?.sosmed || '',
            isVerified: formData.isVerified !== undefined ? formData.isVerified : (editingMember?.isVerified ?? true),
            statusAktivasi: formData.isVerified ? 'Aktif' : (editingMember?.statusAktivasi || 'Belum Aktif'),
            statusPembayaran: formData.isVerified ? 'Lunas' : (editingMember?.statusPembayaran || 'Belum Bayar'),
            status: formData.isVerified ? 'approved' : (editingMember?.status || 'pending'),
            ...(isJM ? {
              golongan: formData.golonganPelatih || formData.golongan,
              golonganPelatih: formData.golonganPelatih || formData.golongan
            } : {})
          }
        : { 
            ...formData, 
            id: memberId,
            nomorKTA: cleanKtaNumber,
            ktaNumber: cleanKtaNumber,
            nbm: cleanKtaNumber,
            role: primaryRole,
            roles: synced.roles && synced.roles.length > 0 ? synced.roles : [primaryRole],
            pelatihan: synced.pelatihan,
            photo: formData.photo || '',
            foto: formData.photo || '',
            noHp: formData.noHp || '',
            noWa: formData.noHp || '',
            asalKwarda: formData.asalKwarda || '',
            asalDaerah: formData.asalKwarda || '',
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
      
      // Prevent non-superadmin from setting superadmin role
      if (user?.role !== 'superadmin' && payload.role === 'superadmin') {
        showToast('error', 'Anda tidak memiliki izin untuk memberikan akses Super Admin');
        return;
      }

      // Save custom edits directly in localStorage for instant persistent retrieval
      try {
        const stored = localStorage.getItem('member_custom_edits') || '{}';
        const parsed = JSON.parse(stored);
        const idStr = String(payload.id || '').trim();
        const idClean = idStr.replace(/^user-/, '');
        if (idStr) parsed[idStr] = payload;
        if (idClean) parsed[idClean] = payload;
        if (idClean) parsed[`user-${idClean}`] = payload;
        if (payload.email) parsed[payload.email.toLowerCase().trim()] = payload;
        if (payload.ktaNumber) parsed[payload.ktaNumber] = payload;
        if (payload.nomorKTA) parsed[payload.nomorKTA] = payload;
        localStorage.setItem('member_custom_edits', JSON.stringify(parsed));
      } catch (e) {}

      try {
        const storedMock = localStorage.getItem('mock_members');
        if (storedMock) {
          let list = JSON.parse(storedMock);
          if (Array.isArray(list)) {
            const idx = list.findIndex((m: any) => m.id === payload.id || (m.email && payload.email && m.email.toLowerCase().trim() === payload.email.toLowerCase().trim()));
            if (idx >= 0) {
              list[idx] = { ...list[idx], ...payload };
            } else {
              list.unshift(payload);
            }
            localStorage.setItem('mock_members', JSON.stringify(list));
          }
        }
      } catch (e) {}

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
      showToast('success', editingMember ? 'Data anggota berhasil diperbarui!' : 'Anggota baru berhasil ditambahkan!');

      // Background save & sync
      (async () => {
        setBackgroundProcessingText('Menyimpan data anggota...');
        try {
          // Centralized KTA application update/create
          const matchingKta = ktaApps.find(app => 
            (payload.id && app.userId === payload.id) || 
            (app.email && payload.email && String(app.email).toLowerCase().trim() === String(payload.email).toLowerCase().trim())
          );

          const ktaPayload = {
            ...(matchingKta || {}),
            id: matchingKta?.id || `kta-${Date.now()}`,
            userId: payload.id,
            nama: payload.namaLengkap,
            email: payload.email,
            noWa: payload.noHp || formData.noHp || '',
            asalDaerah: payload.asalKwarda || formData.asalKwarda || '',
            qabilah: payload.qabilah || formData.qabilah || '',
            alamat: payload.alamat || formData.alamat || '',
            tempatLahir: payload.tempatLahir || formData.tempatLahir || '',
            tanggalLahir: cleanTanggalLahir || payload.tanggalLahir || '',
            jenisKelamin: payload.jenisKelamin || formData.jenisKelamin || 'L',
            tingkatan: payload.golongan || formData.golongan || 'Penghela',
            photo: payload.photo || formData.photo || '',
            jenisKta: formData.jenisKta || matchingKta?.jenisKta || 'Reguler',
            status: formData.statusKta || matchingKta?.status || (payload.isVerified ? 'approved' : 'pending'),
            ktaNumber: cleanKtaNumber || formData.ktaNumber || matchingKta?.ktaNumber || payload.ktaNumber || '',
            nomorKTA: cleanKtaNumber || formData.ktaNumber || matchingKta?.nomorKTA || payload.nomorKTA || '',
            nbm: cleanKtaNumber || formData.ktaNumber || matchingKta?.nbm || payload.nbm || '',
            verifiedAt: matchingKta?.verifiedAt || (payload.isVerified ? new Date().toLocaleDateString('id-ID') : ''),
            role: primaryRole,
            roles: synced.roles && synced.roles.length > 0 ? synced.roles : [primaryRole],
            pelatihan: synced.pelatihan
          };

          setKtaApps(prev => prev.map(k => (k.id === ktaPayload.id || (k.email && ktaPayload.email && k.email.toLowerCase().trim() === ktaPayload.email.toLowerCase().trim())) ? { ...k, ...ktaPayload } : k));

          await Promise.all([
            sheetsService.saveMember(payload).catch(e => console.warn("Sheets saveMember warning:", e)),
            firestoreService.saveMember(payload as User).catch(e => console.warn("Firestore saveMember warning:", e)),
            sheetsService.saveKTAApplication(ktaPayload).catch(e => console.warn("Sheets KTA sync warning:", e)),
            firestoreService.saveKTAApplication(ktaPayload).catch(e => console.warn("Firestore KTA sync warning:", e))
          ]);

          const [data, ktaData] = await Promise.all([
            sheetsService.getMembers(),
            sheetsService.getKTAApplications()
          ]);
          if (data) setMembers(data);
          if (ktaData) setKtaApps(ktaData);
        } finally {
          setBackgroundProcessingText(null);
        }
      })().catch(err => console.warn('Background save member warning:', err));

    } catch (error: any) {
      console.error('Save member error:', error);
      showToast('error', 'Gagal menyimpan anggota: ' + (error.message || 'Error tidak diketahui'));
    }
  };

  const handleDeleteMember = async (id: string) => {
    if (confirm('Yakin ingin menghapus anggota ini?')) {
      try {
        setMembers(prev => prev.filter(m => m.id !== id));
        showToast('success', 'Anggota berhasil dihapus!');

        (async () => {
          setBackgroundProcessingText('Menghapus anggota...');
          try {
            await sheetsService.deleteMember(id);
            const data = await sheetsService.getMembers();
            if (data) setMembers(data);
          } finally {
            setBackgroundProcessingText(null);
          }
        })().catch(err => console.warn('Background delete member warning:', err));

      } catch (error: any) {
        showToast('error', 'Gagal menghapus anggota: ' + (error?.message || 'Error'));
      }
    }
  };

  const handleChangeVerify = async (id: string) => {
    const member = members.find(m => m.id === id);
    if (!member) return;
    
    try {
      const newVerified = !member.isVerified;
      const updated = { 
        ...member, 
        isVerified: newVerified,
        statusAktivasi: newVerified ? 'Aktif' : (member.statusAktivasi || 'Belum Aktif'),
        statusPembayaran: newVerified ? 'Lunas' : (member.statusPembayaran || 'Belum Bayar')
      };

      // 1. Instantly update local members state
      setMembers(prev => prev.map(m => m.id === id ? updated : m));
      showToast('success', `Status verifikasi ${member.namaLengkap || 'Anggota'} diubah menjadi: ${updated.isVerified ? 'TERVERIFIKASI' : 'PENDING'}`);

      // 2. Background save
      (async () => {
        setBackgroundProcessingText('Memperbarui status verifikasi...');
        try {
          await sheetsService.saveMember(updated);
          const data = await sheetsService.getMembers();
          if (data?.length) setMembers(data);
        } finally {
          setBackgroundProcessingText(null);
        }
      })().catch(err => console.warn('Background verify sync warning:', err));

    } catch (error: any) {
      console.error(error);
      showToast('error', 'Gagal mengubah status verifikasi: ' + (error.message || 'Error tidak diketahui'));
    }
  };

  const handleToggleActivation = async (id: string) => {
    const member = members.find(m => m.id === id);
    if (!member) return;
    
    try {
      const isCurrentlyActive = member.statusAktivasi === 'Aktif' || member.statusPembayaran === 'Lunas';
      const newStatusAktivasi = isCurrentlyActive ? 'Belum Aktif' : 'Aktif';
      const newStatusPembayaran = isCurrentlyActive ? 'Belum Bayar' : 'Lunas';

      const updated = { 
        ...member, 
        statusAktivasi: newStatusAktivasi,
        statusPembayaran: newStatusPembayaran,
        isVerified: !isCurrentlyActive ? true : member.isVerified
      };

      // 1. Instantly update local members state
      setMembers(prev => prev.map(m => m.id === id ? updated : m));
      alert(`Status aktivasi ${member.namaLengkap || 'Anggota'} berhasil diperbarui menjadi: ${newStatusAktivasi.toUpperCase()}`);

      // 2. Background save
      (async () => {
        await firestoreService.saveMember(updated as User);
        await firestoreService.updateMember(member.id, updated);
        await sheetsService.saveMember(updated);
        const data = await sheetsService.getMembers();
        if (data?.length) setMembers(data);
      })().catch(err => console.warn('Background toggle activation sync warning:', err));

    } catch (error: any) {
      console.error(error);
      alert('Gagal mengubah status aktivasi: ' + (error.message || 'Error tidak diketahui'));
    }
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
      await sheetsService.saveMember({
        ...user,
        password: passwordFormData.newPassword
      });
      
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
      alert('Pengaturan berhasil disimpan');
    } catch (error) {
      alert('Gagal menyimpan pengaturan');
    } finally {
      setIsSavingSettings(false);
    }
  };

  const handleKtaImageUpload = (e: React.ChangeEvent<HTMLInputElement>, fieldName: string) => {
    const file = e.target.files?.[0];
    if (file) {
      if (file.size > 2 * 1024 * 1024) {
        alert("Ukuran file tidak boleh melebihi 2MB");
        return;
      }
      const reader = new FileReader();
      reader.onloadend = () => {
        setSettings((prev: any) => ({
          ...prev,
          [fieldName]: reader.result as string
        }));
      };
      reader.readAsDataURL(file);
    }
  };

  const handleResetKtaField = (fieldName: string) => {
    setSettings((prev: any) => ({
      ...prev,
      [fieldName]: ''
    }));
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

  const exportToCSV = () => {
    const headers = ['No', 'Nama Lengkap', 'Nomor WA', 'Kwarda', 'Golongan'];
    const csvData = filteredMembers.map((m, idx) => [
      idx + 1,
      m.namaLengkap,
      m.noHp,
      m.asalKwarda,
      m.golongan
    ]);
    
    let csvContent = "data:text/csv;charset=utf-8,\ufeff" 
      + headers.join(",") + "\n"
      + csvData.map(e => e.map(cell => `"${cell}"`).join(",")).join("\n");
      
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    const filterName = selectedFilters.join('_').replace(/\s+/g, '');
    link.setAttribute("download", `Data_HW_${filterName}_${new Date().toLocaleDateString()}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const exportToPDF = () => {
    const doc = new jsPDF() as any;
    const headers = [['No', 'Nama Lengkap', 'Nomor WA', 'Kwarda', 'Golongan']];
    const data = filteredMembers.map((m, idx) => [
      idx + 1,
      m.namaLengkap,
      m.noHp,
      m.asalKwarda,
      m.golongan
    ]);

    doc.setFontSize(16);
    doc.text('Data Anggota Gerakan Kepanduan HW', 14, 15);
    doc.setFontSize(10);
    doc.text(`Filter: ${selectedFilters.join(', ')}`, 14, 22);
    doc.text(`Dicetak pada: ${new Date().toLocaleString('id-ID')}`, 14, 27);

    autoTable(doc, {
      head: headers,
      body: data,
      startY: 35,
      theme: 'grid',
      styles: { fontSize: 8 },
      headStyles: { fillColor: '#1a413d' }
    });

    const filterName = selectedFilters.join('_').replace(/\s+/g, '');
    doc.save(`Data_HW_${filterName}.pdf`);
  };

  const exportKTAToExcel = () => {
    const targetApps = filteredKtaApps;

    const headers = ['No', 'Nomor KTA', 'Nama Lengkap', 'Email', 'No. WhatsApp', 'Tempat Lahir', 'Tanggal Lahir', 'Jenis Kelamin', 'Tingkatan', 'Asal Kwarda', 'Qabilah', 'Alamat', 'Jenis KTA', 'Status', 'Tanggal Ajuan'];
    const data = targetApps.map((k, idx) => [
      idx + 1,
      k.ktaNumber || '-',
      k.nama || '-',
      k.email || '-',
      k.noWa ? `'${k.noWa}` : '-',
      k.tempatLahir || '-',
      k.tanggalLahir || '-',
      k.jenisKelamin || '-',
      k.tingkatan || '-',
      k.asalDaerah || '-',
      k.qabilah || '-',
      k.alamat || '-',
      k.jenisKta || 'Digital',
      k.status === 'pending' ? 'Menunggu' : k.status === 'approved' ? 'Disetujui' : 'Ditolak',
      k.tanggalAjuan ? new Date(k.tanggalAjuan).toLocaleDateString('id-ID') : '-'
    ]);
    
    let csvContent = "\ufeff" 
      + headers.join(",") + "\n"
      + data.map(e => e.map(cell => `"${String(cell).replace(/"/g, '""')}"`).join(",")).join("\n");
      
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.setAttribute("href", url);
    const dateStr = new Date().toISOString().split('T')[0];
    const kwardaSuffix = ktaFilterKwarda !== 'Semua' ? `_${ktaFilterKwarda.replace(/\s+/g, '')}` : '';
    const statusSuffix = ktaFilterStatus !== 'Semua' ? `_${ktaFilterStatus}` : '';
    link.setAttribute("download", `Data_KTA_HW_Jateng${kwardaSuffix}${statusSuffix}_${dateStr}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const exportKTAToPDF = () => {
    const targetApps = filteredKtaApps;

    const doc = new jsPDF() as any;
    const headers = [['No', 'Nomor KTA', 'Nama Lengkap', 'Tingkatan', 'Kwarda / Qabilah', 'Status']];
    const data = targetApps.map((k, idx) => [
      idx + 1,
      k.ktaNumber || '-',
      k.nama || '-',
      k.tingkatan || '-',
      `${k.asalDaerah || '-'}${k.qabilah ? ` (${k.qabilah})` : ''}`,
      k.status === 'pending' ? 'Menunggu' : k.status === 'approved' ? 'Disetujui' : 'Ditolak'
    ]);

    doc.setFontSize(14);
    doc.text('Laporan Data Pendaftar KTA HW Jawa Tengah', 14, 15);
    doc.setFontSize(9);
    doc.text(`Kwartir Wilayah Hizbul Wathan Jawa Tengah - Dicetak: ${new Date().toLocaleString('id-ID')}`, 14, 21);
    doc.text(`Total Filter: ${targetApps.length} Pengajuan (Kwarda: ${ktaFilterKwarda}, Status: ${ktaFilterStatus === 'Semua' ? 'Semua Status' : ktaFilterStatus})`, 14, 26);

    autoTable(doc, {
      head: headers,
      body: data,
      startY: 32,
      theme: 'grid',
      styles: { fontSize: 8, cellPadding: 2 },
      headStyles: { fillColor: '#1a413d', textColor: '#ffffff', fontStyle: 'bold' }
    });

    const dateStr = new Date().toISOString().split('T')[0];
    doc.save(`Laporan_KTA_HW_Jateng_${dateStr}.pdf`);
  };

  const exportActivityParticipantsToExcel = () => {
    const rawList = activityApplicationsList.filter(app => {
      if (selectedActivityForParticipants === 'semua') return true;
      const targetAct = activitiesList.find(a => a.id === selectedActivityForParticipants) || { id: selectedActivityForParticipants };
      return isParticipantOfActivity(app, targetAct);
    });
    const list = sortActivityAppsByDate(rawList, true);
    
    let activityName = 'Semua_Kegiatan';
    if (selectedActivityForParticipants !== 'semua') {
      const selectedAct = activitiesList.find(a => a.id === selectedActivityForParticipants);
      if (selectedAct) {
        activityName = (selectedAct.namaKegiatan || 'Kegiatan').replace(/[^a-zA-Z0-9]/g, '_');
      }
    }

    const headers = ['No', 'Nama Lengkap', 'Nama Kegiatan', 'Unsur', 'Utusan / Qabilah', 'Jabatan', 'Kategori Undangan', 'No. WhatsApp', 'Tanggal Daftar'];
    const data = list.map((app, idx) => [
      idx + 1,
      app.namaLengkap || '-',
      app.namaKegiatan || '-',
      app.unsur || app.asalKwarda || '-',
      app.utusan || app.qabilahPtma || app.qabilah || '-',
      app.jabatan || '-',
      app.kategoriUndangan || '-',
      app.noHp ? `'${app.noHp}` : '-',
      app.tanggalDaftar ? new Date(app.tanggalDaftar).toLocaleDateString('id-ID') : '-'
    ]);

    let csvContent = "\ufeff" 
      + headers.join(",") + "\n"
      + data.map(e => e.map(cell => `"${String(cell).replace(/"/g, '""')}"`).join(",")).join("\n");

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.setAttribute("href", url);
    const dateStr = new Date().toISOString().split('T')[0];
    link.setAttribute("download", `Daftar_Hadir_Peserta_${activityName}_${dateStr}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const exportActivityParticipantsToPDF = () => {
    const rawList = activityApplicationsList.filter(app => {
      if (selectedActivityForParticipants === 'semua') return true;
      const targetAct = activitiesList.find(a => a.id === selectedActivityForParticipants) || { id: selectedActivityForParticipants };
      return isParticipantOfActivity(app, targetAct);
    });
    const list = sortActivityAppsByDate(rawList, true);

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
    const headers = [['No', 'Nama Lengkap', 'Unsur', 'Utusan / Qabilah', 'Jabatan', 'Undangan', 'No. WA']];
    const data = list.map((app, idx) => [
      idx + 1,
      app.namaLengkap || '-',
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

  // 1. Export Data Pelatihan (Kegiatan / Program Pelatihan)
  const exportTrainingActivitiesToExcel = () => {
    const rawActs = settings.trainingActivities || [];
    const acts = Array.isArray(rawActs) ? rawActs : (typeof rawActs === 'string' ? safeJsonParse(rawActs, []) : []);
    const list = acts.length > 0 ? acts : [
      { namaKegiatan: 'Pelatihan Jaya Melati 1 (Jati 1)', jenisPelatihan: 'Jaya Melati 1', lokasiPelatihan: 'Pusdiklat HW Jateng', tanggalPelatihan: 'Reguler', status: 'Buka', biayaPelatihan: 'Rp 50.000', noWhatsappPanitia: '089688754000' },
      { namaKegiatan: 'Pelatihan Jaya Melati 2 (Jati 2)', jenisPelatihan: 'Jaya Melati 2', lokasiPelatihan: 'Pusdiklat HW Jateng', tanggalPelatihan: 'Lanjutan', status: 'Buka', biayaPelatihan: 'Rp 75.000', noWhatsappPanitia: '089688754000' },
      { namaKegiatan: 'Pelatihan Jaya Rintisan 1 (Jari 1)', jenisPelatihan: 'Jaya Rintisan 1', lokasiPelatihan: 'Pusdiklat HW Jateng', tanggalPelatihan: 'Spesialis', status: 'Buka', biayaPelatihan: 'Rp 100.000', noWhatsappPanitia: '089688754000' }
    ];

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
      a.noWhatsappPanitia ? `'${a.noWhatsappPanitia}` : '-'
    ]);

    let csvContent = "\ufeff" 
      + headers.join(",") + "\n"
      + data.map(e => e.map(cell => `"${String(cell).replace(/"/g, '""')}"`).join(",")).join("\n");

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.setAttribute("href", url);
    const dateStr = new Date().toISOString().split('T')[0];
    link.setAttribute("download", `Data_Kegiatan_Pelatihan_HW_Jateng_${dateStr}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const exportTrainingActivitiesToPDF = () => {
    const rawActs = settings.trainingActivities || [];
    const acts = Array.isArray(rawActs) ? rawActs : (typeof rawActs === 'string' ? safeJsonParse(rawActs, []) : []);
    const list = acts.length > 0 ? acts : [
      { namaKegiatan: 'Pelatihan Jaya Melati 1 (Jati 1)', jenisPelatihan: 'Jaya Melati 1', lokasiPelatihan: 'Pusdiklat HW Jateng', tanggalPelatihan: 'Reguler', status: 'Buka', biayaPelatihan: 'Rp 50.000', noWhatsappPanitia: '089688754000' },
      { namaKegiatan: 'Pelatihan Jaya Melati 2 (Jati 2)', jenisPelatihan: 'Jaya Melati 2', lokasiPelatihan: 'Pusdiklat HW Jateng', tanggalPelatihan: 'Lanjutan', status: 'Buka', biayaPelatihan: 'Rp 75.000', noWhatsappPanitia: '089688754000' },
      { namaKegiatan: 'Pelatihan Jaya Rintisan 1 (Jari 1)', jenisPelatihan: 'Jaya Rintisan 1', lokasiPelatihan: 'Pusdiklat HW Jateng', tanggalPelatihan: 'Spesialis', status: 'Buka', biayaPelatihan: 'Rp 100.000', noWhatsappPanitia: '089688754000' }
    ];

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
  const exportTrainingParticipantsToExcel = () => {
    const list = filteredTrainingAppsList;

    const headers = ['No', 'Nama Lengkap', 'Email', 'No. WhatsApp', 'Nomor KTA', 'Tempat Lahir', 'Tanggal Lahir', 'Jenis Kelamin', 'Asal Kwarda / Daerah', 'Qabilah', 'Program Pelatihan', 'Pelatih Golongan', 'Status Pendaftaran', 'Status Pembayaran', 'Tanggal Ajuan'];
    const data = list.map((app, idx) => {
      const matchMember = members.find(m => 
        (m.id && app.userId && String(m.id) === String(app.userId)) ||
        (m.email && app.email && String(m.email).toLowerCase().trim() === String(app.email).toLowerCase().trim()) ||
        (m.namaLengkap && app.nama && String(m.namaLengkap).toLowerCase().trim() === String(app.nama).toLowerCase().trim())
      );
      const matchKta = ktaApps.find(k => 
        (k.userId && app.userId && String(k.userId) === String(app.userId)) ||
        (k.email && app.email && String(k.email).toLowerCase().trim() === String(app.email).toLowerCase().trim()) ||
        (k.nama && app.nama && String(k.nama).toLowerCase().trim() === String(app.nama).toLowerCase().trim())
      );

      const dispTempat = app.tempatLahir || matchMember?.tempatLahir || matchKta?.tempatLahir || (matchMember?.alamat ? cleanTempatLahir(matchMember.alamat) : '') || '-';
      const dispTanggal = app.tanggalLahir || matchMember?.tanggalLahir || matchKta?.tanggalLahir || '-';
      const dispNbm = app.nbm || app.ktaNumber || app.nomorKTA || matchMember?.ktaNumber || matchMember?.nomorKTA || matchMember?.nbm || matchKta?.ktaNumber || matchKta?.nomorKTA || matchKta?.nbm || '-';
      const dispJkRaw = app.jenisKelamin || matchMember?.jenisKelamin || matchKta?.jenisKelamin || 'L';
      const dispJk = (dispJkRaw === 'P' || dispJkRaw === 'Perempuan') ? 'Perempuan' : 'Laki-Laki';

      return [
        idx + 1,
        app.nama || app.namaLengkap || '-',
        app.email || '-',
        app.noWa ? `'${app.noWa}` : '-',
        dispNbm,
        dispTempat,
        dispTanggal,
        dispJk,
        app.asalDaerah || matchMember?.asalKwarda || matchKta?.asalDaerah || '-',
        app.qabilah || matchMember?.qabilah || matchKta?.qabilah || '-',
        app.pelatihanAkanDiikuti || 'Jaya Melati 1',
        app.pelatihGolongan || '-',
        app.status === 'pending' ? 'Menunggu' : app.status === 'approved' ? 'Disetujui' : 'Ditolak',
        app.statusPembayaran || 'Lunas',
        app.createdAt ? new Date(app.createdAt).toLocaleDateString('id-ID') : '-'
      ];
    });

    let csvContent = "\ufeff" 
      + headers.join(",") + "\n"
      + data.map(e => e.map(cell => `"${String(cell).replace(/"/g, '""')}"`).join(",")).join("\n");

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.setAttribute("href", url);
    const dateStr = new Date().toISOString().split('T')[0];
    const statusSuffix = trainingFilterStatus !== 'Semua' ? `_${trainingFilterStatus}` : '';
    link.setAttribute("download", `Data_Peserta_Pelatihan_HW_Jateng${statusSuffix}_${dateStr}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const exportTrainingParticipantsToPDF = () => {
    const list = filteredTrainingAppsList;

    const doc = new jsPDF() as any;
    const headers = [['No', 'Nama Peserta', 'No. KTA / WA', 'Asal Daerah / Qabilah', 'Program Pelatihan', 'Status']];
    const data = list.map((app, idx) => {
      const matchMember = members.find(m => (m.id && app.userId && String(m.id) === String(app.userId)) || (m.email && app.email && String(m.email).toLowerCase().trim() === String(app.email).toLowerCase().trim()));
      const dispNbm = app.nbm || app.ktaNumber || app.nomorKTA || matchMember?.ktaNumber || matchMember?.nbm || '-';
      return [
        idx + 1,
        app.nama || app.namaLengkap || '-',
        `${dispNbm} / ${app.noWa || '-'}`,
        `${app.asalDaerah || '-'}${app.qabilah ? ` (${app.qabilah})` : ''}`,
        app.pelatihanAkanDiikuti || 'Jaya Melati 1',
        app.status === 'pending' ? 'Menunggu' : app.status === 'approved' ? 'Disetujui' : 'Ditolak'
      ];
    });

    doc.setFontSize(14);
    doc.text('LAPORAN DATA PESERTA PELATIHAN HW JATENG', 14, 15);
    doc.setFontSize(9);
    doc.text(`Kwartir Wilayah Hizbul Wathan Jawa Tengah - Dicetak: ${new Date().toLocaleString('id-ID')}`, 14, 21);
    doc.text(`Total Filter: ${list.length} Peserta (Status: ${trainingFilterStatus === 'Semua' ? 'Semua Status' : trainingFilterStatus})`, 14, 26);

    autoTable(doc, {
      head: headers,
      body: data,
      startY: 32,
      theme: 'grid',
      styles: { fontSize: 8, cellPadding: 2 },
      headStyles: { fillColor: '#1a413d', textColor: '#ffffff', fontStyle: 'bold' }
    });

    const dateStr = new Date().toISOString().split('T')[0];
    doc.save(`Laporan_Peserta_Pelatihan_HW_Jateng_${dateStr}.pdf`);
  };

  // 3. Export Data Presensi Pelatihan
  const exportTrainingAttendanceToExcel = () => {
    const sessionList = TRAINING_PROGRAMS[0]?.sessions || [];
    const sessions = sessionList.map(s => s.id);

    const sysEmails = ['admin@hwjateng.com', 'materihw@gmail.com', 'medkom@hwjateng.com', 'admin@hw.org'];
    const enrolled = trainingApps.filter(app => {
      const name = (app?.nama || app?.namaLengkap || '').trim();
      const email = (app?.email || '').toLowerCase().trim();
      if (!name || name === '-' || name.toLowerCase() === 'tanpa nama' || name.includes('@') || sysEmails.includes(email)) return false;
      return isApprovedParticipant(app);
    }).sort((a, b) => (a.nama || a.namaLengkap || '').localeCompare(b.nama || b.namaLengkap || '', 'id', { sensitivity: 'base' }));

    const sessionHeaders = sessionList.map(s => `${s.id} (${s.title})`);
    const headers = ['No', 'Nama Peserta', 'Nomor KTA / NBM', 'Program Pelatihan', 'Asal Daerah', 'Qabilah', ...sessionHeaders, 'Jumlah Hadir', 'Total Sesi', 'Persentase Kehadiran (%)'];

    const data = enrolled.map((app, idx) => {
      let attObj: Record<string, any> = {};
      if (app.kehadiran) {
        attObj = safeJsonParse<Record<string, any>>(app.kehadiran, {});
      }
      const totalSessions = sessions.length;
      const attendedSessions = sessions.filter(sesi => isSessionPresent(attObj, sesi)).length;
      const attendancePercentage = totalSessions > 0 ? Math.round((attendedSessions / totalSessions) * 100) : 0;

      const sessionStatuses = sessions.map(sesi => {
        const isPresent = isSessionPresent(attObj, sesi);
        const rawItem = attObj[sesi];
        if (isPresent) {
          const ts = typeof rawItem === 'object' && rawItem?.timestamp ? ` (${rawItem.timestamp})` : '';
          return `Hadir${ts}`;
        }
        if ((typeof rawItem === 'object' && rawItem?.status === 'izin') || (typeof rawItem === 'string' && rawItem === 'izin')) {
          return 'Izin';
        }
        return 'Absen';
      });

      const matchMember = members.find(m => (m.id && app.userId && String(m.id) === String(app.userId)) || (m.email && app.email && String(m.email).toLowerCase().trim() === String(app.email).toLowerCase().trim()));
      const dispNbm = app.nbm || app.ktaNumber || app.nomorKTA || matchMember?.ktaNumber || matchMember?.nbm || '-';

      return [
        idx + 1,
        app.nama || app.namaLengkap || '-',
        dispNbm,
        app.pelatihanAkanDiikuti || app.jenisPelatihan || 'Pelatihan HW',
        app.asalDaerah || '-',
        app.qabilah || '-',
        ...sessionStatuses,
        attendedSessions,
        totalSessions,
        `${attendancePercentage}%`
      ];
    });

    let csvContent = "\ufeff" 
      + headers.join(",") + "\n"
      + data.map(e => e.map(cell => `"${String(cell).replace(/"/g, '""')}"`).join(",")).join("\n");

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.setAttribute("href", url);
    const dateStr = new Date().toISOString().split('T')[0];
    link.setAttribute("download", `Data_Presensi_Pelatihan_${dateStr}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const exportTrainingAttendanceToPDF = () => {
    const sessionList = TRAINING_PROGRAMS[0]?.sessions || [];
    const sessions = sessionList.map(s => s.id);

    const sysEmails = ['admin@hwjateng.com', 'materihw@gmail.com', 'medkom@hwjateng.com', 'admin@hw.org'];
    const enrolled = trainingApps.filter(app => {
      const name = (app?.nama || app?.namaLengkap || '').trim();
      const email = (app?.email || '').toLowerCase().trim();
      if (!name || name === '-' || name.toLowerCase() === 'tanpa nama' || name.includes('@') || sysEmails.includes(email)) return false;
      return isApprovedParticipant(app);
    }).sort((a, b) => (a.nama || a.namaLengkap || '').localeCompare(b.nama || b.namaLengkap || '', 'id', { sensitivity: 'base' }));

    const doc = new jsPDF() as any;
    const headers = [['No', 'Nama Peserta', 'Pelatihan', 'Asal Daerah / Qabilah', 'Jumlah Hadir', 'Total Sesi', '% Kehadiran']];
    const data = enrolled.map((app, idx) => {
      let attObj: Record<string, any> = {};
      if (app.kehadiran) {
        attObj = safeJsonParse<Record<string, any>>(app.kehadiran, {});
      }
      const totalSessions = sessions.length;
      const attendedSessions = sessions.filter(sesi => isSessionPresent(attObj, sesi)).length;
      const attendancePercentage = totalSessions > 0 ? Math.round((attendedSessions / totalSessions) * 100) : 0;

      return [
        idx + 1,
        app.nama || app.namaLengkap || '-',
        app.pelatihanAkanDiikuti || app.jenisPelatihan || 'Pelatihan HW',
        `${app.asalDaerah || '-'}${app.qabilah ? ` (${app.qabilah})` : ''}`,
        attendedSessions,
        totalSessions,
        `${attendancePercentage}%`
      ];
    });

    doc.setFontSize(14);
    doc.text(`REKAPITULASI PRESENSI PELATIHAN HW JATENG`, 14, 15);
    doc.setFontSize(9);
    doc.text(`Kwartir Wilayah Hizbul Wathan Jawa Tengah - Dicetak: ${new Date().toLocaleString('id-ID')}`, 14, 21);
    doc.text(`Total Peserta: ${enrolled.length} Orang | Jumlah Sesi Kurikulum: ${sessions.length}`, 14, 26);

    autoTable(doc, {
      head: headers,
      body: data,
      startY: 32,
      theme: 'grid',
      styles: { fontSize: 8, cellPadding: 2 },
      headStyles: { fillColor: '#1a413d', textColor: '#ffffff', fontStyle: 'bold' }
    });

    const dateStr = new Date().toISOString().split('T')[0];
    doc.save(`Rekap_Presensi_Pelatihan_${dateStr}.pdf`);
  };

  // 4. Export Data Kelulusan Pelatihan
  const exportTrainingGraduationToExcel = () => {
    const sysEmails = ['admin@hwjateng.com', 'materihw@gmail.com', 'medkom@hwjateng.com', 'admin@hw.org'];
    const enrolled = trainingApps.filter(app => {
      const name = (app?.nama || app?.namaLengkap || '').trim();
      const email = (app?.email || '').toLowerCase().trim();
      if (!name || name === '-' || name.toLowerCase() === 'tanpa nama' || name.includes('@') || sysEmails.includes(email)) return false;
      return isApprovedParticipant(app);
    }).sort((a, b) => (a.nama || a.namaLengkap || '').localeCompare(b.nama || b.namaLengkap || '', 'id', { sensitivity: 'base' }));

    const headers = ['No', 'Nama Peserta', 'Nomor KTA / NBM', 'Program Pelatihan', 'Asal Daerah', 'Qabilah', 'Nilai / Predikat', 'Kehadiran (%)', 'Tugas (%)', 'Status Kelulusan', 'Catatan / Ulasan Pelatih'];
    const data = enrolled.map((app, idx) => {
      const calc = getCalculatedGrading(app);
      const matchMember = members.find(m => (m.id && app.userId && String(m.id) === String(app.userId)) || (m.email && app.email && String(m.email).toLowerCase().trim() === String(app.email).toLowerCase().trim()));
      const dispNbm = app.nbm || app.ktaNumber || app.nomorKTA || matchMember?.ktaNumber || matchMember?.nbm || '-';
      const progName = app.pelatihanAkanDiikuti || app.jenisPelatihan || 'Pelatihan';

      return [
        idx + 1,
        app.nama || app.namaLengkap || '-',
        dispNbm,
        progName,
        app.asalDaerah || '-',
        app.qabilah || '-',
        app.nilai || `${calc.finalPercentage}%`,
        `${calc.attendancePercentage}%`,
        `${calc.assignmentPercentage}%`,
        app.statusKelulusan || calc.calculatedStatus || 'Belum Diproses',
        app.remark || '-'
      ];
    });

    let csvContent = "\ufeff" 
      + headers.join(",") + "\n"
      + data.map(e => e.map(cell => `"${String(cell).replace(/"/g, '""')}"`).join(",")).join("\n");

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.setAttribute("href", url);
    const dateStr = new Date().toISOString().split('T')[0];
    link.setAttribute("download", `Data_Kelulusan_Pelatihan_${dateStr}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const exportTrainingGraduationToPDF = () => {
    const sysEmails = ['admin@hwjateng.com', 'materihw@gmail.com', 'medkom@hwjateng.com', 'admin@hw.org'];
    const enrolled = trainingApps.filter(app => {
      const name = (app?.nama || app?.namaLengkap || '').trim();
      const email = (app?.email || '').toLowerCase().trim();
      if (!name || name === '-' || name.toLowerCase() === 'tanpa nama' || name.includes('@') || sysEmails.includes(email)) return false;
      return isApprovedParticipant(app);
    }).sort((a, b) => (a.nama || a.namaLengkap || '').localeCompare(b.nama || b.namaLengkap || '', 'id', { sensitivity: 'base' }));

    const doc = new jsPDF() as any;
    const headers = [['No', 'Nama Peserta', 'Asal Daerah / Qabilah', 'Nilai / Predikat', '% Presensi', '% Tugas', 'Status Kelulusan']];
    const data = enrolled.map((app, idx) => {
      const calc = getCalculatedGrading(app);
      return [
        idx + 1,
        app.nama || app.namaLengkap || '-',
        `${app.asalDaerah || '-'}${app.qabilah ? ` (${app.qabilah})` : ''}`,
        app.nilai || `${calc.finalPercentage}%`,
        `${calc.attendancePercentage}%`,
        `${calc.assignmentPercentage}%`,
        app.statusKelulusan || calc.calculatedStatus || 'Belum Diproses'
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
      styles: { fontSize: 8, cellPadding: 2 },
      headStyles: { fillColor: '#1a413d', textColor: '#ffffff', fontStyle: 'bold' }
    });

    const dateStr = new Date().toISOString().split('T')[0];
    doc.save(`Laporan_Kelulusan_Pelatihan_${dateStr}.pdf`);
  };

  // 5. Export Piagam Tervalidasi
  const exportValidatedCertificatesToExcel = () => {
    const sysEmails = ['admin@hwjateng.com', 'materihw@gmail.com', 'medkom@hwjateng.com', 'admin@hw.org'];
    const graduates = trainingApps.filter(app => {
      const name = (app?.nama || app?.namaLengkap || '').trim();
      const email = (app?.email || '').toLowerCase().trim();
      if (!name || name === '-' || name.toLowerCase() === 'tanpa nama' || name.includes('@') || sysEmails.includes(email)) return false;
      const isGrad = app.statusKelulusan === 'Lulus' || app.statusKelulusan === 'Lulus Bersyarat' || getCalculatedGrading(app).calculatedStatus !== 'Tidak Lulus';
      return isApprovedParticipant(app) && isGrad;
    });

    const headers = ['No', 'No. Seri Piagam', 'Nama Peserta', 'Nomor KTA / NBM', 'Program Pelatihan', 'Predikat Nilai', 'Asal Daerah', 'Qabilah', 'Status Validasi', 'Tanggal Terbit', 'URL Verifikasi'];
    const data = graduates.map((app, idx) => {
      const matchMember = members.find(m => (m.id && app.userId && String(m.id) === String(app.userId)) || (m.email && app.email && String(m.email).toLowerCase().trim() === String(app.email).toLowerCase().trim()));
      const dispNbm = app.nbm || app.ktaNumber || app.nomorKTA || matchMember?.ktaNumber || matchMember?.nbm || '-';
      const serialNo = `HW-JT/PLT/${new Date().getFullYear()}/${app.id.slice(0, 4).toUpperCase()}`;
      const verifyUrl = `${window.location.origin}/pelatihan?verify=${app.id}`;
      const progName = app.trainingTitle || app.program || app.tingkat || 'Pelatihan HW';

      return [
        idx + 1,
        serialNo,
        app.nama || app.namaLengkap || '-',
        dispNbm,
        progName,
        app.nilai || 'A',
        app.asalDaerah || '-',
        app.qabilah || '-',
        'Tervalidasi / Valid (Sah Kwarwil HW Jateng)',
        app.updatedAt ? new Date(app.updatedAt).toLocaleDateString('id-ID') : new Date().toLocaleDateString('id-ID'),
        verifyUrl
      ];
    });

    let csvContent = "\ufeff" 
      + headers.join(",") + "\n"
      + data.map(e => e.map(cell => `"${String(cell).replace(/"/g, '""')}"`).join(",")).join("\n");

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.setAttribute("href", url);
    const dateStr = new Date().toISOString().split('T')[0];
    link.setAttribute("download", `Data_Piagam_Tervalidasi_${dateStr}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const exportValidatedCertificatesToPDF = () => {
    const sysEmails = ['admin@hwjateng.com', 'materihw@gmail.com', 'medkom@hwjateng.com', 'admin@hw.org'];
    const graduates = trainingApps.filter(app => {
      const name = (app?.nama || app?.namaLengkap || '').trim();
      const email = (app?.email || '').toLowerCase().trim();
      if (!name || name === '-' || name.toLowerCase() === 'tanpa nama' || name.includes('@') || sysEmails.includes(email)) return false;
      const isGrad = app.statusKelulusan === 'Lulus' || app.statusKelulusan === 'Lulus Bersyarat' || getCalculatedGrading(app).calculatedStatus !== 'Tidak Lulus';
      return isApprovedParticipant(app) && isGrad;
    });

    const doc = new jsPDF() as any;
    const headers = [['No', 'No. Seri Piagam', 'Nama Peserta', 'Predikat', 'Asal Daerah / Qabilah', 'Status Validasi']];
    const data = graduates.map((app, idx) => {
      const serialNo = `HW-JT/PLT/${new Date().getFullYear()}/${app.id.slice(0, 4).toUpperCase()}`;
      return [
        idx + 1,
        serialNo,
        app.nama || app.namaLengkap || '-',
        app.nilai || 'A',
        `${app.asalDaerah || '-'}${app.qabilah ? ` (${app.qabilah})` : ''}`,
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
      styles: { fontSize: 8, cellPadding: 2 },
      headStyles: { fillColor: '#1a413d', textColor: '#ffffff', fontStyle: 'bold' }
    });

    const dateStr = new Date().toISOString().split('T')[0];
    doc.save(`Laporan_Piagam_Tervalidasi_${dateStr}.pdf`);
  };

  const getMemberRegionalCodeIndex = (m: any): number => {
    const kwardaStr = (m.asalKwarda || '').trim().toLowerCase();
    const qabilahStr = (m.qabilah || '').trim().toLowerCase();

    for (let i = 0; i < 35; i++) {
      const item = KWARDA_QABILAH_JATENG[i];
      const itemName = item.name.toLowerCase();
      const cleanItemName = itemName.replace('kabupaten ', '').replace('kota ', '');

      if (kwardaStr) {
        if (
          kwardaStr === itemName ||
          kwardaStr === cleanItemName ||
          itemName.includes(kwardaStr) ||
          kwardaStr.includes(cleanItemName)
        ) {
          return parseInt(item.code, 10);
        }
      }
    }

    for (let i = 35; i < KWARDA_QABILAH_JATENG.length; i++) {
      const item = KWARDA_QABILAH_JATENG[i];
      const itemName = item.name.toLowerCase();
      const matchParen = item.name.match(/\(([^)]+)\)/);
      const acronym = matchParen ? matchParen[1].toLowerCase() : '';

      const checkStr = (val: string) => {
        if (!val) return false;
        return (
          val === itemName ||
          itemName.includes(val) ||
          val.includes(itemName) ||
          (acronym && val.includes(acronym)) ||
          (acronym && acronym.includes(val))
        );
      };

      if (checkStr(qabilahStr) || checkStr(kwardaStr)) {
        return parseInt(item.code, 10);
      }
    }

    return 999;
  };

  const deduplicatedMemberList = React.useMemo(() => {
    return deduplicateMembers(members || []);
  }, [members]);

  const filteredMembers = React.useMemo(() => {
    return deduplicatedMemberList
      .filter(m => {
        const q = safeLower(searchQuery).trim();
        const matchesSearch = !q || (
          safeLower(m.namaLengkap).includes(q) ||
          safeLower(m.asalKwarda).includes(q) ||
          safeLower(m.email).includes(q)
        );
        
        const isInternal = m.role === 'superadmin' || m.role === 'admin';
        if (isInternal) return false;

        if (selectedFilters.includes('Semua') || selectedFilters.length === 0) return matchesSearch;
        
        return matchesSearch && selectedFilters.some(filter => {
          if (filter === 'Pending Verifikasi') return !m.isVerified || safeLower(m.status) === 'pending' || safeLower(m.status) === 'menunggu';
          if (filter === 'Laki-laki') return m.jenisKelamin === 'L';
          if (filter === 'Perempuan') return m.jenisKelamin === 'P';
          if (filter === 'Athfal') return (m.golongan === 'Athfal' || m.golongan === 'Tunas Athfal');
          if (filter === 'Pengenal') return m.golongan === 'Pengenal';
          if (filter === 'Penghela') return m.golongan === 'Penghela';
          if (filter === 'Penuntun') return m.golongan === 'Penuntun';

          const normRoles = parseRolesField(m.roles, m.role);
          const pList = Array.isArray(m.pelatihan) ? m.pelatihan.map((p: any) => String(p).toLowerCase()) : [];

          if (filter === 'Dewan Sugli') return normRoles.includes('sugli') || normRoles.includes('sugli_daerah') || normRoles.includes('sugli_wilayah') || (m.role || '').includes('sugli');
          if (filter === 'Kwarda') return normRoles.includes('kwarda') || normRoles.includes('admin_kwarda') || (m.role || '').includes('kwarda');

          if (filter === 'Jaya Melati 1') {
            return normRoles.includes('jati1') || pList.some(p => p.includes('jati 1') || p.includes('melati 1') || p.includes('jati1'));
          }
          if (filter === 'Jaya Melati 2') {
            return normRoles.includes('jati2') || pList.some(p => p.includes('jati 2') || p.includes('melati 2') || p.includes('jati2'));
          }
          if (filter === 'Jaya Matahari 1') {
            return normRoles.includes('jari1') || pList.some(p => p.includes('jari 1') || p.includes('matahari 1') || p.includes('jari1'));
          }
          return false;
        });
      })
      .sort((a, b) => {
        const codeA = getMemberRegionalCodeIndex(a);
        const codeB = getMemberRegionalCodeIndex(b);

        if (codeA !== codeB) {
          return codeA - codeB;
        }

        const nameA = (a.namaLengkap || '').trim();
        const nameB = (b.namaLengkap || '').trim();
        return nameA.localeCompare(nameB, 'id', { sensitivity: 'base' });
      });
  }, [deduplicatedMemberList, searchQuery, selectedFilters]);

  const stats = React.useMemo(() => {
    return {
      total: deduplicatedMemberList.filter(m => m.role !== 'superadmin' && m.role !== 'admin').length,
      laki: deduplicatedMemberList.filter(m => m.jenisKelamin === 'L' && m.role !== 'superadmin' && m.role !== 'admin').length,
      perempuan: deduplicatedMemberList.filter(m => m.jenisKelamin === 'P' && m.role !== 'superadmin' && m.role !== 'admin').length,
      verified: deduplicatedMemberList.filter(m => m.isVerified && m.role !== 'superadmin' && m.role !== 'admin').length,
      athfal: deduplicatedMemberList.filter(m => (m.golongan === 'Athfal' || m.golongan === 'Tunas Athfal') && m.role !== 'superadmin' && m.role !== 'admin').length,
      pengenal: deduplicatedMemberList.filter(m => m.golongan === 'Pengenal' && m.role !== 'superadmin' && m.role !== 'admin').length,
      penghela: deduplicatedMemberList.filter(m => m.golongan === 'Penghela' && m.role !== 'superadmin' && m.role !== 'admin').length,
      penuntun: deduplicatedMemberList.filter(m => m.golongan === 'Penuntun' && m.role !== 'superadmin' && m.role !== 'admin').length,
      sugli: deduplicatedMemberList.filter(m => {
        if (m.role === 'superadmin' || m.role === 'admin') return false;
        const normRoles = parseRolesField(m.roles, m.role);
        return normRoles.includes('sugli') || normRoles.includes('sugli_daerah') || normRoles.includes('sugli_wilayah') || (m.role || '').includes('sugli');
      }).length,
      kwarda: deduplicatedMemberList.filter(m => {
        if (m.role === 'superadmin' || m.role === 'admin') return false;
        const normRoles = parseRolesField(m.roles, m.role);
        return normRoles.includes('kwarda') || normRoles.includes('admin_kwarda') || (m.role || '').includes('kwarda');
      }).length,
      jm1: deduplicatedMemberList.filter(m => {
        if (m.role === 'superadmin' || m.role === 'admin') return false;
        const normRoles = parseRolesField(m.roles, m.role);
        const pList = Array.isArray(m.pelatihan) ? m.pelatihan.map((x: any) => String(x).toLowerCase()) : [];
        return normRoles.includes('jati1') || pList.some(x => x.includes('jati 1') || x.includes('melati 1') || x.includes('jati1'));
      }).length,
      jm2: deduplicatedMemberList.filter(m => {
        if (m.role === 'superadmin' || m.role === 'admin') return false;
        const normRoles = parseRolesField(m.roles, m.role);
        const pList = Array.isArray(m.pelatihan) ? m.pelatihan.map((x: any) => String(x).toLowerCase()) : [];
        return normRoles.includes('jati2') || pList.some(x => x.includes('jati 2') || x.includes('melati 2') || x.includes('jati2'));
      }).length,
      jm3: deduplicatedMemberList.filter(m => {
        if (m.role === 'superadmin' || m.role === 'admin') return false;
        const normRoles = parseRolesField(m.roles, m.role);
        const pList = Array.isArray(m.pelatihan) ? m.pelatihan.map((x: any) => String(x).toLowerCase()) : [];
        return normRoles.includes('jari1') || pList.some(x => x.includes('jari 1') || x.includes('matahari 1') || x.includes('jari1'));
      }).length
    };
  }, [deduplicatedMemberList]);

  // High-performance Pagination States
  const [memberPage, setMemberPage] = useState(1);
  const [memberPageSize, setMemberPageSize] = useState(25);

  const [ktaPage, setKtaPage] = useState(1);
  const [ktaPageSize, setKtaPageSize] = useState(25);

  const [trainingPage, setTrainingPage] = useState(1);
  const [trainingPageSize, setTrainingPageSize] = useState(100);

  const [activityPage, setActivityPage] = useState(1);
  const [activityPageSize, setActivityPageSize] = useState(25);

  // Auto reset page numbers when search / filter criteria change
  useEffect(() => {
    setMemberPage(1);
  }, [searchQuery, selectedFilters]);

  useEffect(() => {
    setKtaPage(1);
  }, [ktaSearchQuery, ktaFilterStatus, ktaFilterKwarda, ktaSortBy]);

  useEffect(() => {
    setTrainingPage(1);
  }, [trainingSearchQuery, trainingFilterStatus, trainingFilterActivity]);

  useEffect(() => {
    setActivityPage(1);
  }, [selectedActivityForParticipants]);

  // Paginated Slices & Totals
  const paginatedMembers = useMemo(() => {
    const start = (memberPage - 1) * memberPageSize;
    return filteredMembers.slice(start, start + memberPageSize);
  }, [filteredMembers, memberPage, memberPageSize]);

  const totalMemberPages = Math.max(1, Math.ceil(filteredMembers.length / memberPageSize));

  const paginatedKtaApps = useMemo(() => {
    const start = (ktaPage - 1) * ktaPageSize;
    return filteredKtaApps.slice(start, start + ktaPageSize);
  }, [filteredKtaApps, ktaPage, ktaPageSize]);

  const totalKtaPages = Math.max(1, Math.ceil(filteredKtaApps.length / ktaPageSize));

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

  const ktaLookupMap = useMemo(() => {
    const map = new Map<string, any>();
    for (const k of ktaApps) {
      if (k.userId) map.set(String(k.userId), k);
      if (k.email) map.set(String(k.email).toLowerCase().trim(), k);
      if (k.nama) map.set(String(k.nama).toLowerCase().trim(), k);
    }
    return map;
  }, [ktaApps]);

  const filteredTrainingAppsList = useMemo(() => {
    const sysEmails = ['admin@hwjateng.com', 'materihw@gmail.com', 'medkom@hwjateng.com', 'admin@hw.org'];
    const query = trainingSearchQuery.toLowerCase().trim();

    return trainingApps.filter(app => {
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
          const acts = allTrainingActivitiesList;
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
  }, [trainingApps, trainingSearchQuery, trainingFilterStatus, trainingFilterActivity, settings.trainingActivities, settings.trainingTypes, allTrainingActivitiesList]);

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

  const membersWithUpgradeRequests = members.filter(m => isValidName(m.namaLengkap || (m as any).nama) && Array.isArray(m.upgradeRequests) && m.upgradeRequests.length > 0);
  const pendingMembers = members.filter(m => {
    if (!isValidName(m.namaLengkap || (m as any).nama)) return false;
    if (m.role === 'superadmin' || m.role === 'admin') return false;
    const s = (m.status || '').toString().trim().toLowerCase();
    return !m.isVerified || s === 'pending' || s === 'menunggu' || s === 'belum verifikasi';
  });
  const pendingKtaApps = allPendingKtaQueue;
  const readNotificationIds = useMemo(() => {
    return new Set(getReadNotificationIds(user?.email || user?.id));
  }, [user?.email, user?.id]);

  const pendingTrainingApps = trainingApps.filter(t => {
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

  const submittedTaskApps = trainingApps.filter(t => {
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

  const totalNotifications = (isDiklatAdmin ? 0 : (membersWithUpgradeRequests.length + pendingMembers.length + pendingKtaApps.length)) + pendingTrainingApps.length + submittedTaskApps.length;

  // When admin views Pelatihan tab, automatically mark admin training notifications as read
  useEffect(() => {
    if (activeTab === 'pelatihan') {
      const userKey = (user?.email || user?.id || '').toLowerCase().trim();
      const allNotifs = buildAllNotifications({ user });
      const trainingAdminNotifs = allNotifs.filter(n => n.id.startsWith('admin-training-app-') || n.id.startsWith('admin-task-app-'));
      if (trainingAdminNotifs.length > 0) {
        markAllNotificationsAsRead(trainingAdminNotifs.map(n => n.id), userKey);
      }
      markNotificationAsRead('admin-training-all', userKey);
      markNotificationAsRead('admin-task-all', userKey);
    }
  }, [activeTab, user?.email, user?.id]);

    // Simple RBAC check
  if (!isAuthenticated || (user?.role !== 'admin' && user?.role !== 'superadmin' && user?.role !== 'admin_diklat' && !(user as any)?.adminType && !isPelatihUser)) {
    return <Navigate to="/" />;
  }

  return (
    <div className="space-y-6 pb-24">
      {/* Header */}
      <div className="bg-white p-6 rounded-[2.5rem] border border-gray-100 shadow-sm flex items-center justify-between">
        <div className="flex items-center gap-4">
          <div className="p-4 bg-hw-dark text-white rounded-2xl shadow-lg shadow-hw-dark/20">
            <Shield size={28} />
          </div>
          <div>
            <h2 className="text-xl font-display font-black text-gray-800 tracking-tight">
              {isPelatihOnly ? 'Dashboard Pengelolaan Pelatihan' : (isDiklatAdmin ? 'Dashboard Admin Diklat' : 'Dashboard Admin')}
            </h2>
            <div className="flex items-center gap-2 mt-1">
              <span className="px-2 py-0.5 bg-hw-green/10 text-hw-green text-[9px] font-black uppercase rounded-lg tracking-wider">
                {isPelatihOnly ? 'Mode Pelatih • Tim Pelatih HW Jateng' : (isDiklatAdmin ? 'Admin Diklat' : user?.role)}
              </span>
              <span className="w-1 h-1 bg-gray-300 rounded-full"></span>
              <span className="text-[10px] text-gray-400 font-bold uppercase tracking-widest">
                Gerakan Kepanduan Hizbul Wathan
              </span>
            </div>
          </div>
        </div>
        <div className="flex items-center gap-3">
          {/* Mode Switcher - Only shown for appointed Jaya Matahari trainers (isPelatihOnly) */}
          {isPelatihOnly && (
            <div className="hidden sm:flex bg-gray-100 p-1 rounded-2xl items-center border border-gray-200/60 shadow-xs">
              <Link
                to="/pelatihan"
                className="px-3 py-1.5 rounded-xl text-[10px] font-black uppercase tracking-wider text-gray-500 hover:text-gray-800 transition-all cursor-pointer"
              >
                Mode Anggota
              </Link>
              <span
                className="px-3 py-1.5 rounded-xl text-[10px] font-black uppercase tracking-wider bg-hw-green text-white shadow-xs flex items-center gap-1 cursor-default"
              >
                <GraduationCap size={13} />
                Mode Pelatih
              </span>
            </div>
          )}

          <Link 
            to="/" 
            className="hidden sm:flex items-center gap-2 px-4 py-2 border border-gray-100 rounded-xl text-xs font-bold text-gray-500 hover:bg-gray-50 transition-all"
          >
            <Layout size={16} /> Ke Tampilan Depan
          </Link>
          <button 
            onClick={() => useAuthStore.getState().logout()}
            className="p-3 text-red-500 bg-red-50 rounded-xl hover:bg-red-100 transition-all cursor-pointer"
            title="Keluar"
          >
            <LogOut size={20} />
          </button>
        </div>
      </div>

      {/* Navigation Tabs */}
      {!isPelatihOnly && (
        <div className="w-full pb-3 sticky top-0 bg-gray-50/95 backdrop-blur-xs z-10 -mx-4 px-4 pt-2 border-b border-gray-200/60">
          <div className="flex flex-nowrap items-center gap-1.5 sm:gap-2 max-w-7xl mx-auto overflow-x-auto scrollbar-none py-1 px-1 touch-pan-x justify-start xl:justify-center">
            {[
              (!isDiklatAdmin) && { id: 'anggota', label: 'Anggota', icon: Users, badge: pendingMembers.length + membersWithUpgradeRequests.length, activeClass: 'bg-gradient-to-r from-emerald-500 via-teal-500 to-blue-600 text-white shadow-md shadow-emerald-500/25 ring-2 ring-emerald-400', hoverClass: 'hover:border-emerald-300 hover:text-emerald-600' },
              (!isDiklatAdmin) && { id: 'kta', label: 'KTA', icon: CreditCard, badge: pendingKtaApps.length, activeClass: 'bg-gradient-to-r from-emerald-600 to-teal-700 text-white shadow-md shadow-emerald-600/25 ring-2 ring-emerald-500', hoverClass: 'hover:border-emerald-300 hover:text-emerald-600' },
              { id: 'pelatihan', label: 'Pelatihan', icon: GraduationCap, badge: activeTab === 'pelatihan' ? 0 : (pendingTrainingApps.length + submittedTaskApps.length), activeClass: 'bg-gradient-to-r from-amber-500 to-orange-600 text-white shadow-md shadow-orange-500/25 ring-2 ring-amber-400', hoverClass: 'hover:border-amber-300 hover:text-orange-600' },
              (!isDiklatAdmin) && { id: 'kegiatan', label: 'Kegiatan', icon: Calendar, activeClass: 'bg-gradient-to-r from-cyan-500 to-blue-600 text-white shadow-md shadow-cyan-500/25 ring-2 ring-cyan-400', hoverClass: 'hover:border-cyan-300 hover:text-cyan-600' },
              { id: 'kwarda-ptma', label: 'Kwarda / PTMA', icon: Building2, activeClass: 'bg-gradient-to-r from-emerald-600 via-teal-600 to-indigo-700 text-white shadow-md shadow-teal-500/25 ring-2 ring-teal-400', hoverClass: 'hover:border-teal-300 hover:text-teal-700' },
              (!isDiklatAdmin) && { id: 'materi', label: 'Materi', icon: BookOpen, activeClass: 'bg-gradient-to-r from-teal-600 to-cyan-700 text-white shadow-md shadow-teal-600/25 ring-2 ring-teal-500', hoverClass: 'hover:border-teal-300 hover:text-teal-600' },
              (!isDiklatAdmin) && { id: 'konten', label: 'Konten', icon: Layout, activeClass: 'bg-gradient-to-r from-purple-600 to-indigo-600 text-white shadow-md shadow-purple-500/25 ring-2 ring-purple-400', hoverClass: 'hover:border-purple-300 hover:text-purple-600' },
              (!isDiklatAdmin) && user?.role === 'superadmin' && { id: 'admin', label: 'Admin', icon: Shield, activeClass: 'bg-gradient-to-r from-indigo-600 to-blue-700 text-white shadow-md shadow-indigo-500/25 ring-2 ring-indigo-400', hoverClass: 'hover:border-indigo-300 hover:text-indigo-600' },
              (!isDiklatAdmin) && user?.role === 'superadmin' && { id: 'pengaturan', label: 'Pengaturan', icon: Settings, activeClass: 'bg-gradient-to-r from-slate-700 to-slate-900 text-white shadow-md shadow-slate-700/25 ring-2 ring-slate-600', hoverClass: 'hover:border-slate-300 hover:text-slate-800' },
              { id: 'akun', label: 'Akun Saya', icon: UserIcon, activeClass: 'bg-gradient-to-r from-rose-500 to-pink-600 text-white shadow-md shadow-rose-500/25 ring-2 ring-rose-400', hoverClass: 'hover:border-rose-300 hover:text-rose-600' }
            ].filter(Boolean).map((tab: any) => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`shrink-0 flex items-center justify-center gap-1.5 sm:gap-2 px-3 sm:px-3.5 py-2 sm:py-2.5 rounded-2xl text-xs font-bold transition-all cursor-pointer active:scale-95 whitespace-nowrap relative ${
                  activeTab === tab.id 
                  ? tab.activeClass
                  : `bg-white text-gray-600 border border-gray-200/80 ${tab.hoverClass}`
                }`}
              >
                <tab.icon size={15} className="shrink-0" />
                <span>{tab.label}</span>
                {tab.badge && tab.badge > 0 ? (
                  <span className={`px-1.5 py-0.5 text-[9px] font-black rounded-full leading-none shrink-0 ${
                    activeTab === tab.id ? 'bg-white text-emerald-700' : 'bg-rose-500 text-white animate-pulse'
                  }`}>
                    {tab.badge}
                  </span>
                ) : null}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <AnimatePresence mode="wait">
        <motion.div
          key={activeTab}
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -10 }}
          className="bg-white rounded-[2.5rem] border border-gray-100 shadow-sm overflow-hidden min-h-[400px]"
        >
          {/* ANGGOTA TAB */}
          {(activeTab === 'anggota' || activeTab === 'pendaftaran' || activeTab === 'upgrade' || !['materi', 'konten', 'admin', 'pengaturan', 'kta', 'pelatihan', 'kegiatan', 'kwarda-ptma', 'akun'].includes(activeTab)) && (
            <div className="flex flex-col h-full">
              {/* Stats & Demographic Section specifically for Anggota Tab */}
              <div className="p-6 border-b border-gray-100 bg-gray-50/50 space-y-5">
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
                  <StatCard label="Total Anggota" value={stats.total} icon={Users} color="bg-gradient-to-r from-emerald-500 to-blue-600" subValue={`${stats.laki} L / ${stats.perempuan} P`} />
                  <StatCard label="Terverifikasi" value={stats.verified} icon={CheckCircle} color="bg-hw-green" subValue={`${Math.round((stats.verified/(stats.total || 1))*100)}% dari total`} />
                  <div onClick={() => setActiveTab('kwarda-ptma')} className="cursor-pointer active:scale-98 transition-transform"><StatCard label="Kwarda / PTMA" value={58} icon={Building2} color="bg-gradient-to-r from-teal-600 to-indigo-700" subValue="35 Kwarda + 23 PTMA" /></div>
                  <StatCard label="Total Materi" value={materiList.length} icon={BookOpen} color="bg-hw-dark" subValue="Aktif di aplikasi" />
                  <StatCard label="Admin Aktif" value={members.filter(m => m.role === 'admin' || m.role === 'superadmin').length} icon={Shield} color="bg-orange-500" subValue="Super & Petugas" />
                </div>

                <div className="space-y-3">
                  <div className="flex items-center justify-between px-1">
                    <h3 className="text-xs font-black text-gray-400 uppercase tracking-widest">Detail Demografi & Pelatihan</h3>
                    <span className="text-[10px] font-bold text-hw-dark/50">Klik kartu untuk menyaring data</span>
                  </div>
                  <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-3">
                    <DetailStatCard label="Laki-Laki" value={stats.laki} color="bg-blue-500" onClick={() => { setActiveTab('anggota'); setSelectedFilters(['Laki-laki']); }} />
                    <DetailStatCard label="Perempuan" value={stats.perempuan} color="bg-pink-500" onClick={() => { setActiveTab('anggota'); setSelectedFilters(['Perempuan']); }} />
                    <DetailStatCard label="Athfal" value={stats.athfal} color="bg-yellow-500" onClick={() => { setActiveTab('anggota'); setSelectedFilters(['Athfal']); }} />
                    <DetailStatCard label="Pengenal" value={stats.pengenal} color="bg-green-500" onClick={() => { setActiveTab('anggota'); setSelectedFilters(['Pengenal']); }} />
                    <DetailStatCard label="Penghela" value={stats.penghela} color="bg-red-500" onClick={() => { setActiveTab('anggota'); setSelectedFilters(['Penghela']); }} />
                    <DetailStatCard label="Penuntun" value={stats.penuntun} color="bg-purple-500" onClick={() => { setActiveTab('anggota'); setSelectedFilters(['Penuntun']); }} />
                    <DetailStatCard label="Dewan Sugli" value={stats.sugli} color="bg-hw-dark" onClick={() => { setActiveTab('anggota'); setSelectedFilters(['Dewan Sugli']); }} />
                    <DetailStatCard label="Kwarda" value={stats.kwarda} color="bg-orange-600" onClick={() => { setActiveTab('anggota'); setSelectedFilters(['Kwarda']); }} />
                    <DetailStatCard label="Jaya Melati 1" value={stats.jm1} color="bg-hw-green" onClick={() => { setActiveTab('anggota'); setSelectedFilters(['Jaya Melati 1']); }} />
                    <DetailStatCard label="Jaya Melati 2" value={stats.jm2} color="bg-hw-blue" onClick={() => { setActiveTab('anggota'); setSelectedFilters(['Jaya Melati 2']); }} />
                    <DetailStatCard label="Jaya Matahari 1" value={stats.jm3} color="bg-yellow-600" onClick={() => { setActiveTab('anggota'); setSelectedFilters(['Jaya Matahari 1']); }} />
                  </div>
                </div>
              </div>
              <div className="p-6 border-b border-gray-50 bg-gray-50/30 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div className="flex flex-col gap-1 flex-1 min-w-[200px]">
                    <div className="relative">
                      <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400" size={16} />
                      <input 
                        type="text" 
                        placeholder="Cari nama, email, atau kwarda..." 
                        value={searchQuery || ''}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        className="w-full bg-white border border-gray-100 focus:ring-4 focus:ring-hw-green/10 focus:border-hw-green rounded-2xl py-3 pl-12 pr-10 text-xs font-semibold shadow-sm outline-none" 
                      />
                      {searchQuery && (
                        <button
                          type="button"
                          onClick={() => setSearchQuery('')}
                          className="absolute right-3.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-hw-green transition-colors cursor-pointer"
                        >
                          <X size={16} />
                        </button>
                      )}
                    </div>
                    <div className="flex items-center gap-2 px-1">
                      <div className="flex items-center gap-1.5 py-1 px-2.5 bg-hw-green/10 text-hw-green rounded-full">
                        <Users size={10} />
                        <span className="text-[9px] font-black uppercase tracking-widest">Terpilih: {filteredMembers.length} Anggota</span>
                      </div>
                      {selectedFilters.length > 0 && !selectedFilters.includes('Semua') && (
                        <button 
                          onClick={() => setSelectedFilters(['Semua'])}
                          className="text-[9px] font-black text-rose-500 uppercase hover:underline"
                        >
                          Reset Filter
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button 
                      onClick={async () => {
                        try {
                          setLoading(true);
                          const res = await sheetsService.syncApprovedKtasToMembers();
                          if (res.success || !res.error) {
                            let msg = `Berhasil menyinkronkan data anggota & KTA! ${res.addedCount || 0} akun baru dibuat, ${res.updatedCount || 0} akun diperbarui.`;
                            if (res.deletedPendingCount && res.deletedPendingCount > 0) {
                              msg += ` ${res.deletedPendingCount} data pengajuan KTA terpending telah dibersihkan.`;
                            }
                            alert(msg);
                          } else {
                            throw new Error(res.message || 'Gagal sinkronisasi');
                          }
                          await fetchData();
                        } catch (err: any) {
                          alert('Gagal menyinkronkan data: ' + (err.message || 'Error'));
                        } finally {
                          setLoading(false);
                        }
                      }}
                      className="px-3.5 py-2.5 bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100 rounded-xl flex items-center gap-1.5 text-xs font-bold transition-all cursor-pointer shadow-sm"
                      title="Sinkronkan otomatis semua data pendaftar KTA dengan daftar anggota"
                    >
                      <RefreshCw size={14} /> Sinkronkan Data
                    </button>
                    <button 
                      onClick={exportToCSV}
                      className="px-4 py-2 bg-white border border-gray-100 text-gray-600 rounded-xl flex items-center gap-2 text-[10px] font-bold hover:bg-gray-50 transition-all"
                    >
                      <Download size={14} /> Excel
                    </button>
                    <button 
                      onClick={exportToPDF}
                      className="px-4 py-2 bg-white border border-gray-100 text-gray-600 rounded-xl flex items-center gap-2 text-[10px] font-bold hover:bg-gray-50 transition-all"
                    >
                      <Database size={14} /> PDF
                    </button>
                    <button 
                      onClick={() => handleOpenModal()}
                      className="px-5 py-3 bg-hw-green text-white rounded-2xl shadow-lg shadow-hw-green/20 flex items-center gap-2 text-xs font-bold hover:scale-105 active:scale-95 transition-all"
                    >
                      <Plus size={16} /> Tambah Anggota
                    </button>
                  </div>
                </div>

                <div className="flex flex-wrap gap-2 pb-2">
                  {['Semua', 'Pending Verifikasi', 'Laki-laki', 'Perempuan', 'Athfal', 'Pengenal', 'Penghela', 'Penuntun', 'Dewan Sugli', 'Kwarda', 'Jaya Melati 1', 'Jaya Melati 2', 'Jaya Matahari 1'].map((f) => {
                    const isSelected = selectedFilters.includes(f);
                    return (
                      <button
                        key={f}
                        onClick={() => {
                          if (f === 'Semua') {
                            setSelectedFilters(['Semua']);
                          } else {
                            const newFilters = selectedFilters.includes('Semua') 
                              ? [f] 
                              : isSelected 
                                ? selectedFilters.filter(item => item !== f)
                                : [...selectedFilters, f];
                            setSelectedFilters(newFilters.length === 0 ? ['Semua'] : newFilters);
                          }
                        }}
                        className={`px-4 py-2 rounded-xl text-[10px] font-black uppercase tracking-wider transition-all whitespace-nowrap ${
                          isSelected 
                          ? 'bg-hw-dark text-white shadow-lg shadow-hw-dark/20' 
                          : 'bg-white text-gray-400 border border-gray-100 hover:border-gray-200'
                        }`}
                      >
                        {f}
                        {isSelected && f !== 'Semua' && <X size={10} className="inline ml-1 mb-0.5" />}
                      </button>
                    );
                  })}
                </div>
              </div>
              
              <div className="overflow-x-auto scrollbar-thin scrollbar-thumb-gray-200 scrollbar-track-transparent">
                <table className="w-full text-left min-w-[1000px]">
                  <thead>
                    <tr className="bg-gray-50/80">
                      <th className="p-5 text-[10px] font-black text-gray-400 uppercase tracking-widest border-b border-gray-50">Nama & Asal</th>
                      <th className="p-5 text-[10px] font-black text-gray-400 uppercase tracking-widest border-b border-gray-50">Golongan</th>
                      <th className="p-5 text-[10px] font-black text-gray-400 uppercase tracking-widest border-b border-gray-50">Password</th>
                      <th className="p-5 text-[10px] font-black text-gray-400 uppercase tracking-widest border-b border-gray-50">Role</th>
                      <th className="p-5 text-[10px] font-black text-gray-400 uppercase tracking-widest border-b border-gray-50">Status</th>
                      <th className="p-5 text-[10px] font-black text-gray-400 uppercase tracking-widest border-b border-gray-50 text-center">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-50">
                    {paginatedMembers.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="p-12 text-center text-gray-400 font-bold uppercase tracking-wider text-xs">
                          Tidak ada data anggota yang sesuai dengan filter
                        </td>
                      </tr>
                    ) : (
                      paginatedMembers.map((row, i) => {
                        const itemIndex = (memberPage - 1) * memberPageSize + i;
                        return (
                          <tr key={`member-${row.id}-${itemIndex}`} className="hover:bg-gray-50/50 transition-colors">
                            <td className="p-5">
                              <div className="flex items-center gap-3">
                                <div className="w-10 h-10 rounded-xl bg-gray-100 flex items-center justify-center text-gray-400 font-bold text-xs">
                                  {row.namaLengkap.charAt(0)}
                                </div>
                                <div className="flex flex-col">
                                  <span className="text-sm font-bold text-gray-800">
                                    <span className="text-gray-400 font-mono text-xs font-bold mr-1.5">{itemIndex + 1}.</span>
                                    {row.namaLengkap}
                                  </span>
                                  <span className="text-[10px] text-gray-400 font-medium">{row.asalKwarda}, {row.jenisKelamin === 'L' ? 'Laki-laki' : 'Perempuan'}</span>
                                  {(() => {
                                    const reqs = Array.isArray(row.upgradeRequests) 
                                      ? row.upgradeRequests 
                                      : (typeof row.upgradeRequests === 'string' && row.upgradeRequests) 
                                      ? [row.upgradeRequests] 
                                      : [];
                                    return reqs.length > 0 ? (
                                      <span className="flex items-center gap-1 mt-1 text-[8px] font-black text-rose-500 uppercase tracking-tighter bg-rose-50 px-1.5 py-0.5 rounded-md border border-rose-100 w-fit">
                                        <ArrowUpRight size={8} /> Permohonan: {reqs.join(', ')}
                                      </span>
                                    ) : null;
                                  })()}
                                </div>
                              </div>
                            </td>
                            <td className="p-5">
                              <span className="text-xs font-bold text-gray-600">{row.golongan}</span>
                            </td>
                            <td className="p-5">
                              <span className="text-xs font-mono font-medium text-hw-blue/70">{row.password || '•••••'}</span>
                            </td>
                            <td className="p-5">
                              <div className="flex flex-wrap gap-1">
                                {parseRolesField(row.roles, row.role).map((r: string, idx: number) => (
                                  <span key={`${row.id}-role-${r}-${idx}`} className={`px-2 py-0.5 rounded-lg text-[8px] font-black uppercase tracking-wider ${
                                    r === 'superadmin' || r === 'admin' ? 'bg-red-100 text-red-600' :
                                    r === 'sugli' ? 'bg-orange-100 text-orange-600' :
                                    r === 'kwarda' ? 'bg-blue-100 text-blue-600' :
                                    typeof r === 'string' && r.startsWith('ja') ? 'bg-hw-green/10 text-hw-green' :
                                    'bg-gray-100 text-gray-600'
                                  }`}>
                                    {ROLE_LABELS[r] || r}
                                  </span>
                                ))}
                              </div>
                            </td>
                            <td className="p-5">
                              {row.isVerified ? (
                                <button 
                                  onClick={() => handleChangeVerify(row.id)}
                                  className="flex items-center gap-1.5 text-hw-green hover:opacity-70 transition-opacity"
                                >
                                  <CheckCircle size={14} />
                                  <span className="text-[10px] font-black uppercase tracking-wider">Terverifikasi</span>
                                </button>
                              ) : (
                                <button 
                                  onClick={() => handleChangeVerify(row.id)}
                                  className="flex items-center gap-1.5 text-orange-500 hover:opacity-70 transition-opacity"
                                >
                                  <XCircle size={14} />
                                  <span className="text-[10px] font-black uppercase tracking-wider">Pending</span>
                                </button>
                              )}
                            </td>
                            <td className="p-5 text-center">
                              <div className="flex items-center justify-center gap-2">
                                {(user?.role === 'superadmin' || (row.role !== 'admin' && row.role !== 'superadmin')) && (
                                  <>
                                    <button 
                                      onClick={() => handleOpenModal(row)}
                                      className="p-2 text-gray-400 hover:text-hw-green hover:bg-hw-green/5 rounded-xl transition-all"
                                    >
                                      <Edit2 size={16} />
                                    </button>
                                    <button 
                                      onClick={() => handleDeleteMember(row.id)}
                                      className="p-2 text-gray-400 hover:text-red-500 hover:bg-red-50 rounded-xl transition-all"
                                    >
                                      <Trash2 size={16} />
                                    </button>
                                  </>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
              
              <div className="p-6 border-t border-gray-100 flex flex-col sm:flex-row items-center justify-between gap-4 text-gray-500 bg-gray-50/40">
                <div className="flex flex-wrap items-center gap-3 text-xs font-semibold">
                  <span>
                    Menampilkan <strong className="text-gray-800 font-bold">{filteredMembers.length > 0 ? (memberPage - 1) * memberPageSize + 1 : 0}</strong> - <strong className="text-gray-800 font-bold">{Math.min(memberPage * memberPageSize, filteredMembers.length)}</strong> dari <strong className="text-gray-800 font-bold">{filteredMembers.length}</strong> anggota (Total: {members.length})
                  </span>
                  <div className="flex items-center gap-1.5 ml-2">
                    <span className="text-[11px] text-gray-400">Per hal:</span>
                    <select
                      value={memberPageSize || 10}
                      onChange={(e) => {
                        setMemberPageSize(Number(e.target.value));
                        setMemberPage(1);
                      }}
                      className="bg-white border border-gray-200 rounded-lg px-2 py-1 text-xs font-bold text-gray-700 outline-none"
                    >
                      <option value={10}>10</option>
                      <option value={25}>25</option>
                      <option value={50}>50</option>
                      <option value={100}>100</option>
                    </select>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    disabled={memberPage <= 1}
                    onClick={() => setMemberPage(prev => Math.max(1, prev - 1))}
                    className="px-3.5 py-1.5 rounded-xl text-xs font-black border border-gray-200 bg-white hover:bg-gray-100 transition-all disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                  >
                    Prev
                  </button>
                  <span className="text-xs font-bold text-gray-600 px-2">
                    Halaman <strong>{memberPage}</strong> dari <strong>{totalMemberPages}</strong>
                  </span>
                  <button
                    disabled={memberPage >= totalMemberPages}
                    onClick={() => setMemberPage(prev => Math.min(totalMemberPages, prev + 1))}
                    className="px-3.5 py-1.5 rounded-xl text-xs font-black border border-gray-200 bg-white hover:bg-gray-100 transition-all disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                  >
                    Next
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* MATERI TAB */}
          {activeTab === 'materi' && (
            <div className="flex flex-col h-full">
              <div className="p-6 border-b border-gray-50 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 bg-gray-50/30">
                <div>
                  <h3 className="text-lg font-display font-black text-gray-800">Manajemen Materi</h3>
                  <p className="text-[10px] text-gray-400 font-bold uppercase tracking-widest mt-1">Total: {materiList.length} Materi Aktif</p>
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                  {isRealAdmin && (
                    <button 
                      type="button"
                      onClick={handleDeepScanMateri}
                      disabled={isScanningMateri}
                      className="px-4 py-2.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-800 border border-indigo-200 rounded-2xl flex items-center gap-1.5 text-xs font-bold transition-all cursor-pointer disabled:opacity-50"
                      title="Deteksi seluruh materi yang tersimpan di Firestore, Kwarda, PTMA, dan kurikulum standar"
                    >
                      <Eye size={14} className={isScanningMateri ? 'animate-spin' : ''} />
                      <span>{isScanningMateri ? 'Mendeteksi...' : 'Deteksi Semua Materi'}</span>
                    </button>
                  )}
                  <button 
                    type="button"
                    onClick={handleRestoreDefaultMateri}
                    disabled={isRestoringMateri}
                    className="px-4 py-2.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 rounded-2xl flex items-center gap-1.5 text-xs font-bold transition-all cursor-pointer disabled:opacity-50"
                    title="Pulihkan dan isi ulang materi kurikulum standar HW (Jati 1, Jati 2, Jari 1, Jari 2, Jawi, Sugli, Kwarda, PTMA, Umum)"
                  >
                    <RefreshCw size={14} className={isRestoringMateri ? 'animate-spin' : ''} />
                    <span>{isRestoringMateri ? 'Memulihkan...' : 'Pulihkan Materi Default'}</span>
                  </button>
                  <button 
                    type="button"
                    onClick={() => handleOpenMateriModal()}
                    className="px-5 py-2.5 bg-hw-dark text-white rounded-2xl shadow-lg shadow-hw-dark/20 flex items-center gap-2 text-xs font-bold hover:scale-105 active:scale-95 transition-all cursor-pointer"
                  >
                    <Plus size={16} /> Buat Materi
                  </button>
                </div>
              </div>

              {/* Materi Filter & Search */}
              <div className="px-6 py-4 border-b border-gray-50 space-y-4">
                <div className="flex flex-wrap gap-2 pb-2">
                  {['semua', 'umum', 'umum_pandu', 'jati1', 'jati2', 'jari1', 'jari2', 'jawi', 'sugli', 'kwarda', 'ptma'].map((k) => (
                    <button
                      key={k}
                      type="button"
                      onClick={() => setMateriFilter(k)}
                      className={`px-4 py-2 rounded-xl text-[10px] font-black uppercase tracking-wider transition-all whitespace-nowrap cursor-pointer ${
                        materiFilter === k 
                        ? 'bg-hw-green text-white shadow-lg shadow-hw-green/20' 
                        : 'bg-white text-gray-400 border border-gray-100 hover:border-gray-200'
                      }`}
                    >
                      {k === 'semua' ? 'Semua' : (k === 'umum_pandu' ? 'Umum Pandu' : (k === 'jati1' ? 'Jati 1' : k === 'jati2' ? 'Jati 2' : k === 'jari1' ? 'Jari 1' : k === 'jari2' ? 'Jari 2' : k === 'jawi' ? 'Jaya Pertiwi' : k === 'sugli' ? 'Sugli' : k === 'kwarda' ? 'Kwarda' : k === 'ptma' ? 'PTMA' : k))}
                    </button>
                  ))}
                </div>

                <div className="relative">
                  <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400" size={16} />
                  <input 
                    type="text" 
                    placeholder="Cari judul materi, silabus, pemateri, atau qabilah..." 
                    value={materiSearch || ''}
                    onChange={(e) => setMateriSearch(e.target.value)}
                    className="w-full bg-gray-50 border border-gray-100 focus:ring-4 focus:ring-hw-green/10 focus:border-hw-green rounded-2xl py-3 pl-12 pr-10 text-xs font-medium" 
                  />
                  {materiSearch && (
                    <button
                      type="button"
                      onClick={() => setMateriSearch('')}
                      className="absolute right-3.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-hw-green transition-colors cursor-pointer"
                    >
                      <X size={16} />
                    </button>
                  )}
                </div>
              </div>

          <div className="p-6 grid grid-cols-1 md:grid-cols-2 gap-4">
            {materiList
              .filter(m => {
                const matchFilter = materiFilter === 'semua' || 
                  safeLower(m.kategori).replace(/\s+/g, '') === safeLower(materiFilter).replace(/\s+/g, '') ||
                  (materiFilter === 'umum' && safeLower(m.kategori).includes('umum'));
                const q = safeLower(materiSearch).trim();
                const matchSearch = !q || 
                  safeLower(m.judul).includes(q) || 
                  safeLower(m.konten).includes(q) ||
                  safeLower(m.pemateri || '').includes(q) ||
                  safeLower(m.orgCode || '').includes(q) ||
                  safeLower(m.kategoriMateri || '').includes(q);
                return matchFilter && matchSearch;
              })
              .map((m, i) => (
              <div key={`materi-card-${m.id}-${m.kategori}-${i}`} className="bg-gray-50/50 p-4 rounded-3xl border border-gray-100 flex items-center gap-4 group hover:bg-white hover:shadow-xl hover:shadow-hw-dark/5 transition-all">
                <div className="w-16 h-16 rounded-2xl bg-gray-200 overflow-hidden shrink-0">
                  <img src={getCorsSafeUrl(m.coverImage, m.updatedAt || m.id)} alt={m.judul} className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-500" />
                </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-1 flex-wrap">
                        <span className="px-2 py-0.5 bg-hw-green/10 text-hw-green text-[8px] font-black uppercase rounded-lg">
                          {m.kategori === 'umum_pandu' ? 'Umum Pandu' : m.kategori === 'jati1' ? 'Jati 1' : m.kategori === 'jati2' ? 'Jati 2' : m.kategori === 'jari1' ? 'Jari 1' : m.kategori === 'jari2' ? 'Jari 2' : m.kategori === 'jawi' ? 'Jaya Pertiwi' : m.kategori === 'ptma' ? 'PTMA' : m.kategori}
                        </span>
                        {m.orgCode && (
                          <span className="px-1.5 py-0.5 bg-indigo-50 text-indigo-700 text-[8px] font-bold rounded-lg border border-indigo-200">
                            Org: {m.orgCode}
                          </span>
                        )}
                        {m.driveUrl && (
                          <a href={m.driveUrl} target="_blank" rel="noreferrer" className="text-blue-600 hover:underline text-[9px] font-bold flex items-center gap-0.5">
                            <ExternalLink size={10} /> Berkas Drive
                          </a>
                        )}
                      </div>
                      <h4 className="text-xs font-bold text-gray-800 truncate">{m.judul}</h4>
                      {m.konten && <p className="text-[10px] text-gray-500 line-clamp-1 mt-0.5">{m.konten}</p>}
                      <div className="flex items-center gap-2 text-[9px] text-gray-400 mt-1 flex-wrap">
                        <span>Dibuat: {m.tanggal ? new Date(m.tanggal).toLocaleDateString('id-ID') : '-'}</span>
                        {m.pemateri && (
                          <>
                            <span>•</span>
                            <span className="text-gray-600 font-semibold truncate max-w-[130px]">Pemateri: {m.pemateri}</span>
                          </>
                        )}
                      </div>
                    </div>
                    <div className="flex flex-col gap-1">
                      <button 
                        type="button"
                        onClick={() => handleOpenMateriModal(m)}
                        className="p-2 text-gray-400 hover:text-hw-green transition-colors cursor-pointer"
                        title="Edit Materi"
                      ><Edit2 size={14} /></button>
                      <button 
                        type="button"
                        onClick={() => handleDeleteMateri(m.id)}
                        className="p-2 text-gray-400 hover:text-red-500 transition-colors cursor-pointer"
                        title="Hapus Materi"
                      ><Trash2 size={14} /></button>
                    </div>
                  </div>
                ))}
                {materiList.filter(m => {
                    const matchFilter = materiFilter === 'semua' || 
                      safeLower(m.kategori).replace(/\s+/g, '') === safeLower(materiFilter).replace(/\s+/g, '') ||
                      (materiFilter === 'umum' && safeLower(m.kategori).includes('umum'));
                    const q = safeLower(materiSearch).trim();
                    const matchSearch = !q || safeLower(m.judul).includes(q) || safeLower(m.konten).includes(q);
                    return matchFilter && matchSearch;
                  }).length === 0 && (
                  <div className="col-span-full py-12 text-center space-y-3">
                    <div className="w-12 h-12 bg-gray-100 rounded-full flex items-center justify-center mx-auto text-gray-300">
                      <BookOpen size={24} />
                    </div>
                    <p className="text-xs font-bold text-gray-400 uppercase tracking-widest">
                      {materiList.length === 0 ? 'Data Materi Belum Tersedia / Kosong' : 'Tidak ada materi yang sesuai filter'}
                    </p>
                    {materiList.length === 0 && (
                      <button
                        type="button"
                        onClick={handleRestoreDefaultMateri}
                        disabled={isRestoringMateri}
                        className="mt-2 px-5 py-2.5 bg-emerald-700 hover:bg-emerald-800 text-white rounded-2xl text-xs font-bold shadow-md hover:shadow-lg transition-all inline-flex items-center gap-2 cursor-pointer"
                      >
                        <RefreshCw size={14} className={isRestoringMateri ? 'animate-spin' : ''} />
                        <span>Pulihkan & Muat Materi Kurikulum HW</span>
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* KONTEN TAB */}
          {activeTab === 'konten' && (
            <div className="p-8">
              {!selectedContentSection ? (
                <>
                  <div className="mb-8">
                    <h3 className="text-lg font-display font-black text-gray-800">Manajemen Konten</h3>
                    <p className="text-[10px] text-gray-400 font-bold uppercase tracking-widest mt-1">Sesuaikan isi aplikasi Anda</p>
                  </div>
                  
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                    {[
                      { id: 'profil', label: 'Halaman Profil', icon: Globe, desc: 'Ubah teks tentang HW' },
                      { id: 'galeri', label: 'Galeri Video', icon: Youtube, desc: 'Kelola video Youtube' },
                      { id: 'playlist', label: 'Playlist Audio', icon: Music, desc: 'Kelola file mp3/audio' },
                      { id: 'doa', label: 'Kumpulan Doa', icon: BookOpen, desc: 'Kelola doa harian & spiritual' },
                      { id: 'sosmed', label: 'Media Sosial', icon: Share2, desc: 'Update link sosmed' },
                      { id: 'kontak', label: 'Info Kontak', icon: Phone, desc: 'Update info qabilah' },
                      { id: 'running-text', label: 'Teks Berjalan', icon: FileText, desc: 'Update teks pengumuman berjalan' }
                    ].map((item) => (
                      <button 
                        key={item.id} 
                        onClick={() => handleSelectSection(item.id)}
                        className="bg-gray-50 p-6 rounded-[2rem] border border-gray-100 group hover:bg-white hover:shadow-xl hover:shadow-hw-dark/5 hover:-translate-y-1 transition-all text-left"
                      >
                        <div className="w-12 h-12 rounded-2xl bg-white border border-gray-100 shadow-sm flex items-center justify-center text-hw-dark mb-4 group-hover:bg-hw-dark group-hover:text-white transition-all">
                          <item.icon size={24} />
                        </div>
                        <h4 className="text-sm font-bold text-gray-800 mb-1">{item.label}</h4>
                        <p className="text-xs text-gray-500">{item.desc}</p>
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

                        {contentList.length === 0 ? (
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
                                  const isDrive = songUrl.includes('drive.google.com');
                                  const creatorName = item.field3 || (item as any).pencipta || (item as any).creator || meta.creator || 'Pandu Hizbul Wathan';
                                  const vocalistName = item.field4 || (item as any).vokalis || (item as any).vocalist || meta.vocalist || 'Paduan Suara HW';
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
                                                title: meta.title,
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
                        ) : (
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            {(Array.isArray(contentList) ? contentList : []).map((item, i) => (
                              <div key={`section-content-${selectedContentSection}-${item.id || i}`} className="bg-gray-50 p-4 rounded-3xl border border-gray-100 flex items-center gap-4 group hover:bg-white hover:shadow-xl transition-all">
                                {selectedContentSection === 'galeri' ? (
                                  <div className="w-20 h-14 rounded-xl bg-gray-200 overflow-hidden relative shrink-0">
                                    <img src={`https://img.youtube.com/vi/${extractYoutubeId(item.field1 || (item as any).url || '') || '0'}/mqdefault.jpg`} 
                                         alt="Youtube" className="w-full h-full object-cover" />
                                    <div className="absolute inset-0 bg-black/20 flex items-center justify-center text-white">
                                      <Youtube size={20} />
                                    </div>
                                  </div>
                                ) : (
                                  <div className="w-12 h-12 rounded-2xl bg-hw-green/10 text-hw-green flex items-center justify-center font-black shrink-0 uppercase">
                                    {(item.field2 || item.field1 || item.section).charAt(0)}
                                  </div>
                                )}
                                <div className="flex-1 min-w-0">
                                  <h4 className="text-xs font-bold text-gray-800 truncate uppercase">
                                    {selectedContentSection === 'running-text' ? 'Teks Berjalan' : (selectedContentSection === 'galeri' ? (item.field2 || 'Video Youtube') : (item.field2 || item.field1 || item.section))}
                                  </h4>
                                  <p className="text-[9px] text-gray-400 truncate font-black tracking-widest uppercase">{item.field1 || item.section}</p>
                                </div>
                  <div className="flex gap-1">
                    <button 
                      onClick={() => handleOpenContentModal(item)}
                      className="p-2 text-gray-400 hover:text-hw-green transition-colors"
                    ><Edit2 size={16} /></button>
                    {['galeri', 'playlist', 'doa'].includes(selectedContentSection) && (
                      <button 
                        onClick={() => handleDeleteContent(item.id)}
                        className="p-2 text-gray-400 hover:text-red-500 transition-colors"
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

          {/* ADMIN TAB */}
          {activeTab === 'admin' && (
            <div className="p-4 sm:p-8">
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-6 sm:mb-8">
                <div>
                  <h3 className="text-lg font-display font-black text-gray-800">Manajemen Admin</h3>
                  <p className="text-[10px] text-gray-400 font-bold uppercase tracking-widest mt-1">Kelola hak akses administrator</p>
                </div>
                <button 
                  onClick={() => handleOpenModal(null, 'admin')}
                  className="w-full sm:w-auto justify-center px-5 py-3 bg-red-600 text-white rounded-2xl shadow-lg shadow-red-600/20 flex items-center gap-2 text-xs font-bold hover:scale-[1.02] active:scale-95 transition-all cursor-pointer"
                >
                  <Plus size={16} /> Tambah Staff Admin
                </button>
              </div>

              <div className="space-y-3 sm:space-y-4">
                {members
                  .filter(m => m.role === 'admin' || m.role === 'superadmin' || m.role === 'kwarda' || m.role === 'admin_kwarda')
                  .map((adm, idx) => (
                    <div key={`admin-row-${adm.id || idx}`} className="flex flex-col sm:flex-row sm:items-center justify-between p-4 sm:p-5 bg-gray-50 rounded-3xl border border-gray-100 group hover:bg-white hover:shadow-xl transition-all gap-3 sm:gap-4 w-full overflow-hidden">
                      <div className="flex items-center gap-3 sm:gap-4 min-w-0 w-full sm:w-auto">
                        <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-2xl bg-white shadow-sm flex items-center justify-center text-hw-dark font-black shrink-0">
                          {adm.namaLengkap?.charAt(0) || 'A'}
                        </div>
                        <div className="min-w-0 flex-1">
                          <h4 className="text-sm font-bold text-gray-800 truncate">{adm.namaLengkap}</h4>
                          <p className="text-xs text-gray-500 truncate">{adm.email || 'Tanpa Email'}</p>
                        </div>
                      </div>
                      <div className="flex items-center justify-between sm:justify-end gap-2 sm:gap-3 w-full sm:w-auto pt-2.5 sm:pt-0 border-t border-gray-200/60 sm:border-t-0">
                        <span className={`px-2.5 sm:px-3 py-1 text-[9px] font-black uppercase rounded-lg tracking-widest truncate ${
                          adm.role === 'superadmin' ? 'bg-red-600 text-white' : 
                          adm.role === 'admin' ? 'bg-hw-dark text-white' : 
                          'bg-blue-100 text-blue-600'
                        }`}>
                          {Array.isArray(adm.roles) ? adm.roles.map((r: string) => ROLE_LABELS[r] || r).join(', ') : (ROLE_LABELS[adm.role] || adm.role)}
                        </span>
                        <div className="flex items-center gap-1 shrink-0">
                          <button 
                            onClick={() => handleOpenModal(adm)}
                            className="p-2 text-gray-500 hover:text-hw-green hover:bg-hw-green/10 rounded-xl transition-colors cursor-pointer"
                            title="Edit Admin"
                          >
                            <Edit2 size={18} />
                          </button>
                          {adm.id !== user?.id && (
                            <button 
                              onClick={() => handleDeleteMember(adm.id)}
                              className="p-2 text-gray-500 hover:text-red-500 hover:bg-red-50 rounded-xl transition-colors cursor-pointer"
                              title="Hapus Admin"
                            >
                              <Trash2 size={18} />
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                  {members.filter(m => m.role === 'admin' || m.role === 'superadmin' || m.role === 'kwarda' || m.role === 'admin_kwarda').length === 0 && (
                    <div className="text-center py-12 bg-gray-50 rounded-3xl border border-dashed border-gray-200">
                      <Shield size={32} className="mx-auto text-gray-200 mb-3" />
                      <p className="text-xs font-bold text-gray-400 uppercase tracking-widest">Tidak ada staff admin ditemukan</p>
                    </div>
                  )}
              </div>
            </div>
          )}

          {/* PENGATURAN TAB */}
          {activeTab === 'pengaturan' && user?.role === 'superadmin' && (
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

              {/* Google Sheets API Config */}
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-black text-gray-400 uppercase tracking-widest">Integrasi Database Google Sheets</h4>
                  <span className="text-[9px] font-black px-2.5 py-0.5 rounded-full uppercase bg-emerald-500/10 text-emerald-600">
                    {sheetsService.isMock() ? 'Firebase Cloud Aktif (Sheets Opsional)' : 'Firebase + Google Sheets Live'}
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
                            placeholder="Contoh: Lampirkan KTA / Konfirmasi Bayar"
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
                  <h4 className="text-xs font-black text-gray-400 uppercase tracking-widest">Pusat Data & Migrasi 100% Cloud Firebase</h4>
                  <span className="text-[9px] font-black px-2.5 py-1 rounded-full uppercase bg-emerald-100 text-emerald-800 border border-emerald-300">
                    🔥 100% Firebase Database Aktif
                  </span>
                </div>

                {/* Banner 100% Firebase Standalone */}
                <div className="bg-gradient-to-r from-emerald-900 via-teal-900 to-slate-900 p-6 rounded-[2rem] text-white shadow-xl space-y-4 border border-emerald-500/30">
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                    <div className="flex items-center gap-4">
                      <div className="w-14 h-14 rounded-2xl bg-emerald-500/20 text-emerald-400 border border-emerald-400/30 flex items-center justify-center text-2xl shrink-0 shadow-lg">
                        🔥
                      </div>
                      <div>
                        <h5 className="text-base font-black tracking-wide text-white">Migrasi & Salin Semua Data ke Firebase</h5>
                        <p className="text-xs text-emerald-250 font-medium mt-0.5 leading-relaxed">
                          Aplikasi telah siap 100% mandiri di Cloud Firestore. Seluruh data Anggota, KTA, Pelatihan, Kegiatan, Materi, dan Konten tersimpan langsung di Firebase tanpa ketergantungan Google Sheets.
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        if (!confirm('Jalankan migrasi dan salin seluruh data (Anggota, KTA, Pelatihan, Kegiatan, Materi, Pengaturan) ke Firebase sekarang?')) return;
                        try {
                          setIsSyncing(true);
                          const res = await firestoreService.backupAndUploadAllToFirestore();
                          if (res.success) {
                            await fetchData();
                            alert('✅ MIGRASI SUKSES: Seluruh data berhasil disalin 100% ke Cloud Firestore Firebase!');
                          } else {
                            alert('Info: ' + res.message);
                          }
                        } catch (err: any) {
                          alert('Gagal migrasi: ' + (err?.message || err));
                        } finally {
                          setIsSyncing(false);
                        }
                      }}
                      disabled={isSyncing}
                      className="px-6 py-3.5 bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-slate-950 rounded-2xl font-black text-xs uppercase tracking-wider shadow-lg shadow-emerald-500/20 flex items-center justify-center gap-2 cursor-pointer transition-all active:scale-95 shrink-0"
                    >
                      <RefreshCw size={16} className={isSyncing ? 'animate-spin' : ''} />
                      {isSyncing ? 'Memindahkan Data...' : 'Salin Semua Data ke Firebase (100%)'}
                    </button>
                  </div>
                </div>

                <div className="bg-hw-blue/5 p-6 rounded-[2rem] border border-hw-blue/10 flex flex-wrap items-center justify-between gap-6">
                  <div className="flex items-center gap-4">
                    <div className="w-14 h-14 rounded-2xl bg-hw-blue text-white flex items-center justify-center shadow-lg shadow-hw-blue/20">
                      <Database size={28} />
                    </div>
                    <div>
                      <h5 className="text-sm font-bold text-gray-800">Backup & Sinkronisasi Database</h5>
                      <p className="text-xs text-hw-blue font-medium mt-1">Terakhir backup: {settings.lastBackup}</p>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-3">
                    <button 
                      onClick={async () => {
                        try {
                          setIsSyncing(true);
                          const res = await firestoreService.initAndSyncWithFirestore();
                          await fetchData();
                          alert('Database Firestore berhasil diperbarui: ' + (res.message || 'Sukses'));
                        } catch (error: any) {
                          alert('Gagal Sinkronisasi: ' + (error.message || 'Cek koneksi internet anda'));
                        } finally {
                          setIsSyncing(false);
                        }
                      }}
                      disabled={isSyncing}
                      className={`px-6 py-3 bg-white text-hw-blue border border-hw-blue/20 rounded-2xl text-xs font-bold hover:bg-hw-blue/5 transition-all flex items-center gap-2 ${isSyncing ? 'opacity-50 cursor-not-allowed' : ''}`}
                    >
                      <RefreshCw size={16} className={isSyncing ? 'animate-spin' : ''} /> 
                      {isSyncing ? 'Syncing...' : 'Sync Firestore'}
                    </button>
                    <button 
                      onClick={handleBackupNow}
                      className="px-6 py-3 bg-hw-blue text-white rounded-2xl shadow-lg shadow-hw-blue/20 text-xs font-bold flex items-center gap-2 hover:scale-105 active:scale-95 transition-all"
                    >
                      <Download size={16} /> Backup Now
                    </button>
                  </div>
                </div>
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
          {/* KTA TAB */}
          {activeTab === 'kta' && (
            <div className="flex flex-col h-full">
              {/* Header with Sub-Tabs */}
              <div className="p-6 border-b border-gray-50 bg-gray-50/30 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div className="flex flex-col gap-1">
                    <h3 className="text-sm font-black text-gray-800 uppercase tracking-wider">Pengelolaan KTA HW Jateng</h3>
                    <p className="text-xs text-gray-400 font-medium">Verifikasi pendaftaran, penerbitan Kartu Tanda Anggota, dan statistik KTA</p>
                  </div>
                  <button
                    onClick={handleResequenceKTAs}
                    disabled={isResequencingKta}
                    className="px-3.5 py-2.5 bg-teal-600 hover:bg-teal-700 text-white rounded-xl text-xs font-bold flex items-center gap-2 shadow-xs transition-all active:scale-95 disabled:opacity-50 cursor-pointer"
                    title="Merapikan dan menggeser nomor urut KTA yang kosong di tiap Kwarda/Qabilah agar urutan lengkap dari yang terkecil"
                  >
                    <RefreshCw size={15} className={isResequencingKta ? "animate-spin" : ""} />
                    <span>{isResequencingKta ? "Merapikan Nomor..." : "Rapikan & Geser Urutan KTA"}</span>
                  </button>
                </div>

                {/* Sub-tabs switcher */}
                <div className="flex border-b border-gray-150 gap-2 overflow-x-auto pt-2">
                  <button 
                    onClick={() => setActiveKtaSubTab('summary')}
                    className={`px-4 py-2.5 text-xs font-black border-b-2 transition-all whitespace-nowrap uppercase tracking-wider ${
                      activeKtaSubTab === 'summary'
                      ? 'border-hw-green text-hw-green'
                      : 'border-transparent text-gray-400 hover:text-gray-700'
                    }`}
                  >
                    1. Ringkasan & Aksi Cepat
                  </button>
                  <button 
                    onClick={() => setActiveKtaSubTab('kwarda')}
                    className={`px-4 py-2.5 text-xs font-black border-b-2 transition-all whitespace-nowrap uppercase tracking-wider ${
                      activeKtaSubTab === 'kwarda'
                      ? 'border-hw-green text-hw-green'
                      : 'border-transparent text-gray-400 hover:text-gray-700'
                    }`}
                  >
                    2. Daftar Kwarda & Qabilah
                  </button>
                  <button 
                    onClick={() => setActiveKtaSubTab('template')}
                    className={`px-4 py-2.5 text-xs font-black border-b-2 transition-all whitespace-nowrap uppercase tracking-wider ${
                      activeKtaSubTab === 'template'
                      ? 'border-hw-green text-hw-green'
                      : 'border-transparent text-gray-400 hover:text-gray-700'
                    }`}
                  >
                    3. Template KTA
                  </button>
                </div>
              </div>

              {/* Sub-tab content 0: Ringkasan & Aksi Cepat */}
              {activeKtaSubTab === 'summary' && (
                <div className="p-6 space-y-6">
                  {/* Grid metrics requested: pending KTA, total verified members, and official active KTA */}
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    {/* Metric 1: Pending KTA Applications */}
                    <div className="bg-amber-50/60 p-5 rounded-3xl border border-amber-100 flex flex-col justify-between shadow-sm">
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-bold text-amber-600 uppercase tracking-widest font-mono">Antrean Verifikasi KTA</span>
                        <span className="px-2 py-0.5 rounded-full text-[9px] font-bold uppercase bg-amber-200 text-amber-800">Menunggu</span>
                      </div>
                      <div className="flex items-baseline gap-2 mt-4">
                        <span className="text-4xl font-black text-amber-700 font-display">
                          {allPendingKtaQueue.length}
                        </span>
                        <span className="text-[11px] text-amber-650 font-semibold font-sans">pendaftar aktif</span>
                      </div>
                      <p className="text-[10px] text-amber-600 mt-2 font-medium">Memerlukan peninjauan dan penomoran resmi sebelum diterbitkan.</p>
                    </div>

                    {/* Metric 2: Total Verified Members */}
                    <div className="bg-emerald-50/60 p-5 rounded-3xl border border-emerald-100 flex flex-col justify-between shadow-sm">
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-bold text-emerald-700 uppercase tracking-widest font-mono">Total Anggota Terverifikasi</span>
                        <span className="px-2 py-0.5 rounded-full text-[9px] font-bold uppercase bg-emerald-200 text-emerald-800">Aktif</span>
                      </div>
                      <div className="flex items-baseline gap-2 mt-4">
                        <span className="text-4xl font-black text-emerald-700 font-display">
                          {members.filter(m => m.isVerified).length}
                        </span>
                        <span className="text-[11px] text-emerald-650 font-semibold font-sans">anggota terdaftar</span>
                      </div>
                      <p className="text-[10px] text-emerald-600 mt-2 font-medium">Anggota yang telah terverifikasi dalam database sistem.</p>
                    </div>

                    {/* Metric 3: KTA Resmi Diterbitkan */}
                    <div className="bg-indigo-50/60 p-5 rounded-3xl border border-indigo-100 flex flex-col justify-between shadow-sm">
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-bold text-indigo-700 uppercase tracking-widest font-mono">KTA Resmi Diterbitkan</span>
                        <span className="px-2 py-0.5 rounded-full text-[9px] font-bold uppercase bg-indigo-200 text-indigo-800">Terbit</span>
                      </div>
                      <div className="flex items-baseline gap-2 mt-4">
                        <span className="text-4xl font-black text-indigo-700 font-display">
                          {ktaApps.filter(k => k.status === 'approved').length}
                        </span>
                        <span className="text-[11px] text-indigo-650 font-semibold font-sans">kartu aktif</span>
                      </div>
                      <div className="flex items-center gap-4 text-[10px] font-extrabold text-indigo-700 mt-2.5 pt-2 border-t border-indigo-100/50">
                        <div className="flex items-center gap-1">
                          <span className="w-1.5 h-1.5 rounded-full bg-blue-500"></span>
                          <span>Digital: {ktaApps.filter(k => k.status === 'approved' && (k.jenisKta === 'Digital' || !k.jenisKta)).length}</span>
                        </div>
                        <div className="flex items-center gap-1">
                          <span className="w-1.5 h-1.5 rounded-full bg-violet-500"></span>
                          <span>Fisik: {ktaApps.filter(k => k.status === 'approved' && k.jenisKta === 'Fisik').length}</span>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Beautiful & Compact KTA Statistics */}
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                    {/* Left: Tingkatan HW Penyebaran */}
                    <div className="lg:col-span-8 bg-white p-5 rounded-3xl border border-gray-100 shadow-sm space-y-3">
                      <div className="flex items-center gap-2 pb-1.5 border-b border-gray-50">
                        <Award size={14} className="text-hw-green" />
                        <h4 className="text-[10px] font-black text-gray-800 uppercase tracking-wider font-display">Distribusi Tingkatan HW</h4>
                      </div>
                      <div className="grid grid-cols-2 md:grid-cols-3 gap-x-6 gap-y-2.5">
                        {['Tunas Athfal', 'Athfal', 'Pengenal', 'Penghela', 'Penuntun', 'Dewasa'].map((tingkatan) => {
                          const count = ktaApps.filter(k => k.tingkatan === tingkatan).length;
                          const approved = ktaApps.filter(k => k.tingkatan === tingkatan && k.status === 'approved').length;
                          const pending = ktaApps.filter(k => k.tingkatan === tingkatan && k.status === 'pending').length;
                          const maxCount = Math.max(...['Tunas Athfal', 'Athfal', 'Pengenal', 'Penghela', 'Penuntun', 'Dewasa'].map(t => ktaApps.filter(k => k.tingkatan === t).length), 1);
                          return (
                            <div key={tingkatan} className="space-y-1">
                              <div className="flex justify-between items-center text-[10px]">
                                <span className="text-gray-700 font-extrabold truncate max-w-[85px]">{tingkatan}</span>
                                <span className="text-gray-400 font-mono font-bold text-[9px]">{count} total <span className="text-green-600 font-extrabold">({approved} ✔)</span></span>
                              </div>
                              <div className="w-full bg-gray-50 h-1.5 rounded-full overflow-hidden flex border border-gray-100">
                                <div 
                                  style={{ width: `${(approved / maxCount) * 100}%` }} 
                                  className="bg-hw-green h-full rounded-l-full"
                                />
                                <div 
                                  style={{ width: `${(pending / maxCount) * 100}%` }} 
                                  className="bg-yellow-400 h-full rounded-r-full"
                                />
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    {/* Right: Ringkasan Status KTA */}
                    <div className="lg:col-span-4 bg-white p-5 rounded-3xl border border-gray-100 shadow-sm space-y-3 flex flex-col justify-between">
                      <div>
                        <div className="flex items-center gap-2 pb-1.5 border-b border-gray-50">
                          <Users size={14} className="text-hw-green" />
                          <h4 className="text-[10px] font-black text-gray-800 uppercase tracking-wider font-display">Ringkasan Status KTA</h4>
                        </div>
                        <div className="grid grid-cols-2 gap-2 pt-2.5">
                          <div className="bg-gray-50/50 p-2.5 rounded-2xl border border-gray-100 text-center">
                            <div className="text-[9px] text-gray-400 font-bold uppercase tracking-wider leading-none mb-1">Total Masuk</div>
                            <div className="text-base font-black text-gray-800 font-display">{ktaApps.length}</div>
                          </div>
                          <div className="bg-amber-50/30 p-2.5 rounded-2xl border border-amber-100/60 text-center">
                            <div className="text-[9px] text-amber-600 font-bold uppercase tracking-wider leading-none mb-1">Menunggu</div>
                            <div className="text-base font-black text-amber-700 font-display">{allPendingKtaQueue.length}</div>
                          </div>
                          <div className="bg-emerald-50/30 p-2.5 rounded-2xl border border-emerald-100/60 text-center">
                            <div className="text-[9px] text-emerald-600 font-bold uppercase tracking-wider leading-none mb-1">Disetujui</div>
                            <div className="text-base font-black text-emerald-700 font-display">{ktaApps.filter(k => k.status === 'approved').length}</div>
                          </div>
                          <div className="bg-rose-50/30 p-2.5 rounded-2xl border border-rose-100/60 text-center">
                            <div className="text-[9px] text-rose-600 font-bold uppercase tracking-wider leading-none mb-1">Ditolak</div>
                            <div className="text-base font-black text-rose-700 font-display">{ktaApps.filter(k => k.status === 'rejected').length}</div>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Antrean Verifikasi KTA - Full Queue Table with Search, Filter & Pagination */}
                  <div className="bg-white rounded-3xl border border-gray-100 shadow-sm overflow-hidden">
                    <div className="p-5 border-b border-gray-50 bg-gray-50/20 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-xl bg-amber-100/70 border border-amber-200 flex items-center justify-center text-amber-700 shrink-0">
                          <Printer size={18} />
                        </div>
                        <div>
                          <div className="flex items-center gap-2 flex-wrap">
                            <h4 className="text-xs font-black text-gray-800 uppercase tracking-wider font-display">Antrean Verifikasi KTA</h4>
                            <span className="px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider bg-amber-100 text-amber-800 border border-amber-200">
                              {allPendingKtaQueue.length} Pendaftar Menunggu
                            </span>
                          </div>
                          <p className="text-[10px] text-gray-400 font-medium mt-0.5">
                            Daftar anggota pendaftar dan pemohon KTA yang siap ditinjau dan diterbitkan nomor KTA resminya.
                          </p>
                        </div>
                      </div>
                      
                      <div className="flex items-center gap-2 flex-wrap self-stretch lg:self-auto justify-end">
                        <button
                          type="button"
                          onClick={handleApproveAllKTA}
                          disabled={isApprovingAllKta || allPendingKtaQueue.length === 0}
                          className="px-3.5 py-1.5 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl text-[10px] sm:text-xs font-black uppercase tracking-wider transition-all cursor-pointer flex items-center gap-1.5 shadow-sm hover:shadow-md active:scale-95 disabled:opacity-50"
                          title="Setujui dan aktifkan seluruh anggota di antrean KTA sekaligus"
                        >
                          <CheckCircle2 size={13} className={isApprovingAllKta ? 'animate-spin' : ''} />
                          <span>{isApprovingAllKta ? 'Memproses...' : `Approve All (${allPendingKtaQueue.length})`}</span>
                        </button>
                        <button
                          type="button"
                          onClick={handleSyncAllMemberRegistrationsToKta}
                          disabled={isSyncingMemberQueue}
                          className="px-3 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200/80 rounded-xl text-[10px] font-black uppercase tracking-wider transition-all cursor-pointer flex items-center gap-1.5 shadow-2xs active:scale-95 disabled:opacity-50"
                          title="Sinkronkan pendaftar anggota ke daftar antrean KTA"
                        >
                          <RefreshCw size={12} className={isSyncingMemberQueue ? 'animate-spin' : ''} />
                          <span>Sinkronkan Pendaftar</span>
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            if (window.confirm('Apakah Anda yakin ingin membersihkan antrean KTA dari data kosong/tidak valid?')) {
                              try {
                                setLoading(true);
                                const validKtas = ktaApps.filter(k => k && (k.nama || k.namaLengkap) && k.tingkatan);
                                safeStorageSet('kta_applications', validKtas);
                                setKtaApps(validKtas);
                                alert('Berhasil membersihkan data kosong dari antrean!');
                                await fetchData();
                              } catch (e: any) {
                                alert('Gagal membersihkan data: ' + e.message);
                              } finally {
                                setLoading(false);
                              }
                            }
                          }}
                          className="px-3 py-1.5 bg-gray-100 hover:bg-gray-200 text-gray-700 border border-gray-200 rounded-xl text-[10px] font-black uppercase tracking-wider transition-all cursor-pointer shrink-0"
                        >
                          Bersihkan Kosong
                        </button>
                        <button
                          onClick={async () => {
                            const pendingCount = allPendingKtaQueue.length;
                            if (pendingCount === 0) {
                              alert('Tidak ada data pengajuan KTA yang terpending.');
                              return;
                            }
                            if (window.confirm(`Apakah Anda yakin ingin menghapus antrean pengajuan KTA terpending?`)) {
                              try {
                                setLoading(true);
                                const res = await sheetsService.deletePendingKtaApplications();
                                alert(`Berhasil menghapus ${res.deletedCount || pendingCount} data pengajuan KTA terpending.`);
                                await fetchData();
                              } catch (e: any) {
                                alert('Gagal menghapus data terpending: ' + (e.message || 'Error'));
                              } finally {
                                setLoading(false);
                              }
                            }
                          }}
                          className="px-3 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-xl text-[10px] font-black uppercase tracking-wider transition-all cursor-pointer shrink-0"
                        >
                          Hapus Terpending
                        </button>
                      </div>
                    </div>

                    {/* Toolbar: Search, Kwarda Filter, Page Size */}
                    <div className="p-3.5 bg-gray-50/40 border-b border-gray-100 flex flex-col md:flex-row items-center justify-between gap-3">
                      <div className="flex items-center gap-2 w-full md:w-auto flex-1">
                        <div className="relative flex-1 max-w-sm">
                          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                          <input
                            type="text"
                            placeholder="Cari nama, email, WA, qabilah..."
                            value={antreanSearch}
                            onChange={e => {
                              setAntreanSearch(e.target.value);
                              setAntreanPage(1);
                            }}
                            className="w-full pl-8 pr-3 py-1.5 bg-white border border-gray-200 rounded-xl text-xs font-semibold text-gray-800 placeholder-gray-400 focus:outline-none focus:border-amber-500 focus:ring-1 focus:ring-amber-500/30 transition-all"
                          />
                          {antreanSearch && (
                            <button
                              onClick={() => {
                                setAntreanSearch('');
                                setAntreanPage(1);
                              }}
                              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 text-xs"
                            >
                              ✕
                            </button>
                          )}
                        </div>

                        <select
                          value={antreanFilterKwarda}
                          onChange={e => {
                            setAntreanFilterKwarda(e.target.value);
                            setAntreanPage(1);
                          }}
                          className="py-1.5 px-2.5 bg-white border border-gray-200 rounded-xl text-xs font-bold text-gray-700 focus:outline-none focus:border-amber-500 cursor-pointer max-w-[180px] truncate"
                        >
                          <option value="Semua">Semua Kwarda & Qabilah</option>
                          <optgroup label="1. Kwarda (Kabupaten / Kota)">
                            {KWARDA_QABILAH_JATENG.slice(0, 35).map(k => (
                              <option key={k.code} value={k.name}>
                                {parseInt(k.code, 10)}. {k.name}
                              </option>
                            ))}
                          </optgroup>
                          <optgroup label="2. Qabilah PTMA">
                            {KWARDA_QABILAH_JATENG.slice(35).map(q => (
                              <option key={q.code} value={q.name}>
                                {parseInt(q.code, 10)}. {q.name}
                              </option>
                            ))}
                          </optgroup>
                        </select>
                      </div>

                      <div className="flex items-center gap-3 w-full md:w-auto justify-between md:justify-end text-xs text-gray-500">
                        <span className="text-[11px] font-medium text-gray-500">
                          Menampilkan <strong className="text-gray-800">{paginatedAntreanKta.length}</strong> dari <strong className="text-gray-800">{filteredAntreanKta.length}</strong> pendaftar
                        </span>
                        <div className="flex items-center gap-1.5">
                          <span className="text-[10px] text-gray-400 uppercase font-black">Baris:</span>
                          <select
                            value={antreanPageSize}
                            onChange={e => {
                              setAntreanPageSize(Number(e.target.value));
                              setAntreanPage(1);
                            }}
                            className="py-1 px-2 bg-white border border-gray-200 rounded-lg text-xs font-bold text-gray-700 cursor-pointer"
                          >
                            <option value={10}>10</option>
                            <option value={25}>25</option>
                            <option value={50}>50</option>
                            <option value={0}>Semua</option>
                          </select>
                        </div>
                      </div>
                    </div>

                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse min-w-[750px]">
                        <thead>
                          <tr className="bg-gray-50/60 border-b border-gray-100 text-[10px] font-black uppercase text-gray-400 tracking-wider">
                            <th className="p-3.5 pl-5 w-14">Foto</th>
                            <th className="p-3.5">Anggota</th>
                            <th className="p-3.5">Kwarda / Qabilah</th>
                            <th className="p-3.5">Tingkatan</th>
                            <th className="p-3.5 w-32">Status</th>
                            <th className="p-3.5 pr-5 text-center w-56">Aksi Cepat</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-50 text-xs font-semibold text-gray-750">
                          {allPendingKtaQueue.length === 0 ? (
                            <tr>
                              <td colSpan={6} className="p-12 text-center text-gray-400 font-bold uppercase tracking-wider bg-gray-50/5">
                                🎉 Tidak ada antrean KTA tertunda! Semua pendaftaran telah diverifikasi.
                              </td>
                            </tr>
                          ) : filteredAntreanKta.length === 0 ? (
                            <tr>
                              <td colSpan={6} className="p-10 text-center text-gray-400 font-medium bg-gray-50/5">
                                Tidak ada pendaftar KTA yang cocok dengan filter atau kata kunci pencarian.
                              </td>
                            </tr>
                          ) : (
                            paginatedAntreanKta.map((app, idx) => {
                              const rowNumber = antreanPageSize > 0 ? (antreanPage - 1) * antreanPageSize + idx + 1 : idx + 1;
                              return (
                                <tr key={app.id || app.userId || idx} className="hover:bg-amber-50/20 transition-all">
                                  <td className="p-3.5 pl-5">
                                    <div className="w-9 h-11 bg-gray-50 rounded-lg overflow-hidden border border-gray-200 shadow-2xs shrink-0">
                                      {app.photo ? (
                                        <img src={app.photo} alt="Foto KTA" className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                                      ) : (
                                        <div className="w-full h-full flex items-center justify-center text-gray-300">
                                          <UserIcon size={16} />
                                        </div>
                                      )}
                                    </div>
                                  </td>
                                  <td className="p-3.5">
                                    <div className="flex items-center gap-1.5 flex-wrap">
                                      <span className="font-extrabold text-sm text-gray-800">
                                        <span className="text-gray-400 font-mono text-xs font-bold mr-1.5">{rowNumber}.</span>
                                        {app.nama || app.namaLengkap}
                                      </span>
                                      {app.sourceType && (
                                        <span className={`px-1.5 py-0.5 rounded text-[8px] font-black uppercase tracking-wider ${app.sourceType === 'Pendaftaran Anggota' ? 'bg-indigo-50 text-indigo-700 border border-indigo-100' : 'bg-blue-50 text-blue-700 border border-blue-100'}`}>
                                          {app.sourceType}
                                        </span>
                                      )}
                                      {app.jenisKta && (
                                        <span className="px-1.5 py-0.5 rounded text-[8px] font-black uppercase tracking-wider bg-gray-100 text-gray-600 border border-gray-200">
                                          {app.jenisKta}
                                        </span>
                                      )}
                                    </div>
                                    <div className="text-[10px] text-gray-400 leading-tight mt-0.5">
                                      {app.email || '-'} • {app.noWa || app.noHp || '-'}
                                    </div>
                                  </td>
                                  <td className="p-3.5">
                                    {(() => {
                                      const detected = detectKtaOrigin(app);
                                      return (
                                        <div className="space-y-1">
                                          <div className="flex items-center gap-1.5 flex-wrap">
                                            <span className={`px-1.5 py-0.5 rounded text-[8.5px] font-black uppercase tracking-wider border ${detected.isPtma ? 'bg-purple-50 text-purple-700 border-purple-200' : 'bg-blue-50 text-blue-700 border-blue-200'}`}>
                                              {detected.isPtma ? 'Qabilah PTMA' : 'Kwarda'} #{detected.code}
                                            </span>
                                            <span className="font-bold text-gray-800 text-xs leading-tight">
                                              {detected.name}
                                            </span>
                                          </div>
                                          <div className="text-[10px] text-gray-500 font-medium flex items-center gap-1 flex-wrap">
                                            <span className="text-gray-400 font-normal">Pangkalan:</span>
                                            <span className="font-semibold text-gray-700">{app.qabilah || detected.qabilah}</span>
                                          </div>
                                        </div>
                                      );
                                    })()}
                                  </td>
                                  <td className="p-3.5">
                                    <span className="px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider bg-amber-50 text-amber-700 border border-amber-100">
                                      {app.tingkatan || 'Dewasa'}
                                    </span>
                                  </td>
                                  <td className="p-3.5">
                                    <span className="inline-flex items-center gap-1 bg-yellow-50 text-yellow-700 px-2 py-0.5 rounded-full text-[9px] font-black border border-yellow-100 uppercase tracking-widest">
                                      Pending
                                    </span>
                                  </td>
                                  <td className="p-3.5 text-center pr-5">
                                    <div className="flex items-center justify-center gap-1.5 flex-wrap">
                                      <button
                                        onClick={() => {
                                          setViewingKtaApp(app);
                                          setIsViewKtaModalOpen(true);
                                          setFlippedAdmin(false);
                                        }}
                                        className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-emerald-50 text-emerald-700 border border-emerald-200/80 hover:bg-emerald-100 rounded-lg font-bold text-[10px] uppercase tracking-wider transition-all shadow-2xs cursor-pointer active:scale-95"
                                        title="Preview KTA"
                                      >
                                        <Eye size={12} />
                                        <span>Preview</span>
                                      </button>
                                      <button
                                        onClick={() => handleApproveKTA(app.id)}
                                        className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-hw-green text-white hover:bg-emerald-700 rounded-lg font-black text-[10px] uppercase tracking-wider transition-all shadow-2xs cursor-pointer active:scale-95"
                                        title="Setujui KTA"
                                      >
                                        <CheckCircle2 size={12} />
                                        <span>Approve</span>
                                      </button>
                                      <button
                                        onClick={() => handleOpenRejectKTA(app.id)}
                                        className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-rose-50 text-rose-600 border border-rose-200/80 hover:bg-rose-100 rounded-lg font-bold text-[10px] uppercase tracking-wider transition-all shadow-2xs cursor-pointer active:scale-95"
                                        title="Tolak KTA"
                                      >
                                        <XCircle size={12} />
                                        <span>Tolak</span>
                                      </button>
                                      <button
                                        onClick={() => handleDeleteKtaApp(app.id, app.nama || 'Data Tidak Valid')}
                                        className="inline-flex items-center justify-center p-1.5 bg-rose-50 text-rose-600 border border-rose-200/80 hover:bg-rose-100 rounded-lg transition-all shadow-2xs cursor-pointer active:scale-95 shrink-0"
                                        title="Hapus KTA"
                                      >
                                        <Trash2 size={13} />
                                      </button>
                                    </div>
                                  </td>
                                </tr>
                              );
                            })
                          )}
                        </tbody>
                      </table>
                    </div>

                    {/* Pagination Footer */}
                    {antreanPageSize > 0 && totalAntreanPages > 1 && (
                      <div className="p-3.5 bg-gray-50/30 border-t border-gray-100 flex items-center justify-between text-xs">
                        <div className="text-[11px] text-gray-500 font-medium">
                          Halaman <strong>{antreanPage}</strong> dari <strong>{totalAntreanPages}</strong> ({filteredAntreanKta.length} total)
                        </div>
                        <div className="flex items-center gap-1.5">
                          <button
                            onClick={() => setAntreanPage(prev => Math.max(1, prev - 1))}
                            disabled={antreanPage <= 1}
                            className="px-2.5 py-1 bg-white border border-gray-200 hover:bg-gray-50 text-gray-700 rounded-lg text-xs font-bold disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1 transition-all"
                          >
                            <ChevronLeft size={13} />
                            <span>Sebelumnya</span>
                          </button>
                          <span className="px-2 font-black text-gray-700 text-xs">
                            {antreanPage} / {totalAntreanPages}
                          </span>
                          <button
                            onClick={() => setAntreanPage(prev => Math.min(totalAntreanPages, prev + 1))}
                            disabled={antreanPage >= totalAntreanPages}
                            className="px-2.5 py-1 bg-white border border-gray-200 hover:bg-gray-50 text-gray-700 rounded-lg text-xs font-bold disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1 transition-all"
                          >
                            <span>Selanjutnya</span>
                            <ChevronRight size={13} />
                          </button>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Manajemen KTA HW Card */}
                  <div className="bg-white rounded-3xl border border-gray-100 shadow-sm overflow-hidden">
                    <div className="p-5 border-b border-gray-50 bg-gray-50/20 flex flex-col sm:flex-row items-center justify-between gap-3">
                      <div className="flex items-center gap-2">
                        <Users className="text-hw-green" size={18} />
                        <div>
                          <h4 className="text-xs font-black text-gray-800 uppercase tracking-wider font-display">Manajemen KTA HW</h4>
                          <p className="text-[10px] text-gray-400 font-medium">Kelola, saring, verifikasi, atau edit semua pengajuan KTA HW Jawa Tengah.</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          onClick={exportKTAToExcel}
                          className="flex items-center gap-1.5 px-3.5 py-2 bg-emerald-600 text-white hover:bg-emerald-700 rounded-xl font-black text-[11px] transition-all shadow-sm cursor-pointer active:scale-95"
                          title="Export Data KTA Terfilter ke format Excel / CSV"
                        >
                          <FileSpreadsheet size={14} />
                          Export Excel KTA
                        </button>
                        <button
                          onClick={exportKTAToPDF}
                          className="flex items-center gap-1.5 px-3.5 py-2 bg-rose-600 text-white hover:bg-rose-700 rounded-xl font-black text-[11px] transition-all shadow-sm cursor-pointer active:scale-95"
                          title="Export Laporan Data KTA Terfilter ke format PDF"
                        >
                          <FileText size={14} />
                          Export PDF KTA
                        </button>
                      </div>
                    </div>

                    {/* Search & Filter inside card */}
                    <div className="p-5 border-b border-gray-50 bg-gray-50/5 space-y-3">
                      <div className="flex flex-col lg:flex-row gap-3 items-stretch lg:items-center justify-between">
                        {/* Search Input */}
                        <div className="relative flex-1">
                          <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400" size={16} />
                          <input 
                            type="text" 
                            placeholder="Cari nama, email, Kwarda, no. KTA, qabilah..." 
                            value={ktaSearchQuery || ''}
                            onChange={(e) => setKtaSearchQuery(e.target.value)}
                            className="w-full bg-white border border-gray-150 rounded-xl py-2.5 pl-11 pr-10 focus:ring-2 focus:ring-hw-green/20 outline-none text-xs font-semibold shadow-2xs"
                          />
                          {ktaSearchQuery && (
                            <button
                              type="button"
                              onClick={() => setKtaSearchQuery('')}
                              className="absolute right-3.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-hw-green transition-colors cursor-pointer"
                            >
                              <X size={16} />
                            </button>
                          )}
                        </div>

                        {/* Dropdowns for Kwarda Filter & Sorting */}
                        <div className="flex flex-wrap items-center gap-2">
                          {/* Filter Kwarda Dropdown */}
                          <div className="flex items-center gap-1.5 bg-white border border-gray-150 rounded-xl px-3 py-2 shadow-2xs text-xs">
                            <MapPin size={14} className="text-hw-green shrink-0" />
                            <span className="font-bold text-gray-400 whitespace-nowrap text-[10px] uppercase tracking-wider">Kwarda:</span>
                            <select
                              value={ktaFilterKwarda || 'Semua'}
                              onChange={(e) => setKtaFilterKwarda(e.target.value)}
                              className="bg-transparent font-extrabold text-gray-800 outline-none text-xs cursor-pointer max-w-[190px] truncate"
                            >
                              <option value="Semua">Semua Kwarda & Qabilah ({ktaApps.length})</option>
                              <optgroup label="1. Kwarda (Kabupaten / Kota)">
                                {KWARDA_QABILAH_JATENG.slice(0, 35).map(k => {
                                  const count = ktaApps.filter(a => isMatchKwarda(a, k.name)).length;
                                  return (
                                    <option key={k.code} value={k.name}>
                                      {parseInt(k.code, 10)}. {k.name} ({count} Anggota)
                                    </option>
                                  );
                                })}
                              </optgroup>
                              <optgroup label="2. Qabilah PTMA">
                                {KWARDA_QABILAH_JATENG.slice(35).map(q => {
                                  const count = ktaApps.filter(a => isMatchKwarda(a, q.name)).length;
                                  return (
                                    <option key={q.code} value={q.name}>
                                      {parseInt(q.code, 10)}. {q.name} ({count} Anggota)
                                    </option>
                                  );
                                })}
                              </optgroup>
                            </select>
                            {ktaFilterKwarda !== 'Semua' && (
                              <button
                                onClick={() => setKtaFilterKwarda('Semua')}
                                className="text-gray-400 hover:text-rose-500 transition-colors p-0.5"
                                title="Reset Filter Kwarda"
                              >
                                <X size={13} />
                              </button>
                            )}
                          </div>

                          {/* Sort By Dropdown */}
                          <div className="flex items-center gap-1.5 bg-white border border-gray-150 rounded-xl px-3 py-2 shadow-2xs text-xs">
                            <ArrowUpDown size={14} className="text-hw-green shrink-0" />
                            <span className="font-bold text-gray-400 whitespace-nowrap text-[10px] uppercase tracking-wider">Urutan:</span>
                            <select
                              value={ktaSortBy || 'kwarda'}
                              onChange={(e) => setKtaSortBy(e.target.value as any)}
                              className="bg-transparent font-extrabold text-gray-800 outline-none text-xs cursor-pointer"
                            >
                              <option value="kwarda">Urut Kwarda (A-Z) & No. KTA</option>
                              <option value="ktaNumber">Urut Penomoran KTA (Kode/Seq)</option>
                              <option value="nama">Urut Nama Anggota (A-Z)</option>
                              <option value="tanggal">Urut Tanggal Ajuan (Terbaru)</option>
                              <option value="status">Urut Status Verifikasi</option>
                            </select>
                          </div>
                        </div>

                        {/* Filter Status Buttons */}
                        <div className="flex gap-1 overflow-x-auto shrink-0">
                          {['Semua', 'pending', 'approved', 'rejected'].map((st) => (
                            <button
                              key={st}
                              onClick={() => setKtaFilterStatus(st)}
                              className={`px-3 py-1.5 rounded-xl text-xs font-bold capitalize whitespace-nowrap transition-all border ${
                                ktaFilterStatus === st 
                                ? 'bg-hw-dark text-white border-hw-dark shadow-xs' 
                                : 'bg-white text-gray-500 border-gray-100 hover:border-gray-200 shadow-2xs'
                              }`}
                            >
                              {st === 'pending' ? 'Menunggu' : st === 'approved' ? 'Disetujui' : st === 'rejected' ? 'Ditolak' : 'Semua Status'}
                            </button>
                          ))}
                        </div>
                      </div>

                      {/* Active Filter & KTA Sequence Info Bar */}
                      {(ktaFilterKwarda !== 'Semua' || ktaFilterStatus !== 'Semua' || ktaSearchQuery || ktaSortBy !== 'kwarda') && (
                        <div className="p-3 bg-emerald-50/90 border border-emerald-150 rounded-2xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2.5 text-xs">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="px-2 py-0.5 rounded-md bg-emerald-600 text-white font-extrabold text-[10px] uppercase tracking-wider">
                              Ringkasan Filter KTA
                            </span>
                            <span className="font-extrabold text-emerald-950">
                              {ktaFilterKwarda !== 'Semua' ? `Kwarda: ${ktaFilterKwarda}` : 'Semua Kwarda'}
                            </span>
                            <span className="text-emerald-700 font-semibold">• Total: <strong>{filteredKtaApps.length}</strong> anggota</span>
                            <span className="text-emerald-700 font-semibold">• KTA Aktif (Resmi): <strong>{filteredKtaApps.filter(a => a.status === 'approved').length}</strong></span>
                            {(() => {
                              const approvedKtas = filteredKtaApps.filter(a => a.status === 'approved' && a.ktaNumber).map(a => a.ktaNumber).sort((a,b) => a.localeCompare(b, undefined, { numeric: true }));
                              if (approvedKtas.length > 0) {
                                return (
                                  <span className="text-emerald-800 font-bold font-mono bg-white/80 px-2 py-0.5 rounded border border-emerald-200 text-[10px]">
                                    KTA: {approvedKtas[0]} {approvedKtas.length > 1 ? `s/d ${approvedKtas[approvedKtas.length - 1]}` : ''}
                                  </span>
                                );
                              }
                              return null;
                            })()}
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              setKtaFilterKwarda('Semua');
                              setKtaFilterStatus('Semua');
                              setKtaSearchQuery('');
                              setKtaSortBy('kwarda');
                            }}
                            className="px-2.5 py-1 bg-white hover:bg-rose-50 text-rose-700 border border-rose-200 rounded-lg font-black text-[10px] uppercase transition-all cursor-pointer shrink-0"
                          >
                            Reset Filter
                          </button>
                        </div>
                      )}
                    </div>

                    {/* Application List Table */}
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse min-w-[850px]">
                        <thead>
                          <tr className="bg-gray-50/50 border-b border-gray-100 text-[10px] font-black uppercase text-gray-400 tracking-wider">
                            <th className="p-3.5 pl-5 w-14">Foto</th>
                            <th className="p-3.5 min-w-[180px]">Nama & Kontak</th>
                            <th className="p-3.5 min-w-[130px]">Tingkatan & Jenis</th>
                            <th className="p-3.5 min-w-[160px]">Asal Kwarda / Qabilah</th>
                            <th className="p-3.5 min-w-[150px] w-[170px]">Status / No. KTA</th>
                            <th className="p-3.5 pr-5 text-center min-w-[220px] whitespace-nowrap">Aksi</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-50 text-xs font-semibold text-gray-750">
                          {paginatedKtaApps.length === 0 ? (
                            <tr>
                              <td colSpan={7} className="p-12 text-center text-gray-400 font-bold uppercase tracking-wider">
                                Belum ada pengajuan KTA yang sesuai kriteria filter
                              </td>
                            </tr>
                          ) : (
                            paginatedKtaApps.map((app, idx) => {
                              const itemIndex = (ktaPage - 1) * ktaPageSize + idx;
                              return (
                              <tr key={app.id} className="hover:bg-gray-50/30 transition-all">
                                <td className="p-3.5 pl-5">
                                  <div className="w-10 h-12 bg-gray-50 rounded-lg overflow-hidden border border-gray-200 shadow-2xs">
                                    {app.photo ? (
                                      <img src={app.photo} alt="Foto KTA" className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                                    ) : (
                                      <div className="w-full h-full flex items-center justify-center text-gray-400 bg-gray-50">
                                        <UserIcon size={20} className="text-gray-400" />
                                      </div>
                                    )}
                                  </div>
                                </td>
                                <td className="p-3.5">
                                  <div className="font-extrabold text-sm text-gray-800"><span className="text-gray-400 font-mono text-xs font-bold mr-1.5">{itemIndex + 1}.</span>{app.nama}</div>
                                  <div className="text-[10px] text-gray-400 lowercase">{app.email}</div>
                                  <div className="text-[10px] text-hw-green font-mono">{app.noWa}</div>
                                </td>
                                <td className="p-3.5 space-y-1">
                                  <div>
                                    <span className="px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-amber-50 text-amber-700 border border-amber-100">
                                      {app.tingkatan}
                                    </span>
                                  </div>
                                  <span className="inline-block text-[10px] text-gray-450 font-bold">
                                    KTA: <strong className="text-hw-green uppercase">{app.jenisKta || 'Digital'}</strong>
                                  </span>
                                </td>
                                <td className="p-3.5">
                                  {(() => {
                                    const detected = detectKtaOrigin(app);
                                    return (
                                      <div className="space-y-1">
                                        <div className="flex items-center gap-1.5 flex-wrap">
                                          <span className={`px-1.5 py-0.5 rounded text-[8px] font-black uppercase tracking-wider border ${detected.isPtma ? 'bg-purple-50 text-purple-700 border-purple-200' : 'bg-blue-50 text-blue-700 border-blue-200'}`}>
                                            {detected.isPtma ? 'PTMA' : 'KWARDA'} #{detected.code}
                                          </span>
                                          <span className="font-bold text-gray-800 text-xs truncate max-w-[180px]" title={detected.name}>
                                            {detected.name}
                                          </span>
                                        </div>
                                        <div className="text-[10px] text-gray-400 font-medium truncate max-w-[180px]" title={app.qabilah || detected.qabilah}>
                                          Pangkalan: <span className="text-gray-600 font-semibold">{app.qabilah || detected.qabilah}</span>
                                        </div>
                                      </div>
                                    );
                                  })()}
                                </td>
                                <td className="p-3.5">
                                  {app.status === 'pending' || safeLower(app.status) === 'pending' || safeLower(app.status) === 'menunggu' ? (
                                    <span className="inline-flex items-center gap-1 bg-yellow-50 text-yellow-700 px-2.5 py-1 rounded-full text-[10px] font-black border border-yellow-150 uppercase tracking-widest animate-pulse">
                                      Belum Verifikasi
                                    </span>
                                  ) : app.status === 'approved' || safeLower(app.status) === 'approved' || safeLower(app.status) === 'disetujui' ? (
                                    <div className="space-y-1">
                                      <span className="inline-flex items-center gap-1 bg-green-50 text-green-700 px-2.5 py-0.5 rounded-full text-[10px] font-black border border-green-150 uppercase tracking-widest">
                                        Resmi Aktif
                                      </span>
                                      <div className="font-mono text-[9px] font-black text-gray-500 tracking-wider">
                                        {app.ktaNumber}
                                      </div>
                                    </div>
                                  ) : (
                                    <div className="space-y-1">
                                      <span className="inline-flex items-center gap-1 bg-rose-50 text-rose-700 px-2.5 py-0.5 rounded-full text-[10px] font-black border border-rose-150 uppercase tracking-widest">
                                        Ditolak
                                      </span>
                                      {app.remark && (
                                        <div className="text-[10px] text-rose-600 font-medium max-w-[150px] truncate italic" title={app.remark}>
                                          "{app.remark}"
                                        </div>
                                      )}
                                    </div>
                                  )}
                                </td>
                                <td className="p-3.5 pr-5 text-center whitespace-nowrap">
                                  <div className="flex items-center justify-center gap-1.5 flex-nowrap whitespace-nowrap">
                                    {(app.status === 'pending' || safeLower(app.status) === 'pending' || safeLower(app.status) === 'menunggu') && (
                                      <>
                                        <button
                                          type="button"
                                          onClick={() => handleApproveKTA(app.id)}
                                          className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-hw-green hover:bg-emerald-700 text-white rounded-lg font-black text-[10px] uppercase tracking-wider transition-all shadow-2xs cursor-pointer active:scale-95 shrink-0"
                                          title="Setujui KTA"
                                        >
                                          <CheckCircle2 size={12} />
                                          <span>Setujui</span>
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => handleOpenRejectKTA(app.id)}
                                          className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200/80 rounded-lg font-bold text-[10px] uppercase tracking-wider transition-all cursor-pointer active:scale-95 shrink-0"
                                          title="Tolak KTA"
                                        >
                                          <XCircle size={12} />
                                          <span>Tolak</span>
                                        </button>
                                      </>
                                    )}

                                    {/* 1. Preview */}
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setViewingKtaApp(app);
                                        setIsViewKtaModalOpen(true);
                                        setFlippedAdmin(false);
                                      }}
                                      className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200/80 rounded-lg font-bold text-[10px] uppercase tracking-wider transition-all cursor-pointer active:scale-95 shadow-2xs shrink-0"
                                      title="Preview KTA"
                                    >
                                      <Eye size={12} />
                                      <span>Preview</span>
                                    </button>

                                    {/* 2. Edit */}
                                    <button
                                      type="button"
                                      onClick={() => {
                                        const matchingMember = members.find(m => 
                                          (app.userId && m.id === app.userId) || 
                                          (m.email && app.email && m.email.toLowerCase().trim() === app.email.toLowerCase().trim()) ||
                                          (app.ktaNumber && (m.ktaNumber === app.ktaNumber || m.nomorKTA === app.ktaNumber))
                                        );
                                        const rawRoles = parseRolesField(app.roles || matchingMember?.roles, app.role || matchingMember?.role || app.tingkatan);
                                        const rawPelatihan = app.pelatihan || matchingMember?.pelatihan || [];
                                        const synced = syncRolesAndPelatihan(rawRoles, rawPelatihan, app.role || matchingMember?.role);

                                        setEditingKtaApp({
                                          ...app,
                                          nama: app.nama || app.namaLengkap || '',
                                          namaLengkap: app.nama || app.namaLengkap || '',
                                          ktaNumber: app.ktaNumber || app.nomorKTA || '',
                                          tempatLahir: app.tempatLahir || '',
                                          tanggalLahir: normalizeDateForInput(app.tanggalLahir || (app as any).tanggallahir || ''),
                                          asalDaerah: app.asalDaerah || app.asalKwarda || '',
                                          qabilah: app.qabilah || '',
                                          tingkatan: app.tingkatan || app.golongan || 'Pandu Pengenal',
                                          alamat: app.alamat || '',
                                          jenisKta: app.jenisKta || 'Digital',
                                          jenisKelamin: app.jenisKelamin || 'Laki-laki',
                                          noWa: app.noWa || app.noHp || '',
                                          email: app.email || '',
                                          status: app.status || 'approved',
                                          photo: app.photo || app.foto || '',
                                          nbm: app.nbm || '',
                                          remark: app.remark || app.rejectionReason || '',
                                          role: matchingMember?.role || app.role || synced.primaryRole,
                                          roles: synced.roles,
                                          pelatihan: synced.pelatihan
                                        });
                                        setEditModalSide('front');
                                        setIsEditKtaModalOpen(true);
                                      }}
                                      className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200/80 rounded-lg font-bold text-[10px] uppercase tracking-wider transition-all cursor-pointer active:scale-95 shadow-2xs shrink-0"
                                      title="Edit & Revisi Data KTA Anggota"
                                    >
                                      <Pencil size={11} />
                                      <span>Edit</span>
                                    </button>

                                    {/* 3. Delete */}
                                    <button
                                      type="button"
                                      onClick={() => handleDeleteKtaApp(app.id, app.nama || 'Pengajuan KTA')}
                                      className="inline-flex items-center justify-center p-1.5 bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200/80 rounded-lg transition-all cursor-pointer active:scale-95 shrink-0"
                                      title="Hapus KTA"
                                    >
                                      <Trash2 size={13} />
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            );
                            })
                          )}
                        </tbody>
                      </table>
                    </div>

                    {/* KTA Table Pagination Footer */}
                    <div className="p-4 sm:p-5 border-t border-gray-150 flex flex-col sm:flex-row items-center justify-between gap-3 text-gray-500 bg-gray-50/50">
                      <div className="flex flex-wrap items-center gap-3 text-xs font-semibold">
                        <span>
                          Menampilkan <strong className="text-gray-800 font-bold">{filteredKtaApps.length > 0 ? (ktaPage - 1) * ktaPageSize + 1 : 0}</strong> - <strong className="text-gray-800 font-bold">{Math.min(ktaPage * ktaPageSize, filteredKtaApps.length)}</strong> dari <strong className="text-gray-800 font-bold">{filteredKtaApps.length}</strong> pengajuan KTA (Total: {ktaApps.length})
                        </span>
                        <div className="flex items-center gap-1.5 ml-2">
                          <span className="text-[11px] text-gray-400">Per hal:</span>
                          <select
                            value={ktaPageSize || 10}
                            onChange={(e) => {
                              setKtaPageSize(Number(e.target.value));
                              setKtaPage(1);
                            }}
                            className="bg-white border border-gray-200 rounded-lg px-2 py-1 text-xs font-bold text-gray-700 outline-none"
                          >
                            <option value={10}>10</option>
                            <option value={25}>25</option>
                            <option value={50}>50</option>
                            <option value={100}>100</option>
                          </select>
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          disabled={ktaPage <= 1}
                          onClick={() => setKtaPage(prev => Math.max(1, prev - 1))}
                          className="px-3 py-1.5 rounded-xl text-xs font-black border border-gray-200 bg-white hover:bg-gray-100 transition-all disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                        >
                          Prev
                        </button>
                        <span className="text-xs font-bold text-gray-600 px-2">
                          Halaman <strong>{ktaPage}</strong> dari <strong>{totalKtaPages}</strong>
                        </span>
                        <button
                          disabled={ktaPage >= totalKtaPages}
                          onClick={() => setKtaPage(prev => Math.min(totalKtaPages, prev + 1))}
                          className="px-3 py-1.5 rounded-xl text-xs font-black border border-gray-200 bg-white hover:bg-gray-100 transition-all disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                        >
                          Next
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              )}


              {/* Sub-tab content 2: Daftar Kwarda & Qabilah PTMA */}
              {activeKtaSubTab === 'kwarda' && (
                <div className="p-6 space-y-6">
                  {/* Local Search inside Kwarda/Qabilah tab */}
                  <div className="relative">
                    <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400" size={16} />
                    <input 
                      type="text" 
                      placeholder="Cari berdasarkan nama Kwarda atau Qabilah..." 
                      value={ktaSearchQuery || ''}
                      onChange={(e) => setKtaSearchQuery(e.target.value)}
                      className="w-full bg-white border border-gray-150 rounded-xl py-3 pl-11 pr-10 focus:ring-2 focus:ring-hw-green/20 outline-none text-xs font-semibold"
                    />
                    {ktaSearchQuery && (
                      <button
                        type="button"
                        onClick={() => setKtaSearchQuery('')}
                        className="absolute right-3.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-hw-green transition-colors cursor-pointer"
                      >
                        <X size={16} />
                      </button>
                    )}
                  </div>

                  <div className="flex flex-col gap-6">
                    {/* Top Panel: Daftar Kwarda */}
                    <div className="bg-white rounded-3xl border border-gray-100 shadow-sm overflow-hidden flex flex-col">
                      <div className="p-4 border-b border-gray-50 bg-gray-50/20 flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <MapPin size={15} className="text-hw-green" />
                          <h4 className="text-xs font-black text-gray-800 uppercase tracking-wider font-display">Daftar Kwarda (Kabupaten/Kota)</h4>
                        </div>
                        <span className="px-2.5 py-0.5 rounded-full bg-hw-green/10 text-hw-green text-[10px] font-black">
                          {kwardaStats.length} Kwarda
                        </span>
                      </div>
                      <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse">
                          <thead>
                            <tr className="bg-gray-50 border-b border-gray-100 text-[9px] font-black uppercase text-gray-400 tracking-wider">
                              <th className="p-3 pl-5">Nama Kwarda</th>
                              <th className="p-3 text-center">Approved</th>
                              <th className="p-3 text-center">Pending</th>
                              <th className="p-3 text-center">Total</th>
                              <th className="p-3 text-center">Rentang No. KTA</th>
                              <th className="p-3 pr-5 text-center">Aksi / Verifikasi</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-gray-50 text-xs font-semibold text-gray-700">
                            {kwardaStats.filter(item => item.name.toLowerCase().includes(ktaSearchQuery.toLowerCase())).length === 0 ? (
                              <tr>
                                <td colSpan={6} className="p-8 text-center text-gray-400 font-bold uppercase text-[10px]">
                                  Kwarda tidak ditemukan
                                </td>
                              </tr>
                            ) : (
                              kwardaStats.filter(item => item.name.toLowerCase().includes(ktaSearchQuery.toLowerCase())).map((item) => {
                                const foundItem = KWARDA_QABILAH_JATENG.find(x => x.name === item.name);
                                const codeNum = foundItem ? parseInt(foundItem.code, 10) : '';
                                
                                const kwardaMembers = ktaApps.filter(a => isMatchKwarda(a, item.name));
                                const approvedKtas = kwardaMembers
                                  .filter(a => a.status === 'approved' && a.ktaNumber)
                                  .sort((a,b) => compareKtaNumbers(a, b))
                                  .map(a => a.ktaNumber);

                                return (
                                  <tr key={item.name} className="hover:bg-gray-50/40 transition-colors">
                                    <td className="p-3 pl-5 font-extrabold text-gray-800">
                                      {codeNum ? `${codeNum}. ` : ''}{item.name}
                                    </td>
                                    <td className="p-3 text-center">
                                      <span className="px-2 py-0.5 rounded bg-green-50 text-green-700 border border-green-100 font-mono text-[10px]">
                                        {item.approved}
                                      </span>
                                    </td>
                                    <td className="p-3 text-center">
                                      <span className="px-2 py-0.5 rounded bg-yellow-50 text-yellow-700 border border-yellow-100 font-mono text-[10px]">
                                        {item.pending}
                                      </span>
                                    </td>
                                    <td className="p-3 text-center font-black text-gray-800 font-mono">{item.total}</td>
                                    <td className="p-3 text-center font-mono text-[10px]">
                                      {approvedKtas.length > 0 ? (
                                        <span className="inline-block px-2 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-150 font-bold">
                                          {approvedKtas[0]} {approvedKtas.length > 1 ? `s/d ${approvedKtas[approvedKtas.length - 1]}` : ''}
                                        </span>
                                      ) : (
                                        <span className="text-gray-300 italic text-[10px]">- Belum ada KTA -</span>
                                      )}
                                    </td>
                                    <td className="p-3 pr-5 text-center">
                                      <div className="flex items-center justify-center gap-1.5">
                                        <button
                                          onClick={() => {
                                            setKtaFilterKwarda(item.name);
                                            setActiveKtaSubTab('summary');
                                          }}
                                          className="px-2.5 py-1 bg-hw-dark hover:bg-black text-white rounded-lg text-[10px] font-extrabold transition-all shadow-2xs cursor-pointer active:scale-95"
                                          title={`Filter tabel utama untuk ${item.name}`}
                                        >
                                          Filter
                                        </button>
                                        <button
                                          onClick={() => setSelectedKwardaModal(item.name)}
                                          className="px-2.5 py-1 bg-hw-green/10 hover:bg-hw-green text-hw-green hover:text-white rounded-lg text-[10px] font-extrabold transition-all border border-hw-green/20 cursor-pointer active:scale-95"
                                          title={`Lihat daftar anggota ${item.name}`}
                                        >
                                          Detail ({item.total})
                                        </button>
                                        <button
                                          onClick={() => handleResequenceKTAs(item.name)}
                                          disabled={isResequencingKta}
                                          className="px-2.5 py-1 bg-amber-500 hover:bg-amber-600 text-white rounded-lg text-[10px] font-extrabold transition-all shadow-2xs cursor-pointer active:scale-95 disabled:opacity-50"
                                          title={`Rapikan dan urutkan nomor KTA tanpa celah untuk ${item.name}`}
                                        >
                                          Rapikan
                                        </button>
                                      </div>
                                    </td>
                                  </tr>
                                );
                              })
                            )}
                          </tbody>
                        </table>
                      </div>
                    </div>

                    {/* Bottom Panel: Daftar Asal Qabilah PTMA */}
                    <div className="bg-white rounded-3xl border border-gray-100 shadow-sm overflow-hidden flex flex-col">
                      <div className="p-4 border-b border-gray-50 bg-gray-50/20 flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <Users size={15} className="text-hw-green" />
                          <h4 className="text-xs font-black text-gray-800 uppercase tracking-wider font-display">Daftar Asal Qabilah PTMA</h4>
                        </div>
                        <span className="px-2.5 py-0.5 rounded-full bg-hw-green/10 text-hw-green text-[10px] font-black">
                          {qabilahStats.length} Qabilah
                        </span>
                      </div>
                      <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse">
                          <thead>
                            <tr className="bg-gray-50 border-b border-gray-100 text-[9px] font-black uppercase text-gray-400 tracking-wider">
                              <th className="p-3 pl-5">Nama Qabilah/Pangkalan</th>
                              <th className="p-3 text-center whitespace-nowrap">Approved</th>
                              <th className="p-3 text-center whitespace-nowrap">Pending</th>
                              <th className="p-3 text-center whitespace-nowrap">Total</th>
                              <th className="p-3 text-center whitespace-nowrap">Rentang No. KTA</th>
                              <th className="p-3 pr-5 text-center whitespace-nowrap">Aksi / Verifikasi</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-gray-50 text-xs font-semibold text-gray-700">
                            {qabilahStats.filter(item => item.name.toLowerCase().includes(ktaSearchQuery.toLowerCase())).length === 0 ? (
                              <tr>
                                <td colSpan={6} className="p-8 text-center text-gray-400 font-bold uppercase text-[10px]">
                                  Qabilah tidak ditemukan
                                </td>
                              </tr>
                            ) : (
                              qabilahStats.filter(item => item.name.toLowerCase().includes(ktaSearchQuery.toLowerCase())).map((item) => {
                                const foundItem = KWARDA_QABILAH_JATENG.find(x => x.name === item.name);
                                const codeNum = foundItem ? parseInt(foundItem.code, 10) : '';

                                const qabilahMembers = ktaApps.filter(a => isMatchKwarda(a, item.name));
                                const approvedKtas = qabilahMembers
                                  .filter(a => a.status === 'approved' && a.ktaNumber)
                                  .sort((a,b) => compareKtaNumbers(a, b))
                                  .map(a => a.ktaNumber);

                                return (
                                  <tr key={item.name} className="hover:bg-gray-50/40 transition-colors">
                                    <td className="p-3 pl-5 font-extrabold text-gray-800">
                                      {codeNum ? `${codeNum}. ` : ''}{item.name}
                                    </td>
                                    <td className="p-3 text-center whitespace-nowrap">
                                      <span className="px-2 py-0.5 rounded bg-green-50 text-green-700 border border-green-100 font-mono text-[10px]">
                                        {item.approved}
                                      </span>
                                    </td>
                                    <td className="p-3 text-center whitespace-nowrap">
                                      <span className="px-2 py-0.5 rounded bg-yellow-50 text-yellow-700 border border-yellow-100 font-mono text-[10px]">
                                        {item.pending}
                                      </span>
                                    </td>
                                    <td className="p-3 text-center font-black text-gray-800 font-mono whitespace-nowrap">{item.total}</td>
                                    <td className="p-3 text-center font-mono text-[10px] whitespace-nowrap">
                                      {approvedKtas.length > 0 ? (
                                        <span className="inline-block px-2 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-150 font-bold">
                                          {approvedKtas[0]} {approvedKtas.length > 1 ? `s/d ${approvedKtas[approvedKtas.length - 1]}` : ''}
                                        </span>
                                      ) : (
                                        <span className="text-gray-300 italic text-[10px]">- Belum ada KTA -</span>
                                      )}
                                    </td>
                                    <td className="p-3 pr-5 text-center whitespace-nowrap">
                                      <div className="flex items-center justify-center gap-1.5">
                                        <button
                                          onClick={() => {
                                            setKtaFilterKwarda(item.name);
                                            setActiveKtaSubTab('summary');
                                          }}
                                          className="px-2.5 py-1 bg-hw-dark hover:bg-black text-white rounded-lg text-[10px] font-extrabold transition-all shadow-2xs cursor-pointer active:scale-95"
                                          title={`Filter tabel utama untuk ${item.name}`}
                                        >
                                          Filter
                                        </button>
                                        <button
                                          onClick={() => setSelectedKwardaModal(item.name)}
                                          className="px-2.5 py-1 bg-hw-green/10 hover:bg-hw-green text-hw-green hover:text-white rounded-lg text-[10px] font-extrabold transition-all border border-hw-green/20 cursor-pointer active:scale-95"
                                          title={`Lihat daftar anggota ${item.name}`}
                                        >
                                          Detail ({item.total})
                                        </button>
                                        <button
                                          onClick={() => handleResequenceKTAs(item.name)}
                                          disabled={isResequencingKta}
                                          className="px-2.5 py-1 bg-amber-500 hover:bg-amber-600 text-white rounded-lg text-[10px] font-extrabold transition-all shadow-2xs cursor-pointer active:scale-95 disabled:opacity-50"
                                          title={`Rapikan dan urutkan nomor KTA tanpa celah untuk ${item.name}`}
                                        >
                                          Rapikan
                                        </button>
                                      </div>
                                    </td>
                                  </tr>
                                );
                              })
                            )}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  </div>
                </div>
              )}



              {/* Sub-tab content 4: Template KTA */}
              {activeKtaSubTab === 'template' && (
                <div className="p-6 space-y-6 flex-1 overflow-y-auto">
                  {/* Top Header & Save Bar */}
                  <div className="bg-white p-5 rounded-3xl border border-gray-100 shadow-xs flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <ImageIcon size={18} className="text-hw-green" />
                        <h3 className="text-sm font-black text-gray-800 uppercase tracking-wider font-display">
                          PENGELOLAAN TEMPLATE KTA HW JATENG
                        </h3>
                      </div>
                      <p className="text-xs text-gray-500 font-medium">
                        Atur gambar latar belakang (background) Kartu Tanda Anggota untuk Tampilan Depan dan Tampilan Belakang secara terpisah.
                      </p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          if (confirm('Yakin ingin mereset kedua template ke Master Template Default HW Jateng?')) {
                            setSettings((prev: any) => ({
                              ...prev,
                              ktaTemplateFront: DEFAULT_LOCAL_KTA_FRONT,
                              ktaTemplateBack: DEFAULT_LOCAL_KTA_BACK
                            }));
                          }
                        }}
                        className="px-3.5 py-2.5 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-2xl font-bold text-xs uppercase tracking-wider transition-all cursor-pointer flex items-center gap-1.5"
                      >
                        <RotateCcw size={14} />
                        <span>Reset Master Default</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleUpdateSettings()}
                        disabled={isSavingSettings}
                        className="px-5 py-2.5 bg-hw-green hover:bg-emerald-700 text-white rounded-2xl font-black text-xs uppercase tracking-wider transition-all cursor-pointer shadow-md shadow-emerald-800/15 flex items-center gap-2 disabled:opacity-50"
                      >
                        {isSavingSettings ? (
                          <>
                            <Loader2 size={15} className="animate-spin" />
                            <span>Menyimpan...</span>
                          </>
                        ) : (
                          <>
                            <Save size={15} />
                            <span>Simpan Perubahan</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>

                  {/* Two Separate Cards Side-by-Side: Depan & Belakang */}
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                    {/* 1. TAMPILAN DEPAN (FRONT TEMPLATE) */}
                    <div className="bg-white p-5 rounded-3xl border border-gray-100 shadow-sm space-y-4 flex flex-col justify-between">
                      <div className="space-y-4">
                        <div className="flex items-center justify-between border-b border-gray-100 pb-3">
                          <div className="flex items-center gap-2">
                            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse"></span>
                            <h4 className="text-xs font-black text-gray-800 uppercase tracking-wider font-display">
                              1. Tampilan Depan (Front View)
                            </h4>
                          </div>
                          <span className="px-2.5 py-0.5 bg-emerald-50 text-emerald-700 border border-emerald-100 text-[10px] font-black uppercase rounded-full">
                            Template Depan
                          </span>
                        </div>

                        {/* Live Preview Front */}
                        <div className="flex justify-center py-3 bg-stone-900 rounded-2xl p-4 border border-stone-800 shadow-inner">
                          <div className="w-full max-w-[340px] aspect-[856/540]">
                            <KTACard 
                              application={{
                                ktaNumber: '11.02.0027',
                                nama: 'CATUR TEDDY PAMUNGKAS',
                                tempatLahir: 'Banyumas',
                                tanggalLahir: '2012-09-17',
                                asalDaerah: 'Kabupaten Banyumas',
                                tingkatan: 'Pandu Pengenal',
                                alamat: 'Tambaksari Kidul RT 07 RW 03, Kembaran, Banyumas',
                                verifiedAt: '2026-07-13'
                              }} 
                              settings={settings} 
                              side="front" 
                              idSuffix="admin-template-front"
                            />
                          </div>
                        </div>

                        {/* Upload & Controls Front */}
                        <div className="space-y-3 pt-2">
                          <label className="block text-[11px] font-extrabold text-gray-700 uppercase tracking-wider">
                            Upload Gambar Template Depan
                          </label>
                          <div className="flex flex-col sm:flex-row gap-2">
                            <label className="flex-1 px-4 py-2.5 bg-gray-50 border border-dashed border-gray-300 hover:border-hw-green hover:bg-emerald-50/40 rounded-2xl cursor-pointer transition-all flex items-center justify-center gap-2 text-xs font-bold text-gray-600">
                              <Upload size={15} className="text-hw-green" />
                              <span>Pilih File Gambar Depan</span>
                              <input 
                                type="file" 
                                accept="image/*" 
                                onChange={(e) => handleKtaImageUpload(e, 'ktaTemplateFront')} 
                                className="hidden" 
                              />
                            </label>

                            <button
                              type="button"
                              onClick={() => {
                                setSettings((prev: any) => ({
                                  ...prev,
                                  ktaTemplateFront: DEFAULT_LOCAL_KTA_FRONT
                                }));
                              }}
                              className="px-3.5 py-2.5 bg-gray-100 hover:bg-gray-200 text-gray-600 rounded-2xl text-[10px] font-bold uppercase transition-all shrink-0 cursor-pointer"
                              title="Gunakan Master Template Depan Default"
                            >
                              Default Depan
                            </button>
                          </div>

                          <div className="space-y-1">
                            <label className="block text-[10px] font-bold text-gray-400 uppercase tracking-wider">
                              URL Gambar / Base64 (Depan)
                            </label>
                            <input
                              type="text"
                              value={settings.ktaTemplateFront || ''}
                              onChange={(e) => setSettings({ ...settings, ktaTemplateFront: e.target.value })}
                              placeholder="https://... atau data:image/..."
                              className="w-full bg-gray-50 border border-gray-200 rounded-xl px-3 py-2 text-xs font-mono text-gray-700 outline-none focus:ring-2 focus:ring-hw-green/20"
                            />
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* 2. TAMPILAN BELAKANG (BACK TEMPLATE) */}
                    <div className="bg-white p-5 rounded-3xl border border-gray-100 shadow-sm space-y-4 flex flex-col justify-between">
                      <div className="space-y-4">
                        <div className="flex items-center justify-between border-b border-gray-100 pb-3">
                          <div className="flex items-center gap-2">
                            <span className="w-2.5 h-2.5 rounded-full bg-purple-500 animate-pulse"></span>
                            <h4 className="text-xs font-black text-gray-800 uppercase tracking-wider font-display">
                              2. Tampilan Belakang (Back View)
                            </h4>
                          </div>
                          <span className="px-2.5 py-0.5 bg-purple-50 text-purple-700 border border-purple-100 text-[10px] font-black uppercase rounded-full">
                            Template Belakang
                          </span>
                        </div>

                        {/* Live Preview Back */}
                        <div className="flex justify-center py-3 bg-stone-900 rounded-2xl p-4 border border-stone-800 shadow-inner">
                          <div className="w-full max-w-[340px] aspect-[856/540]">
                            <KTACard 
                              application={{
                                ktaNumber: '11.02.0027',
                                nama: 'CATUR TEDDY PAMUNGKAS'
                              }} 
                              settings={settings} 
                              side="back" 
                              idSuffix="admin-template-back"
                            />
                          </div>
                        </div>

                        {/* Upload & Controls Back */}
                        <div className="space-y-3 pt-2">
                          <label className="block text-[11px] font-extrabold text-gray-700 uppercase tracking-wider">
                            Upload Gambar Template Belakang
                          </label>
                          <div className="flex flex-col sm:flex-row gap-2">
                            <label className="flex-1 px-4 py-2.5 bg-gray-50 border border-dashed border-gray-300 hover:border-purple-500 hover:bg-purple-50/40 rounded-2xl cursor-pointer transition-all flex items-center justify-center gap-2 text-xs font-bold text-gray-600">
                              <Upload size={15} className="text-purple-600" />
                              <span>Pilih File Gambar Belakang</span>
                              <input 
                                type="file" 
                                accept="image/*" 
                                onChange={(e) => handleKtaImageUpload(e, 'ktaTemplateBack')} 
                                className="hidden" 
                              />
                            </label>

                            <button
                              type="button"
                              onClick={() => {
                                setSettings((prev: any) => ({
                                  ...prev,
                                  ktaTemplateBack: DEFAULT_LOCAL_KTA_BACK
                                }));
                              }}
                              className="px-3.5 py-2.5 bg-gray-100 hover:bg-gray-200 text-gray-600 rounded-2xl text-[10px] font-bold uppercase transition-all shrink-0 cursor-pointer"
                              title="Gunakan Master Template Belakang Default"
                            >
                              Default Belakang
                            </button>
                          </div>

                          <div className="space-y-1">
                            <label className="block text-[10px] font-bold text-gray-400 uppercase tracking-wider">
                              URL Gambar / Base64 (Belakang)
                            </label>
                            <input
                              type="text"
                              value={settings.ktaTemplateBack || ''}
                              onChange={(e) => setSettings({ ...settings, ktaTemplateBack: e.target.value })}
                              placeholder="https://... atau data:image/..."
                              className="w-full bg-gray-50 border border-gray-200 rounded-xl px-3 py-2 text-xs font-mono text-gray-700 outline-none focus:ring-2 focus:ring-purple-500/20"
                            />
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Guidance Box */}
                  <div className="bg-amber-50/70 border border-amber-200/80 p-4 rounded-3xl text-xs text-amber-900 font-semibold leading-relaxed flex items-start gap-3">
                    <Info size={18} className="text-amber-600 shrink-0 mt-0.5" />
                    <div>
                      <p className="font-extrabold uppercase tracking-wider text-[11px] text-amber-800 mb-0.5">
                        💡 Panduan Dimensi & Format Template KTA:
                      </p>
                      <p className="text-[11px] leading-relaxed">
                        Master Template KTA berpedoman langsung pada gambar <strong>Tampilan Depan</strong> (<code>https://hwjateng.com/wp-content/uploads/2026/07/depan.png</code>) dan <strong>Tampilan Belakang</strong> (<code>https://hwjateng.com/wp-content/uploads/2026/07/Belakang.jpg</code>). Ukuran ideal kartu adalah <strong>1050 x 660 piksel</strong> (rasio standar 856:540). Setelah mengunggah template baru, pastikan untuk menekan tombol <strong>Simpan Perubahan</strong> agar tersimpan ke sistem.
                      </p>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
          {/* KELOLA PELATIHAN TAB */}
          {activeTab === 'pelatihan' && (
            <div className="flex flex-col h-full">
              <div className="p-6 border-b border-gray-100 bg-gray-50/50 space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div className="flex flex-col gap-1">
                    <h3 className="text-base font-black text-gray-800 uppercase tracking-wider font-display flex items-center gap-2">
                      <span className="p-1.5 bg-hw-green text-white rounded-xl text-xs shadow-xs">🎖️</span>
                      Pengelolaan Pelatihan HW Jateng
                    </h3>
                    <p className="text-xs text-gray-500 font-medium">
                      Kelola data peserta, presensi, penugasan, penilaian, cetak piagam, dan pengaturan jenis pelatihan
                    </p>
                  </div>
                  
                  {/* Stats Counter */}
                  <div className="flex gap-2.5">
                    <div className="px-3.5 py-1.5 bg-yellow-50 text-yellow-700 rounded-2xl border border-yellow-200/80 flex flex-col items-center">
                      <span className="text-[9px] font-black text-yellow-600 uppercase tracking-wider">Menunggu</span>
                      <span className="text-xs font-black">{trainingApps.filter(t => t.status === 'pending').length}</span>
                    </div>
                    <div className="px-3.5 py-1.5 bg-emerald-50 text-emerald-700 rounded-2xl border border-emerald-200/80 flex flex-col items-center">
                      <span className="text-[9px] font-black text-emerald-600 uppercase tracking-wider">Disetujui</span>
                      <span className="text-xs font-black">{trainingApps.filter(t => t.status === 'approved').length}</span>
                    </div>
                    <div className="px-3.5 py-1.5 bg-rose-50 text-rose-700 rounded-2xl border border-rose-200/80 flex flex-col items-center">
                      <span className="text-[9px] font-black text-rose-600 uppercase tracking-wider">Ditolak</span>
                      <span className="text-xs font-black">{trainingApps.filter(t => t.status === 'rejected').length}</span>
                    </div>
                  </div>
                </div>

                {/* 2 UTAMA TAB MENU PELATIHAN */}
                <div className={cn(
                  "grid gap-3 bg-gray-200/70 p-1.5 rounded-3xl border border-gray-200/90 shadow-xs",
                  isPelatihOnly ? "grid-cols-1" : "grid-cols-1 sm:grid-cols-2"
                )}>
                  {/* MENU 1: MANAJEMEN PELATIHAN */}
                  <button
                    type="button"
                    onClick={() => setTrainingMainTab('manajemen')}
                    className={cn(
                      "flex items-center gap-3.5 py-3 px-4.5 rounded-2xl font-black text-xs uppercase tracking-wider transition-all duration-200 cursor-pointer text-left",
                      trainingMainTab === 'manajemen'
                        ? "bg-gradient-to-r from-hw-dark to-slate-900 text-white shadow-md shadow-hw-dark/20 scale-[1.01]"
                        : "text-gray-600 hover:text-gray-900 hover:bg-white/60"
                    )}
                  >
                    <div className={cn(
                      "w-9 h-9 rounded-xl flex items-center justify-center text-base shrink-0 transition-all font-black",
                      trainingMainTab === 'manajemen' ? "bg-hw-green text-white shadow-sm" : "bg-gray-300/80 text-gray-600"
                    )}>
                      📊
                    </div>
                    <div className="flex flex-col min-w-0">
                      <span className="text-xs font-black tracking-wider truncate">Menu 1: Manajemen Pelatihan</span>
                      <span className={cn("text-[10px] font-semibold lowercase tracking-normal truncate opacity-90", trainingMainTab === 'manajemen' ? "text-emerald-300" : "text-gray-500")}>
                        Data Peserta, Presensi, Penugasan, Penilaian & Piagam
                      </span>
                    </div>
                  </button>

                  {/* MENU 2: KELOLA PELATIHAN (Sembunyikan untuk Pelatih / Jaya Matahari 1) */}
                  {!isPelatihOnly && (
                    <button
                      type="button"
                      onClick={() => setTrainingMainTab('kelola_jenis')}
                      className={cn(
                        "flex items-center gap-3.5 py-3 px-4.5 rounded-2xl font-black text-xs uppercase tracking-wider transition-all duration-200 cursor-pointer text-left",
                        trainingMainTab === 'kelola_jenis'
                          ? "bg-gradient-to-r from-emerald-800 to-teal-900 text-white shadow-md shadow-emerald-800/20 scale-[1.01]"
                          : "text-gray-600 hover:text-gray-900 hover:bg-white/60"
                      )}
                    >
                      <div className={cn(
                        "w-9 h-9 rounded-xl flex items-center justify-center text-base shrink-0 transition-all font-black",
                        trainingMainTab === 'kelola_jenis' ? "bg-amber-400 text-slate-950 shadow-sm" : "bg-gray-300/80 text-gray-600"
                      )}>
                        ⚙️
                      </div>
                      <div className="flex flex-col min-w-0">
                        <span className="text-xs font-black tracking-wider truncate">Menu 2: Kelola Pelatihan</span>
                        <span className={cn("text-[10px] font-semibold lowercase tracking-normal truncate opacity-90", trainingMainTab === 'kelola_jenis' ? "text-amber-200" : "text-gray-500")}>
                          Pengaturan program pelatihan, kuota, instruktur & jadwal diklat
                        </span>
                      </div>
                    </button>
                  )}
                </div>
              </div>

              {/* MAIN TAB 1: MANAJEMEN PELATIHAN */}
              {trainingMainTab === 'manajemen' && (
                <div className="space-y-4 p-6 flex-1">
                  {/* GLOBAL FILTER JENIS PELATIHAN */}
                  <div className="bg-gradient-to-r from-emerald-50 via-teal-50/60 to-emerald-100/50 border-2 border-emerald-200/90 p-4 rounded-3xl shadow-2xs space-y-2">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <label className="text-[11px] font-black text-emerald-950 uppercase tracking-wider flex items-center gap-2">
                        <span className="p-1 bg-emerald-600 text-white rounded-lg text-xs">🏅</span>
                        <span>Filter Kegiatan Pelatihan Aktif (Filter Utama)</span>
                      </label>
                      <span className="text-[9.5px] font-extrabold text-emerald-800 bg-emerald-100/90 px-2.5 py-0.5 rounded-full border border-emerald-200/80 self-start sm:self-auto">
                        ⚡ Mempengaruhi Semua Data: Peserta, Presensi, Penugasan, Penilaian & Piagam
                      </span>
                    </div>
                    
                    <div className="relative">
                      <select
                        value={trainingFilterActivity || 'Semua'}
                        onChange={(e) => {
                          const val = e.target.value;
                          setTrainingFilterActivity(val);
                          setTrainingPage(1);
                          if (val !== 'Semua') {
                            let progMatch = 'Jaya Melati 1';
                            if (val.startsWith('jenis:')) {
                              progMatch = val.replace('jenis:', '').trim();
                            } else {
                              const selAct = allTrainingActivitiesList.find((a: any) => String(a.id) === val || a.namaKegiatan === val);
                              if (selAct && (selAct.jenisPelatihan || selAct.namaKegiatan)) {
                                progMatch = selAct.jenisPelatihan || selAct.namaKegiatan;
                              }
                            }
                            const normalizedProg = progMatch.includes('Jaya Matahari 2') ? 'Jaya Matahari 2'
                              : progMatch.includes('Jaya Matahari 1') ? 'Jaya Matahari 1'
                              : progMatch.includes('Jaya Melati 2') ? 'Jaya Melati 2'
                              : progMatch.includes('Jati 2') ? 'Jati 2'
                              : progMatch.includes('Jari 1') ? 'Jari 1'
                              : progMatch.includes('Jari 2') ? 'Jari 2'
                              : 'Jaya Melati 1';
                            setSelectedPresensiProg(normalizedProg as any);
                            setSelectedTugasProg(normalizedProg as any);
                            setSelectedGradeProg(normalizedProg as any);
                            setSelectedPiagamProg(normalizedProg as any);
                          }
                        }}
                        className="w-full bg-white border-2 border-emerald-300/80 text-emerald-950 rounded-2xl py-2.5 px-3.5 font-black text-xs sm:text-sm outline-none focus:ring-2 focus:ring-emerald-400 cursor-pointer shadow-2xs truncate"
                      >
                        <option value="Semua">🌐 SEMUA KEGIATAN PELATIHAN (Semua Data)</option>

                        {/* DAFTAR KEGIATAN PELATIHAN AKTIF */}
                        {allTrainingActivitiesList.length > 0 ? (
                          <optgroup label="📍 KEGIATAN PELATIHAN AKTIF (Lokasi & Tanggal)">
                            {[...allTrainingActivitiesList].reverse().map((act: any, idx: number) => {
                              const title = act.namaKegiatan || act.jenisPelatihan || `Kegiatan ${idx + 1}`;
                              const loc = act.lokasiPelatihan || act.lokasi || 'Lokasi Belum Ditentukan';
                              const dt = act.tanggalPelatihan || act.tanggal || 'Tanggal Belum Ditentukan';
                              return (
                                <option key={act.id || `act-${idx}`} value={act.id || title}>
                                  📍 {title} • {loc} (📅 {dt})
                                </option>
                              );
                            })}
                          </optgroup>
                        ) : (
                          <option value="" disabled>
                            (Belum ada kegiatan pelatihan aktif yang terdaftar)
                          </option>
                        )}
                      </select>
                    </div>
                  </div>

                  {/* 5 SUB-TAB NAVIGATION PILLS */}
                  <div className="flex border-b border-gray-150/80 overflow-x-auto scrollbar-none gap-2 px-1 pt-1">
                    {[
                      { id: 'peserta', label: '1. Data Peserta Pelatihan', desc: 'Verifikasi & Biodata', icon: '📋', activeClass: 'border-blue-600 text-blue-700 bg-blue-50 font-black shadow-xs' },
                      { id: 'presensi', label: '2. Presensi', desc: 'Absensi per Materi', icon: '📝', activeClass: 'border-emerald-600 text-emerald-700 bg-emerald-50 font-black shadow-xs' },
                      { id: 'penugasan', label: '3. Penugasan', desc: 'Ulasan Tugas', icon: '📚', activeClass: 'border-amber-500 text-amber-700 bg-amber-50 font-black shadow-xs' },
                      { id: 'penilaian', label: '4. Penilaian & Kelulusan', desc: 'Status Kelulusan', icon: '🎓', activeClass: 'border-purple-600 text-purple-700 bg-purple-50 font-black shadow-xs' },
                      { id: 'piagam', label: '5. Cetak Piagam', desc: 'Unduh Sertifikat', icon: '🏆', activeClass: 'border-rose-500 text-rose-700 bg-rose-50 font-black shadow-xs' },
                    ].map(sub => (
                      <button
                        key={sub.id}
                        onClick={() => setTrainingSubTab(sub.id as any)}
                        className={cn(
                          "flex flex-col items-start px-4 py-2.5 rounded-t-2xl text-xs transition-all border-b-2 font-bold whitespace-nowrap min-w-[160px] text-left cursor-pointer",
                          trainingSubTab === sub.id 
                            ? sub.activeClass
                            : "border-transparent text-gray-400 hover:text-gray-700 hover:bg-gray-50"
                        )}
                      >
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs">{sub.icon}</span>
                          <span className="tracking-tight">{sub.label}</span>
                        </div>
                        <span className="text-[9px] font-bold opacity-75 mt-0.5 tracking-wider uppercase">{sub.desc}</span>
                      </button>
                    ))}
                  </div>

                  {/* SUB-TAB CONTENTS */}
                  <div className="pt-2">
                    {/* 1. DATA PESERTA PELATIHAN SUB-TAB */}
                {trainingSubTab === 'peserta' && (
                  <div className="space-y-4">
                    {/* Search & Filter Bar */}
                    <div className="bg-white p-4 sm:p-6 rounded-3xl border border-gray-100 shadow-sm space-y-4 w-full box-border">
                      {/* Top Row: Full-width Search Input */}
                      <div className="w-full">
                        {/* Search Query Input */}
                        <div className="relative w-full">
                          <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" size={20} />
                          <input 
                            type="text" 
                            placeholder="Cari nama peserta, nomor WhatsApp, NBM, atau asal daerah..." 
                            value={trainingSearchQuery || ''}
                            onChange={(e) => setTrainingSearchQuery(e.target.value)}
                            className="w-full bg-gray-50/90 border border-gray-200 focus:border-hw-green focus:bg-white rounded-2xl py-3.5 pl-12 pr-12 focus:ring-4 focus:ring-hw-green/15 outline-none text-xs sm:text-sm font-bold text-gray-800 transition-all placeholder:text-gray-400 placeholder:font-normal shadow-2xs"
                          />
                          {trainingSearchQuery && (
                            <button
                              type="button"
                              onClick={() => setTrainingSearchQuery('')}
                              className="absolute right-3.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-700 bg-gray-200/70 hover:bg-gray-300 p-1.5 rounded-full transition-colors cursor-pointer"
                              title="Hapus pencarian"
                            >
                              <X size={14} />
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Bottom Row: Status Filter Tabs & Action Buttons */}
                      <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3 pt-3 border-t border-gray-100/90">
                        {/* Filter Status Pendaftaran */}
                        <div className="flex flex-wrap items-center gap-1.5">
                          {['Semua', 'pending', 'approved', 'rejected'].map((st) => (
                            <button
                              key={st}
                              onClick={() => setTrainingFilterStatus(st)}
                              className={`px-3.5 py-2 rounded-xl text-xs font-black capitalize whitespace-nowrap transition-all border cursor-pointer ${
                                trainingFilterStatus === st 
                                ? 'bg-hw-dark text-white border-hw-dark shadow-xs' 
                                : 'bg-gray-50/80 text-gray-600 border-gray-200 hover:bg-gray-100 hover:text-gray-800'
                              }`}
                            >
                              {st === 'pending' ? 'Menunggu' : st === 'approved' ? 'Disetujui' : st === 'rejected' ? 'Ditolak' : 'Semua Status'}
                            </button>
                          ))}
                        </div>

                        {/* Action Buttons */}
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            onClick={exportTrainingParticipantsToExcel}
                            className="px-3.5 py-2 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border border-emerald-200 rounded-xl text-xs font-black uppercase tracking-wider transition-all flex items-center gap-1.5 cursor-pointer shadow-xs"
                            title="Eksport Excel (CSV)"
                          >
                            <FileSpreadsheet size={14} /> Export Excel
                          </button>
                          <button
                            onClick={exportTrainingParticipantsToPDF}
                            className="px-3.5 py-2 bg-rose-50 text-rose-700 hover:bg-rose-100 border border-rose-200 rounded-xl text-xs font-black uppercase tracking-wider transition-all flex items-center gap-1.5 cursor-pointer shadow-xs"
                            title="Eksport PDF"
                          >
                            <Download size={14} /> Export PDF
                          </button>
                          <button
                            onClick={() => {
                              setAddParticipantSelectedMemberId('');
                              setAddParticipantSearchQuery('');
                              setAddParticipantMode('select');

                              // Auto-detect training program, location, date, and fee from active activities/settings
                              const activeActs = settings.trainingActivities || [];
                              const firstAct = activeActs.find((a: any) => a.status !== 'Tutup') || activeActs[0];

                              const prefillTraining = firstAct?.namaKegiatan || firstAct?.jenisPelatihan || (settings.trainingTypes || [])[0] || 'Jaya Melati 1';
                              const prefillLocation = firstAct?.lokasiPelatihan || (settings.trainingLocations || [])[0] || 'Pusdiklat HW Jateng';
                              const prefillDate = firstAct?.tanggalPelatihan || (settings.trainingDates || [])[0] || 'Jadwal Reguler';
                              const prefillBiaya = firstAct?.biayaPelatihan || 'Rp 50.000';
                              const prefillRekening = firstAct?.rekeningPembiayaan || 'Bank Syariah Indonesia (BSI) 7307427448 a.n. Kwarwil HW Jateng';

                              setAddParticipantLokasi(prefillLocation);
                              setAddParticipantTanggal(prefillDate);

                              setAddParticipantForm({
                                nama: '', nbm: '', email: '', noWa: '', tempatLahir: '', tanggalLahir: '',
                                jenisKelamin: 'L', asalDaerah: '', qabilah: '', pendidikan: '', photo: '',
                                pelatihanAkanDiikuti: prefillTraining,
                                pelatihGolongan: 'Tunas Athfal',
                                golonganAnggota: 'Pengenal',
                                lokasiPelatihan: prefillLocation,
                                tanggalPelatihan: prefillDate,
                                biayaPelatihan: prefillBiaya,
                                rekeningPembiayaan: prefillRekening,
                                status: 'approved',
                                statusPembayaran: 'Lunas'
                              });

                              setIsAddParticipantModalOpen(true);
                            }}
                            className="px-4 py-2 bg-hw-green hover:bg-emerald-700 text-white rounded-xl text-xs font-black uppercase tracking-wider transition-all shadow-md shadow-hw-green/15 flex items-center gap-1.5 cursor-pointer"
                          >
                            <UserPlus size={14} /> Tambah Peserta
                          </button>
                        </div>
                      </div>
                    </div>

                    {/* Participant Table */}
                    <div className="overflow-x-auto bg-white rounded-3xl border border-gray-100 shadow-sm">
                      <table className="w-full text-left border-collapse min-w-[1100px]">
                        <thead>
                          <tr className="bg-gray-50 border-b border-gray-100 text-[10px] font-black uppercase text-gray-400 tracking-wider">
                            <th className="p-4 pl-6">Foto</th>
                            <th className="p-4">Peserta & Kontak</th>
                            <th className="p-4">Detail Anggota</th>
                            <th className="p-4">Program Pelatihan</th>
                            <th className="p-4">Asal Daerah / Qabilah</th>
                            <th className="p-4">Status</th>
                            <th className="p-4 text-right pr-6">Aksi</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-50 text-xs font-semibold text-gray-700">
                          {paginatedTrainingApps.length === 0 ? (
                            <tr>
                              <td colSpan={7} className="p-12 text-center text-gray-400 font-bold uppercase tracking-wider">
                                Belum ada pendaftaran peserta yang sesuai kriteria
                              </td>
                            </tr>
                          ) : (
                            paginatedTrainingApps.map((app, idx) => {
                              const itemIndex = (trainingPage - 1) * trainingPageSize + idx;
                              const emailKey = String(app.email || '').toLowerCase().trim();
                              const nameKey = String(app.nama || app.namaLengkap || '').toLowerCase().trim();
                              const userIdKey = app.userId ? String(app.userId) : '';

                              const matchMember = userIdKey ? memberLookupMap.get(userIdKey) : (emailKey ? memberLookupMap.get(emailKey) : (nameKey ? memberLookupMap.get(nameKey) : null));
                              const matchKta = userIdKey ? ktaLookupMap.get(userIdKey) : (emailKey ? ktaLookupMap.get(emailKey) : (nameKey ? ktaLookupMap.get(nameKey) : null));

                              const dispTempat = app.tempatLahir || matchMember?.tempatLahir || matchKta?.tempatLahir || (matchMember?.alamat ? cleanTempatLahir(matchMember.alamat) : '') || '';
                              const dispTanggal = app.tanggalLahir || matchMember?.tanggalLahir || matchKta?.tanggalLahir || '';
                              const dispNbm = app.nbm || app.ktaNumber || app.nomorKTA || matchMember?.ktaNumber || matchMember?.nomorKTA || matchMember?.nbm || matchKta?.ktaNumber || matchKta?.nomorKTA || matchKta?.nbm || '-';
                              const dispJkRaw = app.jenisKelamin || matchMember?.jenisKelamin || matchKta?.jenisKelamin || 'L';
                              const dispJk = (dispJkRaw === 'P' || dispJkRaw === 'Perempuan') ? 'Perempuan' : 'Laki-Laki';
                              const dispPhoto = app.photo || matchMember?.photo || matchKta?.photo || '';

                              return (
                                <tr key={app.id} className="hover:bg-gray-50/50 transition-colors">
                                  <td className="p-4 pl-6">
                                    <div className="w-10 h-12 bg-gray-50 rounded-lg overflow-hidden border border-gray-200">
                                      {dispPhoto ? (
                                        <img src={dispPhoto} alt="Foto" className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                                      ) : (
                                        <div className="w-full h-full flex items-center justify-center text-gray-400 bg-gray-50">
                                          <UserIcon size={20} className="text-gray-400" />
                                        </div>
                                      )}
                                    </div>
                                  </td>

                                  <td className="p-4">
                                    <div className="font-extrabold text-sm text-gray-800"><span className="text-gray-400 font-mono text-xs font-bold mr-1.5">{itemIndex + 1}.</span>{app.nama}</div>
                                    <div className="text-[10px] text-gray-400 lowercase">{app.email}</div>
                                    <div className="text-[10px] text-gray-500">Jenis Kelamin: <span className="font-bold">{dispJk}</span></div>
                                    <div className="text-[10px] text-hw-green font-mono flex items-center gap-1 mt-1">
                                      <a 
                                        href={`https://wa.me/${String(app.noWa || '').replace(/[^0-9]/g, '')}`} 
                                        target="_blank" 
                                        rel="noopener noreferrer"
                                        className="underline font-bold hover:text-emerald-700"
                                      >
                                        WhatsApp: {app.noWa}
                                      </a>
                                    </div>
                                  </td>

                                <td className="p-4">
                                  <div className="font-bold text-gray-800">{app.golonganAnggota || app.tingkatan || 'Golongan Tidak Ada'}</div>
                                  <div className="text-[10px] text-gray-400 font-bold uppercase tracking-wider mt-0.5">Pelatih Golongan:</div>
                                  <span className="px-1.5 py-0.5 bg-gray-100 text-gray-600 rounded text-[9px] font-black uppercase tracking-wider">
                                    {app.pelatihGolongan || 'Tunas Athfal'}
                                  </span>
                                </td>

                                <td className="p-4">
                                  <span className="px-3 py-1 rounded-xl text-[10px] font-black uppercase tracking-wider bg-indigo-50 text-indigo-700 border border-indigo-100 block w-fit">
                                    {app.pelatihanAkanDiikuti}
                                  </span>
                                  {editingScheduleAppId === app.id ? (
                                    <div className="space-y-2 mt-2 bg-indigo-50/80 p-2.5 rounded-2xl border border-indigo-200/80 shadow-xs max-w-[260px]">
                                      <div className="space-y-0.5">
                                        <label className="text-[8px] font-black uppercase text-indigo-900 tracking-wider">🏷️ Jenis / Program Pelatihan</label>
                                        <select
                                          value={editPelatihan || app.pelatihanAkanDiikuti || ''}
                                          onChange={(e) => handleInlineScheduleTrainingChange(e.target.value)}
                                          className="w-full text-[10px] p-1.5 bg-white border border-indigo-200 rounded-lg outline-none font-bold text-gray-800 shadow-2xs cursor-pointer"
                                        >
                                          {allTrainingActivitiesList.length > 0 && (
                                            <optgroup label="📋 Kegiatan Pelatihan (Kelola Jenis Pelatihan)">
                                              {allTrainingActivitiesList.map((act: any) => {
                                                const actName = act.namaKegiatan || act.jenisPelatihan;
                                                return (
                                                  <option key={act.id || actName} value={actName}>
                                                    {actName} {act.lokasiPelatihan ? `📍 ${act.lokasiPelatihan}` : ''}
                                                  </option>
                                                );
                                              })}
                                            </optgroup>
                                          )}
                                          <optgroup label="🏷️ Jenis Pelatihan">
                                            {(settings.trainingTypes || ['Jaya Melati 1', 'Jaya Melati 2', 'Jaya Matahari 1', 'Jaya Matahari 2', 'Jati 1', 'Jati 2', 'Jari 1', 'Jari 2']).map((typ: string) => (
                                              <option key={typ} value={typ}>{typ}</option>
                                            ))}
                                          </optgroup>
                                        </select>
                                      </div>
                                      <div className="space-y-0.5">
                                        <label className="text-[8px] font-black uppercase text-gray-600 tracking-wider">📍 Lokasi Pelatihan</label>
                                        <div className="relative">
                                          <input
                                            type="text"
                                            list={`inline-loc-list-${app.id}`}
                                            value={editLokasi}
                                            onChange={(e) => handleInlineScheduleLocationChange(e.target.value)}
                                            placeholder="Pilih / ketik lokasi..."
                                            className="w-full text-[10px] p-1.5 bg-white border border-gray-200 rounded-lg outline-none font-bold text-gray-700 shadow-2xs"
                                          />
                                          <datalist id={`inline-loc-list-${app.id}`}>
                                            {Array.from(new Set([
                                              ...(allTrainingActivitiesList.map((a: any) => a.lokasiPelatihan || a.lokasi).filter(Boolean)),
                                              ...(settings.trainingLocations || ['Kwarda HW Solo', 'Pusdiklat HW Jateng'])
                                            ])).map((loc: string, idx: number) => (
                                              <option key={idx} value={loc} />
                                            ))}
                                          </datalist>
                                        </div>
                                      </div>
                                      <div className="space-y-0.5">
                                        <label className="text-[8px] font-black uppercase text-gray-600 tracking-wider">📅 Tanggal Pelaksanaan</label>
                                        <div className="relative">
                                          <input
                                            type="text"
                                            list={`inline-dt-list-${app.id}`}
                                            value={editTanggal}
                                            onChange={(e) => setEditTanggal(e.target.value)}
                                            placeholder="Otomatis terisi dari kegiatan..."
                                            className="w-full text-[10px] p-1.5 bg-white border border-gray-200 rounded-lg outline-none font-bold text-gray-700 shadow-2xs"
                                          />
                                          <datalist id={`inline-dt-list-${app.id}`}>
                                            {Array.from(new Set([
                                              ...(allTrainingActivitiesList.map((a: any) => a.tanggalPelatihan || a.tanggal).filter(Boolean)),
                                              ...(settings.trainingDates || ['Jadwal Reguler'])
                                            ])).map((dt: string, idx: number) => (
                                              <option key={idx} value={dt} />
                                            ))}
                                          </datalist>
                                        </div>
                                      </div>
                                      <div className="flex gap-1.5 pt-1">
                                        <button
                                          onClick={() => handleSaveSchedule(app.id)}
                                          className="flex-1 py-1.5 bg-hw-green text-white text-[9px] font-black rounded-lg hover:bg-emerald-700 uppercase tracking-wider transition-all shadow-xs"
                                        >
                                          Simpan
                                        </button>
                                        <button
                                          onClick={() => setEditingScheduleAppId(null)}
                                          className="px-2.5 py-1.5 bg-gray-200 text-gray-700 text-[9px] font-black rounded-lg hover:bg-gray-300 uppercase tracking-wider transition-all"
                                        >
                                          Batal
                                        </button>
                                      </div>
                                    </div>
                                  ) : (
                                    <>
                                      {app.lokasiPelatihan ? (
                                        <div className="text-[10px] text-gray-550 font-bold mt-1.5 flex items-center gap-1">
                                          <span>📍</span> <span className="text-gray-700 leading-tight">{app.lokasiPelatihan}</span>
                                        </div>
                                      ) : (
                                        <div className="text-[10px] text-gray-400 italic mt-1.5 flex items-center gap-1">
                                          <span>📍</span> <span className="leading-tight">Lokasi belum diatur</span>
                                        </div>
                                      )}
                                      {app.tanggalPelatihan ? (
                                        <div className="text-[10px] text-gray-550 font-bold flex items-center gap-1 mt-0.5">
                                          <span>📅</span> <span className="text-gray-600 leading-tight">{app.tanggalPelatihan}</span>
                                        </div>
                                      ) : (
                                        <div className="text-[10px] text-gray-400 italic flex items-center gap-1 mt-0.5">
                                          <span>📅</span> <span className="leading-tight">Tanggal belum diatur</span>
                                        </div>
                                      )}
                                      <button 
                                        onClick={() => {
                                          setEditingScheduleAppId(app.id);
                                          setEditPelatihan(app.pelatihanAkanDiikuti || '');
                                          setEditLokasi(app.lokasiPelatihan || '');
                                          setEditTanggal(app.tanggalPelatihan || '');
                                        }}
                                        className="text-[8px] text-indigo-600 hover:text-indigo-800 font-extrabold mt-1.5 flex items-center gap-0.5 uppercase tracking-wider hover:underline"
                                      >
                                        ✏️ Edit Jadwal & Lokasi
                                      </button>
                                    </>
                                  )}
                                </td>

                                <td className="p-4">
                                  <div className="font-bold text-gray-850">{app.asalDaerah || '-'}</div>
                                  <div className="text-[10px] text-gray-400 font-bold uppercase mt-0.5">Qabilah: {app.qabilah || '-'}</div>
                                </td>

                                <td className="p-4 space-y-1.5">
                                  {/* Status Verifikasi */}
                                  <div>
                                    <div className="text-[8px] font-black uppercase text-gray-400 tracking-wider mb-0.5">Verifikasi:</div>
                                    {app.status === 'pending' ? (
                                      <span className="inline-flex items-center gap-1 bg-yellow-50 text-yellow-700 px-2 py-0.5 rounded-full text-[9px] font-black border border-yellow-200 uppercase tracking-wider">
                                        Menunggu
                                      </span>
                                    ) : app.status === 'approved' ? (
                                      <span className="inline-flex items-center gap-1 bg-emerald-50 text-emerald-700 px-2 py-0.5 rounded-full text-[9px] font-black border border-emerald-200 uppercase tracking-wider">
                                        Disetujui
                                      </span>
                                    ) : (
                                      <span className="inline-flex items-center gap-1 bg-rose-50 text-rose-700 px-2 py-0.5 rounded-full text-[9px] font-black border border-rose-200 uppercase tracking-wider">
                                        Ditolak
                                      </span>
                                    )}
                                  </div>

                                  {/* Status Pembayaran (Manual Toggle by Admin) */}
                                  <div>
                                    <div className="text-[8px] font-black uppercase text-gray-400 tracking-wider mb-0.5">Pembayaran:</div>
                                    <button
                                      type="button"
                                      onClick={async () => {
                                        const newStatusPembayaran = app.statusPembayaran === 'Lunas' ? 'Belum Lunas' : 'Lunas';
                                        const updatedApp = { ...app, statusPembayaran: newStatusPembayaran };
                                        setLoading(true);
                                        await sheetsService.saveTrainingApplicationAndSyncMember(updatedApp);
                                        const tApps = await sheetsService.getTrainingApplications();
                                        setTrainingApps(tApps || []);
                                        setLoading(false);
                                      }}
                                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9px] font-black border transition-all cursor-pointer shadow-2xs hover:scale-105 active:scale-95 ${
                                        app.statusPembayaran === 'Lunas'
                                          ? 'bg-emerald-100/80 text-emerald-800 border-emerald-300 hover:bg-emerald-200'
                                          : 'bg-amber-100/80 text-amber-800 border-amber-300 hover:bg-amber-200'
                                      }`}
                                      title="Klik untuk ubah status Lunas / Belum Lunas"
                                    >
                                      <span>{app.statusPembayaran === 'Lunas' ? '💰 LUNAS' : '⏳ BELUM LUNAS'}</span>
                                    </button>
                                  </div>
                                </td>

                                <td className="p-4 text-right pr-6">
                                  <div className="flex flex-wrap gap-1.5 justify-end">
                                    {/* WhatsApp Tagihan Button */}
                                    {app.noWa && (
                                      <a
                                        href={`https://wa.me/${String(app.noWa || '').replace(/[^0-9]/g, '').replace(/^0/, '62')}?text=${encodeURIComponent(
                                          `Assalamu'alaikum Sdr/i ${app.nama}, konfirmasi tagihan pendaftaran pelatihan ${app.pelatihanAkanDiikuti} HW Jateng.\n\n📍 Lokasi: ${app.lokasiPelatihan || 'Pusdiklat HW Jateng'}\n📅 Tanggal: ${app.tanggalPelatihan || 'Jadwal Reguler'}\n💰 Biaya: ${app.biayaPelatihan || 'Rp 50.000'}\n💳 Status Pembayaran: ${app.statusPembayaran || (app.status === 'approved' ? 'Lunas' : 'Belum Lunas')}\n🏦 Rekening Transfer: ${app.rekeningPembiayaan || 'Bank BSI 7307427448 a.n. Kwarwil HW Jateng'}\n\nMohon informasi/konfirmasi pembayarannya. Terima kasih.`
                                        )}`}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="px-2 py-1 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border border-emerald-200 rounded-lg font-black text-[9px] uppercase tracking-wider transition-all flex items-center gap-1 shrink-0"
                                        title="Kirim Chat WA Tagihan Pembayaran"
                                      >
                                        <MessageCircle size={11} className="text-emerald-600" />
                                        <span>WA Tagihan</span>
                                      </a>
                                    )}
                                    {app.status !== 'approved' && (
                                      <button
                                        onClick={() => handleApproveTraining(app.id)}
                                        className="px-2 py-1 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border border-emerald-100 rounded-lg font-black text-[9px] uppercase tracking-wider transition-all hover:scale-105 active:scale-95"
                                      >
                                        Setujui
                                      </button>
                                    )}
                                    {app.status !== 'rejected' && (
                                      <button
                                        onClick={() => handleOpenRejectTraining(app.id)}
                                        className="px-2 py-1 bg-rose-50 text-rose-700 hover:bg-rose-100 border border-rose-100 rounded-lg font-black text-[9px] uppercase tracking-wider transition-all hover:scale-105 active:scale-95"
                                      >
                                        Ditolak
                                      </button>
                                    )}
                                    {app.status !== 'pending' && (
                                      <button
                                        onClick={() => handlePendingTraining(app.id)}
                                        className="px-2 py-1 bg-amber-50 text-amber-700 hover:bg-amber-100 border border-amber-100 rounded-lg font-black text-[9px] uppercase tracking-wider transition-all hover:scale-105 active:scale-95"
                                      >
                                        Menunggu
                                      </button>
                                    )}
                                    <button
                                      onClick={() => {
                                        setEditingTrainingApp({ ...app });
                                        setIsEditTrainingModalOpen(true);
                                      }}
                                      className="px-2 py-1 bg-blue-50 text-blue-700 hover:bg-blue-100 border border-blue-100 rounded-lg font-black text-[9px] uppercase tracking-wider transition-all hover:scale-105 active:scale-95"
                                    >
                                      Edit
                                    </button>
                                    <button
                                      onClick={() => {
                                        alert(`Detail Pendaftaran Pelatihan:\n\nNama Lengkap: ${app.nama}\nEmail: ${app.email}\nWhatsApp: ${app.noWa}\nTempat, Tgl Lahir: ${app.tempatLahir || '-'}, ${app.tanggalLahir || '-'}\nJenis Kelamin: ${app.jenisKelamin === 'L' ? 'Laki-laki' : 'Perempuan'}\nAsal Kabupaten: ${app.asalDaerah || '-'}\nQabilah: ${app.qabilah || '-'}\nGolongan: ${app.golonganAnggota || '-'}\nPelatih Golongan: ${app.pelatihGolongan || '-'}\nPelatihan Yang Diikuti: ${app.pelatihanAkanDiikuti}\nStatus: ${app.status.toUpperCase()}`);
                                      }}
                                      className="px-2 py-1 bg-gray-50 text-gray-550 border border-gray-150 rounded-lg font-black text-[9px] uppercase tracking-wider hover:bg-gray-100"
                                    >
                                      Detail
                                    </button>
                                    <button
                                      onClick={() => handleDeleteTrainingParticipant(app.id, app.nama)}
                                      className="p-1 px-1.5 bg-rose-50 text-rose-600 hover:bg-rose-100 rounded-lg border border-rose-100 shrink-0 flex items-center justify-center"
                                      title="Hapus Data"
                                    >
                                      <Trash2 size={12} />
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            );
                            })
                          )}
                        </tbody>
                      </table>
                    </div>

                    {/* Training Participant Pagination Footer */}
                    <div className="p-4 sm:p-5 border-t border-gray-150 flex flex-col sm:flex-row items-center justify-between gap-3 text-gray-500 bg-gray-50/50 rounded-2xl">
                      <div className="flex flex-wrap items-center gap-3 text-xs font-semibold">
                        <span>
                          Menampilkan <strong className="text-gray-800 font-bold">{filteredTrainingAppsList.length > 0 ? (trainingPage - 1) * trainingPageSize + 1 : 0}</strong> - <strong className="text-gray-800 font-bold">{Math.min(trainingPage * trainingPageSize, filteredTrainingAppsList.length)}</strong> dari <strong className="text-gray-800 font-bold">{filteredTrainingAppsList.length}</strong> peserta pelatihan (Total: {trainingApps.length})
                        </span>
                        <div className="flex items-center gap-1.5 ml-2">
                          <span className="text-[11px] text-gray-400">Per hal:</span>
                          <select
                            value={trainingPageSize || 100}
                            onChange={(e) => {
                              setTrainingPageSize(Number(e.target.value));
                              setTrainingPage(1);
                            }}
                            className="bg-white border border-gray-200 rounded-lg px-2.5 py-1 text-xs font-bold text-gray-700 outline-none cursor-pointer hover:border-gray-300 shadow-2xs"
                          >
                            <option value={100}>100</option>
                            <option value={200}>200</option>
                            <option value={500}>500</option>
                            <option value={1000}>1000</option>
                          </select>
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          disabled={trainingPage <= 1}
                          onClick={() => setTrainingPage(prev => Math.max(1, prev - 1))}
                          className="px-3 py-1.5 rounded-xl text-xs font-black border border-gray-200 bg-white hover:bg-gray-100 transition-all disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                        >
                          Prev
                        </button>
                        <span className="text-xs font-bold text-gray-600 px-2">
                          Halaman <strong>{trainingPage}</strong> dari <strong>{totalTrainingPages}</strong>
                        </span>
                        <button
                          disabled={trainingPage >= totalTrainingPages}
                          onClick={() => setTrainingPage(prev => Math.min(totalTrainingPages, prev + 1))}
                          className="px-3 py-1.5 rounded-xl text-xs font-black border border-gray-200 bg-white hover:bg-gray-100 transition-all disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                        >
                          Next
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                {/* 2. PRESENSI SUB-TAB */}
                {trainingSubTab === 'presensi' && (
                  <div className="space-y-6">
                    {/* Presensi Header */}
                    <div className="flex flex-wrap items-center justify-between gap-3 bg-white p-4 rounded-2xl border border-gray-100 shadow-xs">
                      <div className="flex items-center gap-3">
                        <div className="w-9 h-9 rounded-xl bg-hw-green/10 text-hw-green flex items-center justify-center font-black">
                          <CheckCircle2 size={18} />
                        </div>
                        <div>
                          <h4 className="text-xs font-black text-gray-800 uppercase tracking-wider">
                            Presensi Kehadiran Pelatihan
                          </h4>
                          <p className="text-[10px] text-gray-400 font-bold uppercase tracking-wider">
                            Rekapitulasi absensi sesi materi peserta pelatihan HW Jateng
                          </p>
                        </div>
                      </div>
                      
                      <div className="flex items-center gap-3">
                        <div className="text-right border-r border-gray-100 pr-3 hidden sm:block">
                          <span className="text-[10px] font-black text-gray-400 uppercase tracking-widest block">Total Peserta Disetujui</span>
                          <span className="text-sm font-black text-hw-green">
                            {trainingApps.filter(app => isApprovedParticipant(app)).length} Orang
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            onClick={exportTrainingAttendanceToExcel}
                            className="px-3 py-2 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border border-emerald-200 rounded-xl text-xs font-black uppercase tracking-wider transition-all flex items-center gap-1.5 cursor-pointer shadow-xs"
                            title="Eksport Excel (CSV)"
                          >
                            <FileSpreadsheet size={14} /> Export Excel
                          </button>
                          <button
                            onClick={exportTrainingAttendanceToPDF}
                            className="px-3 py-2 bg-rose-50 text-rose-700 hover:bg-rose-100 border border-rose-200 rounded-xl text-xs font-black uppercase tracking-wider transition-all flex items-center gap-1.5 cursor-pointer shadow-xs"
                            title="Eksport PDF"
                          >
                            <Download size={14} /> Export PDF
                          </button>
                        </div>
                      </div>
                    </div>

                    {/* Presensi Grid Table */}
                    {(() => {
                      const matchedProg = TRAINING_PROGRAMS.find(p => getNormalizedLevelKey(p.id) === getNormalizedLevelKey(selectedPresensiProg)) || TRAINING_PROGRAMS[0];
                      const sessionList = matchedProg?.sessions || TRAINING_PROGRAMS[0]?.sessions || [];
                      const sessions = sessionList.map(s => s.id);

                      const sysEmails = ['admin@hwjateng.com', 'materihw@gmail.com', 'medkom@hwjateng.com', 'admin@hw.org'];
                      const enrolled = trainingApps.filter(app => {
                        const name = (app?.nama || app?.namaLengkap || '').trim();
                        const email = (app?.email || '').toLowerCase().trim();
                        if (!name || name === '-' || name.toLowerCase() === 'tanpa nama' || name.includes('@') || sysEmails.includes(email)) return false;
                        if (!isApprovedParticipant(app)) return false;
                        if (trainingFilterActivity && trainingFilterActivity !== 'Semua') {
                          const rawFilter = trainingFilterActivity.startsWith('jenis:') ? trainingFilterActivity.replace('jenis:', '').trim() : trainingFilterActivity.trim();
                          const prog = (app?.pelatihanAkanDiikuti || app?.jenisPelatihan || '').toLowerCase().trim();
                          const targetKey = getNormalizedLevelKey(rawFilter);
                          const appKey = getNormalizedLevelKey(prog);
                          if (targetKey && appKey && targetKey === appKey) return true;
                          if (prog.includes(rawFilter.toLowerCase()) || rawFilter.toLowerCase().includes(prog)) return true;
                          const selAct = allTrainingActivitiesList.find((a: any) => String(a.id) === trainingFilterActivity || a.namaKegiatan === trainingFilterActivity);
                          if (selAct && ((selAct.id && String(app?.activityId || app?.activity_id) === String(selAct.id)) || (selAct.namaKegiatan && prog.includes(selAct.namaKegiatan.toLowerCase())))) return true;
                          return false;
                        }
                        return true;
                      }).sort((a, b) => (a.nama || a.namaLengkap || '').localeCompare(b.nama || b.namaLengkap || '', 'id', { sensitivity: 'base' }));

                      return enrolled.length === 0 ? (
                        <div className="bg-white p-12 text-center rounded-3xl border border-gray-100 text-gray-400 font-bold uppercase tracking-wider">
                          Belum ada peserta yang disetujui untuk pelatihan.
                        </div>
                      ) : (
                        <div className="overflow-x-auto bg-white rounded-3xl border border-gray-100 shadow-sm">
                          <table className="w-full text-left border-collapse min-w-max">
                            <thead>
                              <tr className="bg-gray-50 border-b border-gray-100 text-[10px] font-black uppercase text-gray-400 tracking-wider">
                                <th className="p-4 pl-6 w-[260px] min-w-[260px] sticky left-0 bg-gray-50 z-20 border-r border-gray-100 shadow-[2px_0_5px_rgba(0,0,0,0.03)]">
                                  Nama Peserta
                                </th>
                                {sessionList.map((s, idx) => (
                                  <th key={s.id || idx} className="p-3 text-center min-w-[130px] max-w-[170px] border-r border-gray-100 last:border-r-0" title={s.title}>
                                    <div className="font-extrabold text-hw-green text-[10px] uppercase tracking-wider">{s.id || `Sesi ${idx + 1}`}</div>
                                    <div className="text-[9px] text-gray-600 font-semibold leading-tight mt-0.5 line-clamp-2">{s.title}</div>
                                  </th>
                                ))}
                                <th className="p-4 pr-6 text-center w-[120px] min-w-[120px] border-l border-gray-100">% Kehadiran</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-50 text-xs font-semibold text-gray-700">
                              {enrolled.map((app, idx) => {
                                let attObj: Record<string, any> = {};
                                if (app.kehadiran) {
                                  attObj = safeJsonParse<Record<string, any>>(app.kehadiran, {});
                                }

                                const totalSessions = sessions.length;
                                const attendedSessions = sessions.filter(sesi => isSessionPresent(attObj, sesi)).length;
                                const attendancePercentage = totalSessions > 0 
                                  ? Math.round((attendedSessions / totalSessions) * 100) 
                                  : 0;

                                return (
                                  <tr key={app.id} className="hover:bg-gray-50/50 transition-colors">
                                    <td className="p-4 pl-6 sticky left-0 bg-white z-10 border-r border-gray-100 shadow-[2px_0_5px_rgba(0,0,0,0.03)]">
                                      <div className="flex items-center gap-3">
                                        <div className="w-8 h-8 rounded-lg bg-gray-50 border border-gray-200 overflow-hidden shrink-0">
                                          {app.photo ? (
                                            <img src={app.photo} alt="" className="w-full h-full object-cover" />
                                          ) : (
                                            <div className="w-full h-full flex items-center justify-center text-gray-400 bg-gray-50">
                                              <UserIcon size={16} className="text-gray-400" />
                                            </div>
                                          )}
                                        </div>
                                        <div>
                                          <div className="font-extrabold text-gray-800 leading-snug"><span className="text-gray-400 font-mono text-xs font-bold mr-1.5">{idx + 1}.</span>{app.nama}</div>
                                          <div className="text-[9px] text-gray-400 uppercase tracking-tighter">{app.asalDaerah || 'Jawa Tengah'}</div>
                                        </div>
                                      </div>
                                    </td>
                                    
                                    {sessions.map((sesi) => {
                                      const isPresent = isSessionPresent(attObj, sesi);
                                      const rawItem = attObj[sesi];
                                      let statusText = 'Absen';
                                      let statusColor = 'text-gray-300 font-medium';
                                      if (isPresent) {
                                        statusText = 'Hadir';
                                        statusColor = 'text-hw-green font-extrabold';
                                      } else if (typeof rawItem === 'object' && rawItem?.status === 'izin') {
                                        statusText = 'Izin';
                                        statusColor = 'text-blue-500 font-bold';
                                      } else if (typeof rawItem === 'string' && rawItem === 'izin') {
                                        statusText = 'Izin';
                                        statusColor = 'text-blue-500 font-bold';
                                      }

                                      const timestamp = typeof rawItem === 'object' && rawItem?.timestamp ? rawItem.timestamp : null;

                                      return (
                                        <td key={sesi} className="p-3 text-center border-r border-gray-50 last:border-r-0 min-w-[85px]">
                                          <div className="flex flex-col items-center justify-center">
                                            <input 
                                              type="checkbox" 
                                              checked={isPresent}
                                              onChange={(e) => handleUpdateAttendance(app.id, sesi, e.target.checked)}
                                              className="w-5 h-5 rounded-lg border-gray-300 text-hw-green focus:ring-hw-green/20 cursor-pointer accent-hw-green"
                                            />
                                            <span className={`text-[9px] uppercase mt-1 ${statusColor}`}>
                                              {statusText}
                                            </span>
                                            {timestamp && (
                                              <span className="text-[7.5px] text-gray-400 font-mono mt-0.5 max-w-[90px] truncate" title={timestamp}>
                                                {timestamp}
                                              </span>
                                            )}
                                          </div>
                                        </td>
                                      );
                                    })}

                                    <td className="p-4 pr-6 text-center border-l border-gray-100 bg-gray-50/30">
                                      <div className="inline-flex flex-col items-center">
                                        <div className={`text-xs font-black px-2.5 py-1 rounded-full ${
                                          attendancePercentage >= 80 
                                            ? 'bg-emerald-50 text-hw-green' 
                                            : attendancePercentage >= 50 
                                              ? 'bg-amber-50 text-amber-600' 
                                              : 'bg-rose-50 text-rose-600'
                                        }`}>
                                          {attendancePercentage}%
                                        </div>
                                        <span className="text-[9px] font-bold text-gray-400 mt-1 uppercase tracking-tighter">
                                          {attendedSessions} / {totalSessions} Sesi
                                        </span>
                                      </div>
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>
                      );
                    })()}
                  </div>
                )}

                {/* 3. PENUGASAN SUB-TAB */}
                {trainingSubTab === 'penugasan' && (
                  <div className="space-y-6">
                    {/* PANEL PENGATURAN PRE TEST & POST TEST & BANK SOAL */}
                    <TestManagementPanel
                      settings={settings}
                      applications={trainingApps}
                      onViewTestApp={(app) => setViewingTestApp(app)}
                      onGenerateSamplePreTest={handleSyncAndGenerateTrainingSubmissions}
                      onSyncSubmissions={handleSyncAndGenerateTrainingSubmissions}
                      onSaveSettings={async (updatedSettings) => {
                        await sheetsService.saveSettings(updatedSettings);
                        setSettings(updatedSettings);
                      }}
                    />

                    {/* Task Giving Button Panel */}
                    {(() => {
                      const progCatMap: Record<string, string> = {
                        'Jati 1': 'jati1',
                        'Jati 2': 'jati2',
                        'Jari 1': 'jari1'
                      };
                      const cat = progCatMap[selectedTugasProg] || 'jati1';
                      let categoryMaterials = materiList.filter(m => m.kategori === cat || (cat === 'jati1' && (m.kategori === 'Jati 1' || m.kategori === 'jati 1')));
                      if (cat === 'jati1' && categoryMaterials.length < 36) {
                        categoryMaterials = DEFAULT_JATI1_36_MATERI.map((defM, idx) => {
                          const matched = categoryMaterials.find(m => 
                            m.judul && (
                              m.judul.toLowerCase().includes(`materi ${idx + 1}:`) || 
                              m.judul.toLowerCase().includes(`sesi ${idx + 1}:`) ||
                              m.judul.toLowerCase().trim() === defM.judul.toLowerCase().trim()
                            )
                          );
                          return matched || defM;
                        });
                      }

                      return (
                        <div className="bg-white p-6 rounded-3xl border border-gray-100 shadow-sm space-y-4">
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-gray-100 pb-3">
                            <div className="flex items-center gap-2">
                              <div className="w-8 h-8 rounded-lg bg-hw-green/10 flex items-center justify-center text-hw-green">
                                <BookOpen size={18} />
                              </div>
                              <div>
                                <h3 className="text-sm font-black text-gray-800 uppercase tracking-wider">Panel Pemberian Tugas Kurikulum</h3>
                                <p className="text-[10px] text-gray-400 font-bold uppercase tracking-wider">Pilih materi untuk memberikan/mengedit penugasan peserta</p>
                              </div>
                            </div>
                            <div className="flex items-center gap-1.5 self-start sm:self-auto">
                              <span className="text-[10px] font-black text-gray-400 uppercase tracking-wider mr-1">Tingkat:</span>
                              {['Jati 1', 'Jati 2', 'Jari 1'].map((prog) => (
                                <button
                                  key={prog}
                                  onClick={() => {
                                    setSelectedTugasProg(prog as any);
                                    setSelectedTugasMateriId('all');
                                  }}
                                  className={`px-3 py-1.5 rounded-xl text-xs font-black uppercase tracking-wider transition-all border ${
                                    selectedTugasProg === prog 
                                      ? 'bg-hw-green text-white border-hw-green shadow-xs' 
                                      : 'bg-gray-50 text-gray-600 border-gray-200 hover:bg-gray-100'
                                  }`}
                                >
                                  {prog}
                                </button>
                              ))}
                            </div>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                            {categoryMaterials.length === 0 ? (
                              <div className="text-xs text-gray-400 italic p-4 col-span-full border border-dashed border-gray-200 rounded-2xl text-center">
                                Belum ada data materi untuk tingkat {selectedTugasProg}. Silakan tambahkan materi kurikulum terlebih dahulu di menu Kelola Materi.
                              </div>
                            ) : (
                              categoryMaterials.map((mat) => {
                                const assignedTasks = Array.isArray(settings.assignedTasks) ? settings.assignedTasks : [];
                                const activeAssignment = assignedTasks.find(t => t.level === selectedTugasProg && String(t.materiId) === String(mat.id));
                                
                                return (
                                  <button
                                    key={mat.id}
                                    onClick={() => {
                                      setAssigningMateri(mat);
                                      setAssignTaskInstruksi(activeAssignment?.instruksi || '');
                                      setAssignTaskDeadline(activeAssignment?.deadline || '');
                                      setShowAssignTaskModal(true);
                                    }}
                                    className={`flex flex-col text-left p-4 rounded-2xl border transition-all hover:scale-[1.02] active:scale-[0.98] relative ${
                                      activeAssignment 
                                        ? 'bg-emerald-50/50 border-emerald-200 hover:bg-emerald-50' 
                                        : 'bg-gray-50/50 border-gray-150/60 hover:bg-gray-50'
                                    }`}
                                  >
                                    {activeAssignment && (
                                      <span className="absolute top-3 right-3 bg-emerald-500 text-white font-black text-[8px] uppercase tracking-wider px-2 py-0.5 rounded-full">
                                        DIBERIKAN
                                      </span>
                                    )}
                                    <span className="text-[10px] text-gray-400 font-bold uppercase tracking-widest mb-1">Materi Kurikulum</span>
                                    <span className="text-xs font-black text-gray-800 leading-tight pr-12 line-clamp-2">{mat.judul}</span>
                                    {activeAssignment && (
                                      <div className="mt-2 text-[10px] text-emerald-700 font-bold space-y-0.5">
                                        <span className="block truncate">📌 {activeAssignment.instruksi || 'Tanpa instruksi khusus'}</span>
                                        {activeAssignment.deadline && <span className="block text-[9px] text-emerald-600/80">🕒 Batas: {activeAssignment.deadline}</span>}
                                      </div>
                                    )}
                                  </button>
                                );
                              })
                            )}
                          </div>
                        </div>
                      );
                    })()}

                    {/* Rekap Penugasan, Pre-Test & Post-Test */}
                    {(() => {
                      const progCatMap: Record<string, string> = {
                        'Jati 1': 'jati1',
                        'Jati 2': 'jati2',
                        'Jari 1': 'jari1'
                      };
                      const cat = progCatMap[selectedTugasProg] || 'jati1';
                      let categoryMaterials = materiList.filter(m => m.kategori === cat || (cat === 'jati1' && (m.kategori === 'Jati 1' || m.kategori === 'jati 1')));
                      if (cat === 'jati1' && categoryMaterials.length < 36) {
                        categoryMaterials = DEFAULT_JATI1_36_MATERI.map((defM, idx) => {
                          const matched = categoryMaterials.find(m => 
                            m.judul && (
                              m.judul.toLowerCase().includes(`materi ${idx + 1}:`) || 
                              m.judul.toLowerCase().includes(`sesi ${idx + 1}:`) ||
                              m.judul.toLowerCase().trim() === defM.judul.toLowerCase().trim()
                            )
                          );
                          return matched || defM;
                        });
                      }
                      const sysEmails = ['admin@hwjateng.com', 'materihw@gmail.com', 'medkom@hwjateng.com', 'admin@hw.org'];
                      const allEnrolled = trainingApps.filter(app => {
                        const name = (app?.nama || app?.namaLengkap || '').trim();
                        const email = (app?.email || '').toLowerCase().trim();
                        if (!name || name === '-' || name.toLowerCase() === 'tanpa nama' || name.includes('@') || sysEmails.includes(email)) return false;
                        return isApprovedParticipant(app) && isMatchTrainingLevel(app, selectedTugasProg);
                      }).sort((a, b) => (a.nama || a.namaLengkap || '').localeCompare(b.nama || b.namaLengkap || '', 'id', { sensitivity: 'base' }));

                      // Aggregate Statistics for Pre Test, Post Test, and Assignments
                      const totalEnrolled = allEnrolled.length;
                      let preDoneCount = 0;
                      let preScoreSum = 0;
                      let postDoneCount = 0;
                      let postScoreSum = 0;
                      let tugasDoneCount = 0;

                      allEnrolled.forEach(app => {
                        const preS = getAppPreTestScore(app);
                        if (preS !== null) {
                          preDoneCount++;
                          preScoreSum += preS;
                        }
                        const postS = getAppPostTestScore(app);
                        if (postS !== null) {
                          postDoneCount++;
                          postScoreSum += postS;
                        }
                        const tasks = getAppTasksList(app);
                        if (tasks.length > 0) {
                          tugasDoneCount++;
                        }
                      });

                      const avgPre = preDoneCount > 0 ? (preScoreSum / preDoneCount).toFixed(1) : '-';
                      const avgPost = postDoneCount > 0 ? (postScoreSum / postDoneCount).toFixed(1) : '-';
                      const incompleteCount = allEnrolled.filter(app => {
                        const preS = getAppPreTestScore(app);
                        const postS = getAppPostTestScore(app);
                        const tasks = getAppTasksList(app);
                        return preS === null || postS === null || tasks.length === 0;
                      }).length;

                      // Filter according to searchQuery and tugasFilterType
                      const filteredEnrolled = allEnrolled.filter(app => {
                        // 1. Search Query
                        if (tugasSearchQuery.trim()) {
                          const q = safeLower(tugasSearchQuery).trim();
                          const n = safeLower(app.nama || app.namaLengkap);
                          const em = safeLower(app.email);
                          const nbm = safeLower(app.nbm || app.ktaNumber || app.nomorKTA);
                          const reg = safeLower(app.asalDaerah);
                          const qab = safeLower(app.qabilah);
                          if (!n.includes(q) && !em.includes(q) && !nbm.includes(q) && !reg.includes(q) && !qab.includes(q)) {
                            return false;
                          }
                        }

                        // 2. Filter Type
                        const preS = getAppPreTestScore(app);
                        const postS = getAppPostTestScore(app);
                        const tasks = getAppTasksList(app);

                        if (tugasFilterType === 'pre_done') return preS !== null;
                        if (tugasFilterType === 'post_done') return postS !== null;
                        if (tugasFilterType === 'tugas_done') return tasks.length > 0;
                        if (tugasFilterType === 'incomplete') return preS === null || postS === null || tasks.length === 0;

                        return true;
                      });

                      return totalEnrolled === 0 ? (
                        <div className="bg-white p-12 text-center rounded-3xl border border-gray-100 text-gray-400 font-bold uppercase tracking-wider">
                          Belum ada peserta yang disetujui untuk tingkat {selectedTugasProg}.
                        </div>
                      ) : (
                        <div className="space-y-4">
                          {/* Summary Stats Cards */}
                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                            <div className="bg-white p-4 rounded-2xl border border-gray-100 shadow-xs flex flex-col justify-between">
                              <div className="flex items-center justify-between">
                                <span className="text-[10px] font-black text-gray-400 uppercase tracking-widest">Total Peserta</span>
                                <span className="p-1.5 bg-gray-50 text-gray-600 rounded-lg"><UserIcon size={14} /></span>
                              </div>
                              <div className="mt-2">
                                <div className="text-xl font-black text-gray-800">{totalEnrolled}</div>
                                <div className="text-[9.5px] text-gray-500 font-semibold">Tingkat {selectedTugasProg}</div>
                              </div>
                            </div>

                            <div className="bg-white p-4 rounded-2xl border border-gray-100 shadow-xs flex flex-col justify-between">
                              <div className="flex items-center justify-between">
                                <span className="text-[10px] font-black text-emerald-600 uppercase tracking-widest">Telah Pre-Test</span>
                                <span className="p-1.5 bg-emerald-50 text-emerald-600 rounded-lg"><CheckCircle2 size={14} /></span>
                              </div>
                              <div className="mt-2">
                                <div className="text-xl font-black text-emerald-700">{preDoneCount} <span className="text-xs font-normal text-gray-400">/ {totalEnrolled}</span></div>
                                <div className="text-[9.5px] text-emerald-600 font-semibold">Rata-rata: <span className="font-black">{avgPre}</span></div>
                              </div>
                            </div>

                            <div className="bg-white p-4 rounded-2xl border border-gray-100 shadow-xs flex flex-col justify-between">
                              <div className="flex items-center justify-between">
                                <span className="text-[10px] font-black text-teal-600 uppercase tracking-widest">Telah Post-Test</span>
                                <span className="p-1.5 bg-teal-50 text-teal-600 rounded-lg"><Award size={14} /></span>
                              </div>
                              <div className="mt-2">
                                <div className="text-xl font-black text-teal-700">{postDoneCount} <span className="text-xs font-normal text-gray-400">/ {totalEnrolled}</span></div>
                                <div className="text-[9.5px] text-teal-600 font-semibold">Rata-rata: <span className="font-black">{avgPost}</span></div>
                              </div>
                            </div>

                            <div className="bg-white p-4 rounded-2xl border border-gray-100 shadow-xs flex flex-col justify-between">
                              <div className="flex items-center justify-between">
                                <span className="text-[10px] font-black text-blue-600 uppercase tracking-widest">Kumpul Berkas</span>
                                <span className="p-1.5 bg-blue-50 text-blue-600 rounded-lg"><FileText size={14} /></span>
                              </div>
                              <div className="mt-2">
                                <div className="text-xl font-black text-blue-700">{tugasDoneCount} <span className="text-xs font-normal text-gray-400">/ {totalEnrolled}</span></div>
                                <div className="text-[9.5px] text-blue-600 font-semibold">Tugas Materi Kurikulum</div>
                              </div>
                            </div>
                          </div>

                          {/* Title & Filter Rekap Tugas */}
                          <div className="flex flex-col gap-3 bg-white p-5 rounded-3xl border border-gray-100 shadow-sm">
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                              <div className="flex items-center gap-3">
                                <div className="w-10 h-10 rounded-2xl bg-hw-green/10 flex items-center justify-center text-hw-green shrink-0">
                                  <FileText size={20} />
                                </div>
                                <div>
                                  <h3 className="text-base font-black text-gray-800 uppercase tracking-wider">Rekap Tugas & Pengerjaan Ujian</h3>
                                  <p className="text-[10px] text-gray-400 font-bold uppercase tracking-wider">Sinkronisasi Pre-Test, Post-Test, dan Pengumpulan Tugas Peserta {selectedTugasProg}</p>
                                </div>
                              </div>

                              <div className="flex items-center gap-2">
                                <div className="relative">
                                  <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                                  <input
                                    type="text"
                                    placeholder="Cari peserta, NBM, qabilah..."
                                    value={tugasSearchQuery}
                                    onChange={(e) => setTugasSearchQuery(e.target.value)}
                                    className="pl-8 pr-3 py-1.5 bg-gray-50 border border-gray-200 rounded-xl text-xs font-semibold text-gray-700 outline-none focus:border-hw-green focus:bg-white w-48 sm:w-64 transition-all"
                                  />
                                </div>

                                <div className="flex items-center gap-2 bg-gray-50 px-3 py-1.5 rounded-xl border border-gray-100 shrink-0">
                                  <Filter size={14} className="text-gray-400 shrink-0" />
                                  <div className="flex flex-col">
                                    <span className="text-[9px] font-black text-gray-400 uppercase tracking-widest">Filter Materi</span>
                                    <select
                                      value={selectedTugasMateriId || 'all'}
                                      onChange={(e) => setSelectedTugasMateriId(e.target.value)}
                                      className="bg-transparent text-xs font-bold text-gray-700 outline-none cursor-pointer"
                                    >
                                      <option value="all">Semua Penugasan ({categoryMaterials.length})</option>
                                      {categoryMaterials.map(m => (
                                        <option key={m.id} value={m.id}>{m.judul}</option>
                                      ))}
                                    </select>
                                  </div>
                                </div>
                              </div>
                            </div>

                            {/* Quick Filter Status Tabs */}
                            <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-gray-100">
                              <button
                                onClick={() => setTugasFilterType('all')}
                                className={`px-3 py-1 rounded-xl text-[10px] font-bold uppercase tracking-wider transition-all cursor-pointer ${
                                  tugasFilterType === 'all'
                                    ? 'bg-gray-900 text-white shadow-xs'
                                    : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                                }`}
                              >
                                Semua ({totalEnrolled})
                              </button>
                              <button
                                onClick={() => setTugasFilterType('pre_done')}
                                className={`px-3 py-1 rounded-xl text-[10px] font-bold uppercase tracking-wider transition-all cursor-pointer flex items-center gap-1 ${
                                  tugasFilterType === 'pre_done'
                                    ? 'bg-emerald-600 text-white shadow-xs'
                                    : 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                                }`}
                              >
                                <CheckCircle2 size={11} /> Sudah Pre-Test ({preDoneCount})
                              </button>
                              <button
                                onClick={() => setTugasFilterType('post_done')}
                                className={`px-3 py-1 rounded-xl text-[10px] font-bold uppercase tracking-wider transition-all cursor-pointer flex items-center gap-1 ${
                                  tugasFilterType === 'post_done'
                                    ? 'bg-teal-600 text-white shadow-xs'
                                    : 'bg-teal-50 text-teal-700 hover:bg-teal-100'
                                }`}
                              >
                                <Award size={11} /> Sudah Post-Test ({postDoneCount})
                              </button>
                              <button
                                onClick={() => setTugasFilterType('tugas_done')}
                                className={`px-3 py-1 rounded-xl text-[10px] font-bold uppercase tracking-wider transition-all cursor-pointer flex items-center gap-1 ${
                                  tugasFilterType === 'tugas_done'
                                    ? 'bg-blue-600 text-white shadow-xs'
                                    : 'bg-blue-50 text-blue-700 hover:bg-blue-100'
                                }`}
                              >
                                <FileText size={11} /> Sudah Kumpul Berkas ({tugasDoneCount})
                              </button>
                              <button
                                onClick={() => setTugasFilterType('incomplete')}
                                className={`px-3 py-1 rounded-xl text-[10px] font-bold uppercase tracking-wider transition-all cursor-pointer flex items-center gap-1 ${
                                  tugasFilterType === 'incomplete'
                                    ? 'bg-amber-600 text-white shadow-xs'
                                    : 'bg-amber-50 text-amber-700 hover:bg-amber-100'
                                }`}
                              >
                                Belum Lengkap ({incompleteCount})
                              </button>
                            </div>
                          </div>

                          <div className="overflow-x-auto bg-white rounded-3xl border border-gray-100 shadow-sm">
                            <table className="w-full text-left border-collapse min-w-[960px]">
                              <thead>
                                <tr className="bg-gray-50 border-b border-gray-100 text-[10px] font-black uppercase text-gray-400 tracking-wider">
                                  <th className="p-4 pl-6 w-[220px]">Nama Peserta</th>
                                  <th className="p-4 text-center w-[130px]">Nilai Pre Test</th>
                                  <th className="p-4 text-center w-[130px]">Nilai Post Test</th>
                                  <th className="p-4">Daftar Penugasan Berkas</th>
                                  <th className="p-4 text-center w-[130px]">Status Evaluasi</th>
                                  <th className="p-4 text-right pr-6 w-[170px]">Tindakan</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-gray-50 text-xs font-semibold text-gray-700">
                                {filteredEnrolled.map((app, idx) => {
                                  const preScore = getAppPreTestScore(app);
                                  const postScore = getAppPostTestScore(app);
                                  const tasks = getAppTasksList(app);

                                  const isSpecificMaterial = selectedTugasMateriId !== 'all';
                                  const targetMaterial = categoryMaterials.find(m => String(m.id) === String(selectedTugasMateriId));
                                  const matchingTargetTasks = isSpecificMaterial ? tasks.filter(t => 
                                    String(t.materiId) === String(selectedTugasMateriId) || 
                                    t.title === ("Tugas: " + (targetMaterial ? targetMaterial.judul : "")) ||
                                    (targetMaterial?.judul && t.title && t.title.toLowerCase().includes(targetMaterial.judul.toLowerCase()))
                                  ) : [];
                                  const hasSubmittedTarget = isSpecificMaterial && matchingTargetTasks.length > 0;

                                  const calc = getCalculatedGrading(app);

                                  return (
                                    <tr key={app.id || idx} className="hover:bg-gray-50/50 transition-colors">
                                      {/* 1. Nama Peserta */}
                                      <td className="p-4 pl-6">
                                        <div className="flex items-center gap-3">
                                          <div className="w-9 h-9 rounded-xl bg-gray-50 border border-gray-200 overflow-hidden shrink-0 shadow-xs">
                                            {app.photo ? (
                                              <img src={app.photo} alt="" className="w-full h-full object-cover" />
                                            ) : (
                                              <div className="w-full h-full flex items-center justify-center text-gray-400 bg-gray-50">
                                                <UserIcon size={16} className="text-gray-400" />
                                              </div>
                                            )}
                                          </div>
                                          <div>
                                            <div className="font-extrabold text-gray-800 leading-snug">
                                              <span className="text-gray-400 font-mono text-xs font-bold mr-1.5">{idx + 1}.</span>
                                              {app.nama || app.namaLengkap}
                                            </div>
                                            <div className="text-[9px] text-gray-400 uppercase tracking-tight">
                                              {app.qabilah ? `${app.qabilah} • ` : ''}{app.asalDaerah || 'Jawa Tengah'}
                                            </div>
                                            {(app.nbm || app.ktaNumber || app.nomorKTA) && (
                                              <div className="text-[8.5px] text-emerald-700 font-mono font-bold mt-0.5">
                                                NBM: {app.nbm || app.ktaNumber || app.nomorKTA}
                                              </div>
                                            )}
                                          </div>
                                        </div>
                                      </td>

                                      {/* 2. Pre Test */}
                                      <td className="p-4 text-center">
                                        {preScore !== null ? (
                                          <div className="inline-flex flex-col items-center gap-1">
                                            <span className="px-2.5 py-1 bg-emerald-50 text-emerald-800 rounded-lg text-xs font-black border border-emerald-200/80 shadow-2xs">
                                              {preScore} <span className="text-[9px] font-normal text-emerald-600">/ 100</span>
                                            </span>
                                            <span className="text-[8.5px] font-bold text-emerald-600 uppercase tracking-widest flex items-center gap-0.5">
                                              <Check size={9} /> Selesai
                                            </span>
                                          </div>
                                        ) : (
                                          <span className="px-2 py-0.5 bg-gray-100 text-gray-400 rounded-md text-[9.5px] font-bold uppercase tracking-wider">
                                            Belum Tes
                                          </span>
                                        )}
                                      </td>

                                      {/* 3. Post Test */}
                                      <td className="p-4 text-center">
                                        {postScore !== null ? (
                                          <div className="inline-flex flex-col items-center gap-1">
                                            <span className="px-2.5 py-1 bg-teal-50 text-teal-800 rounded-lg text-xs font-black border border-teal-200/80 shadow-2xs">
                                              {postScore} <span className="text-[9px] font-normal text-teal-600">/ 100</span>
                                            </span>
                                            <span className={`text-[8.5px] font-bold uppercase tracking-wider ${
                                              postScore >= 70 ? 'text-teal-700' : 'text-amber-600'
                                            }`}>
                                              {postScore >= 70 ? '✓ Lulus KKM' : 'Remedial'}
                                            </span>
                                          </div>
                                        ) : (
                                          <span className="px-2 py-0.5 bg-gray-100 text-gray-400 rounded-md text-[9.5px] font-bold uppercase tracking-wider">
                                            Belum Tes
                                          </span>
                                        )}
                                      </td>

                                      {/* 4. Daftar Penugasan Berkas */}
                                      <td className="p-4">
                                        {isSpecificMaterial ? (
                                          hasSubmittedTarget ? (
                                            <div className="space-y-1 max-w-md">
                                              {matchingTargetTasks.map((t, tIdx) => (
                                                <div key={tIdx} className="flex items-center justify-between p-2 rounded-xl bg-emerald-50/70 border border-emerald-100 text-[10px] font-bold">
                                                  <span className="text-emerald-800 font-extrabold truncate mr-2">✅ {t.title || targetMaterial?.judul}</span>
                                                  {t.link && (
                                                    <a 
                                                      href={t.link} 
                                                      target="_blank" 
                                                      rel="noopener noreferrer" 
                                                      className="text-hw-green hover:underline flex items-center gap-1 shrink-0 font-black bg-white px-2 py-0.5 rounded-md border border-emerald-200"
                                                    >
                                                      Lihat Tugas <ArrowUpRight size={10} />
                                                    </a>
                                                  )}
                                                </div>
                                              ))}
                                            </div>
                                          ) : (
                                            <span className="text-rose-500 font-extrabold text-[10px] uppercase tracking-wider bg-rose-50 px-2.5 py-1 rounded-full inline-block">
                                              ❌ Belum Mengumpulkan {targetMaterial?.judul}
                                            </span>
                                          )
                                        ) : (
                                          tasks.length === 0 ? (
                                            <span className="text-gray-400 italic text-[11px] font-medium">Belum mengumpulkan berkas</span>
                                          ) : (
                                            <div className="space-y-1.5 max-w-md">
                                              {tasks.map((t, tIdx) => (
                                                <div key={tIdx} className="p-2 rounded-xl bg-gray-50 border border-gray-100 text-[10px] space-y-1">
                                                  <div className="flex items-center justify-between font-bold gap-2">
                                                    <div className="flex flex-col truncate">
                                                      <span className="text-gray-800 font-black truncate">{t.title}</span>
                                                      {t.submittedAt && (
                                                        <span className="text-[8px] text-gray-400">Dikirim: {new Date(t.submittedAt).toLocaleDateString('id-ID')}</span>
                                                      )}
                                                    </div>
                                                    {t.link && (
                                                      <a 
                                                        href={t.link} 
                                                        target="_blank" 
                                                        rel="noopener noreferrer" 
                                                        className="text-hw-green hover:underline flex items-center gap-1 shrink-0 font-extrabold bg-white px-2 py-0.5 rounded-md border border-gray-200"
                                                      >
                                                        Lihat Tugas <ArrowUpRight size={10} />
                                                      </a>
                                                    )}
                                                  </div>
                                                  {(t.pesan || t.message) && (
                                                    <div className="bg-white p-1.5 rounded-lg border border-gray-200 text-[9px] text-gray-600 font-medium italic">
                                                      💬 "{t.pesan || t.message}"
                                                    </div>
                                                  )}
                                                </div>
                                              ))}
                                            </div>
                                          )
                                        )}
                                      </td>

                                      {/* 5. Status Evaluasi */}
                                      <td className="p-4 text-center">
                                        {app.nilai ? (
                                          <div className="inline-flex flex-col items-center">
                                            <span className="px-2.5 py-0.5 bg-yellow-50 text-yellow-800 rounded-md text-[10px] font-black border border-yellow-200 uppercase tracking-wider">
                                              Nilai: {app.nilai}
                                            </span>
                                            {app.statusKelulusan && (
                                              <span className={`text-[9px] font-black uppercase mt-1 ${
                                                app.statusKelulusan === 'Lulus' 
                                                  ? 'text-green-600' 
                                                  : app.statusKelulusan === 'Lulus Bersyarat'
                                                    ? 'text-amber-600'
                                                    : 'text-rose-600'
                                              }`}>
                                                ({app.statusKelulusan})
                                              </span>
                                            )}
                                          </div>
                                        ) : (
                                          <div className="inline-flex flex-col items-center">
                                            <span className="px-2 py-0.5 bg-gray-100 text-gray-600 rounded-md text-[9.5px] font-bold">
                                              Capaian: {calc.finalPercentage}%
                                            </span>
                                            <span className="text-[8.5px] text-gray-400 italic mt-0.5">
                                              ({calc.calculatedStatus})
                                            </span>
                                          </div>
                                        )}
                                      </td>

                                      {/* 6. Tindakan */}
                                      <td className="p-4 text-right pr-6">
                                        <div className="flex items-center justify-end gap-1.5">
                                          <button
                                            onClick={() => setViewingTestApp(app)}
                                            className="px-2.5 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 rounded-lg border border-emerald-200 font-bold text-[10px] uppercase tracking-wider flex items-center gap-1 transition-all cursor-pointer shadow-2xs active:scale-95"
                                            title="Lihat Rincian Jawaban Pre/Post Test & Tugas"
                                          >
                                            <FileText size={12} className="text-emerald-700" />
                                            <span>View Pengerjaan</span>
                                          </button>
                                          <button
                                            onClick={() => handleOpenGradingModal(app)}
                                            className="px-3 py-1.5 bg-hw-green text-white rounded-lg hover:bg-emerald-700 font-black text-[10px] uppercase tracking-wider transition-all hover:scale-105 active:scale-95 cursor-pointer shadow-2xs"
                                          >
                                            Beri Nilai
                                          </button>
                                        </div>
                                      </td>
                                    </tr>
                                  );
                                })}
                              </tbody>
                            </table>
                          </div>
                        </div>
                      );
                    })()}

                  </div>
                )}

                {/* 4. PENILAIAN & KELULUSAN SUB-TAB */}
                {trainingSubTab === 'penilaian' && (
                  <div className="space-y-6">
                    {/* Penilaian Header Toolbar & Search Filter */}
                    <div className="flex flex-wrap items-center justify-between gap-3 bg-white p-4 rounded-2xl border border-gray-100 shadow-xs">
                      <div className="flex flex-wrap items-center gap-3 flex-1">
                        <div className="relative min-w-[240px] max-w-sm flex-1">
                          <Search size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" />
                          <input
                            type="text"
                            placeholder="Cari nama peserta, NBM, qabilah, daerah..."
                            value={penilaianSearchQuery}
                            onChange={(e) => setPenilaianSearchQuery(e.target.value)}
                            className="w-full pl-9 pr-3.5 py-2 bg-gray-50 border border-gray-200 rounded-xl text-xs font-semibold text-gray-700 outline-none focus:border-hw-green focus:bg-white transition-all"
                          />
                        </div>

                        <div className="flex items-center gap-2 bg-gray-50 px-3 py-1.5 rounded-xl border border-gray-100 shrink-0">
                          <Filter size={14} className="text-gray-400 shrink-0" />
                          <div className="flex flex-col">
                            <span className="text-[9px] font-black text-gray-400 uppercase tracking-widest">Status Kelulusan</span>
                            <select
                              value={penilaianStatusFilter}
                              onChange={(e) => setPenilaianStatusFilter(e.target.value as any)}
                              className="bg-transparent text-xs font-bold text-gray-700 outline-none cursor-pointer"
                            >
                              <option value="all">Semua Status</option>
                              <option value="Lulus">Lulus</option>
                              <option value="Lulus Bersyarat">Lulus Bersyarat</option>
                              <option value="Tidak Lulus">Tidak Lulus</option>
                              <option value="belum">Belum Diproses</option>
                            </select>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          onClick={exportTrainingGraduationToExcel}
                          className="px-3.5 py-2 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border border-emerald-200 rounded-xl text-xs font-black uppercase tracking-wider transition-all flex items-center gap-1.5 cursor-pointer shadow-xs"
                          title="Eksport Excel (CSV)"
                        >
                          <FileSpreadsheet size={14} /> Export Excel
                        </button>
                        <button
                          onClick={exportTrainingGraduationToPDF}
                          className="px-3.5 py-2 bg-rose-50 text-rose-700 hover:bg-rose-100 border border-rose-200 rounded-xl text-xs font-black uppercase tracking-wider transition-all flex items-center gap-1.5 cursor-pointer shadow-xs"
                          title="Eksport PDF"
                        >
                          <Download size={14} /> Export PDF
                        </button>
                      </div>
                    </div>

                    {/* Grading Table */}
                    {(() => {
                      const sysEmails = ['admin@hwjateng.com', 'materihw@gmail.com', 'medkom@hwjateng.com', 'admin@hw.org'];
                      const q = penilaianSearchQuery.toLowerCase().trim();
                      const enrolled = trainingApps.filter(app => {
                        const name = (app?.nama || app?.namaLengkap || '').trim();
                        const email = (app?.email || '').toLowerCase().trim();
                        if (!name || name === '-' || name.toLowerCase() === 'tanpa nama' || name.includes('@') || sysEmails.includes(email)) return false;
                        if (!isApprovedParticipant(app)) return false;

                        if (penilaianStatusFilter === 'belum') {
                          if (app.statusKelulusan) return false;
                        } else if (penilaianStatusFilter !== 'all') {
                          if (app.statusKelulusan !== penilaianStatusFilter) return false;
                        }

                        if (q) {
                          const nbm = safeLower(app.nbm || app.ktaNumber || app.nomorKTA);
                          const asal = safeLower(app.asalDaerah);
                          const qab = safeLower(app.qabilah);
                          if (!safeLower(name).includes(q) && !safeLower(email).includes(q) && !nbm.includes(q) && !asal.includes(q) && !qab.includes(q)) {
                            return false;
                          }
                        }

                        return true;
                      }).sort((a, b) => (a.nama || a.namaLengkap || '').localeCompare(b.nama || b.namaLengkap || '', 'id', { sensitivity: 'base' }));

                      return enrolled.length === 0 ? (
                        <div className="bg-white p-12 text-center rounded-3xl border border-gray-100 text-gray-400 font-bold uppercase tracking-wider">
                          {q || penilaianStatusFilter !== 'all' ? 'Tidak ada peserta yang cocok dengan pencarian / filter.' : 'Belum ada data peserta pelatihan yang disetujui.'}
                        </div>
                      ) : (
                        <div className="overflow-x-auto bg-white rounded-3xl border border-gray-100 shadow-sm">
                          <table className="w-full text-left border-collapse min-w-[980px]">
                            <thead>
                              <tr className="bg-gray-50 border-b border-gray-100 text-[10px] font-black uppercase text-gray-400 tracking-wider">
                                <th className="p-4 pl-6 w-[220px]">Peserta</th>
                                <th className="p-4 w-[120px]">Pre Test</th>
                                <th className="p-4 w-[120px]">Post Test</th>
                                <th className="p-4 w-[140px]">Nilai Akhir</th>
                                <th className="p-4 w-[160px]">Status Kelulusan</th>
                                <th className="p-4 w-[160px]">Lembar Pengerjaan & Tugas</th>
                                <th className="p-4 min-w-[180px]">Catatan Pelatih</th>
                                <th className="p-4 text-right pr-6 w-[120px]">Tindakan</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-50 text-xs font-semibold text-gray-700">
                              {enrolled.map((app, idx) => {
                                const calc = getCalculatedGrading(app);
                                const preScore = getAppPreTestScore(app);
                                const postScore = getAppPostTestScore(app);
                                return (
                                  <tr key={app.id} className="hover:bg-gray-50/50 transition-colors">
                                    <td className="p-4 pl-6">
                                      <div className="flex items-center gap-3">
                                        <div className="w-8 h-8 rounded-lg bg-gray-55 border border-gray-200 overflow-hidden shrink-0">
                                          {app.photo ? (
                                            <img src={app.photo} alt="" className="w-full h-full object-cover" />
                                          ) : (
                                            <div className="w-full h-full flex items-center justify-center text-gray-400 bg-gray-50">
                                              <UserIcon size={16} className="text-gray-400" />
                                            </div>
                                          )}
                                        </div>
                                        <div>
                                          <div className="font-extrabold text-gray-800 leading-snug"><span className="text-gray-400 font-mono text-xs font-bold mr-1.5">{idx + 1}.</span>{app.nama}</div>
                                          <div className="text-[9px] text-gray-400 uppercase tracking-tighter">{app.asalDaerah || 'Jawa Tengah'}</div>
                                        </div>
                                      </div>
                                    </td>

                                    {/* PRE TEST SCORE DIRECT INPUT */}
                                    <td className="p-4">
                                      <div className="flex items-center gap-1.5">
                                        <input
                                          type="number"
                                          min="0"
                                          max="100"
                                          key={`pre-${app.id}-${preScore}`}
                                          defaultValue={preScore !== null ? preScore : ''}
                                          placeholder="0"
                                          onBlur={(e) => {
                                            const val = e.target.value === '' ? null : Math.min(100, Math.max(0, parseInt(e.target.value) || 0));
                                            if (val !== preScore) {
                                              handleDirectParticipantGradeUpdate(app.id, { preTestScore: val }, true);
                                            }
                                          }}
                                          onKeyDown={(e) => {
                                            if (e.key === 'Enter') {
                                              (e.target as HTMLInputElement).blur();
                                            }
                                          }}
                                          className="w-16 px-2 py-1 text-xs font-black text-center bg-gray-50 border border-gray-200 rounded-lg focus:bg-white focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 outline-none"
                                          title="Masukkan nilai Pre-Test peserta (0-100)"
                                        />
                                        <span className="text-[10px] text-gray-400 font-bold">/100</span>
                                      </div>
                                    </td>

                                    {/* POST TEST SCORE DIRECT INPUT */}
                                    <td className="p-4">
                                      <div className="flex items-center gap-1.5">
                                        <input
                                          type="number"
                                          min="0"
                                          max="100"
                                          key={`post-${app.id}-${postScore}`}
                                          defaultValue={postScore !== null ? postScore : ''}
                                          placeholder="0"
                                          onBlur={(e) => {
                                            const val = e.target.value === '' ? null : Math.min(100, Math.max(0, parseInt(e.target.value) || 0));
                                            if (val !== postScore) {
                                              handleDirectParticipantGradeUpdate(app.id, { postTestScore: val }, true);
                                            }
                                          }}
                                          onKeyDown={(e) => {
                                            if (e.key === 'Enter') {
                                              (e.target as HTMLInputElement).blur();
                                            }
                                          }}
                                          className="w-16 px-2 py-1 text-xs font-black text-center bg-gray-50 border border-gray-200 rounded-lg focus:bg-white focus:border-teal-500 focus:ring-1 focus:ring-teal-500 outline-none"
                                          title="Masukkan nilai Post-Test peserta (0-100)"
                                        />
                                        <span className="text-[10px] text-gray-400 font-bold">/100</span>
                                      </div>
                                    </td>
                                    
                                    {/* NILAI AKHIR DIRECT INPUT */}
                                    <td className="p-4">
                                      <div className="space-y-1">
                                        <input
                                          type="text"
                                          key={`nilai-${app.id}-${app.nilai}`}
                                          defaultValue={app.nilai || `${calc.finalPercentage}%`}
                                          placeholder="Contoh: 85%"
                                          onBlur={(e) => {
                                            const val = e.target.value.trim();
                                            if (val && val !== app.nilai) {
                                              handleDirectParticipantGradeUpdate(app.id, { nilai: val }, true);
                                            }
                                          }}
                                          onKeyDown={(e) => {
                                            if (e.key === 'Enter') {
                                              (e.target as HTMLInputElement).blur();
                                            }
                                          }}
                                          className="w-20 px-2 py-1 text-xs font-black text-center bg-yellow-50 text-yellow-900 border border-yellow-200 rounded-lg focus:bg-white focus:border-yellow-500 focus:ring-1 focus:ring-yellow-500 outline-none shadow-2xs"
                                          title="Nilai Akhir peserta"
                                        />
                                        <div className="text-[9px] text-gray-400 font-bold uppercase tracking-tight leading-none pt-0.5">
                                          Presensi: {calc.attendancePercentage}% | Tugas: {calc.assignmentPercentage}%
                                        </div>
                                      </div>
                                    </td>

                                    {/* STATUS KELULUSAN DIRECT DROPDOWN */}
                                    <td className="p-4">
                                      <select
                                        value={app.statusKelulusan || ''}
                                        onChange={(e) => {
                                          handleDirectParticipantGradeUpdate(app.id, { statusKelulusan: e.target.value }, true);
                                        }}
                                        className={cn(
                                          "px-2.5 py-1.5 rounded-xl text-[10px] font-black uppercase tracking-wider border cursor-pointer outline-none shadow-2xs transition-all",
                                          app.statusKelulusan === 'Lulus'
                                            ? "bg-green-50 border-green-200 text-green-800"
                                            : app.statusKelulusan === 'Lulus Bersyarat'
                                              ? "bg-amber-50 border-amber-200 text-amber-800"
                                              : app.statusKelulusan === 'Tidak Lulus'
                                                ? "bg-rose-50 border-rose-200 text-rose-800"
                                                : "bg-gray-50 border-gray-200 text-gray-500"
                                        )}
                                      >
                                        <option value="">Belum Diproses</option>
                                        <option value="Lulus">✓ Lulus</option>
                                        <option value="Lulus Bersyarat">⚡ Lulus Bersyarat</option>
                                        <option value="Tidak Lulus">✗ Tidak Lulus</option>
                                      </select>
                                    </td>

                                    {/* VIEW PENGERJAAN TUGAS */}
                                    <td className="p-4">
                                      <button
                                        onClick={() => setViewingTestApp(app)}
                                        className="px-3 py-1.5 bg-gray-100 hover:bg-emerald-50 text-gray-700 hover:text-emerald-800 rounded-xl border border-gray-200 hover:border-emerald-300 font-bold text-[10px] uppercase tracking-wider flex items-center gap-1.5 transition-all cursor-pointer shadow-xs active:scale-95"
                                        title="Lihat & Nilai Rincian Jawaban Pre Test, Post Test & Berkas Tugas"
                                      >
                                        <FileText size={13} className="text-emerald-700" />
                                        <span>View Pengerjaan</span>
                                      </button>
                                    </td>

                                    {/* CATATAN PELATIH DIRECT INPUT */}
                                    <td className="p-4">
                                      <input
                                        type="text"
                                        key={`remark-${app.id}-${app.remark}`}
                                        defaultValue={app.remark || ''}
                                        placeholder="Catatan evaluasi pelatih..."
                                        onBlur={(e) => {
                                          const val = e.target.value.trim();
                                          if (val !== (app.remark || '')) {
                                            handleDirectParticipantGradeUpdate(app.id, { remark: val }, true);
                                          }
                                        }}
                                        onKeyDown={(e) => {
                                          if (e.key === 'Enter') {
                                            (e.target as HTMLInputElement).blur();
                                          }
                                        }}
                                        className="w-full min-w-[150px] max-w-xs px-2.5 py-1 text-[11px] bg-gray-50 border border-gray-200 rounded-lg text-gray-700 font-medium focus:bg-white focus:border-hw-green focus:ring-1 focus:ring-hw-green outline-none"
                                        title="Catatan evaluasi atau feedback pelatih"
                                      />
                                    </td>

                                    <td className="p-4 text-right pr-6">
                                      <button
                                        onClick={() => handleOpenGradingModal(app)}
                                        className="px-3 py-1.5 bg-hw-green text-white rounded-lg hover:bg-emerald-700 font-black text-[10px] uppercase tracking-wider transition-all hover:scale-105 active:scale-95 cursor-pointer shadow-2xs whitespace-nowrap"
                                        title="Buka form dialog penilaian lengkap"
                                      >
                                        Beri Nilai
                                      </button>
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>
                      );
                    })()}
                  </div>
                )}

                {/* 5. CETAK PIAGAM SUB-TAB */}
                {trainingSubTab === 'piagam' && (
                  <div className="space-y-6">
                    {/* Piagam Header Toolbar */}
                    <div className="flex flex-wrap items-center justify-between gap-3 bg-white p-4 rounded-2xl border border-gray-100 shadow-xs">
                      <div className="flex items-center gap-2.5">
                        <Award size={18} className="text-hw-green" />
                        <span className="text-xs font-black text-gray-700 uppercase tracking-wider">Daftar Piagam Kelulusan Tervalidasi</span>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          onClick={exportValidatedCertificatesToExcel}
                          className="px-3 py-2 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border border-emerald-200 rounded-xl text-xs font-black uppercase tracking-wider transition-all flex items-center gap-1.5 cursor-pointer shadow-xs"
                          title="Eksport Excel (CSV)"
                        >
                          <FileSpreadsheet size={14} /> Export Excel
                        </button>
                        <button
                          onClick={exportValidatedCertificatesToPDF}
                          className="px-3 py-2 bg-rose-50 text-rose-700 hover:bg-rose-100 border border-rose-200 rounded-xl text-xs font-black uppercase tracking-wider transition-all flex items-center gap-1.5 cursor-pointer shadow-xs"
                          title="Eksport PDF"
                        >
                          <Download size={14} /> Export PDF
                        </button>
                      </div>
                    </div>

                    {/* Piagam Table */}
                    {(() => {
                      const sysEmails = ['admin@hwjateng.com', 'materihw@gmail.com', 'medkom@hwjateng.com', 'admin@hw.org'];
                      const graduates = trainingApps.filter(app => {
                        const name = (app?.nama || app?.namaLengkap || '').trim();
                        const email = (app?.email || '').toLowerCase().trim();
                        if (!name || name === '-' || name.toLowerCase() === 'tanpa nama' || name.includes('@') || sysEmails.includes(email)) return false;
                        const isGrad = app.statusKelulusan === 'Lulus' || app.statusKelulusan === 'Lulus Bersyarat' || getCalculatedGrading(app).calculatedStatus !== 'Tidak Lulus';
                        return isApprovedParticipant(app) && isGrad;
                      }).sort((a, b) => (a.nama || a.namaLengkap || '').localeCompare(b.nama || b.namaLengkap || '', 'id', { sensitivity: 'base' }));

                      return graduates.length === 0 ? (
                        <div className="bg-white p-12 text-center rounded-3xl border border-gray-100 text-gray-400 font-bold uppercase tracking-wider">
                          Belum ada peserta yang dinyatakan "Lulus" atau "Lulus Bersyarat". Silakan proses penilaian & kelulusan terlebih dahulu pada sub-tab Kelulusan.
                        </div>
                      ) : (
                        <div className="overflow-x-auto bg-white rounded-3xl border border-gray-100 shadow-sm">
                          <table className="w-full text-left border-collapse min-w-[800px]">
                            <thead>
                              <tr className="bg-gray-50 border-b border-gray-100 text-[10px] font-black uppercase text-gray-400 tracking-wider">
                                <th className="p-4 pl-6">Peserta</th>
                                <th className="p-4">Predikat Nilai</th>
                                <th className="p-4">No. Seri Piagam</th>
                                <th className="p-4">Asal Daerah / Qabilah</th>
                                <th className="p-4 text-right pr-6">Piagam Penghargaan</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-50 text-xs font-semibold text-gray-700">
                              {graduates.map((app, idx) => (
                                <tr key={app.id} className="hover:bg-gray-50/50 transition-colors">
                                  <td className="p-4 pl-6">
                                    <div className="flex items-center gap-3">
                                      <div className="w-8 h-8 rounded-lg bg-gray-50 border border-gray-200 overflow-hidden shrink-0">
                                        {app.photo ? (
                                          <img src={app.photo} alt="" className="w-full h-full object-cover" />
                                        ) : (
                                          <div className="w-full h-full flex items-center justify-center text-gray-400 bg-gray-50">
                                            <UserIcon size={16} className="text-gray-400" />
                                          </div>
                                        )}
                                      </div>
                                      <div>
                                        <div className="font-extrabold text-gray-800 leading-snug"><span className="text-gray-400 font-mono text-xs font-bold mr-1.5">{idx + 1}.</span>{app.nama}</div>
                                        <div className="text-[9px] text-gray-400 uppercase tracking-tighter">{app.email}</div>
                                      </div>
                                    </div>
                                  </td>

                                  <td className="p-4">
                                    <span className="px-2 py-0.5 bg-yellow-50 text-yellow-700 border border-yellow-100 rounded text-[10px] font-black uppercase">
                                      {app.nilai || 'A'}
                                    </span>
                                  </td>

                                  <td className="p-4 font-mono text-[10px] font-bold text-gray-500 uppercase tracking-wider">
                                    HW-JT/PLT/{new Date().getFullYear()}/{app.id.slice(0, 4).toUpperCase()}
                                  </td>

                                  <td className="p-4">
                                    <div className="font-bold text-gray-800">{app.asalDaerah || '-'}</div>
                                    <div className="text-[9px] text-gray-400 uppercase">Qabilah: {app.qabilah || '-'}</div>
                                  </td>

                                  <td className="p-4 text-right pr-6">
                                    <button
                                      onClick={() => {
                                        setPiagamParticipant(app);
                                        setIsPiagamModalOpen(true);
                                      }}
                                      className="px-4 py-2 bg-hw-green hover:bg-emerald-700 text-white rounded-xl text-[10px] font-black uppercase tracking-wider transition-all flex items-center gap-1.5 justify-end ml-auto shadow-md shadow-hw-green/10"
                                    >
                                      <Award size={12} /> Lihat & Cetak Piagam
                                    </button>
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      );
                    })()}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* MAIN TAB 2: KELOLA JENIS PELATIHAN */}
          {trainingMainTab === 'kelola_jenis' && !isPelatihOnly && (
            <div className="p-6 flex-1 space-y-6">
                    <div className="bg-white p-6 rounded-3xl border border-gray-100 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
                      <div className="space-y-1">
                        <h4 className="text-sm font-black text-gray-800 uppercase tracking-wider flex items-center gap-2 font-display">
                          <Settings className="text-hw-green" size={18} /> Kelola Pelatihan HW Jateng
                        </h4>
                        <p className="text-xs text-gray-400 font-medium">
                          Kelola program pelatihan kepanduan, tim pelatih/instruktur, jadwal dan lokasi diklat, kuota, serta persyaratan pendaftaran peserta.
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 self-start md:self-auto">
                        <button
                          type="button"
                          onClick={exportTrainingActivitiesToExcel}
                          className="px-3.5 py-2.5 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border border-emerald-200 rounded-2xl text-xs font-black uppercase tracking-wider transition-all flex items-center gap-1.5 cursor-pointer shadow-xs"
                          title="Eksport Excel (CSV)"
                        >
                          <FileSpreadsheet size={15} /> Export Excel
                        </button>
                        <button
                          type="button"
                          onClick={exportTrainingActivitiesToPDF}
                          className="px-3.5 py-2.5 bg-rose-50 text-rose-700 hover:bg-rose-100 border border-rose-200 rounded-2xl text-xs font-black uppercase tracking-wider transition-all flex items-center gap-1.5 cursor-pointer shadow-xs"
                          title="Eksport PDF"
                        >
                          <Download size={15} /> Export PDF
                        </button>
                        <button
                          type="button"
                          onClick={() => handleOpenPelatihanModal()}
                          className="px-4 py-2.5 bg-hw-green hover:bg-emerald-700 text-white rounded-2xl text-xs font-black uppercase tracking-wider transition-all shadow-md shadow-emerald-900/10 flex items-center gap-2 cursor-pointer"
                        >
                          <Plus size={16} /> Tambah Pelatihan
                        </button>
                      </div>
                    </div>

                    {/* DAFTAR PROGRAM PELATIHAN HW JATENG */}
                    <div className="bg-white p-6 rounded-3xl border border-gray-100 shadow-sm space-y-4">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div>
                          <h5 className="text-xs font-black text-gray-800 uppercase tracking-widest flex items-center gap-2">
                            <span>🗓️</span> Daftar Program Pelatihan HW Jateng
                          </h5>
                          <p className="text-[10px] text-gray-400 font-medium mt-0.5">
                            Program pelatihan ini tampil di portal pelatihan dan menentukan opsi waktu, tempat, dan persyaratan pada formulir pendaftaran.
                          </p>
                        </div>
                        <div className="flex items-center gap-2 flex-wrap">
                          {allTrainingActivitiesList.length > 1 && (
                            <button
                              type="button"
                              onClick={async () => {
                                if (confirm('Hapus semua jenis kegiatan pelatihan selain "Pelatihan Jaya Melati 1 Solo"?')) {
                                  const jm1 = allTrainingActivitiesList.find((a: any) => 
                                    (a?.jenisPelatihan && a.jenisPelatihan.toLowerCase().includes('jaya melati 1')) ||
                                    (a?.namaKegiatan && a.namaKegiatan.toLowerCase().includes('jaya melati 1'))
                                  ) || DEFAULT_JM1_SOLO_ACTIVITY;
                                  const updatedSettings = {
                                    ...settings,
                                    trainingActivities: [jm1],
                                    trainingTypes: ['Jaya Melati 1'],
                                    trainingLocations: [jm1.lokasiPelatihan || 'Kwarda HW Solo'],
                                    trainingDates: [jm1.tanggalPelatihan || '22 - 23 Agustus dan 11 - 13 September 2026']
                                  };
                                  setSettings(updatedSettings);
                                  try {
                                    setLoading(true);
                                    await sheetsService.saveSettings(updatedSettings);
                                    showToast('success', 'Berhasil menyisakan hanya kegiatan Jaya Melati 1 Solo');
                                  } catch (e: any) {
                                    showToast('error', e.message);
                                  } finally {
                                    setLoading(false);
                                  }
                                }
                              }}
                              className="text-[10px] bg-rose-50 text-rose-700 hover:bg-rose-100 border border-rose-200 px-2.5 py-1 rounded-xl font-black uppercase tracking-wider transition-all cursor-pointer flex items-center gap-1"
                              title="Hapus semua kegiatan lain dan hanya simpan Jaya Melati 1 Solo"
                            >
                              <Trash2 size={12} /> Hapus Kegiatan Lain
                            </button>
                          )}
                          <span className="text-[10px] bg-emerald-50 text-emerald-700 px-3 py-1 rounded-full font-black">
                            {allTrainingActivitiesList.length} Kegiatan
                          </span>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {allTrainingActivitiesList.length === 0 ? (
                          <div className="col-span-full py-8 text-center bg-gray-50 rounded-2xl border border-dashed border-gray-200">
                            <p className="text-xs font-bold text-gray-400">Belum ada Program Pelatihan terdaftar.</p>
                            <button
                              type="button"
                              onClick={() => handleOpenPelatihanModal()}
                              className="mt-2 text-xs text-hw-green font-black underline hover:text-emerald-700 cursor-pointer"
                            >
                              + Buat Program Pelatihan Pertama
                            </button>
                          </div>
                        ) : (
                          allTrainingActivitiesList.map((act: any, idx: number) => {
                            const rawImg = act.gambarUrl || act.imageUrl || act.gambar || act.posterUrl || act.coverImage || act.thumbnailUrl;
                            const img = rawImg ? (getDriveDirectLink(rawImg) || rawImg) : '';

                            return (
                            <div key={act.id || idx} className="p-4 bg-gray-50/80 rounded-2xl border border-gray-100 hover:border-emerald-200 transition-all space-y-3 overflow-hidden">
                              {img && (
                                <div className="relative h-36 sm:h-40 bg-gray-100 rounded-xl overflow-hidden -mx-4 -mt-4 mb-3 border-b border-gray-100">
                                  <img 
                                    src={getCorsSafeUrl(img, act.updatedAt || act.id) || img} 
                                    alt={act.namaPelatihan || act.namaKegiatan} 
                                    className="w-full h-full object-cover"
                                    referrerPolicy="no-referrer"
                                    onError={(e) => {
                                      (e.target as HTMLImageElement).src = 'https://images.unsplash.com/photo-1510312305653-8ed496efae75?auto=format&fit=crop&q=80&w=800';
                                    }}
                                  />
                                  <div className="absolute top-2.5 left-2.5 bg-black/60 backdrop-blur-md text-white text-[9px] font-black uppercase tracking-wider px-2.5 py-0.5 rounded-full border border-white/20">
                                    {act.jenisPelatihan || 'Pelatihan'}
                                  </div>
                                  <span className={cn(
                                    "absolute top-2.5 right-2.5 text-[9px] font-black uppercase tracking-wider px-2.5 py-0.5 rounded-full shadow-xs",
                                    act.status === 'Tutup' ? 'bg-rose-500 text-white' : 'bg-emerald-500 text-white'
                                  )}>
                                    {act.status || 'Buka'}
                                  </span>
                                </div>
                              )}
                              <div className="flex items-start justify-between gap-2">
                                <div>
                                  {!img && (
                                    <span className={cn(
                                      "inline-block px-2.5 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider mb-1",
                                      act.status === 'Buka' ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'
                                    )}>
                                      {act.jenisPelatihan || 'Jaya Melati 1'} • {act.status === 'Buka' ? 'Pendaftaran Buka' : 'Tutup'}
                                    </span>
                                  )}
                                  <h6 className="text-xs font-black text-gray-800 font-display">{act.namaPelatihan || act.namaKegiatan}</h6>
                                  {(act.proposalUrl || act.proposal || act.linkProposal || act.silabusUrl) && (
                                    <div className="mt-1.5">
                                      <button
                                        type="button"
                                        onClick={() => handleDownloadDocument(act.proposalUrl || act.proposal || act.linkProposal || act.silabusUrl, act.namaPelatihan || act.namaKegiatan)}
                                        className="inline-flex items-center gap-1.5 text-[10px] font-black text-emerald-700 bg-emerald-50 hover:bg-emerald-100 px-2.5 py-1 rounded-lg border border-emerald-200 transition-all cursor-pointer shadow-xs active:scale-95"
                                        title="Unduh Proposal / Silabus Diklat"
                                      >
                                        <FileText size={12} /> Unduh Proposal / Silabus
                                      </button>
                                    </div>
                                  )}
                                </div>
                                <div className="flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() => handleOpenPelatihanModal(act)}
                                    className="p-1.5 text-blue-600 hover:bg-blue-50 rounded-lg transition-colors cursor-pointer"
                                    title="Edit Pelatihan"
                                  >
                                    <Pencil size={14} />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      if (confirm(`Hapus program pelatihan "${act.namaPelatihan || act.namaKegiatan}"?`)) {
                                        const filtered = (settings.trainingActivities || []).filter((_: any, i: number) => i !== idx && _.id !== act.id);
                                        const updatedSettings = { ...settings, trainingActivities: filtered };
                                        setSettings(updatedSettings);
                                        try {
                                          setLoading(true);
                                          await sheetsService.saveSettings(updatedSettings);
                                          await sheetsService.deleteActivity(act.id || '', act.namaPelatihan || act.namaKegiatan || act.title || act.jenisPelatihan);
                                          alert('Program pelatihan berhasil dihapus dari cloud!');
                                        } catch (e: any) {
                                          alert('Gagal menghapus program pelatihan: ' + e.message);
                                        } finally {
                                          setLoading(false);
                                        }
                                      }
                                    }}
                                    className="p-1.5 text-rose-500 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                                    title="Hapus Pelatihan"
                                  >
                                    <X size={14} />
                                  </button>
                                </div>
                              </div>

                              <div className="space-y-1 text-[11px] text-gray-600">
                                <p className="flex items-center gap-1.5 font-semibold">
                                  <span className="text-gray-400">📍 Tempat:</span>
                                  <strong className="text-gray-800">{act.lokasiPelatihan || '-'}</strong>
                                </p>
                                <p className="flex items-center gap-1.5 font-semibold">
                                  <span className="text-gray-400">📅 Tanggal:</span>
                                  <strong className="text-gray-800">{act.tanggalPelatihan || '-'}</strong>
                                </p>
                                <p className="flex items-center gap-1.5 font-semibold">
                                  <span className="text-gray-400">👨‍🏫 Pelatih:</span>
                                  <strong className="text-emerald-800 font-black">
                                    {Array.isArray(act.pelatih) ? (act.pelatih.length > 0 ? act.pelatih.join(', ') : '-') : (act.pelatih || '-')}
                                  </strong>
                                </p>
                                <p className="flex items-center gap-1.5 font-semibold">
                                  <span className="text-gray-400">🤝 Asisten Pelatih:</span>
                                  <strong className="text-blue-800 font-black">
                                    {Array.isArray(act.asistenPelatih) ? (act.asistenPelatih.length > 0 ? act.asistenPelatih.join(', ') : '-') : (act.asistenPelatih || '-')}
                                  </strong>
                                </p>
                                <p className="flex items-center gap-1.5 font-semibold">
                                  <span className="text-gray-400">💰 Biaya:</span>
                                  <strong className="text-emerald-700">{act.biayaPelatihan || 'Rp 50.000'}</strong>
                                </p>
                                <p className="flex items-center gap-1.5 font-semibold">
                                  <span className="text-gray-400">🏦 Rekening:</span>
                                  <strong className="text-gray-800">{act.rekeningPembiayaan || 'Bank BSI 7307427448 a.n. Kwarwil HW Jateng'}</strong>
                                </p>
                                <p className="flex items-center gap-1.5 font-semibold">
                                  <span className="text-gray-400">📱 WA Panitia:</span>
                                  <strong className="text-gray-800">{act.noWhatsappPanitia || '089688754000'}</strong>
                                </p>
                                {act.deskripsi && (
                                  <p className="text-[10px] text-gray-500 italic pt-1 border-t border-gray-100">
                                    "{act.deskripsi}"
                                  </p>
                                )}

                                <div className="pt-2 border-t border-gray-100/80 flex items-center gap-2">
                                  <button
                                    type="button"
                                    onClick={() => handleSetAllToActivity(act)}
                                    className="w-full py-2 px-3 bg-amber-500/10 hover:bg-amber-500 text-amber-900 hover:text-white border border-amber-300/80 hover:border-amber-500 rounded-xl text-[11px] font-black uppercase tracking-wider transition-all flex items-center justify-center gap-1.5 cursor-pointer shadow-2xs group"
                                    title={`Terapkan "${act.namaKegiatan}" ke SEMUA data peserta pelatihan`}
                                  >
                                    <Sparkles size={13} className="text-amber-600 group-hover:text-white transition-colors" />
                                    <span>Set Semua Peserta ke Pelatihan Ini</span>
                                  </button>
                                </div>
                              </div>
                            </div>
                          );
                        })
                      )}
                    </div>
                  </div>

                    <div className="grid grid-cols-1 gap-6">
                      {/* JENIS PELATIHAN CARD */}
                      <div className="bg-white p-6 rounded-3xl border border-gray-100 shadow-sm space-y-4">
                        <div className="flex items-center justify-between">
                          <h5 className="text-xs font-black text-gray-800 uppercase tracking-widest">
                            🏅 Jenis Pelatihan
                          </h5>
                          <span className="text-[10px] bg-emerald-50 text-emerald-700 px-2.5 py-1 rounded-full font-black">
                            {(settings.trainingTypes || []).length} Jenis
                          </span>
                        </div>

                        <div className="space-y-2 max-h-[220px] overflow-y-auto pr-1">
                          {(settings.trainingTypes || []).length === 0 ? (
                            <p className="text-xs font-bold text-gray-400 py-6 text-center">
                              Belum ada jenis pelatihan.
                            </p>
                          ) : (
                            (settings.trainingTypes || []).map((typ, idx) => (
                              <div key={idx} className="flex items-center justify-between p-2.5 bg-gray-50 rounded-2xl border border-gray-100">
                                <span className="text-xs font-bold text-gray-750">{typ}</span>
                                <button
                                  type="button"
                                  onClick={() => {
                                    const filtered = (settings.trainingTypes || []).filter((_, i) => i !== idx);
                                    setSettings(prev => ({ ...prev, trainingTypes: filtered }));
                                  }}
                                  className="p-1 text-rose-500 hover:text-rose-700 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                                >
                                  <X size={14} />
                                </button>
                              </div>
                            ))
                          )}
                        </div>

                        <div className="pt-2 border-t border-gray-100 flex gap-2 max-w-md">
                          <input
                            type="text"
                            placeholder="Contoh: Jaya Melati 3..."
                            value={newTypeInput || ''}
                            onChange={(e) => setNewTypeInput(e.target.value)}
                            className="flex-1 bg-gray-50 border border-gray-150 rounded-xl px-3 py-2 font-bold text-xs outline-none focus:ring-4 focus:ring-hw-green/10 text-gray-700"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              if (!newTypeInput.trim()) return;
                              if ((settings.trainingTypes || []).includes(newTypeInput.trim())) {
                                alert('Jenis pelatihan sudah terdaftar.');
                                return;
                              }
                              setSettings(prev => ({
                                ...prev,
                                trainingTypes: [...(prev.trainingTypes || []), newTypeInput.trim()]
                              }));
                              setNewTypeInput('');
                            }}
                            className="px-3 py-2 bg-hw-green hover:bg-emerald-700 text-white rounded-xl text-xs font-black uppercase tracking-wider transition-all cursor-pointer"
                          >
                            Tambah
                          </button>
                        </div>
                      </div>
                    </div>

                    {/* SAVE BUTTON */}
                    <div className="bg-white p-4 rounded-3xl border border-gray-100 shadow-sm flex justify-end">
                      <button
                        type="button"
                        onClick={() => handleUpdateSettings()}
                        disabled={isSavingSettings}
                        className="px-6 py-3 bg-hw-green hover:bg-emerald-700 text-white rounded-2xl text-xs font-black uppercase tracking-widest transition-all shadow-md shadow-hw-green/10 flex items-center gap-2 cursor-pointer"
                      >
                        {isSavingSettings ? 'Menyimpan...' : 'Simpan Semua Pengaturan Pelatihan'}
                      </button>
                    </div>
                  </div>
                )}
            </div>
          )}

          {/* KEGIATAN TAB */}
          {activeTab === 'kegiatan' && (
            <div className="p-6 md:p-8 space-y-6">
              {/* Header */}
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 bg-gradient-to-r from-hw-dark to-slate-900 p-6 rounded-3xl text-white">
                <div>
                  <div className="flex items-center gap-2">
                    <Calendar className="text-emerald-400" size={20} />
                    <span className="text-[10px] font-black uppercase tracking-widest text-emerald-400">Resmi HW Jateng</span>
                  </div>
                  <h3 className="text-lg font-black font-display mt-0.5">Manajemen Kegiatan HW Jateng</h3>
                  <p className="text-xs text-slate-300">Input dan kelola agenda kegiatan kepanduan wilayah Jawa Tengah</p>
                </div>

                <button
                  onClick={() => handleOpenActivityModal()}
                  className="px-5 py-3 bg-hw-green hover:bg-emerald-700 text-white rounded-2xl text-xs font-black uppercase tracking-wider transition-all shadow-lg shadow-hw-green/20 flex items-center gap-2 cursor-pointer"
                >
                  <Plus size={16} /> Tambah Kegiatan Baru
                </button>
              </div>

              {/* Sub-tab Navigation */}
              <div className="flex border-b border-gray-100 gap-6 text-xs font-black">
                <button
                  onClick={() => setActivitySubTab('kegiatan')}
                  className={`pb-3 transition-colors cursor-pointer border-b-2 ${
                    activitySubTab === 'kegiatan' ? 'border-hw-green text-hw-green' : 'border-transparent text-gray-400 hover:text-gray-600'
                  }`}
                >
                  Daftar Kegiatan ({activitiesList.filter(a => !isOnlyTrainingActivity(a)).length})
                </button>
                <button
                  onClick={() => setActivitySubTab('jenis')}
                  className={`pb-3 transition-colors cursor-pointer border-b-2 ${
                    activitySubTab === 'jenis' ? 'border-hw-green text-hw-green' : 'border-transparent text-gray-400 hover:text-gray-600'
                  }`}
                >
                  Jenis Kegiatan ({activityCategoriesList.length})
                </button>
                <button
                  onClick={() => setActivitySubTab('peserta')}
                  className={`pb-3 transition-colors cursor-pointer border-b-2 ${
                    activitySubTab === 'peserta' ? 'border-hw-green text-hw-green' : 'border-transparent text-gray-400 hover:text-gray-600'
                  }`}
                >
                  Peserta Terdaftar ({activityApplicationsList.length})
                </button>
              </div>

              {/* SUB TAB: JENIS KEGIATAN */}
              {activitySubTab === 'jenis' && (
                <div className="space-y-6">
                  <div className="bg-white p-6 rounded-3xl border border-gray-150 shadow-xs space-y-4">
                    <h4 className="text-sm font-extrabold text-gray-800">Tambah Jenis / Kategori Kegiatan Baru</h4>
                    <p className="text-xs text-gray-500">
                      Jenis kegiatan ini tersimpan secara permanen di Cloud Firestore dan langsung tersedia di seluruh perangkat.
                    </p>
                    <div className="flex gap-2 max-w-md">
                      <input
                        type="text"
                        value={newCategoryInput || ''}
                        onChange={(e) => setNewCategoryInput(e.target.value)}
                        placeholder="Contoh: Rapat HW, Bakti Sosial, Lomba,..."
                        className="flex-1 bg-gray-50 border border-gray-200 rounded-2xl px-4 py-3 text-xs font-bold text-gray-800 outline-none focus:ring-2 focus:ring-hw-green/20 focus:border-hw-green"
                      />
                      <button
                        type="button"
                        onClick={async () => {
                          if (!newCategoryInput.trim()) return;
                          await sheetsService.saveActivityCategory(newCategoryInput.trim());
                          setNewCategoryInput('');
                        }}
                        className="px-5 py-3 bg-hw-green hover:bg-emerald-700 text-white font-extrabold text-xs rounded-2xl transition-all shadow-md shadow-hw-green/20 flex items-center gap-1.5 cursor-pointer shrink-0"
                      >
                        <Plus size={16} /> Tambah
                      </button>
                    </div>
                  </div>

                  <div className="bg-white p-6 rounded-3xl border border-gray-150 shadow-xs space-y-4">
                    <h4 className="text-sm font-extrabold text-gray-800">Daftar Jenis Kegiatan Terdaftar ({activityCategoriesList.length})</h4>
                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                      {activityCategoriesList.map((cat, idx) => (
                        <div key={idx} className="flex items-center justify-between p-3.5 bg-gray-50 rounded-2xl border border-gray-200">
                          <span className="text-xs font-black text-gray-800">{cat}</span>
                          <button
                            type="button"
                            onClick={async () => {
                              if (window.confirm(`Hapus jenis kegiatan "${cat}"?`)) {
                                await sheetsService.deleteActivityCategory(cat);
                              }
                            }}
                            className="p-1.5 text-rose-500 hover:text-rose-700 hover:bg-rose-50 rounded-xl transition-colors cursor-pointer"
                            title="Hapus jenis kegiatan"
                          >
                            <Trash2 size={16} />
                          </button>
                        </div>
                      ))}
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
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {activitiesList.filter(a => !isOnlyTrainingActivity(a)).map((act) => {
                        const isExt = isExternalRegistration(act);
                        const extLinks = getExternalLinks(act);
                        return (
                          <div key={act.id} className="bg-white rounded-3xl border border-gray-150 overflow-hidden shadow-xs hover:shadow-md transition-all flex flex-col justify-between">
                            <div>
                              <div className="relative h-40 bg-gray-100 overflow-hidden">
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

                              <div className="p-5 space-y-3">
                                <div>
                                  <h4 className="font-display font-black text-sm text-gray-900 leading-snug">{act.namaKegiatan}</h4>
                                  <p className="text-xs text-gray-500 line-clamp-2 mt-1">{act.deskripsi}</p>
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px] font-bold text-gray-600 bg-gray-50 p-3 rounded-2xl border border-gray-100">
                                  <div className="break-words leading-snug">📅 {act.tanggal}</div>
                                  <div className="break-words leading-snug">📍 {act.lokasi}</div>
                                  <div className="break-words leading-snug">💰 {act.biaya || 'Gratis'}</div>
                                  <div className="break-words leading-snug">👥 {act.kuota || 'Terbuka'}</div>
                                </div>
                              </div>
                            </div>

                            <div className="p-4 bg-gray-50 border-t border-gray-100 flex flex-wrap items-center justify-between gap-2">
                              {!isExt ? (
                                <button
                                  onClick={() => {
                                    setSelectedActivityForParticipants(act.id);
                                    setActivitySubTab('peserta');
                                  }}
                                  className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-xs transition-all cursor-pointer"
                                  title="Lihat pendaftar kegiatan ini"
                                >
                                  <Users size={14} /> Cek Peserta ({activityParticipantCountMap[act.id] || 0})
                                </button>
                              ) : (
                                <div className="flex items-center gap-1.5 text-xs text-purple-800 font-bold bg-purple-50 px-3 py-1.5 rounded-xl border border-purple-100">
                                  <ExternalLink size={13} className="text-purple-600" />
                                  <span>{extLinks.length} Tautan Eksternal</span>
                                </div>
                              )}
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <button
                                  type="button"
                                  onClick={() => handlePreviewActivity(act)}
                                  className="px-3 py-2 bg-emerald-50 border border-emerald-200 text-emerald-700 hover:bg-emerald-100 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors shadow-2xs"
                                  title="Preview Tampilan Lengkap Kegiatan"
                                >
                                  <Eye size={14} /> Preview
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleOpenActivityModal(act)}
                                  className="px-3 py-2 bg-white border border-gray-200 text-gray-700 hover:bg-gray-100 rounded-xl text-xs font-bold flex items-center gap-1 cursor-pointer"
                                >
                                  <Edit size={14} /> Edit
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteActivity(act.id, act.namaKegiatan || act.title || act.jenisPelatihan)}
                                  className="px-3 py-2 bg-rose-50 border border-rose-100 text-rose-600 hover:bg-rose-100 rounded-xl text-xs font-bold flex items-center gap-1 cursor-pointer"
                                >
                                  <Trash2 size={14} /> Hapus
                                </button>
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
                  {/* Filter & Export Action Bar - Fully Responsive for Mobile, iPad, Laptop, PC */}
                  <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3 bg-gray-50 p-4 rounded-2xl border border-gray-100">
                    <div className="flex flex-col sm:flex-row sm:items-center gap-2 flex-1 min-w-0">
                      <span className="text-xs font-black text-gray-500 uppercase tracking-wider shrink-0">Pilih Kegiatan:</span>
                      <select
                        value={selectedActivityForParticipants || 'semua'}
                        onChange={(e) => setSelectedActivityForParticipants(e.target.value)}
                        className="bg-white border border-gray-200 rounded-xl px-3 py-2 text-xs font-bold text-gray-800 outline-none w-full sm:w-auto focus:ring-2 focus:ring-hw-green/20"
                      >
                        <option value="semua">Semua Kegiatan ({activityApplicationsList.length} Peserta)</option>
                        {activitiesList.map(a => (
                          <option key={a.id} value={a.id}>{a.namaKegiatan}</option>
                        ))}
                      </select>
                    </div>

                    {/* Export & Action Buttons */}
                    <div className="grid grid-cols-2 sm:flex items-center gap-2 shrink-0">
                      <button
                        onClick={() => setIsAddParticipantModalOpen(true)}
                        className="col-span-2 sm:col-span-1 px-3.5 py-2.5 bg-hw-green hover:bg-emerald-700 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 shadow-xs transition-all active:scale-95 cursor-pointer"
                        title="Tambah / Mendaftar Peserta Baru Manual"
                      >
                        <UserPlus size={15} />
                        <span>+ Mendaftar Peserta</span>
                      </button>
                      <button
                        onClick={exportActivityParticipantsToExcel}
                        className="px-3.5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 shadow-xs transition-all active:scale-95 cursor-pointer"
                        title="Export Daftar Hadir ke Excel (CSV)"
                      >
                        <FileSpreadsheet size={15} />
                        <span>Export Excel</span>
                      </button>
                      <button
                        onClick={exportActivityParticipantsToPDF}
                        className="px-3.5 py-2.5 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 shadow-xs transition-all active:scale-95 cursor-pointer"
                        title="Export Daftar Hadir ke PDF"
                      >
                        <FileText size={15} />
                        <span>Export PDF</span>
                      </button>
                    </div>
                  </div>

                  {/* Responsive Container */}
                  <div className="bg-white rounded-3xl border border-gray-150 overflow-hidden shadow-xs">
                    {/* 1. Mobile Card View (Visible on small screens) */}
                    <div className="block md:hidden divide-y divide-gray-100">
                      {paginatedActivityApps.map((app, index) => {
                        const itemIndex = (activityPage - 1) * activityPageSize + index;
                        return (
                          <div key={app.id || index} className="p-4 space-y-2 hover:bg-gray-50/80 transition-colors">
                            <div className="flex items-start justify-between gap-2">
                              <div className="space-y-0.5">
                                <span className="text-[10px] font-black text-emerald-700 uppercase tracking-wider block">#{itemIndex + 1} • {app.namaKegiatan || 'Kegiatan HW'}</span>
                                <h4 className="text-sm font-black text-gray-900">{app.namaLengkap}</h4>
                              </div>
                              <span className="text-[10px] text-gray-400 font-mono shrink-0">
                                {app.tanggalDaftar ? new Date(app.tanggalDaftar).toLocaleDateString('id-ID') : '-'}
                              </span>
                            </div>

                            <div className="grid grid-cols-2 gap-2 text-xs pt-1 border-t border-gray-100">
                              <div>
                                <span className="text-[9px] font-bold text-gray-400 uppercase block">Unsur / Utusan</span>
                                <p className="font-bold text-gray-800">{app.unsur || app.asalKwarda || '-'}</p>
                                {(app.utusan || app.qabilahPtma) && (
                                  <p className="text-[10px] text-emerald-700 font-bold">{app.utusan || app.qabilahPtma}</p>
                                )}
                              </div>

                              <div>
                                <span className="text-[9px] font-bold text-gray-400 uppercase block">Jabatan</span>
                                <p className="font-bold text-gray-800">{app.jabatan || '-'}</p>
                                {app.kategoriUndangan && app.kategoriUndangan !== 'Tidak Ada / Umum' && (
                                  <span className="inline-block text-[9px] bg-emerald-50 text-emerald-800 px-1.5 py-0.5 rounded-md font-extrabold border border-emerald-200 mt-0.5">
                                    {app.kategoriUndangan}
                                  </span>
                                )}
                              </div>
                            </div>

                            <div className="pt-2 flex items-center justify-between text-xs border-t border-gray-100">
                              <span className="font-mono font-bold text-gray-900">{app.noHp || '-'}</span>
                              <div className="flex items-center gap-1.5">
                                <button
                                  onClick={() => handleOpenEditActivityParticipantModal(app)}
                                  className="px-2.5 py-1 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 rounded-lg border border-emerald-200 font-bold text-[10px] uppercase tracking-wider flex items-center gap-1 cursor-pointer"
                                >
                                  <Pencil size={11} /> Edit
                                </button>
                                <button
                                  onClick={() => handleDeleteActivityParticipant(app.id)}
                                  className="px-2.5 py-1 bg-rose-50 hover:bg-rose-100 text-rose-700 rounded-lg border border-rose-200 font-bold text-[10px] uppercase tracking-wider flex items-center gap-1 cursor-pointer"
                                >
                                  <Trash2 size={11} /> Hapus
                                </button>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {/* Desktop Table View */}
                    <div className="hidden md:block overflow-x-auto">
                      <table className="w-full text-left border-collapse min-w-[900px]">
                        <thead>
                          <tr className="bg-gray-50 border-b border-gray-100 text-[10px] font-black uppercase text-gray-400 tracking-wider">
                            <th className="p-4 pl-6 w-12 text-center">No</th>
                            <th className="p-4">Peserta Kegiatan</th>
                            <th className="p-4">Unsur / Utusan</th>
                            <th className="p-4">Jabatan</th>
                            <th className="p-4">Kontak / No WA</th>
                            <th className="p-4 text-center">Status</th>
                            <th className="p-4 text-right pr-6">Tindakan</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-50 text-xs font-semibold text-gray-700">
                          {paginatedActivityApps.map((app: any, index: number) => {
                            const itemIndex = (activityPage - 1) * activityPageSize + index;
                            return (
                              <tr key={app.id || index} className="hover:bg-gray-50/80 transition-colors">
                                <td className="p-4 pl-6 text-center font-bold text-gray-400">
                                  {itemIndex + 1}
                                </td>
                                <td className="p-4">
                                  <div className="flex items-center gap-3">
                                    <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-800 border border-emerald-200 overflow-hidden flex items-center justify-center font-black shrink-0">
                                      {app.photo || app.foto ? (
                                        <img src={app.photo || app.foto} alt="" className="w-full h-full object-cover" />
                                      ) : (
                                        (app.namaLengkap || app.nama || 'P').charAt(0).toUpperCase()
                                      )}
                                    </div>
                                    <div>
                                      <div className="font-bold text-gray-900 leading-snug">{app.namaLengkap || app.nama || 'Peserta Tanpa Nama'}</div>
                                      <div className="text-[10px] text-gray-400 font-mono">{app.nbm ? `NBM: ${app.nbm}` : (app.email || '-')}</div>
                                    </div>
                                  </div>
                                </td>
                                <td className="p-4">
                                  <div className="font-bold text-gray-800">{app.unsur || app.asalKwarda || '-'}</div>
                                  {(app.utusan || app.qabilahPtma) && (
                                    <div className="text-[10px] text-emerald-700 font-bold">{app.utusan || app.qabilahPtma}</div>
                                  )}
                                </td>
                                <td className="p-4">
                                  <div className="font-bold text-gray-800">{app.jabatan || '-'}</div>
                                  {app.kategoriUndangan && app.kategoriUndangan !== 'Tidak Ada / Umum' && (
                                    <span className="inline-block text-[9px] bg-emerald-50 text-emerald-800 px-1.5 py-0.5 rounded-md font-extrabold border border-emerald-200 mt-0.5">
                                      {app.kategoriUndangan}
                                    </span>
                                  )}
                                </td>
                                <td className="p-4">
                                  <div className="font-mono font-bold text-gray-900">{app.noHp || '-'}</div>
                                </td>
                                <td className="p-4 text-center">
                                  <span className="px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-wider bg-emerald-50 text-emerald-800 border border-emerald-200">
                                    {app.status || 'Terdaftar'}
                                  </span>
                                </td>
                                <td className="p-4 text-right pr-6">
                                  <div className="flex items-center justify-end gap-1.5">
                                    <button
                                      onClick={() => handleOpenEditActivityParticipantModal(app)}
                                      className="p-1.5 bg-gray-50 hover:bg-emerald-50 text-gray-600 hover:text-emerald-800 rounded-lg border border-gray-200 transition-colors cursor-pointer"
                                      title="Edit Data Peserta"
                                    >
                                      <Pencil size={13} />
                                    </button>
                                    <button
                                      onClick={() => handleDeleteActivityParticipant(app.id)}
                                      className="p-1.5 bg-gray-50 hover:bg-rose-50 text-gray-600 hover:text-rose-700 rounded-lg border border-gray-200 transition-colors cursor-pointer"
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
                    </div>

                    {/* Pagination */}
                    {totalActivityPages > 1 && (
                      <div className="flex items-center justify-between p-4 border-t border-gray-100 bg-gray-50/50">
                        <div className="text-xs font-bold text-gray-500">
                          Halaman {activityPage} dari {totalActivityPages}
                        </div>
                        <div className="flex items-center gap-1">
                          <button
                            onClick={() => setActivityPage(p => Math.max(1, p - 1))}
                            disabled={activityPage === 1}
                            className="p-2 rounded-xl border border-gray-200 bg-white text-gray-700 disabled:opacity-40 disabled:cursor-not-allowed hover:bg-gray-50 cursor-pointer"
                          >
                            <ChevronLeft size={16} />
                          </button>
                          <span className="px-3 py-1 text-xs font-bold text-gray-700">
                            {activityPage} / {totalActivityPages}
                          </span>
                          <button
                            onClick={() => setActivityPage(p => Math.min(totalActivityPages, p + 1))}
                            disabled={activityPage === totalActivityPages}
                            className="p-2 rounded-xl border border-gray-200 bg-white text-gray-700 disabled:opacity-40 disabled:cursor-not-allowed hover:bg-gray-50 cursor-pointer"
                          >
                            <ChevronRight size={16} />
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* KWARDA & QABILAH PTMA TAB */}
          {activeTab === 'kwarda-ptma' && (
            <div className="p-4 sm:p-6">
              <KwardaPtmaPage />
            </div>
          )}

          {/* AKUN SAYA TAB */}
          {activeTab === 'akun' && (
            <div className="p-4 sm:p-8 max-w-4xl mx-auto">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-5 mb-6 border-b border-gray-100 bg-gradient-to-r from-rose-50 via-pink-50 to-orange-50 -mx-4 -mt-4 sm:-mx-8 sm:-mt-8 p-4 sm:p-6 rounded-t-[2.5rem]">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-rose-500 to-pink-600 text-white flex items-center justify-center font-bold shadow-md shadow-rose-500/20">
                    <UserIcon size={24} />
                  </div>
                  <div>
                    <h3 className="text-base sm:text-lg font-display font-bold text-gray-800">
                      Profil & Akun Saya
                    </h3>
                    <p className="text-xs text-gray-500">
                      Kelola biodata diri, foto, identitas KTA, dan kredensial akun ({user?.namaLengkap || user?.email || 'Pengguna'})
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => navigate('/profile')}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2 bg-white hover:bg-rose-50 text-rose-700 border border-rose-200/80 rounded-xl text-xs font-bold transition-all shadow-xs active:scale-95 cursor-pointer"
                  title="Buka tampilan penuh di halaman profil terpisah"
                >
                  <span>Buka Halaman Penuh</span>
                  <ExternalLink size={14} />
                </button>
              </div>
              <div className="max-w-xl mx-auto">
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
      {viewingTestApp && (
        <TestSubmissionViewerModal
          isOpen={true}
          onClose={() => setViewingTestApp(null)}
          application={viewingTestApp}
          questions={Array.isArray(settings?.trainingQuestions) && settings.trainingQuestions.length > 0 ? settings.trainingQuestions : DEFAULT_50_QUESTIONS}
          onUpdateApplication={(updatedApp) => {
            setTrainingApps(prev => {
              const updated = prev.map(a => a.id === updatedApp.id ? updatedApp : a);
              safeStorageSet('training_applications', consolidateTrainingApplications(updated));
              return updated;
            });
            setViewingTestApp(updatedApp);
          }}
        />
      )}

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
                    placeholder="Ketik nama atau NBM anggota..."
                    value={addParticipantSearchQuery}
                    onChange={(e) => setAddParticipantSearchQuery(e.target.value)}
                    className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-xl text-xs font-medium mb-2"
                  />
                  <div className="max-h-40 overflow-y-auto border border-gray-200 rounded-xl divide-y divide-gray-100">
                    {members
                      .filter((m: any) => {
                        const q = safeLower(addParticipantSearchQuery).trim();
                        const name = safeLower(m.namaLengkap || m.nama);
                        const nbm = safeLower(m.nomorKTA || m.ktaNumber || m.nbm);
                        return !q || name.includes(q) || nbm.includes(q);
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
                              nbm: m.nomorKTA || m.ktaNumber || m.nbm || '',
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
                            <div className="text-[10px] text-gray-400">{m.nomorKTA || m.nbm || m.email}</div>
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
                  <label className="text-xs font-bold text-gray-700 block mb-1">NBM / Nomor KTA</label>
                  <input
                    type="text"
                    value={addParticipantForm.nbm}
                    onChange={(e) => setAddParticipantForm(f => ({ ...f, nbm: e.target.value }))}
                    className="w-full p-2 bg-gray-50 border border-gray-200 rounded-xl text-xs"
                    placeholder="NBM"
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
                  <label className="text-xs font-bold text-gray-700 block mb-1">Jenjang Pelatihan</label>
                  <select
                    value={addParticipantForm.pelatihanAkanDiikuti}
                    onChange={(e) => setAddParticipantForm(f => ({ ...f, pelatihanAkanDiikuti: e.target.value }))}
                    className="w-full p-2 bg-gray-50 border border-gray-200 rounded-xl text-xs font-bold"
                  >
                    <option value="Jati 1">Jaya Melati 1 (Jati 1)</option>
                    <option value="Jati 2">Jaya Melati 2 (Jati 2)</option>
                    <option value="Jari 1">Jaya Pandu Mandiri 1 (Jari 1)</option>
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
      {isEditTrainingModalOpen && editingTrainingApp && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <form onSubmit={handleSaveEditTraining} className="bg-white rounded-3xl max-w-lg w-full p-6 shadow-2xl border border-gray-100 space-y-4 my-8">
            <div className="flex items-center justify-between border-b border-gray-100 pb-3">
              <h3 className="text-base font-black text-gray-900 flex items-center gap-2">
                <Pencil size={18} className="text-emerald-700" />
                Edit Data Peserta Pelatihan
              </h3>
              <button type="button" onClick={() => setIsEditTrainingModalOpen(false)} className="p-1 rounded-lg text-gray-400 hover:text-gray-700 cursor-pointer">
                <X size={18} />
              </button>
            </div>

            <div className="space-y-3 max-h-[60vh] overflow-y-auto pr-1">
              <div>
                <label className="text-xs font-bold text-gray-700 block mb-1">Nama Peserta</label>
                <input
                  type="text"
                  value={editingTrainingApp.nama || editingTrainingApp.namaLengkap || ''}
                  onChange={(e) => setEditingTrainingApp((prev: any) => ({ ...prev, nama: e.target.value, namaLengkap: e.target.value }))}
                  className="w-full p-2 bg-gray-50 border border-gray-200 rounded-xl text-xs font-bold"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-bold text-gray-700 block mb-1">NBM</label>
                  <input
                    type="text"
                    value={editingTrainingApp.nbm || ''}
                    onChange={(e) => setEditingTrainingApp((prev: any) => ({ ...prev, nbm: e.target.value }))}
                    className="w-full p-2 bg-gray-50 border border-gray-200 rounded-xl text-xs"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-gray-700 block mb-1">No WhatsApp</label>
                  <input
                    type="text"
                    value={editingTrainingApp.noWa || ''}
                    onChange={(e) => setEditingTrainingApp((prev: any) => ({ ...prev, noWa: e.target.value }))}
                    className="w-full p-2 bg-gray-50 border border-gray-200 rounded-xl text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-bold text-gray-700 block mb-1">Nilai Pre-Test</label>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    value={editingTrainingApp.preTestScore ?? ''}
                    onChange={(e) => setEditingTrainingApp((prev: any) => ({ ...prev, preTestScore: e.target.value }))}
                    className="w-full p-2 bg-gray-50 border border-gray-200 rounded-xl text-xs"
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
                    className="w-full p-2 bg-gray-50 border border-gray-200 rounded-xl text-xs"
                    placeholder="0-100"
                  />
                </div>
              </div>

              <div>
                <label className="text-xs font-bold text-gray-700 block mb-1">Status Kelulusan</label>
                <select
                  value={editingTrainingApp.statusKelulusan || 'Lulus'}
                  onChange={(e) => setEditingTrainingApp((prev: any) => ({ ...prev, statusKelulusan: e.target.value }))}
                  className="w-full p-2 bg-gray-50 border border-gray-200 rounded-xl text-xs font-bold"
                >
                  <option value="Lulus">Lulus</option>
                  <option value="Lulus Bersyarat">Lulus Bersyarat</option>
                  <option value="Tidak Lulus">Tidak Lulus</option>
                  <option value="Proses">Proses</option>
                </select>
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
      )}

      {/* 5. EDIT ACTIVITY PARTICIPANT MODAL */}
      {isEditActivityParticipantModalOpen && editingActivityParticipant && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <form onSubmit={handleSaveActivityParticipant} className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-gray-100 space-y-4">
            <div className="flex items-center justify-between border-b border-gray-100 pb-3">
              <h3 className="text-base font-black text-gray-900 flex items-center gap-2">
                <Pencil size={18} className="text-emerald-700" />
                Edit Peserta Kegiatan
              </h3>
              <button type="button" onClick={() => setIsEditActivityParticipantModalOpen(false)} className="p-1 rounded-lg text-gray-400 hover:text-gray-700 cursor-pointer">
                <X size={18} />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="text-xs font-bold text-gray-700 block mb-1">Nama Peserta</label>
                <input
                  type="text"
                  value={editingActivityParticipant.nama || editingActivityParticipant.namaLengkap || ''}
                  onChange={(e) => setEditingActivityParticipant((prev: any) => ({ ...prev, nama: e.target.value, namaLengkap: e.target.value }))}
                  className="w-full p-2 bg-gray-50 border border-gray-200 rounded-xl text-xs font-bold"
                />
              </div>

              <div>
                <label className="text-xs font-bold text-gray-700 block mb-1">No WhatsApp</label>
                <input
                  type="text"
                  value={editingActivityParticipant.noHp || ''}
                  onChange={(e) => setEditingActivityParticipant((prev: any) => ({ ...prev, noHp: e.target.value }))}
                  className="w-full p-2 bg-gray-50 border border-gray-200 rounded-xl text-xs"
                />
              </div>

              <div>
                <label className="text-xs font-bold text-gray-700 block mb-1">Unsur / Utusan</label>
                <input
                  type="text"
                  value={editingActivityParticipant.unsur || editingActivityParticipant.asalKwarda || ''}
                  onChange={(e) => setEditingActivityParticipant((prev: any) => ({ ...prev, unsur: e.target.value }))}
                  className="w-full p-2 bg-gray-50 border border-gray-200 rounded-xl text-xs"
                />
              </div>

              <div>
                <label className="text-xs font-bold text-gray-700 block mb-1">Jabatan</label>
                <input
                  type="text"
                  value={editingActivityParticipant.jabatan || ''}
                  onChange={(e) => setEditingActivityParticipant((prev: any) => ({ ...prev, jabatan: e.target.value }))}
                  className="w-full p-2 bg-gray-50 border border-gray-200 rounded-xl text-xs"
                />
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
                className="px-5 py-2 bg-emerald-800 hover:bg-emerald-900 text-white rounded-xl text-xs font-black uppercase flex items-center gap-1.5 cursor-pointer"
              >
                <Save size={14} /> Simpan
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

      {/* 7. KTA REJECT MODAL */}
      {isRejectModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-gray-100 space-y-4">
            <h3 className="text-base font-black text-rose-700 flex items-center gap-2">
              <AlertCircle size={18} />
              Tolak Pengajuan KTA
            </h3>
            <div>
              <label className="text-xs font-bold text-gray-700 block mb-1">Alasan Penolakan</label>
              <textarea
                rows={3}
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                placeholder="Masukkan alasan penolakan..."
                className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-xl text-xs font-medium"
              />
            </div>
            <div className="flex items-center justify-end gap-2 pt-2 border-t border-gray-100">
              <button
                onClick={() => setIsRejectModalOpen(false)}
                className="px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-xl text-xs font-bold uppercase cursor-pointer"
              >
                Batal
              </button>
              <button
                onClick={handleRejectKTA}
                className="px-5 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-black uppercase cursor-pointer"
              >
                Tolak KTA
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 8. EDIT & REVISI KTA MODAL */}
      {isEditKtaModalOpen && editingKtaApp && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl max-w-4xl w-full p-4 sm:p-6 shadow-2xl border border-gray-100 flex flex-col max-h-[92vh] my-auto space-y-4">
            {/* Header */}
            <div className="flex items-center justify-between border-b border-gray-100 pb-3 shrink-0">
              <div className="min-w-0 pr-2">
                <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 bg-indigo-50 text-indigo-700 border border-indigo-200/80 rounded-full text-[10px] font-black uppercase tracking-wider mb-1">
                  <Pencil size={11} />
                  <span>Revisi Data KTA Anggota</span>
                </div>
                <h3 className="text-base sm:text-lg font-black text-gray-900 truncate">
                  Edit & Revisi Data KTA: {editingKtaApp.nama || editingKtaApp.namaLengkap || 'Anggota'}
                </h3>
                <p className="text-xs text-gray-500 font-medium">
                  Perbaiki kesalahan penulisan identitas, nomor KTA, tingkatan, atau pas foto anggota agar sesuai pada kartu KTA.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsEditKtaModalOpen(false)}
                className="p-2 rounded-xl text-gray-400 hover:text-gray-700 hover:bg-gray-100 transition-colors cursor-pointer shrink-0"
                aria-label="Tutup"
              >
                <X size={20} />
              </button>
            </div>

            {/* Hidden Photo Input */}
            <input
              type="file"
              ref={ktaPhotoInputRef}
              onChange={handleKtaPhotoChange}
              accept="image/*"
              className="hidden"
            />

            {/* Modal Body - 2 Columns (Form on left, Live Card Preview on right) */}
            <div className="overflow-y-auto pr-1 grid grid-cols-1 lg:grid-cols-12 gap-5 max-h-[65vh] scrollbar-thin">
              {/* Left Column: Form Sections (7 cols) */}
              <form id="edit-kta-form" onSubmit={handleSaveEditKTA} className="lg:col-span-7 space-y-4">
                {/* SEKSI 1: Nomor KTA & Status */}
                <div className="bg-gray-50/70 p-3.5 rounded-2xl border border-gray-200/70 space-y-3">
                  <div className="flex items-center gap-1.5 text-xs font-black text-gray-800 uppercase tracking-wider">
                    <CreditCard size={14} className="text-hw-green" />
                    <span>1. Informasi Kartu & Status KTA</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="text-[11px] font-bold text-gray-700 block mb-1">
                        Nomor KTA <span className="text-rose-500">*</span>
                      </label>
                      <input
                        type="text"
                        value={editingKtaApp.ktaNumber || editingKtaApp.nomorKTA || ''}
                        onChange={(e) => setEditingKtaApp((p: any) => ({ ...p, ktaNumber: e.target.value, nomorKTA: e.target.value }))}
                        placeholder="Contoh: 11.02.0027"
                        className="w-full p-2 bg-white border border-gray-200 rounded-xl text-xs font-mono font-bold text-gray-800 focus:ring-2 focus:ring-hw-green/20 focus:border-hw-green outline-none"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] font-bold text-gray-700 block mb-1">Status KTA</label>
                      <select
                        value={editingKtaApp.status || 'approved'}
                        onChange={(e) => setEditingKtaApp((p: any) => ({ ...p, status: e.target.value }))}
                        className="w-full p-2 bg-white border border-gray-200 rounded-xl text-xs font-bold text-gray-800 focus:ring-2 focus:ring-hw-green/20 focus:border-hw-green outline-none cursor-pointer"
                      >
                        <option value="approved">Resmi Aktif (Disetujui)</option>
                        <option value="pending">Menunggu Verifikasi</option>
                        <option value="rejected">Ditolak / Perlu Revisi</option>
                      </select>
                    </div>
                    <div>
                      <label className="text-[11px] font-bold text-gray-700 block mb-1">Jenis KTA</label>
                      <select
                        value={editingKtaApp.jenisKta || 'Digital'}
                        onChange={(e) => setEditingKtaApp((p: any) => ({ ...p, jenisKta: e.target.value }))}
                        className="w-full p-2 bg-white border border-gray-200 rounded-xl text-xs font-bold text-gray-800 focus:ring-2 focus:ring-hw-green/20 focus:border-hw-green outline-none cursor-pointer"
                      >
                        <option value="Digital">Digital (Elektronik)</option>
                        <option value="Fisik">Fisik (Cetak)</option>
                      </select>
                    </div>
                    <div>
                      <label className="text-[11px] font-bold text-gray-700 block mb-1">NBM (Nomor Baku Muhammadiyah)</label>
                      <input
                        type="text"
                        value={editingKtaApp.nbm || ''}
                        onChange={(e) => setEditingKtaApp((p: any) => ({ ...p, nbm: e.target.value }))}
                        placeholder="Nomor NBM jika ada"
                        className="w-full p-2 bg-white border border-gray-200 rounded-xl text-xs font-mono font-medium text-gray-800 focus:ring-2 focus:ring-hw-green/20 focus:border-hw-green outline-none"
                      />
                    </div>
                  </div>
                </div>

                {/* SEKSI 2: Identitas Anggota */}
                <div className="bg-gray-50/70 p-3.5 rounded-2xl border border-gray-200/70 space-y-3">
                  <div className="flex items-center gap-1.5 text-xs font-black text-gray-800 uppercase tracking-wider">
                    <UserIcon size={14} className="text-hw-green" />
                    <span>2. Data Identitas Pribadi</span>
                  </div>
                  <div>
                    <label className="text-[11px] font-bold text-gray-700 block mb-1">
                      Nama Lengkap <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      value={editingKtaApp.nama || editingKtaApp.namaLengkap || ''}
                      onChange={(e) => setEditingKtaApp((p: any) => ({ ...p, nama: e.target.value, namaLengkap: e.target.value }))}
                      placeholder="Nama lengkap anggota sesuai identitas"
                      className="w-full p-2 bg-white border border-gray-200 rounded-xl text-xs font-bold text-gray-800 focus:ring-2 focus:ring-hw-green/20 focus:border-hw-green outline-none uppercase"
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="text-[11px] font-bold text-gray-700 block mb-1">Tempat Lahir</label>
                      <input
                        type="text"
                        value={editingKtaApp.tempatLahir || ''}
                        onChange={(e) => setEditingKtaApp((p: any) => ({ ...p, tempatLahir: e.target.value }))}
                        placeholder="Contoh: Semarang"
                        className="w-full p-2 bg-white border border-gray-200 rounded-xl text-xs font-medium text-gray-800 focus:ring-2 focus:ring-hw-green/20 focus:border-hw-green outline-none"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] font-bold text-gray-700 block mb-1">Tanggal Lahir</label>
                      <input
                        type="date"
                        value={normalizeDateForInput(editingKtaApp.tanggalLahir || '')}
                        onChange={(e) => setEditingKtaApp((p: any) => ({ ...p, tanggalLahir: e.target.value }))}
                        className="w-full p-2 bg-white border border-gray-200 rounded-xl text-xs font-medium text-gray-800 focus:ring-2 focus:ring-hw-green/20 focus:border-hw-green outline-none"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] font-bold text-gray-700 block mb-1">Jenis Kelamin</label>
                      <select
                        value={editingKtaApp.jenisKelamin || 'Laki-laki'}
                        onChange={(e) => setEditingKtaApp((p: any) => ({ ...p, jenisKelamin: e.target.value }))}
                        className="w-full p-2 bg-white border border-gray-200 rounded-xl text-xs font-bold text-gray-800 focus:ring-2 focus:ring-hw-green/20 focus:border-hw-green outline-none cursor-pointer"
                      >
                        <option value="Laki-laki">Laki-laki</option>
                        <option value="Perempuan">Perempuan</option>
                      </select>
                    </div>
                  </div>
                </div>

                {/* SEKSI 3: Asal Wilayah & Kepanduan */}
                <div className="bg-gray-50/70 p-3.5 rounded-2xl border border-gray-200/70 space-y-3">
                  <div className="flex items-center gap-1.5 text-xs font-black text-gray-800 uppercase tracking-wider">
                    <MapPin size={14} className="text-hw-green" />
                    <span>3. Struktur Wilayah & Tingkatan HW</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="text-[11px] font-bold text-gray-700 block mb-1">
                        Asal Kwarda / Qabilah PTMA <span className="text-rose-500">*</span>
                      </label>
                      <select
                        value={editingKtaApp.asalDaerah || editingKtaApp.asalKwarda || ''}
                        onChange={(e) => setEditingKtaApp((p: any) => ({ ...p, asalDaerah: e.target.value, asalKwarda: e.target.value }))}
                        className="w-full p-2 bg-white border border-gray-200 rounded-xl text-xs font-bold text-gray-800 focus:ring-2 focus:ring-hw-green/20 focus:border-hw-green outline-none cursor-pointer"
                      >
                        <option value="">-- Pilih Kwarda / Qabilah --</option>
                        <optgroup label="1. Kwarda (Kabupaten / Kota)">
                          {KWARDA_QABILAH_JATENG.slice(0, 35).map(k => (
                            <option key={k.code} value={k.name}>
                              {parseInt(k.code, 10)}. {k.name}
                            </option>
                          ))}
                        </optgroup>
                        <optgroup label="2. Qabilah PTMA">
                          {KWARDA_QABILAH_JATENG.slice(35).map(q => (
                            <option key={q.code} value={q.name}>
                              {parseInt(q.code, 10)}. {q.name}
                            </option>
                          ))}
                        </optgroup>
                      </select>
                    </div>
                    <div>
                      <label className="text-[11px] font-bold text-gray-700 block mb-1">Tingkatan Pandu</label>
                      <select
                        value={editingKtaApp.tingkatan || editingKtaApp.golongan || 'Pandu Pengenal'}
                        onChange={(e) => setEditingKtaApp((p: any) => ({ ...p, tingkatan: e.target.value, golongan: e.target.value }))}
                        className="w-full p-2 bg-white border border-gray-200 rounded-xl text-xs font-bold text-gray-800 focus:ring-2 focus:ring-hw-green/20 focus:border-hw-green outline-none cursor-pointer"
                      >
                        <option value="Pandu Athfal">Pandu Athfal</option>
                        <option value="Pandu Pengenal">Pandu Pengenal</option>
                        <option value="Pandu Penghela">Pandu Penghela</option>
                        <option value="Pandu Penuntun">Pandu Penuntun</option>
                        <option value="Pembina">Pembina</option>
                        <option value="Anggota Dewasa">Anggota Dewasa</option>
                        <option value="Pelatih">Pelatih</option>
                      </select>
                    </div>
                  </div>
                  <div>
                    <label className="text-[11px] font-bold text-gray-700 block mb-1">
                      Qabilah / Pangkalan / Satuan
                    </label>
                    <input
                      type="text"
                      value={editingKtaApp.qabilah || ''}
                      onChange={(e) => setEditingKtaApp((p: any) => ({ ...p, qabilah: e.target.value }))}
                      placeholder="Contoh: SMP Muhammadiyah 1 / Kafilah Penuntun UMS"
                      className="w-full p-2 bg-white border border-gray-200 rounded-xl text-xs font-medium text-gray-800 focus:ring-2 focus:ring-hw-green/20 focus:border-hw-green outline-none"
                    />
                  </div>
                </div>

                {/* SEKSI 4: Alamat & Kontak */}
                <div className="bg-gray-50/70 p-3.5 rounded-2xl border border-gray-200/70 space-y-3">
                  <div className="flex items-center gap-1.5 text-xs font-black text-gray-800 uppercase tracking-wider">
                    <Phone size={14} className="text-hw-green" />
                    <span>4. Alamat & Informasi Kontak</span>
                  </div>
                  <div>
                    <label className="text-[11px] font-bold text-gray-700 block mb-1">Alamat Lengkap (Tertera di Kartu)</label>
                    <textarea
                      rows={2}
                      value={editingKtaApp.alamat || ''}
                      onChange={(e) => setEditingKtaApp((p: any) => ({ ...p, alamat: e.target.value }))}
                      placeholder="Alamat domisili/tempat tinggal anggota"
                      className="w-full p-2 bg-white border border-gray-200 rounded-xl text-xs font-medium text-gray-800 focus:ring-2 focus:ring-hw-green/20 focus:border-hw-green outline-none"
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="text-[11px] font-bold text-gray-700 block mb-1">No. WhatsApp / HP</label>
                      <input
                        type="text"
                        value={editingKtaApp.noWa || editingKtaApp.noHp || ''}
                        onChange={(e) => setEditingKtaApp((p: any) => ({ ...p, noWa: e.target.value, noHp: e.target.value }))}
                        placeholder="Contoh: 08123456789"
                        className="w-full p-2 bg-white border border-gray-200 rounded-xl text-xs font-mono font-medium text-gray-800 focus:ring-2 focus:ring-hw-green/20 focus:border-hw-green outline-none"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] font-bold text-gray-700 block mb-1">Email Terdaftar</label>
                      <input
                        type="email"
                        value={editingKtaApp.email || ''}
                        onChange={(e) => setEditingKtaApp((p: any) => ({ ...p, email: e.target.value }))}
                        placeholder="email@contoh.com"
                        className="w-full p-2 bg-white border border-gray-200 rounded-xl text-xs font-medium text-gray-800 focus:ring-2 focus:ring-hw-green/20 focus:border-hw-green outline-none"
                      />
                    </div>
                  </div>
                </div>

                {/* SEKSI 5: Pas Foto KTA */}
                <div className="bg-gray-50/70 p-3.5 rounded-2xl border border-gray-200/70 space-y-3">
                  <div className="flex items-center gap-1.5 text-xs font-black text-gray-800 uppercase tracking-wider">
                    <Camera size={14} className="text-hw-green" />
                    <span>5. Pas Foto Anggota (KTA)</span>
                  </div>
                  <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3">
                    <div className="w-16 h-20 bg-gray-100 rounded-xl border border-gray-300 overflow-hidden shrink-0 shadow-2xs flex items-center justify-center">
                      {editingKtaApp.photo || editingKtaApp.foto ? (
                        <img
                          src={editingKtaApp.photo || editingKtaApp.foto}
                          alt="Pas Foto KTA"
                          className="w-full h-full object-cover"
                          referrerPolicy="no-referrer"
                        />
                      ) : (
                        <UserIcon size={24} className="text-gray-400" />
                      )}
                    </div>
                    <div className="space-y-2 flex-1 w-full">
                      <div className="flex items-center gap-2 flex-wrap">
                        <button
                          type="button"
                          onClick={() => ktaPhotoInputRef.current?.click()}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-hw-green hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition-all cursor-pointer active:scale-95 shadow-2xs"
                        >
                          <Upload size={13} />
                          <span>Unggah / Ganti Foto</span>
                        </button>
                        {(editingKtaApp.photo || editingKtaApp.foto) && (
                          <button
                            type="button"
                            onClick={() => setEditingKtaApp((p: any) => ({ ...p, photo: '', foto: '' }))}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 rounded-xl text-xs font-bold transition-all cursor-pointer active:scale-95"
                          >
                            <Trash2 size={12} />
                            <span>Hapus Foto</span>
                          </button>
                        )}
                      </div>
                      <p className="text-[10px] text-gray-400">
                        Gunakan pas foto berseragam Hizbul Wathan dengan rasio 3:4 atau 4:6 (Maks. 10MB, dikompres otomatis).
                      </p>
                    </div>
                  </div>
                </div>

                {/* SEKSI 6: Role & Hak Akses (Akses Materi & Pelatihan Saling Sinkron) */}
                <div className="bg-emerald-50/60 p-3.5 rounded-2xl border border-emerald-200/80 space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1.5 text-xs font-black text-emerald-900 uppercase tracking-wider">
                      <Shield size={14} className="text-emerald-700" />
                      <span>Role & Hak Akses Materi (Saling Sinkron)</span>
                    </div>
                    <span className="text-[10px] font-bold text-emerald-700 bg-emerald-100/90 px-2 py-0.5 rounded-md border border-emerald-200">
                      Otomatis Sinkron
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="text-[11px] font-bold text-gray-700 block mb-1">
                        Role Utama (Tampilan & Akses Utama)
                      </label>
                      <select
                        value={editingKtaApp.role || 'umum'}
                        onChange={(e) => {
                          const newPrimaryRole = e.target.value;
                          const currentRoles = Array.isArray(editingKtaApp.roles) ? editingKtaApp.roles : [editingKtaApp.role || 'umum'];
                          const updatedRoles = Array.from(new Set([...currentRoles, newPrimaryRole]));
                          const synced = syncRolesAndPelatihan(updatedRoles, editingKtaApp.pelatihan || [], newPrimaryRole, true);
                          setEditingKtaApp((p: any) => ({
                            ...p,
                            role: synced.primaryRole,
                            roles: synced.roles,
                            pelatihan: synced.pelatihan
                          }));
                        }}
                        className="w-full p-2 bg-white border border-emerald-200 rounded-xl text-xs font-bold text-gray-800 focus:ring-2 focus:ring-emerald-300 outline-none"
                      >
                        {ROLE_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="text-[11px] font-bold text-gray-700 block mb-1">
                        Golongan / Tingkatan HW
                      </label>
                      <select
                        value={editingKtaApp.tingkatan || editingKtaApp.golongan || 'Pandu Pengenal'}
                        onChange={(e) => setEditingKtaApp((p: any) => ({ ...p, tingkatan: e.target.value, golongan: e.target.value }))}
                        className="w-full p-2 bg-white border border-gray-200 rounded-xl text-xs font-bold text-gray-800 focus:ring-2 focus:ring-emerald-300 outline-none"
                      >
                        <option value="Pandu Athfal">Pandu Athfal</option>
                        <option value="Pandu Pengenal">Pandu Pengenal</option>
                        <option value="Pandu Penghela">Pandu Penghela</option>
                        <option value="Pandu Penuntun">Pandu Penuntun</option>
                        <option value="Pelatih">Pelatih</option>
                        <option value="Pembina">Pembina</option>
                        <option value="Dewasa">Dewasa / Pimpinan</option>
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="text-[11px] font-bold text-gray-700 block mb-1.5">
                      Pilihan Hak Akses & Kualifikasi (Multi-Role):
                    </label>
                    <div className="flex flex-wrap gap-1.5">
                      {ROLE_OPTIONS.map((opt) => {
                        const isChecked = Array.isArray(editingKtaApp.roles)
                          ? editingKtaApp.roles.includes(opt.value)
                          : editingKtaApp.role === opt.value;
                        return (
                          <button
                            type="button"
                            key={opt.value}
                            onClick={() => {
                              const currentRoles = Array.isArray(editingKtaApp.roles) ? [...editingKtaApp.roles] : [editingKtaApp.role || 'umum'];
                              let nextRoles: string[];
                              if (isChecked) {
                                nextRoles = currentRoles.filter(r => r !== opt.value);
                                if (nextRoles.length === 0) nextRoles = ['umum'];
                              } else {
                                nextRoles = Array.from(new Set([...currentRoles, opt.value]));
                              }
                              const synced = syncRolesAndPelatihan(nextRoles, editingKtaApp.pelatihan || [], editingKtaApp.role, true);
                              setEditingKtaApp((p: any) => ({
                                ...p,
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
                      {['umum', ...(Array.isArray(editingKtaApp.roles) ? editingKtaApp.roles : [editingKtaApp.role || 'umum'])].filter((v, i, a) => a.indexOf(v) === i).map(r => (
                        <span key={r} className="bg-emerald-50 text-emerald-800 border border-emerald-200 px-1.5 py-0.5 rounded font-bold uppercase tracking-wider text-[9px]">
                          {ROLE_LABELS[r] || r}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>

                {/* SEKSI 7: Catatan Revisi / Keterangan Penolakan */}
                {editingKtaApp.status === 'rejected' && (
                  <div className="bg-rose-50/70 p-3.5 rounded-2xl border border-rose-200/80 space-y-2">
                    <div className="flex items-center gap-1.5 text-xs font-black text-rose-700 uppercase tracking-wider">
                      <AlertCircle size={14} />
                      <span>Alasan Penolakan / Catatan Revisi</span>
                    </div>
                    <textarea
                      rows={2}
                      value={editingKtaApp.remark || editingKtaApp.rejectionReason || ''}
                      onChange={(e) => setEditingKtaApp((p: any) => ({ ...p, remark: e.target.value, rejectionReason: e.target.value }))}
                      placeholder="Masukkan catatan perbaikan yang perlu diperbaiki anggota..."
                      className="w-full p-2 bg-white border border-rose-200 rounded-xl text-xs font-medium text-gray-800 focus:ring-2 focus:ring-rose-200 focus:border-rose-400 outline-none"
                    />
                  </div>
                )}
              </form>

              {/* Right Column: Live Real-time Card Preview (5 cols) */}
              <div className="lg:col-span-5 bg-stone-900 rounded-2xl p-4 flex flex-col items-center justify-between gap-4 border border-stone-800 shadow-inner">
                <div className="w-full flex items-center justify-between border-b border-stone-800 pb-2">
                  <div className="flex items-center gap-1.5 text-xs font-black text-emerald-400 uppercase tracking-wider">
                    <Sparkles size={13} />
                    <span>Live Pratinjau KTA</span>
                  </div>
                  <div className="flex items-center gap-1 bg-stone-800 p-1 rounded-xl">
                    <button
                      type="button"
                      onClick={() => setEditModalSide('front')}
                      className={`px-2 py-1 rounded-lg text-[10px] font-black uppercase tracking-wider transition-all cursor-pointer ${
                        editModalSide === 'front'
                          ? 'bg-emerald-600 text-white shadow-2xs'
                          : 'text-stone-400 hover:text-white'
                      }`}
                    >
                      Depan
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditModalSide('back')}
                      className={`px-2 py-1 rounded-lg text-[10px] font-black uppercase tracking-wider transition-all cursor-pointer ${
                        editModalSide === 'back'
                          ? 'bg-emerald-600 text-white shadow-2xs'
                          : 'text-stone-400 hover:text-white'
                      }`}
                    >
                      Belakang
                    </button>
                  </div>
                </div>

                {/* Card Container */}
                <div className="w-full flex items-center justify-center py-2 overflow-hidden">
                  <div className="scale-[0.8] sm:scale-[0.85] origin-center shadow-2xl rounded-2xl overflow-hidden">
                    <KTACard
                      side={editModalSide}
                      application={editingKtaApp}
                      settings={settings}
                    />
                  </div>
                </div>

                <div className="w-full bg-stone-800/80 p-2.5 rounded-xl border border-stone-700/50 text-center">
                  <p className="text-[10px] text-stone-400 font-medium">
                    Pratinjau kartu KTA otomatis diperbarui seketika mengikuti data yang Anda ketik pada formulir.
                  </p>
                </div>
              </div>
            </div>

            {/* Modal Footer */}
            <div className="flex items-center justify-between pt-3 border-t border-gray-100 shrink-0">
              <button
                type="button"
                onClick={() => setIsEditKtaModalOpen(false)}
                className="px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-xl text-xs font-bold uppercase transition-all cursor-pointer active:scale-95"
              >
                Batal
              </button>
              <button
                type="submit"
                form="edit-kta-form"
                className="inline-flex items-center gap-1.5 px-6 py-2.5 bg-hw-green hover:bg-emerald-800 text-white rounded-xl text-xs font-black uppercase tracking-wider transition-all shadow-md cursor-pointer active:scale-95"
              >
                <Save size={14} />
                <span>Simpan Revisi KTA</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 9. VIEW KTA MODAL */}
      {isViewKtaModalOpen && viewingKtaApp && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl max-w-lg w-full p-4 sm:p-6 shadow-2xl border border-gray-100 flex flex-col max-h-[92vh] my-auto space-y-4">
            {/* Header */}
            <div className="flex items-center justify-between border-b border-gray-100 pb-3 shrink-0">
              <div className="min-w-0 pr-2">
                <h3 className="text-sm sm:text-base font-black text-gray-900 truncate font-display">
                  Kartu Tanda Anggota (KTA)
                </h3>
                <p className="text-xs text-gray-500 font-bold truncate">
                  {viewingKtaApp.nama || viewingKtaApp.namaLengkap || 'Anggota'} • <span className="font-mono text-emerald-700 font-black">{viewingKtaApp.ktaNumber || viewingKtaApp.nomorKTA || 'KTA'}</span>
                </p>
              </div>
              <button 
                onClick={() => setIsViewKtaModalOpen(false)} 
                className="p-2 rounded-xl text-gray-400 hover:text-gray-700 hover:bg-gray-100 transition-colors cursor-pointer shrink-0"
                aria-label="Tutup"
              >
                <X size={18} />
              </button>
            </div>

            {/* Stacked Cards Preview: Front on top, Back underneath */}
            <div className="overflow-y-auto pr-1 space-y-4 max-h-[60vh] scrollbar-thin">
              <div className="bg-stone-900 rounded-2xl p-4 sm:p-5 flex flex-col items-center gap-5 border border-stone-800 shadow-inner">
                {/* 1. TAMPILAN DEPAN (FRONT) */}
                <div className="w-full flex flex-col items-center gap-2">
                  <div className="flex items-center gap-1.5 self-start px-2 py-0.5 bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 rounded-full text-[9px] font-black uppercase tracking-wider">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400"></span>
                    <span>Tampilan Depan (Front)</span>
                  </div>
                  <div className="w-full flex justify-center overflow-x-auto py-1">
                    <KTACard
                      id="kta-front-card-admin-view"
                      application={viewingKtaApp}
                      settings={settings}
                      side="front"
                      idSuffix="admin-modal-front"
                    />
                  </div>
                </div>

                {/* Divider Line */}
                <div className="w-full border-t border-white/10 my-1"></div>

                {/* 2. TAMPILAN BELAKANG (BACK) */}
                <div className="w-full flex flex-col items-center gap-2">
                  <div className="flex items-center gap-1.5 self-start px-2 py-0.5 bg-purple-500/20 text-purple-400 border border-purple-500/30 rounded-full text-[9px] font-black uppercase tracking-wider">
                    <span className="w-1.5 h-1.5 rounded-full bg-purple-400"></span>
                    <span>Tampilan Belakang (Back)</span>
                  </div>
                  <div className="w-full flex justify-center overflow-x-auto py-1">
                    <KTACard
                      id="kta-back-card-admin-view"
                      application={viewingKtaApp}
                      settings={settings}
                      side="back"
                      idSuffix="admin-modal-back"
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Actions & Download PDF */}
            <div className="border-t border-gray-100 pt-3 flex flex-col sm:flex-row items-center justify-between gap-2.5 shrink-0">
              <p className="text-[10px] text-gray-500 font-semibold text-center sm:text-left leading-tight">
                💡 Skala cetak <strong>1:1 (85.6mm × 53.98mm)</strong> standar kartu ID-1 di kertas A4.
              </p>
              
              <div className="flex items-center gap-2 w-full sm:w-auto flex-wrap sm:flex-nowrap justify-end">
                <button
                  type="button"
                  onClick={() => setIsViewKtaModalOpen(false)}
                  className="px-4 py-2.5 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-xl text-xs font-bold transition-all cursor-pointer text-center"
                >
                  Tutup
                </button>
                <button
                  type="button"
                  onClick={handleDownloadPdfDirectAdmin}
                  disabled={isGeneratingPdfAdmin}
                  className="px-4 py-2.5 bg-gray-100 hover:bg-gray-200 text-gray-800 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer active:scale-95 disabled:opacity-60 disabled:cursor-not-allowed"
                  title="Unduh file PDF langsung"
                >
                  <Download size={14} />
                  <span>Unduh File</span>
                </button>
                <button
                  type="button"
                  onClick={handleSaveAsPdfAdmin}
                  disabled={isGeneratingPdfAdmin}
                  className="px-5 py-2.5 bg-hw-green hover:bg-emerald-600 text-white rounded-xl text-xs font-black uppercase tracking-wider shadow-md shadow-emerald-700/20 hover:shadow-lg transition-all flex items-center justify-center gap-2 cursor-pointer active:scale-95 disabled:opacity-60 disabled:cursor-not-allowed"
                >
                  {isGeneratingPdfAdmin ? (
                    <>
                      <RefreshCw size={14} className="animate-spin" />
                      <span>Memproses PDF...</span>
                    </>
                  ) : (
                    <>
                      <Printer size={14} />
                      <span>Save As PDF (Cetak A4)</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 10. MEMBER MODAL (Add/Edit Anggota) */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl max-w-xl w-full p-6 shadow-2xl border border-gray-100 space-y-4 my-8">
            <div className="flex items-center justify-between border-b border-gray-100 pb-3">
              <h3 className="text-base font-black text-gray-900">
                {editingMember ? 'Edit Data Anggota' : 'Tambah Anggota Baru'}
              </h3>
              <button onClick={() => setIsModalOpen(false)} className="p-1 rounded-lg text-gray-400 hover:text-gray-700 cursor-pointer">
                <X size={18} />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-[60vh] overflow-y-auto pr-1">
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
                <label className="text-xs font-bold text-gray-700 block mb-1">Email</label>
                <input
                  type="email"
                  value={formData.email}
                  onChange={(e) => setFormData(f => ({ ...f, email: e.target.value }))}
                  className="w-full p-2 bg-gray-50 border border-gray-200 rounded-xl text-xs"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-gray-700 block mb-1">Nomor KTA / NBM</label>
                <input
                  type="text"
                  value={formData.ktaNumber}
                  onChange={(e) => setFormData(f => ({ ...f, ktaNumber: e.target.value }))}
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
                  value={formData.golongan}
                  onChange={(e) => setFormData(f => ({ ...f, golongan: e.target.value }))}
                  className="w-full p-2 bg-gray-50 border border-gray-200 rounded-xl text-xs font-bold"
                >
                  <option value="Athfal">Athfal</option>
                  <option value="Pengenal">Pengenal</option>
                  <option value="Penghela">Penghela</option>
                  <option value="Penuntun">Penuntun</option>
                  <option value="Pelatih">Pelatih</option>
                </select>
              </div>
              <div>
                <label className="text-xs font-bold text-gray-700 block mb-1">Asal Kwarda</label>
                <input
                  type="text"
                  value={formData.asalKwarda}
                  onChange={(e) => setFormData(f => ({ ...f, asalKwarda: e.target.value }))}
                  className="w-full p-2 bg-gray-50 border border-gray-200 rounded-xl text-xs"
                />
              </div>

              {/* SEKSI ROLE & HAK AKSES SALING SINKRON */}
              <div className="col-span-1 sm:col-span-2 bg-emerald-50/60 p-3.5 rounded-2xl border border-emerald-200/80 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5 text-xs font-black text-emerald-900 uppercase tracking-wider">
                    <Shield size={14} className="text-emerald-700" />
                    <span>Role & Hak Akses Materi (Saling Sinkron)</span>
                  </div>
                  <span className="text-[10px] font-bold text-emerald-700 bg-emerald-100/90 px-2 py-0.5 rounded-md border border-emerald-200">
                    Otomatis Sinkron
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
                      {ROLE_OPTIONS.map((opt) => (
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
                      <option value="Athfal">Tingkat Athfal</option>
                      <option value="Pengenal">Tingkat Pengenal</option>
                      <option value="Penghela">Tingkat Penghela</option>
                      <option value="Penuntun">Tingkat Penuntun</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="text-[11px] font-bold text-gray-700 block mb-1.5">
                    Pilihan Hak Akses & Kualifikasi (Multi-Role):
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {ROLE_OPTIONS.map((opt) => {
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
                            const synced = syncRolesAndPelatihan(nextRoles, formData.pelatihan || [], formData.role, true);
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
                    <option value="umum_pandu">Umum Pandu</option>
                    <option value="jati1">Jaya Melati 1 (Jati 1)</option>
                    <option value="jati2">Jaya Melati 2 (Jati 2)</option>
                    <option value="jari1">Jaya Pandu Mandiri 1 (Jari 1)</option>
                    <option value="sugli">Dewan Sugli</option>
                    <option value="kwarda">Pimpinan Kwarda</option>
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
                <label className="text-xs font-bold text-gray-700 block mb-1">URL Cover / Thumbnail (Opsional)</label>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={materiFormData.coverImage}
                    onChange={(e) => setMateriFormData(f => ({ ...f, coverImage: e.target.value }))}
                    placeholder="https://..."
                    className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-xl text-xs focus:outline-none focus:border-hw-green"
                  />
                  {materiFormData.coverImage && (
                    <img 
                      src={materiFormData.coverImage} 
                      alt="Preview" 
                      className="w-9 h-9 rounded-lg object-cover border border-gray-200 shrink-0" 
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
                <label className="text-xs font-bold text-gray-700 block mb-1">Link Gambar / Poster Kegiatan</label>
                <input
                  type="text"
                  value={kegiatanFormData.gambarUrl}
                  onChange={(e) => setKegiatanFormData(f => ({ ...f, gambarUrl: e.target.value }))}
                  placeholder="https://images.unsplash.com/... atau tautan gambar"
                  className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-xl text-xs text-gray-800"
                />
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
                  <label className="text-xs font-bold text-gray-700 block mb-1">Link Dokumen Proposal / Juklak Juknis (Opsional)</label>
                  <input
                    type="text"
                    value={kegiatanFormData.proposalUrl}
                    onChange={(e) => setKegiatanFormData(f => ({ ...f, proposalUrl: e.target.value }))}
                    placeholder="https://drive.google.com/... atau link berkas"
                    className="w-full p-2 bg-gray-50 border border-gray-200 rounded-xl text-xs text-gray-800"
                  />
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
                    {(settings.trainingTypes || ['Jaya Melati 1', 'Jaya Melati 2', 'Jaya Matahari 1', 'Jaya Matahari 2', 'Pelatihan Kepemimpinan', 'Diklat Instruktur']).map((typ: string, i: number) => (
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
                        placeholder="Cari nama pelatih JM 1 / Kwarda..."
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
                          const kta = (m.nomorKta || m.ktaNumber || '').toLowerCase();
                          return name.includes(q) || kwarda.includes(q) || kta.includes(q);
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
                    Hanya anggota yang terdaftar dengan role <strong>Jaya Melati 2 (Jati 2)</strong> yang dapat dipilih sebagai Asisten Pelatih / Pendamping.
                  </p>

                  {/* Input Pencarian Pendamping JM 2 */}
                  {detectedJayaMelati2Members.length > 0 && (
                    <div className="relative">
                      <Search size={12} className="text-gray-400 absolute left-2.5 top-2.5" />
                      <input
                        type="text"
                        value={assistantSearchQuery}
                        onChange={(e) => setAssistantSearchQuery(e.target.value)}
                        placeholder="Cari nama pendamping JM 2 / Kwarda..."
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
                          const kta = (m.nomorKta || m.ktaNumber || '').toLowerCase();
                          return name.includes(q) || kwarda.includes(q) || kta.includes(q);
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
                  placeholder="1. Memiliki KTA HW Digital aktif&#10;2. Surat Rekomendasi/Tugas Kwarda atau Qabilah&#10;3. Berpakaian seragam resmi Hizbul Wathan lengkap"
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
                <label className="text-xs font-bold text-gray-700 block mb-1">Link Banner / Poster Resmi Pelatihan</label>
                <input
                  type="url"
                  value={pelatihanForm.gambarUrl}
                  onChange={(e) => setPelatihanForm(f => ({ ...f, gambarUrl: e.target.value }))}
                  placeholder="https://... URL gambar poster resmi"
                  className="w-full p-2 bg-gray-50 border border-gray-200 rounded-xl text-xs text-gray-800"
                />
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
                  <div>
                    <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block">Infaq / Biaya</span>
                    <span className="font-black text-purple-700 flex items-start gap-1.5 mt-1 leading-snug break-words">
                      <Tag size={14} className="shrink-0 mt-0.5" />
                      <span>{previewActivity.biaya || 'Gratis'}</span>
                    </span>
                  </div>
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
                            <h5 className="text-xs font-black text-gray-800">Proposal & Petunjuk Teknis</h5>
                            <p className="text-[10px] text-emerald-800 font-semibold">Berkas resmi juklak / panduan kegiatan</p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleDownloadDocument(proposalLink, previewActivity.namaKegiatan)}
                          className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-black flex items-center gap-1.5 shadow-sm transition-all cursor-pointer"
                        >
                          <Download size={14} /> Unduh Proposal
                        </button>
                      </div>
                    </div>
                  );
                })()}

                {/* Rekening Pembayaran & Info Konfirmasi WA */}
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
                <button
                  type="button"
                  onClick={() => {
                    setIsPreviewActivityModalOpen(false);
                    navigate('/kegiatan', { state: { selectedActivityId: previewActivity.id, openDetail: true, activity: previewActivity } });
                  }}
                  className="px-4 py-2.5 bg-white border border-gray-200 hover:bg-gray-100 text-gray-700 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer shadow-2xs"
                >
                  <Globe size={14} /> Lihat di Halaman Publik
                </button>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setIsPreviewActivityModalOpen(false);
                      handleOpenActivityModal(previewActivity);
                    }}
                    className="px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-black flex items-center gap-1.5 transition-all shadow-md shadow-emerald-600/20 cursor-pointer"
                  >
                    <Edit size={14} /> Edit Kegiatan
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsPreviewActivityModalOpen(false)}
                    className="px-4 py-2.5 bg-gray-200 hover:bg-gray-300 text-gray-700 rounded-xl text-xs font-bold transition-all cursor-pointer"
                  >
                    Tutup
                  </button>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* 13. CONTENT MODAL */}
      {isContentModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className={`bg-white rounded-3xl ${selectedContentSection === 'playlist' ? 'max-w-lg' : 'max-w-md'} w-full p-6 shadow-2xl border border-gray-100 space-y-4`}>
            <div className="flex items-center justify-between border-b border-gray-100 pb-3">
              <h3 className="text-base font-black text-gray-900">
                {selectedContentSection === 'playlist'
                  ? (editingContent ? 'Edit Data & Lirik Lagu Playlist' : 'Tambah Lagu Baru ke Playlist')
                  : selectedContentSection === 'galeri'
                  ? (editingContent ? 'Edit Video Galeri' : 'Tambah Video Baru ke Galeri')
                  : (editingContent ? 'Edit Konten' : 'Tambah Konten Baru')}
              </h3>
              <button onClick={() => setIsContentModalOpen(false)} className="p-1 rounded-lg text-gray-400 hover:text-gray-700 cursor-pointer">
                <X size={18} />
              </button>
            </div>
            <div className="space-y-3">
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
                      placeholder="Contoh: Kak Dzikron & Sahabat Pandu, Paduan Suara HW, dll"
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

    </div>
  );
};

