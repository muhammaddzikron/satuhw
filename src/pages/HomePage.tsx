import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { isAdminPortalUser, isSuperAdminUser, isDiklatAdminUser, isPanduAdminUser, isBendaharaAdminUser, isPelatihQabilahUser, getMemberRoleLabel } from '../utils/authRoles';
import { sktService } from '../services/sktService';
import { HwGoHomeCard } from '../components/hwGo/HwGoHomeCard';
import { 
  User as UserIcon, 
  Image as ImageIcon, 
  Share2, 
  Heart, 
  BookOpen, 
  Phone,
  Book,
  Compass,
  Zap,
  MapPin,
  Clock,
  ExternalLink,
  ChevronRight,
  Search,
  X,
  Shield,
  GraduationCap,
  Layers,
  Award,
  ArrowUpCircle,
  Users,
  Calendar,
  Languages,
  CheckCircle2,
  Lock,
  Instagram,
  Youtube,
  MessageCircle,
  Play,
  Pause,
  Music,
  SkipForward,
  SkipBack,
  RefreshCw,
  Globe,
  Mail,
  LogIn,
  UserPlus,
  Bell,
  LayoutGrid,
  Video,
  Sparkles,
  Smartphone,
  Plus,
  Download,
  Share,
  Disc,
  Radio,
  Square,
  Building2,
  FileText,
  AlertCircle,
  Mic,
  CreditCard,
  Facebook,
  Twitter,
  Send,
  Store,
  IdCard,
  BookPlus,
  Hand,
  Headphones
} from 'lucide-react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuthStore } from '../store/useAuthStore';
import { sheetsService } from '../services/sheetsService';
import { Materi, Content } from '../types';
import { cn, formatDate, formatTime, getCorsSafeUrl, getDriveDirectLink } from '../lib/utils';
import { isOnlyTrainingActivity, isParticipantOfActivity, sortActivitiesNewestFirst, extractYoutubeId, isExternalRegistration, getExternalLinks, buildActivityShareWhatsAppUrl } from '../utils/activityUtils';
import {
  getAssignedTrainingActivitiesForUser,
  isLegacySoloOrPlainJayaMelati1Activity,
  buildTrainingShareWhatsAppUrl
} from '../utils/trainingUtils';
import { resolveTrackMetadata } from '../data/playlistCatalog';
import {
  parseSosmedList,
  parseKontakData,
  parseRunningTextData,
  formatPlatformLink,
  getSosmedDisplayName,
  getSosmedVisualStyle,
  pickLatestSingletonContent
} from '../utils/contentUtils';
import { formatAudioUrl, isGoogleDriveUrl, getGoogleDriveAudioCandidates } from '../utils/audioUtils';
import { mergeAndNormalizePlaylist, isPlaylistSectionName } from '../utils/playlistUtils';
import { HomeArticlesSection } from '../components/articles/HomeArticlesSection';
import { MemberAttendanceNotificationBanner } from '../components/qr/MemberAttendanceNotificationBanner';
import { DigitalMemberCardModal } from '../components/qr/DigitalMemberCardModal';
import { SmartAvatarImg } from '../components/common/SmartAvatarImg';
import { KirimMateriModal } from '../components/materi/KirimMateriModal';
import { materialSubmissionService } from '../services/materialSubmissionService';

const MenuCard = React.memo(({ to, href, target, icon: Icon, label, accent = 'emerald', gradient, surface = 'default', state, onClick }: { to?: string, href?: string, target?: string, icon: any, label: string, color?: string, accent?: 'emerald' | 'amber' | 'slate', gradient?: string, surface?: 'default' | 'onDark', description?: string, state?: any, onClick?: () => void }) => {
  const iconTone = gradient
    ? `bg-gradient-to-br ${gradient} shadow-sm ring-1 ring-inset ring-white/20 group-hover:scale-105 group-hover:shadow-md`
    : accent === 'amber'
      ? 'bg-gradient-to-br from-amber-500 to-amber-700 text-white shadow-sm ring-1 ring-inset ring-white/20 group-hover:scale-105'
      : accent === 'slate'
        ? 'bg-gradient-to-br from-slate-800 to-slate-950 text-amber-300 shadow-sm ring-1 ring-inset ring-white/15 group-hover:scale-105'
        : 'bg-gradient-to-br from-emerald-800 to-teal-900 text-emerald-100 shadow-sm ring-1 ring-inset ring-white/20 group-hover:scale-105';

  const cardInner = (
    <div
      className={cn(
        "p-3.5 rounded-2xl border transition-all duration-200 h-full min-h-[92px] flex flex-col items-center justify-center text-center gap-2.5",
        surface === 'onDark'
          ? "bg-white/[0.97] hover:bg-white border-amber-200/25 shadow-md shadow-slate-950/20 hover:shadow-lg hover:-translate-y-0.5"
          : "bg-white border-slate-200/85 shadow-[0_2px_10px_rgba(15,23,42,0.03)] hover:border-emerald-300/90 hover:shadow-[0_12px_28px_rgba(6,78,59,0.08)] hover:-translate-y-0.5"
      )}
    >
      <div className={cn("w-11 h-11 rounded-xl flex items-center justify-center transition-all duration-200 shrink-0", iconTone)}>
        <Icon size={20} strokeWidth={2} />
      </div>
      <h3 className="font-display font-semibold text-xs text-slate-800 group-hover:text-emerald-950 leading-tight tracking-tight line-clamp-2 transition-colors">
        {label}
      </h3>
    </div>
  );

  if (href) {
    return (
      <a
        href={href}
        target={target || '_blank'}
        rel="noopener noreferrer"
        className="group block h-full active:scale-[0.98] transition-transform duration-150 touch-manipulation focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700 rounded-2xl"
      >
        {cardInner}
      </a>
    );
  }
  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        className="group w-full text-left cursor-pointer active:scale-[0.98] transition-transform duration-150 touch-manipulation focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700 rounded-2xl"
      >
        {cardInner}
      </button>
    );
  }
  return (
    <Link
      to={to || '#'}
      state={state}
      className="group block h-full active:scale-[0.98] transition-transform duration-150 touch-manipulation focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700 rounded-2xl"
    >
      {cardInner}
    </Link>
  );
});

const FeatureCard = React.memo(({
  to,
  icon: Icon,
  label,
  cardTone = 'bg-white border-slate-200/85 hover:border-emerald-300/90',
  iconTone = 'from-emerald-800 to-teal-900 text-amber-200',
  chevronTone = 'text-emerald-700',
  className = ''
}: {
  to: string;
  icon: any;
  label: string;
  cardTone?: string;
  iconTone?: string;
  chevronTone?: string;
  className?: string;
}) => (
  <Link
    to={to}
    className={cn(
      "group flex items-center gap-3.5 px-4 py-3.5 rounded-2xl border shadow-[0_2px_10px_rgba(15,23,42,0.03)] hover:shadow-md hover:-translate-y-0.5 active:scale-[0.99] transition-all duration-150 touch-manipulation min-h-[60px]",
      cardTone,
      className
    )}
  >
    <div className={cn("w-10 h-10 bg-gradient-to-br rounded-xl flex items-center justify-center shrink-0 shadow-sm ring-1 ring-inset ring-white/20 group-hover:scale-105 transition-transform", iconTone)}>
      <Icon size={18} strokeWidth={2} />
    </div>
    <span className="text-xs sm:text-sm font-semibold text-slate-800 group-hover:text-emerald-950 flex-1 truncate transition-colors">{label}</span>
    <ChevronRight size={16} className={cn("opacity-70 group-hover:opacity-100 group-hover:translate-x-0.5 transition-all shrink-0", chevronTone)} />
  </Link>
));

export default function HomePage() {
  const navigate = useNavigate();
  const { user, isAuthenticated } = useAuthStore();
  const [currentTime, setCurrentTime] = useState(new Date());
  const [isDigitalCardOpen, setIsDigitalCardOpen] = useState(false);
  
  // Search State
  const [searchQuery, setSearchQuery] = useState('');
  const [materiList, setMateriList] = useState<Materi[]>(() => {
    try {
      const stored = JSON.parse(localStorage.getItem('hw_materi_cache_umum') || '[]');
      if (Array.isArray(stored) && stored.length > 0) return stored;
    } catch {}
    return [];
  });
  const [searchResults, setSearchResults] = useState<any[]>([]);
  
  // Pre-initialize contents from Admin/Spreadsheet caches for instant render
  const [galleryItems, setGalleryItems] = useState<Content[]>(() => {
    const isGalSec = (s?: string) => ['galeri', 'video', 'videos', 'galeri_video', 'galeri-video', 'gallery', 'youtube', 'media'].includes((s || '').trim().toLowerCase());
    let deletedIds: string[] = [];
    try {
      const s = localStorage.getItem('hw_settings');
      if (s) {
        const parsedS = JSON.parse(s);
        if (Array.isArray(parsedS.deletedContentIds)) deletedIds = parsedS.deletedContentIds.map(String);
      }
    } catch {}

    const map = new Map<string, any>();
    try {
      const galStored = JSON.parse(localStorage.getItem('hw_galeri') || localStorage.getItem('galeri') || '[]');
      if (Array.isArray(galStored)) {
        galStored.forEach((c: any) => {
          if (c && !deletedIds.includes(String(c.id))) {
            const key = String(c.id || c.field1 || c.url || '').trim();
            if (key) map.set(key, c);
          }
        });
      }
      const stored = JSON.parse(localStorage.getItem('contents') || '[]');
      if (Array.isArray(stored)) {
        stored.forEach((c: any) => {
          if (c && isGalSec(c.section) && !deletedIds.includes(String(c.id))) {
            const key = String(c.id || c.field1 || c.url || '').trim();
            if (key && !map.has(key)) map.set(key, c);
          }
        });
      }
    } catch {}
    return Array.from(map.values());
  });

  const [playlistItems, setPlaylistItems] = useState<any[]>(() => mergeAndNormalizePlaylist([]));

  const [sosmed, setSosmed] = useState<Content | null>(() => {
    try {
      const stored = JSON.parse(localStorage.getItem('contents') || '[]');
      if (Array.isArray(stored) && stored.length > 0) {
        const sm = pickLatestSingletonContent(stored, 'sosmed');
        if (sm) return sm as Content;
      }
    } catch {}
    const initialContents = sheetsService.getMockContents ? sheetsService.getMockContents() : [];
    return (pickLatestSingletonContent(initialContents, 'sosmed') as Content) || {
      id: 'sosmed-1',
      section: 'sosmed',
      field1: 'https://www.instagram.com/hwjateng',
      field2: 'https://www.tiktok.com/@hwjateng',
      field3: 'https://www.youtube.com/@hwjateng',
      field4: 'https://chat.whatsapp.com/'
    };
  });

  const [kontak, setKontak] = useState<Content | null>(() => {
    try {
      const stored = JSON.parse(localStorage.getItem('contents') || '[]');
      if (Array.isArray(stored) && stored.length > 0) {
        const kt = pickLatestSingletonContent(stored, 'kontak');
        if (kt) return kt as Content;
      }
    } catch {}
    const initialContents = sheetsService.getMockContents ? sheetsService.getMockContents() : [];
    return (pickLatestSingletonContent(initialContents, 'kontak') as Content) || {
      id: 'kontak-1',
      section: 'kontak',
      field1: 'Kwartir Wilayah HW Jawa Tengah',
      field2: '6289688754000',
      field3: 'https://hwjateng.com',
      field4: 'Jl. Singosari No.33, Wonodri, Kec. Semarang Sel., Kota Semarang, Jawa Tengah 50242',
      field5: 'https://maps.google.com/?q=Jl.+Singosari+No.33+Wonodri+Semarang'
    };
  });

  const [showSosmedModal, setShowSosmedModal] = useState(false);
  const [showContactModal, setShowContactModal] = useState(false);
  const [activeVideoId, setActiveVideoId] = useState<string | null>(null);
  const [sktPelatihList, setSktPelatihList] = useState(() => sktService.getLocalSnapshot().pelatihList);

  useEffect(() => {
    if (!isAuthenticated || !user) return;
    let active = true;
    setSktPelatihList(sktService.getLocalSnapshot().pelatihList);
    const unsub = sktService.subscribe(() => {
      if (active) setSktPelatihList(sktService.getLocalSnapshot().pelatihList);
    });
    sktService.getBundle({ forceRefresh: false, actor: user }).then((bundle) => {
      if (active) setSktPelatihList(bundle.pelatihList);
    }).catch(() => {});
    return () => {
      active = false;
      unsub();
    };
  }, [isAuthenticated, user?.id]);

  // Kirim Materi Anggota Modal State
  const location = useLocation();
  const [isKirimMateriOpen, setIsKirimMateriOpen] = useState(false);
  const [kirimMateriInitialTab, setKirimMateriInitialTab] = useState<'form' | 'history'>('form');

  useEffect(() => {
    if (!isAuthenticated || !user) return;
    // Pre-sync member's submission history silently so notifications stay up to date
    void materialSubmissionService.fetchMySubmissions().catch(() => {});
  }, [isAuthenticated, user?.id, user?.email]);

  useEffect(() => {
    if (!isAuthenticated || !user) return;
    const params = new URLSearchParams(location.search);
    const km = params.get('kirimMateri');
    if (km === '1' || km === 'form' || km === 'history') {
      setKirimMateriInitialTab(km === 'history' ? 'history' : 'form');
      setIsKirimMateriOpen(true);
      params.delete('kirimMateri');
      const nextSearch = params.toString();
      navigate(`${location.pathname}${nextSearch ? `?${nextSearch}` : ''}`, { replace: true });
    }
  }, [isAuthenticated, user, location.search, location.pathname, navigate]);
  const initialRunningText = React.useMemo(() => {
    try {
      const stored = JSON.parse(localStorage.getItem('contents') || '[]');
      if (Array.isArray(stored) && stored.length > 0) {
        const rt = pickLatestSingletonContent(stored, 'running-text');
        if (rt) return parseRunningTextData(rt);
      }
    } catch {}
    return parseRunningTextData(null);
  }, []);
  const [runningText, setRunningText] = useState<string>(initialRunningText.text);
  const [runningTextLabel, setRunningTextLabel] = useState<string>(initialRunningText.label);
  const [runningTextActive, setRunningTextActive] = useState<boolean>(initialRunningText.active);
  
  // PWA Install States
  const [deferredPrompt, setDeferredPrompt] = useState<any>(null);
  const [showInstallModal, setShowInstallModal] = useState(false);
  const [activeDeviceTab, setActiveDeviceTab] = useState<'android' | 'ios'>('android');

  useEffect(() => {
    const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) && !(window as any).MSStream;
    if (isIOS) {
      setActiveDeviceTab('ios');
    }

    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e);
    };
    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    };
  }, []);

  const handleInstallClick = async () => {
    if (deferredPrompt) {
      deferredPrompt.prompt();
      const { outcome } = await deferredPrompt.userChoice;
      if (outcome === 'accepted') {
        setDeferredPrompt(null);
      }
    } else {
      setShowInstallModal(true);
    }
  };
  
  // Audio Player State
  const [currentTrackIndex, setCurrentTrackIndex] = useState<number | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [autoPlayEnabled, setAutoPlayEnabled] = useState(true);
  const [audioErrorNotice, setAudioErrorNotice] = useState<string | null>(null);
  const [showModalLyrics, setShowModalLyrics] = useState(false);
  const audioRef = React.useRef<HTMLAudioElement | null>(null);
  const driveCandidatesRef = React.useRef<string[]>([]);
  const driveCandidateIndexRef = React.useRef<number>(0);
  const loadedTrackKeyRef = React.useRef<string>('');

  const [trainingSettingsState, setTrainingSettingsState] = useState<any>(() => {
    try {
      const raw = localStorage.getItem('hw_settings');
      if (raw) return JSON.parse(raw);
    } catch {}
    return null;
  });

  // Training Banner & Modal States - only training activities created by admin
  const [trainingActivities, setTrainingActivities] = useState<any[]>(() => {
    try {
      const stored = JSON.parse(localStorage.getItem('hw_training_activities') || '[]');
      if (Array.isArray(stored)) {
        return stored.filter((a: any) => isOnlyTrainingActivity(a) && !isLegacySoloOrPlainJayaMelati1Activity(a));
      }
    } catch {}
    return [];
  });
  const [trainingLocations, setTrainingLocations] = useState<string[]>(() => {
    try {
      const stored = JSON.parse(localStorage.getItem('hw_training_locations') || '[]');
      if (Array.isArray(stored) && stored.length > 0) return stored;
    } catch {}
    return ['Semarang', 'Surakarta', 'Banyumas', 'Pekalongan', 'Kebumen', 'Kudus', 'Magelang'];
  });
  const [showTrainingModal, setShowTrainingModal] = useState(false);
  const [selectedTrainingForReg, setSelectedTrainingForReg] = useState<any | null>(null);
  const [showRequirementModal, setShowRequirementModal] = useState(false);
  const [activitiesList, setActivitiesList] = useState<any[]>(() => {
    try {
      const stored = JSON.parse(localStorage.getItem('hw_activities') || '[]');
      if (Array.isArray(stored) && stored.length > 0) return stored;
    } catch {}
    return [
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
        biaya: 'Infaq: Rp 100.000 / Kwarda/Qabilah PTMA',
        status: 'Buka',
        kuota: '200 Orang',
        deskripsi: 'Pertemuan silaturahmi Pelatih Nasional, Pandu Senior HW Jateng, dan Alumni Jaya Melati 2 HW Jateng (di Klaten) - di Universitas Muhammadiyah Gombong',
        description: 'Pertemuan silaturahmi Pelatih Nasional, Pandu Senior HW Jateng, dan Alumni Jaya Melati 2 HW Jateng (di Klaten) - di Universitas Muhammadiyah Gombong',
        gambarUrl: '',
        imageUrl: '',
        isPublished: true,
        penyelenggara: 'Kwartir Wilayah HW Jawa Tengah'
      }
    ];
  });
  const [activityApps, setActivityApps] = useState<any[]>(() => {
    try {
      const stored = JSON.parse(localStorage.getItem('hw_activity_applications') || '[]');
      if (Array.isArray(stored) && stored.length > 0) return stored;
    } catch {}
    return [];
  });

  useEffect(() => {
    // Listeners for Spreadsheet syncing
    const unsubActivities = sheetsService.subscribeToActivities((acts: any[]) => {
      if (acts && acts.length > 0) {
        setActivitiesList(acts);
        setTimeout(() => {
          try { localStorage.setItem('hw_activities', JSON.stringify(acts)); } catch (e) {}
        }, 300);
      }
    });
    const unsubApps = sheetsService.subscribeToActivityApplications((apps: any[]) => {
      if (apps) {
        setActivityApps(apps);
        setTimeout(() => {
          try { localStorage.setItem('hw_activity_applications', JSON.stringify(apps)); } catch (e) {}
        }, 300);
      }
    });
    const unsubContents = sheetsService.subscribeToContents((contents: Content[]) => {
      if (Array.isArray(contents)) {
        sheetsService.getGalleryVideos().then(vids => {
          if (Array.isArray(vids)) setGalleryItems(vids);
        }).catch(() => {});
        const pl = contents.filter(c => isPlaylistSectionName(c?.section));
        setPlaylistItems(mergeAndNormalizePlaylist(pl));
        const sm = pickLatestSingletonContent(contents, 'sosmed');
        if (sm) setSosmed(sm as Content);
        const kt = pickLatestSingletonContent(contents, 'kontak');
        if (kt) setKontak(kt as Content);
        const rt = pickLatestSingletonContent(contents, 'running-text');
        if (rt) {
          const parsedRt = parseRunningTextData(rt);
          setRunningText(parsedRt.text);
          setRunningTextLabel(parsedRt.label);
          setRunningTextActive(parsedRt.active);
        }
      }
    });

    const syncRunningTextFromSpreadsheet = () => {
      sheetsService.getContents('running-text', true).then((rows) => {
        const rt = pickLatestSingletonContent(Array.isArray(rows) ? rows : [], 'running-text');
        if (rt) {
          const parsedRt = parseRunningTextData(rt);
          setRunningText(parsedRt.text);
          setRunningTextLabel(parsedRt.label);
          setRunningTextActive(parsedRt.active);
        }
      }).catch(() => {});
    };

    // Also fetch all gallery videos, playlist, sosmed, kontak, and running-text on mount and when updated
    const refreshGalleryAndPlaylist = () => {
      try {
        const stored = JSON.parse(localStorage.getItem('contents') || '[]');
        if (Array.isArray(stored) && stored.length > 0) {
          const smLocal = pickLatestSingletonContent(stored, 'sosmed');
          if (smLocal) setSosmed(smLocal as Content);
          const ktLocal = pickLatestSingletonContent(stored, 'kontak');
          if (ktLocal) setKontak(ktLocal as Content);
          const rtLocal = pickLatestSingletonContent(stored, 'running-text');
          if (rtLocal) {
            const parsedRt = parseRunningTextData(rtLocal);
            setRunningText(parsedRt.text);
            setRunningTextLabel(parsedRt.label);
            setRunningTextActive(parsedRt.active);
          }
        }
      } catch {}
      sheetsService.getGalleryVideos().then(vids => {
        if (Array.isArray(vids)) setGalleryItems(vids);
      }).catch(() => {});
      sheetsService.getContents('playlist').then(pl => {
        setPlaylistItems(mergeAndNormalizePlaylist(Array.isArray(pl) ? pl : []));
      }).catch(() => {
        setPlaylistItems(mergeAndNormalizePlaylist([]));
      });
      syncRunningTextFromSpreadsheet();
    };

    const handleVisibilityRefresh = () => {
      if (document.visibilityState === 'visible') {
        syncRunningTextFromSpreadsheet();
      }
    };

    refreshGalleryAndPlaylist();
    syncRunningTextFromSpreadsheet();
    window.addEventListener('hw_contents_updated', refreshGalleryAndPlaylist);
    window.addEventListener('contents_updated', refreshGalleryAndPlaylist);
    window.addEventListener('storage', refreshGalleryAndPlaylist);
    window.addEventListener('focus', syncRunningTextFromSpreadsheet);
    document.addEventListener('visibilitychange', handleVisibilityRefresh);

    const handleSettingsUpdatedEvent = (e: Event) => {
      const detail = (e as CustomEvent)?.detail;
      if (detail && typeof detail === 'object') {
        setTrainingSettingsState(detail);
      } else {
        try {
          const raw = localStorage.getItem('hw_settings');
          if (raw) setTrainingSettingsState(JSON.parse(raw));
        } catch {}
      }
    };
    window.addEventListener('hw_settings_updated', handleSettingsUpdatedEvent);

    const unsubSettings = sheetsService.subscribeToSettings((sData: any) => {
      if (sData && typeof sData === 'object') {
        setTrainingSettingsState(sData);
      }
      if (sData && sData.trainingActivities !== undefined) {
        const acts = Array.isArray(sData.trainingActivities)
          ? sData.trainingActivities
          : typeof sData.trainingActivities === 'string'
            ? JSON.parse(sData.trainingActivities || '[]')
            : [];
        const cleanActs = acts.filter((a: any) => isOnlyTrainingActivity(a) && !isLegacySoloOrPlainJayaMelati1Activity(a));
        setTrainingActivities(cleanActs);
        setTimeout(() => {
          try { localStorage.setItem('hw_training_activities', JSON.stringify(cleanActs)); } catch (e) {}
        }, 300);
      }
    });

    // Defer background search index (Materi) load so it does not compete with initial render
    const deferTimer = setTimeout(() => {
      Promise.all(['umum', 'umum_pandu'].map(r => sheetsService.getMateri(r))).then((mResults) => {
        const flatMateri = (mResults || []).flat().filter(Boolean);
        const uniqueMateri = Array.from(new Map(flatMateri.map(item => [item.id, item])).values());
        const filtered = uniqueMateri.filter(m => m && (m.kategori === 'umum' || m.kategori === 'umum_pandu'));
        if (filtered.length > 0) {
          setMateriList(filtered);
          setTimeout(() => {
            try { localStorage.setItem('hw_materi_cache_umum', JSON.stringify(filtered)); } catch (e) {}
          }, 300);
        }
      }).catch(e => console.warn('Deferred materi fetch warning:', e));
    }, 1200);

    return () => {
      unsubActivities();
      unsubApps();
      unsubContents();
      unsubSettings();
      clearTimeout(deferTimer);
      window.removeEventListener('hw_settings_updated', handleSettingsUpdatedEvent);
      window.removeEventListener('hw_contents_updated', refreshGalleryAndPlaylist);
      window.removeEventListener('contents_updated', refreshGalleryAndPlaylist);
      window.removeEventListener('storage', refreshGalleryAndPlaylist);
      window.removeEventListener('focus', syncRunningTextFromSpreadsheet);
      document.removeEventListener('visibilitychange', handleVisibilityRefresh);
    };
  }, []);

  const homeActivityParticipantCountMap = React.useMemo(() => {
    const map: Record<string, number> = {};
    if (!activityApps?.length) return map;
    for (const app of activityApps) {
      const actId = String(app.activityId || app.activity_id || app.kegiatanId || app.idKegiatan || '').trim().toLowerCase();
      if (actId) {
        map[actId] = (map[actId] || 0) + 1;
        if (actId === 'keg-1') map['keg-silaturahmi-pelatih'] = (map['keg-silaturahmi-pelatih'] || 0) + 1;
        if (actId === 'keg-silaturahmi-pelatih') map['keg-1'] = (map['keg-1'] || 0) + 1;
      }
    }
    return map;
  }, [activityApps]);

  const activeTrainings = React.useMemo(() => {
    const map = new Map<string, any>();
    (trainingActivities || []).forEach((act: any) => {
      if (act && act.id && isOnlyTrainingActivity(act) && !isLegacySoloOrPlainJayaMelati1Activity(act)) {
        map.set(act.id, act);
      }
    });
    (activitiesList || []).forEach((act: any) => {
      if (!act || !act.id || !isOnlyTrainingActivity(act) || isLegacySoloOrPlainJayaMelati1Activity(act)) return;
      if (map.has(act.id)) {
        const prev = map.get(act.id) || {};
        const merged = { ...prev, ...act };
        const finalLoc = act.lokasiPelatihan || act.lokasi || act.location || prev.lokasiPelatihan || prev.lokasi || '';
        const finalDate = act.tanggalPelatihan || act.tanggal || act.startDate || prev.tanggalPelatihan || prev.tanggal || '';
        map.set(act.id, {
          ...merged,
          lokasi: finalLoc,
          location: finalLoc,
          lokasiPelatihan: finalLoc,
          tanggal: finalDate,
          startDate: finalDate,
          tanggalPelatihan: finalDate
        });
      } else {
        map.set(act.id, act);
      }
    });
    return Array.from(map.values()).filter(
      act =>
        isOnlyTrainingActivity(act) &&
        !isLegacySoloOrPlainJayaMelati1Activity(act) &&
        String(act.status || '').trim().toLowerCase() !== 'tutup' &&
        String(act.status || '').trim().toLowerCase() !== 'selesai'
    );
  }, [trainingActivities, activitiesList]);

  useEffect(() => {
    // Minute-based timer for date display, saves battery and prevents frame drops
    const timer = setInterval(() => setCurrentTime(new Date()), 60000);
    return () => clearInterval(timer);
  }, []);

  const handlePlayTrack = (index: number) => {
    if (currentTrackIndex === index) {
      if (isPlaying) {
        audioRef.current?.pause();
        setIsPlaying(false);
      } else {
        audioRef.current?.play().catch(err => {
          console.warn('Playback resume warning:', err);
        });
        setIsPlaying(true);
      }
    } else {
      setShowModalLyrics(false);
      setAudioErrorNotice(null);
      setCurrentTrackIndex(index);
      setIsPlaying(true);
    }
  };

  const handleClosePlayer = () => {
    if (audioRef.current) {
      audioRef.current.pause();
    }
    loadedTrackKeyRef.current = '';
    setShowModalLyrics(false);
    setAudioErrorNotice(null);
    setIsPlaying(false);
    setCurrentTrackIndex(null);
  };

  const handleStopTrack = () => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
    setIsPlaying(false);
  };

  const handleNextTrack = () => {
    if (playlistItems.length === 0) return;
    const nextIndex = currentTrackIndex === null ? 0 : (currentTrackIndex + 1) % playlistItems.length;
    handlePlayTrack(nextIndex);
  };

  const handlePrevTrack = () => {
    if (playlistItems.length === 0) return;
    const prevIndex = currentTrackIndex === null ? playlistItems.length - 1 : (currentTrackIndex - 1 + playlistItems.length) % playlistItems.length;
    handlePlayTrack(prevIndex);
  };

  const handleAudioEnded = () => {
    if (autoPlayEnabled) {
      handleNextTrack();
    } else {
      setIsPlaying(false);
    }
  };

  useEffect(() => {
    if (currentTrackIndex === null || !audioRef.current || !playlistItems[currentTrackIndex]) {
      loadedTrackKeyRef.current = '';
      return;
    }

    const rawItem = playlistItems[currentTrackIndex];
    const meta = resolveTrackMetadata(rawItem);
    const resolvedAudio = rawItem.audioUrl || rawItem.field1 || meta.audioUrl || '';
    const trackKey = `${currentTrackIndex}::${rawItem.id || ''}::${resolvedAudio}`;
    if (loadedTrackKeyRef.current === trackKey) return;
    loadedTrackKeyRef.current = trackKey;

    setAudioErrorNotice(null);
    const candidates = isGoogleDriveUrl(resolvedAudio)
      ? getGoogleDriveAudioCandidates(resolvedAudio)
      : [formatAudioUrl(resolvedAudio, rawItem.updatedAt || rawItem.id)];

    driveCandidatesRef.current = candidates;
    driveCandidateIndexRef.current = 0;

    const initialUrl = candidates[0] || '';
    audioRef.current.src = initialUrl;
    audioRef.current.load();
    audioRef.current.play()
      .then(() => {
        setIsPlaying(true);
        setAudioErrorNotice(null);
      })
      .catch(err => {
        console.warn('Play warning:', err);
      });
  }, [currentTrackIndex, playlistItems]);

  const handleHomeAudioError = () => {
    const candidates = driveCandidatesRef.current;
    const nextIdx = driveCandidateIndexRef.current + 1;

    if (candidates && nextIdx < candidates.length && audioRef.current) {
      driveCandidateIndexRef.current = nextIdx;
      const fallbackUrl = candidates[nextIdx];
      audioRef.current.src = fallbackUrl;
      audioRef.current.load();
      audioRef.current.play().then(() => {
        setIsPlaying(true);
        setAudioErrorNotice(null);
      }).catch(() => {});
      return;
    }

    setIsPlaying(false);
    const currentItem = currentTrackIndex !== null ? playlistItems[currentTrackIndex] : null;
    const resolvedAudio = currentItem?.audioUrl || currentItem?.field1 || '';
    if (resolvedAudio && isGoogleDriveUrl(resolvedAudio)) {
      setAudioErrorNotice('Lagu Google Drive ini belum dapat diputar langsung. Pastikan akses file Drive diset ke "Siapa saja yang memiliki link".');
    } else {
      setAudioErrorNotice('File audio tidak dapat dimuat atau format belum didukung.');
    }
  };

  const renderVideoPreview = () => (
    <>
      {galleryItems.length === 0 ? (
        [1, 2, 3].map(i => (
          <div key={`skeleton-${i}`} className="aspect-video bg-slate-200/70 rounded-2xl animate-pulse" />
        ))
      ) : (
        galleryItems.slice(0, 6).map((item, i) => {
          const videoUrl = item.field1 || (item as any).url || '';
          const videoTitle = item.field2 || (item as any).title || 'Video HW';
          const videoId = (item as any).videoId || extractYoutubeId(videoUrl) || extractYoutubeId(videoTitle);
          const thumb = videoId ? `https://img.youtube.com/vi/${videoId}/mqdefault.jpg` : '';

          return (
            <button
              key={`home-video-${item.id}-${i}`}
              type="button"
              onClick={() => { if (videoId) setActiveVideoId(videoId); }}
              className={cn(
                "group bg-white rounded-2xl overflow-hidden border border-slate-200/80 hover:border-teal-300 hover:shadow-md hover:shadow-teal-900/5 transition-all text-left cursor-pointer flex-col",
                i >= 3 ? "hidden sm:flex" : "flex"
              )}
            >
              <div className="relative aspect-video w-full bg-slate-900 overflow-hidden">
                {thumb ? (
                  <img
                    src={thumb}
                    alt={videoTitle}
                    loading="lazy"
                    decoding="async"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                  />
                ) : (
                  <div className="w-full h-full bg-gradient-to-br from-emerald-800 via-teal-800 to-sky-900 flex items-center justify-center">
                    <Video size={26} className="text-sky-200/90" />
                  </div>
                )}
                <div className="absolute inset-0 bg-gradient-to-t from-black/55 via-black/15 to-transparent flex items-center justify-center">
                  <div className="w-10 h-10 bg-white/95 group-hover:bg-gradient-to-br group-hover:from-emerald-600 group-hover:to-sky-600 rounded-full flex items-center justify-center text-slate-900 group-hover:text-white shadow-md transition-all duration-150 group-hover:scale-105">
                    <Play fill="currentColor" size={15} className="ml-0.5" />
                  </div>
                </div>
              </div>
              <div className="p-3">
                <h4 className="text-xs font-semibold text-slate-800 line-clamp-1 group-hover:text-teal-800 transition-colors">
                  {videoTitle}
                </h4>
              </div>
            </button>
          );
        })
      )}
    </>
  );

  const PLAYLIST_ROW_PALETTES = [
    {
      row: 'bg-gradient-to-r from-emerald-50 via-teal-50/75 to-white border-emerald-200/80 hover:border-emerald-300',
      activeRow: 'bg-gradient-to-r from-emerald-100 via-teal-100/90 to-emerald-50/70 border-emerald-400 ring-1 ring-emerald-300/60',
      btn: 'from-emerald-600 to-teal-500',
      accentText: 'text-emerald-700',
      eq: 'from-emerald-600 to-teal-500'
    },
    {
      row: 'bg-gradient-to-r from-sky-50 via-blue-50/75 to-white border-sky-200/80 hover:border-sky-300',
      activeRow: 'bg-gradient-to-r from-sky-100 via-blue-100/90 to-sky-50/70 border-sky-400 ring-1 ring-sky-300/60',
      btn: 'from-sky-500 to-blue-600',
      accentText: 'text-sky-700',
      eq: 'from-sky-500 to-blue-600'
    },
    {
      row: 'bg-gradient-to-r from-amber-50 via-orange-50/75 to-white border-amber-200/80 hover:border-amber-300',
      activeRow: 'bg-gradient-to-r from-amber-100 via-orange-100/90 to-amber-50/70 border-amber-400 ring-1 ring-amber-300/60',
      btn: 'from-amber-500 to-orange-500',
      accentText: 'text-amber-700',
      eq: 'from-amber-500 to-orange-500'
    },
    {
      row: 'bg-gradient-to-r from-violet-50 via-indigo-50/75 to-white border-violet-200/80 hover:border-violet-300',
      activeRow: 'bg-gradient-to-r from-violet-100 via-indigo-100/90 to-violet-50/70 border-violet-400 ring-1 ring-violet-300/60',
      btn: 'from-violet-500 to-indigo-600',
      accentText: 'text-violet-700',
      eq: 'from-violet-500 to-indigo-600'
    },
    {
      row: 'bg-gradient-to-r from-rose-50 via-pink-50/75 to-white border-rose-200/80 hover:border-rose-300',
      activeRow: 'bg-gradient-to-r from-rose-100 via-pink-100/90 to-rose-50/70 border-rose-400 ring-1 ring-rose-300/60',
      btn: 'from-rose-500 to-pink-600',
      accentText: 'text-rose-700',
      eq: 'from-rose-500 to-pink-600'
    }
  ];

  const renderPlaylistPreview = () => (
    <div className="bg-gradient-to-br from-emerald-50/50 via-white to-sky-50/60 rounded-2xl border border-teal-200/70 p-2.5 space-y-2 shadow-xs">
      {playlistItems.length === 0 ? (
        <div className="p-6 flex items-center justify-center">
          <p className="text-xs font-medium text-slate-400">Belum ada daftar lagu</p>
        </div>
      ) : (
        playlistItems.slice(0, 5).map((rawTrack, idx) => {
          const isCurrent = currentTrackIndex === idx;
          const fallbackMeta = resolveTrackMetadata(rawTrack);
          const title = rawTrack.title || rawTrack.field2 || fallbackMeta.title;
          const creator = rawTrack.creator || rawTrack.field3 || fallbackMeta.creator;
          const vocalist = rawTrack.vocalist || rawTrack.field4 || fallbackMeta.vocalist;
          const palette = PLAYLIST_ROW_PALETTES[idx % PLAYLIST_ROW_PALETTES.length];

          return (
            <div
              key={rawTrack.id || idx}
              onClick={() => handlePlayTrack(idx)}
              className={cn(
                "px-3 py-2.5 rounded-xl border transition-all duration-150 flex items-center gap-3 group cursor-pointer min-h-[56px] hover:shadow-xs",
                isCurrent ? palette.activeRow : palette.row
              )}
            >
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  handlePlayTrack(idx);
                }}
                className={cn(
                  "w-9 h-9 rounded-xl bg-gradient-to-br text-white flex items-center justify-center shrink-0 shadow-sm group-hover:scale-105 transition-transform cursor-pointer",
                  palette.btn
                )}
                title={isCurrent && isPlaying ? "Jeda" : "Putar"}
              >
                {isCurrent && isPlaying ? <Pause size={14} fill="currentColor" /> : <Play size={14} fill="currentColor" className="ml-0.5" />}
              </button>

              <div className="flex-1 min-w-0">
                <h4 className={cn("text-xs sm:text-sm truncate transition-colors", isCurrent ? cn("font-bold", palette.accentText) : "font-semibold text-slate-800 group-hover:text-slate-950")}>
                  {title}
                </h4>
                <p className="text-[11px] text-slate-600/90 truncate mt-0.5">
                  Cipt. {creator}{vocalist ? ` · ${vocalist}` : ''}
                </p>
              </div>

              {isCurrent && isPlaying ? (
                <div className="flex gap-0.5 items-end h-3.5 pr-1 shrink-0" aria-label="Sedang diputar">
                  {[0.6, 0.4, 0.8, 0.5, 0.7].map((h, i) => (
                    <motion.div
                      key={i}
                      animate={{ height: ['30%', '100%', '30%'] }}
                      transition={{ repeat: Infinity, duration: h + 0.4, delay: i * 0.1 }}
                      className={cn("w-0.5 rounded-full bg-gradient-to-t", palette.eq)}
                    />
                  ))}
                </div>
              ) : (
                <span className={cn("text-[11px] font-semibold opacity-75 group-hover:opacity-100 transition-opacity pr-1 shrink-0", palette.accentText)}>
                  Putar
                </span>
              )}
            </div>
          );
        })
      )}
      {playlistItems.length > 5 && (
        <Link
          to="/playlist"
          state={{ selectedTrackId: currentTrackIndex !== null ? playlistItems[currentTrackIndex]?.id : undefined }}
          className="flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-gradient-to-r from-emerald-100/80 via-teal-100/80 to-sky-100/80 hover:from-emerald-200/80 hover:to-sky-200/80 text-xs font-bold text-teal-900 transition-colors"
        >
          <span>Lihat Semua {playlistItems.length} Lagu HW</span>
          <ChevronRight size={14} />
        </Link>
      )}
    </div>
  );

  const canViewUmumPandu = React.useMemo(() => {
    if (!isAuthenticated || !user) return false;
    const isPriv =
      user.role === 'admin' ||
      user.role === 'admin_pandu' ||
      user.role === 'admin_bendahara' ||
      user.role === 'superadmin' ||
      user.role === 'admin_diklat' ||
      user.role === 'diklat' ||
      (user as any).activeRole === 'admin' ||
      (user as any).activeRole === 'admin_pandu' ||
      (user as any).activeRole === 'admin_bendahara' ||
      (user as any).activeRole === 'superadmin' ||
      (user as any).adminType === 'diklat';
    if (isPriv) return true;
    const rawKta = String((user as any).noKta ?? (user as any).nomorKta ?? (user as any).nbm ?? '').trim();
    const lower = rawKta.toLowerCase();
    return Boolean(rawKta && rawKta !== '-' && lower !== 'null' && lower !== 'undefined');
  }, [isAuthenticated, user]);

  useEffect(() => {
    const timer = setTimeout(() => {
      try {
        if (searchQuery.trim().length > 1) {
          const q = searchQuery.trim().toLowerCase();
          
          const filteredMateri = (materiList || []).filter(m => {
            if (!m) return false;
            if (m.kategori === 'umum_pandu' && !canViewUmumPandu) return false;
            return (m.kategori === 'umum' || m.kategori === 'umum_pandu') && (
              String(m.judul || '').toLowerCase().includes(q) ||
              String(m.konten || '').toLowerCase().includes(q)
            );
          }).slice(0, 15).map(item => ({ ...item, type: 'materi' }));

          const filteredVideos = (galleryItems || []).filter(v => 
            v && String(v.field2 || '').toLowerCase().includes(q)
          ).slice(0, 10).map(item => ({ ...item, type: 'video' }));

          const filteredAudio = (playlistItems || []).filter(a => 
            a && String(a.field2 || '').toLowerCase().includes(q)
          ).slice(0, 10).map(item => ({ ...item, type: 'audio' }));

          setSearchResults([...filteredMateri, ...filteredVideos, ...filteredAudio]);
        } else {
          setSearchResults([]);
        }
      } catch (e) {
        console.error('Error during search calculation:', e);
        setSearchResults([]);
      }
    }, 150);

    return () => clearTimeout(timer);
  }, [searchQuery, materiList, galleryItems, playlistItems, canViewUmumPandu]);

  // Removed redundant line - activeTrainings is memoized above

  const handleSelectTrainingForRegistration = (act: any) => {
    setShowTrainingModal(false);
    if (isAuthenticated) {
      navigate('/daftar-pelatihan', { state: { activity: act } });
    } else {
      setSelectedTrainingForReg(act);
      setShowRequirementModal(true);
    }
  };

  const publishedHomeActivities = sortActivitiesNewestFirst(
    (activitiesList || []).filter(
      a =>
        a.isPublished !== false &&
        !isOnlyTrainingActivity(a) &&
        String(a.status || 'Buka').trim().toLowerCase() !== 'tutup' &&
        String(a.status || 'Buka').trim().toLowerCase() !== 'selesai'
    )
  );
  const hasHomeActivities = publishedHomeActivities.length > 0;
  const hasActiveTrainings = Boolean(activeTrainings && activeTrainings.length > 0);
  const useThreeColAgendaLayout = hasHomeActivities && !hasActiveTrainings;
  const useThreeColTrainingLayout = hasActiveTrainings && !hasHomeActivities;
  const useDualLeftColumnLayout = hasHomeActivities && hasActiveTrainings;
  const hasHomeAgendaOrTraining = hasHomeActivities || hasActiveTrainings;
  const isSingleAgendaThreeCol = useThreeColAgendaLayout && publishedHomeActivities.slice(0, 2).length === 1;
  const isSingleTrainingThreeCol = useThreeColTrainingLayout && (activeTrainings || []).slice(0, 2).length === 1;

  const renderProgramDirektoriSection = (stretchHeight = false) => (
    <section className={cn("flex flex-col gap-4", stretchHeight && "h-full")}>
      <div className="flex items-center gap-2.5 shrink-0">
        <span className="w-1.5 h-5 rounded-full bg-gradient-to-b from-amber-400 via-emerald-700 to-slate-900 shrink-0" aria-hidden="true" />
        <h3 className="font-display font-bold text-base sm:text-lg text-slate-900">Program & Direktori</h3>
      </div>
      <div className={cn("flex flex-col gap-2.5", stretchHeight && "flex-1")}>
        <button
          type="button"
          onClick={() => setShowTrainingModal(true)}
          className={cn(
            "w-full px-4 py-3.5 rounded-2xl bg-white border border-slate-200/85 hover:border-emerald-300/90 shadow-[0_2px_10px_rgba(15,23,42,0.03)] hover:shadow-md hover:-translate-y-0.5 flex items-center gap-3.5 transition-all duration-150 text-left cursor-pointer group",
            stretchHeight && "flex-1"
          )}
        >
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-emerald-800 to-teal-900 text-amber-200 ring-1 ring-inset ring-white/15 flex items-center justify-center shrink-0 shadow-sm group-hover:scale-105 transition-transform">
            <GraduationCap size={19} />
          </div>
          <div className="flex-1 min-w-0">
            <h4 className="text-sm font-semibold text-slate-900 group-hover:text-emerald-950 transition-colors">Pelatihan HW Jateng</h4>
            <p className="text-xs text-slate-500 truncate">Jaya Melati 1, 2, Jaya Matahari 1, dan Jaya Pertiwi</p>
          </div>
          <ChevronRight size={16} className="text-emerald-700 opacity-70 group-hover:opacity-100 group-hover:translate-x-0.5 shrink-0 transition-all" />
        </button>

        <Link
          to="/pelatih-nasional"
          className={cn(
            "w-full px-4 py-3.5 rounded-2xl bg-white border border-slate-200/85 hover:border-amber-300/90 shadow-[0_2px_10px_rgba(15,23,42,0.03)] hover:shadow-md hover:-translate-y-0.5 flex items-center gap-3.5 transition-all duration-150 group",
            stretchHeight && "flex-1"
          )}
        >
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-amber-500 to-amber-700 text-white ring-1 ring-inset ring-white/20 flex items-center justify-center shrink-0 shadow-sm group-hover:scale-105 transition-transform">
            <Award size={19} />
          </div>
          <div className="flex-1 min-w-0">
            <h4 className="text-sm font-semibold text-slate-900 group-hover:text-amber-950 transition-colors">Direktori Pelatih Nasional</h4>
            <p className="text-xs text-slate-500 truncate">Daftar pelatih kategori Jaya Matahari 1 & 2</p>
          </div>
          <ChevronRight size={16} className="text-amber-700 opacity-70 group-hover:opacity-100 group-hover:translate-x-0.5 shrink-0 transition-all" />
        </Link>

        <Link
          to="/kegiatan"
          className={cn(
            "w-full px-4 py-3.5 rounded-2xl bg-white border border-slate-200/85 hover:border-slate-300 shadow-[0_2px_10px_rgba(15,23,42,0.03)] hover:shadow-md hover:-translate-y-0.5 flex items-center gap-3.5 transition-all duration-150 group",
            stretchHeight && "flex-1"
          )}
        >
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-slate-800 to-slate-950 text-emerald-300 ring-1 ring-inset ring-white/15 flex items-center justify-center shrink-0 shadow-sm group-hover:scale-105 transition-transform">
            <Calendar size={19} />
          </div>
          <div className="flex-1 min-w-0">
            <h4 className="text-sm font-semibold text-slate-900 group-hover:text-slate-950 transition-colors">Agenda & Kegiatan</h4>
            <p className="text-xs text-slate-500 truncate">Rapat, silaturahmi, perkemahan, dan musyawarah</p>
          </div>
          <ChevronRight size={16} className="text-slate-600 opacity-70 group-hover:opacity-100 group-hover:translate-x-0.5 shrink-0 transition-all" />
        </Link>

        {isAuthenticated && (
          <Link
            to="/kwarda-ptma"
            className={cn(
              "w-full px-4 py-3.5 rounded-2xl bg-white border border-slate-200/85 hover:border-emerald-300/90 shadow-[0_2px_10px_rgba(15,23,42,0.03)] hover:shadow-md hover:-translate-y-0.5 flex items-center gap-3.5 transition-all duration-150 group",
              stretchHeight && "flex-1"
            )}
          >
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-teal-700 to-emerald-900 text-amber-200 ring-1 ring-inset ring-white/15 flex items-center justify-center shrink-0 shadow-sm group-hover:scale-105 transition-transform">
              <Building2 size={19} />
            </div>
            <div className="flex-1 min-w-0">
              <h4 className="text-sm font-semibold text-slate-900 group-hover:text-emerald-950 transition-colors">Kwarda & Qabilah PTMA</h4>
              <p className="text-xs text-slate-500 truncate">Struktur pengurus, Dewan Sugli, qabilah, dan kegiatan</p>
            </div>
            <ChevronRight size={16} className="text-emerald-700 opacity-70 group-hover:opacity-100 group-hover:translate-x-0.5 shrink-0 transition-all" />
          </Link>
        )}
      </div>
    </section>
  );

  const renderPerangkatPanduSection = (isSideBySide: boolean, stretchHeight = false) => (
    <section className={cn("flex flex-col gap-4", stretchHeight && "h-full")}>
      <div className="flex items-center gap-2.5 shrink-0">
        <span className="w-1.5 h-5 rounded-full bg-gradient-to-b from-amber-400 via-emerald-700 to-slate-900 shrink-0" aria-hidden="true" />
        <h3 className="font-display font-bold text-base sm:text-lg text-slate-900">Perangkat Pandu</h3>
      </div>
      <div
        className={cn(
          "grid gap-2.5",
          stretchHeight && "flex-1 lg:grid-rows-4",
          isSideBySide ? "grid-cols-1 sm:grid-cols-2 md:grid-cols-1" : "grid-cols-1 sm:grid-cols-2 lg:grid-cols-1"
        )}
      >
        <FeatureCard
          to="/quran"
          icon={Book}
          label="Al-Qur'an Digital (Kemenag)"
          cardTone="bg-white border-slate-200/85 hover:border-emerald-300/90"
          iconTone="from-emerald-800 to-teal-900 text-amber-200"
          chevronTone="text-emerald-700"
          className={stretchHeight ? "h-full" : ""}
        />
        <FeatureCard
          to="/tools?type=morse"
          icon={Zap}
          label="Penerjemah Sandi Morse"
          cardTone="bg-white border-slate-200/85 hover:border-amber-300/90"
          iconTone="from-amber-500 to-amber-700 text-white"
          chevronTone="text-amber-700"
          className={stretchHeight ? "h-full" : ""}
        />
        <FeatureCard
          to="/tools?type=semafor"
          icon={Share2}
          label="Penerjemah Semafor"
          cardTone="bg-white border-slate-200/85 hover:border-slate-300"
          iconTone="from-slate-800 to-slate-950 text-emerald-300"
          chevronTone="text-slate-600"
          className={stretchHeight ? "h-full" : ""}
        />
        <FeatureCard
          to="/tools?type=translate"
          icon={Languages}
          label="Penerjemah Bahasa"
          cardTone="bg-white border-slate-200/85 hover:border-emerald-300/90"
          iconTone="from-teal-700 to-emerald-900 text-amber-200"
          chevronTone="text-emerald-700"
          className={stretchHeight ? "h-full" : ""}
        />
      </div>
    </section>
  );

  const renderAgendaSection = (compactThreeCol: boolean) => {
    if (!hasHomeActivities) return null;
    const homeActivitiesToShow = publishedHomeActivities.slice(0, 2);
    const isOddActivityCount = homeActivitiesToShow.length % 2 === 1;
    const isSingleCompactCard = compactThreeCol && homeActivitiesToShow.length === 1;

    return (
      <section className={cn("flex flex-col gap-4", compactThreeCol && "md:col-span-2 lg:col-span-1", isSingleCompactCard && "h-full")}>
        <div className="flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <span className="w-1.5 h-5 rounded-full bg-gradient-to-b from-amber-400 via-emerald-700 to-slate-900 shrink-0" aria-hidden="true" />
            <h3 className="font-display font-bold text-base sm:text-lg text-slate-900">Agenda & Kegiatan Terbaru</h3>
          </div>
          <Link to="/kegiatan" className="text-xs font-semibold text-emerald-700 hover:text-emerald-900 inline-flex items-center gap-1 whitespace-nowrap transition-colors">
            <span>Lihat Semua</span>
            <ChevronRight size={14} />
          </Link>
        </div>

        <div
          className={cn(
            "grid gap-4",
            isSingleCompactCard && "flex-1",
            compactThreeCol
              ? "grid-cols-1 md:grid-cols-2 lg:grid-cols-1"
              : "grid-cols-1 sm:grid-cols-2"
          )}
        >
          {homeActivitiesToShow.map((act: any, idx: number) => {
            const title = act.namaKegiatan || act.title || `Kegiatan HW ${idx + 1}`;
            const loc = act.lokasi || act.location || 'Jawa Tengah';
            const date = act.tanggal || act.startDate || 'Segera';
            const rawImg = act.gambarUrl || act.imageUrl || act.gambar || act.posterUrl || act.coverImage;
            const img = rawImg ? (getDriveDirectLink(rawImg) || rawImg) : '';
            const cat = act.kategori || act.category || 'Silaturahmi';
            const isExt = isExternalRegistration(act);
            const pCount = homeActivityParticipantCountMap[act.id] || 0;
            const isFullWidth = isOddActivityCount && idx === homeActivitiesToShow.length - 1;

            return (
              <div
                key={act.id || idx}
                className={cn(
                  "bg-white rounded-2xl border border-slate-200/80 hover:border-teal-300 transition-colors overflow-hidden flex flex-col justify-between",
                  isSingleCompactCard && "h-full",
                  compactThreeCol
                    ? isFullWidth && "md:col-span-2 md:flex-row lg:col-span-1 lg:flex-col"
                    : isFullWidth && "sm:col-span-2 sm:flex-row"
                )}
              >
                <div
                  className={cn(
                    "flex flex-col",
                    isSingleCompactCard && "h-full flex-1",
                    compactThreeCol
                      ? isFullWidth && "md:flex-row md:w-full lg:flex-col"
                      : isFullWidth && "sm:flex-row sm:w-full"
                  )}
                >
                  {img ? (
                    <div
                      className={cn(
                        "aspect-[16/9] w-full bg-slate-100 overflow-hidden shrink-0",
                        isSingleCompactCard
                          ? "md:w-[44%] md:aspect-auto md:min-h-[210px] lg:w-full lg:aspect-auto lg:h-[126px] lg:min-h-0"
                          : compactThreeCol
                            ? isFullWidth && "md:w-[44%] md:aspect-auto md:min-h-[220px] lg:w-full lg:aspect-[16/9] lg:min-h-0"
                            : isFullWidth && "sm:w-[44%] sm:aspect-auto sm:min-h-[220px]"
                      )}
                    >
                      <img
                        src={img}
                        alt={title}
                        loading="lazy"
                        decoding="async"
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                        onError={(e) => {
                          (e.target as HTMLImageElement).style.display = 'none';
                        }}
                      />
                    </div>
                  ) : (
                    <div
                      className={cn(
                        "aspect-[16/9] w-full bg-gradient-to-br from-emerald-700 via-teal-700 to-sky-800 flex items-center justify-center p-4 shrink-0",
                        isSingleCompactCard
                          ? "md:w-[44%] md:aspect-auto md:min-h-[210px] lg:w-full lg:aspect-auto lg:h-[126px] lg:min-h-0"
                          : compactThreeCol
                            ? isFullWidth && "md:w-[44%] md:aspect-auto md:min-h-[220px] lg:w-full lg:aspect-[16/9] lg:min-h-0"
                            : isFullWidth && "sm:w-[44%] sm:aspect-auto sm:min-h-[220px]"
                      )}
                    >
                      <Calendar size={32} className="text-sky-100/90" />
                    </div>
                  )}

                  <div className={cn("flex-1 flex flex-col justify-between", isFullWidth && "sm:min-w-0")}>
                    <div
                      className={cn(
                        isSingleCompactCard
                          ? "p-4 space-y-2 lg:p-3.5 lg:space-y-1.5"
                          : "p-4 space-y-2",
                        !compactThreeCol && isFullWidth && "sm:p-5 sm:space-y-2.5"
                      )}
                    >
                      <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                        <span className="font-medium text-teal-700">{cat}</span>
                        <span aria-hidden="true">·</span>
                        <span>{act.status || 'Buka'}</span>
                        {isSingleCompactCard && !isExt && (
                          <>
                            <span aria-hidden="true" className="hidden lg:inline">·</span>
                            <span className="hidden lg:inline font-medium text-slate-600 tabular-nums">{pCount} peserta</span>
                          </>
                        )}
                        {isExt && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>Tautan Eksternal</span>
                          </>
                        )}
                      </div>
                      <h4
                        className={cn(
                          "font-display font-bold text-slate-900 leading-snug line-clamp-2",
                          !compactThreeCol && isFullWidth ? "text-sm sm:text-base" : "text-sm"
                        )}
                      >
                        {title}
                      </h4>
                      {act.deskripsi && (
                        <p
                          className={cn(
                            "text-xs text-slate-500 leading-relaxed",
                            isSingleCompactCard
                              ? "line-clamp-2 lg:line-clamp-1"
                              : !compactThreeCol && isFullWidth ? "line-clamp-3" : "line-clamp-2"
                          )}
                        >
                          {act.deskripsi}
                        </p>
                      )}
                      <div className={cn("flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600", isSingleCompactCard ? "pt-0.5" : "pt-1")}>
                        <span className="inline-flex items-center gap-1 truncate">
                          <MapPin size={13} className="text-teal-700 shrink-0" />
                          <span className="truncate">{loc}</span>
                        </span>
                        <span className="inline-flex items-center gap-1 truncate">
                          <Calendar size={13} className="text-sky-600 shrink-0" />
                          <span className="truncate">{date}</span>
                        </span>
                      </div>
                    </div>

                    <div
                      className={cn(
                        isSingleCompactCard
                          ? "px-4 pb-4 space-y-2 lg:px-3.5 lg:pb-3.5 lg:space-y-0"
                          : "px-4 pb-4 space-y-2.5",
                        !compactThreeCol && isFullWidth && "sm:px-5 sm:pb-5"
                      )}
                    >
                      {!isExt && (
                        <p className={cn("text-xs font-medium text-slate-600 tabular-nums", isSingleCompactCard && "lg:hidden")}>
                          {pCount} peserta terdaftar
                        </p>
                      )}
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            navigate('/kegiatan', { state: { selectedActivityId: act.id, openDetail: true, activity: act } });
                          }}
                          className={cn(
                            "flex-1 px-3.5 bg-gradient-to-r from-emerald-800 via-teal-800 to-slate-900 hover:from-emerald-900 hover:to-slate-950 text-white rounded-xl text-xs font-semibold shadow-xs flex items-center justify-center gap-1.5 active:scale-[0.99] transition-all cursor-pointer whitespace-nowrap",
                            isSingleCompactCard ? "py-2.5 lg:py-2" : "py-2.5"
                          )}
                        >
                          <span>Detail & Pendaftaran</span>
                          <ChevronRight size={14} className="shrink-0" />
                        </button>
                        <a
                          href={buildActivityShareWhatsAppUrl(act)}
                          target="_blank"
                          rel="noopener noreferrer"
                          title="Bagikan info & link kegiatan ini ke WhatsApp"
                          className={cn(
                            "px-3 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200/80 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer shadow-2xs whitespace-nowrap shrink-0",
                            isSingleCompactCard ? "py-2.5 lg:py-2" : "py-2.5"
                          )}
                        >
                          <Share2 size={14} className="text-emerald-600 shrink-0" />
                          <span>Share WA</span>
                        </a>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>
    );
  };

  const renderPelatihanSection = (compactThreeCol: boolean) => {
    if (!hasActiveTrainings) return null;
    const trainingsToShow = activeTrainings.slice(0, 2);
    const isOddTrainingCount = trainingsToShow.length % 2 === 1;
    const isSingleCompactCard = compactThreeCol && trainingsToShow.length === 1;

    return (
      <section className={cn("flex flex-col gap-4", compactThreeCol && "md:col-span-2 lg:col-span-1", isSingleCompactCard && "h-full")}>
        <div className="flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <span className="w-1.5 h-5 rounded-full bg-gradient-to-b from-amber-400 via-emerald-700 to-slate-900 shrink-0" aria-hidden="true" />
            <h3 className="font-display font-bold text-base sm:text-lg text-slate-900">Pelatihan HW Jateng</h3>
          </div>
          <button
            type="button"
            onClick={() => setShowTrainingModal(true)}
            className="text-xs font-semibold text-emerald-700 hover:text-emerald-900 inline-flex items-center gap-1 cursor-pointer whitespace-nowrap transition-colors"
          >
            <span>Lihat Semua {activeTrainings.length > 2 ? `(${activeTrainings.length})` : ''}</span>
            <ChevronRight size={14} />
          </button>
        </div>

        <div
          className={cn(
            "grid gap-4",
            isSingleCompactCard && "flex-1",
            compactThreeCol
              ? "grid-cols-1 md:grid-cols-2 lg:grid-cols-1"
              : "grid-cols-1 sm:grid-cols-2"
          )}
        >
          {trainingsToShow.map((act: any, idx: number) => {
            const title = act.namaKegiatan || act.jenisPelatihan || `Pelatihan HW ${idx + 1}`;
            const loc = act.lokasiPelatihan || act.lokasi || act.location || 'Pusdiklat HW Jateng';
            const date = act.tanggalPelatihan || act.tanggal || act.startDate || 'Jadwal Buka';
            const tingkatan = act.jenisPelatihan || act.tingkatan || 'Jaya Melati';
            const rawImg = act.gambarUrl || act.imageUrl || act.gambar || act.posterUrl || act.coverImage || act.thumbnailUrl;
            const img = rawImg ? (getDriveDirectLink(rawImg) || rawImg) : '';
            const isFullWidth = isOddTrainingCount && idx === trainingsToShow.length - 1;

            return (
              <div
                key={act.id || idx}
                className={cn(
                  "bg-white rounded-2xl border border-slate-200/80 hover:border-emerald-300 transition-colors overflow-hidden flex flex-col justify-between",
                  isSingleCompactCard && "h-full",
                  compactThreeCol
                    ? isFullWidth && "md:col-span-2 md:flex-row lg:col-span-1 lg:flex-col"
                    : isFullWidth && "sm:col-span-2 sm:flex-row"
                )}
              >
                <div
                  className={cn(
                    "flex flex-col",
                    isSingleCompactCard && "h-full flex-1",
                    compactThreeCol
                      ? isFullWidth && "md:flex-row md:w-full lg:flex-col"
                      : isFullWidth && "sm:flex-row sm:w-full"
                  )}
                >
                  {img ? (
                    <div
                      className={cn(
                        "aspect-[16/9] w-full bg-slate-100 overflow-hidden shrink-0",
                        isSingleCompactCard
                          ? "md:w-[44%] md:aspect-auto md:min-h-[210px] lg:w-full lg:aspect-auto lg:h-[126px] lg:min-h-0"
                          : compactThreeCol
                            ? isFullWidth && "md:w-[44%] md:aspect-auto md:min-h-[210px] lg:w-full lg:aspect-[16/9] lg:min-h-0"
                            : isFullWidth && "sm:w-[44%] sm:aspect-auto sm:min-h-[210px]"
                      )}
                    >
                      <img
                        src={getCorsSafeUrl(img, act.id) || img}
                        alt={title}
                        loading="lazy"
                        decoding="async"
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                        onError={(e) => {
                          (e.target as HTMLImageElement).style.display = 'none';
                        }}
                      />
                    </div>
                  ) : isFullWidth || isSingleCompactCard ? (
                    <div
                      className={cn(
                        "aspect-[16/9] w-full bg-gradient-to-br from-emerald-700 via-teal-700 to-sky-800 flex flex-col items-center justify-center gap-2 p-5 shrink-0 text-white",
                        isSingleCompactCard
                          ? "md:w-[44%] md:aspect-auto md:min-h-[210px] lg:w-full lg:aspect-auto lg:h-[126px] lg:min-h-0 lg:p-3"
                          : compactThreeCol
                            ? "md:w-[44%] md:aspect-auto md:min-h-[210px] lg:w-full lg:aspect-[16/9] lg:min-h-0"
                            : "sm:w-[44%] sm:aspect-auto sm:min-h-[210px]"
                      )}
                    >
                      <GraduationCap size={isSingleCompactCard ? 30 : 36} className="text-amber-300" />
                      <span className="text-xs font-bold uppercase tracking-wider text-emerald-50/90 text-center">{tingkatan}</span>
                    </div>
                  ) : null}

                  <div className={cn("flex-1 flex flex-col justify-between", isFullWidth && "sm:min-w-0")}>
                    <div
                      className={cn(
                        isSingleCompactCard
                          ? "p-4 space-y-2 lg:p-3.5 lg:space-y-1.5"
                          : "p-4 space-y-2",
                        !compactThreeCol && isFullWidth && "sm:p-5 sm:space-y-2.5"
                      )}
                    >
                      <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                        <span className="font-medium text-amber-700">{tingkatan}</span>
                        {act.status && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>{act.status}</span>
                          </>
                        )}
                      </div>
                      <h4
                        className={cn(
                          "font-display font-bold text-slate-900 leading-snug line-clamp-2",
                          !compactThreeCol && isFullWidth ? "text-sm sm:text-base" : "text-sm"
                        )}
                      >
                        {title}
                      </h4>
                      {act.deskripsi && (
                        <p
                          className={cn(
                            "text-xs text-slate-500 leading-relaxed",
                            isSingleCompactCard
                              ? "line-clamp-2 lg:line-clamp-1"
                              : !compactThreeCol && isFullWidth ? "line-clamp-3" : "line-clamp-2"
                          )}
                        >
                          {act.deskripsi}
                        </p>
                      )}
                      <div className={cn("flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600", isSingleCompactCard ? "pt-0.5" : "pt-1")}>
                        <span className="inline-flex items-center gap-1 truncate">
                          <MapPin size={13} className="text-amber-600 shrink-0" />
                          <span className="truncate">{loc}</span>
                        </span>
                        <span className="inline-flex items-center gap-1 truncate">
                          <Calendar size={13} className="text-emerald-700 shrink-0" />
                          <span className="truncate">{date}</span>
                        </span>
                      </div>
                    </div>
                    <div
                      className={cn(
                        "flex items-center gap-2",
                        isSingleCompactCard
                          ? "px-4 pb-4 lg:px-3.5 lg:pb-3.5"
                          : "px-4 pb-4",
                        !compactThreeCol && isFullWidth && "sm:px-5 sm:pb-5"
                      )}
                    >
                      <button
                        type="button"
                        onClick={() => handleSelectTrainingForRegistration(act)}
                        className={cn(
                          "flex-1 px-3.5 bg-gradient-to-r from-emerald-800 via-teal-800 to-slate-900 hover:from-emerald-900 hover:to-slate-950 text-white rounded-xl text-xs font-semibold shadow-xs flex items-center justify-center gap-1.5 active:scale-[0.99] transition-all cursor-pointer whitespace-nowrap",
                          isSingleCompactCard ? "py-2.5 lg:py-2" : "py-2.5"
                        )}
                      >
                        <GraduationCap size={15} className="shrink-0" />
                        <span>Daftar Pelatihan</span>
                        <ChevronRight size={14} className="shrink-0" />
                      </button>
                      <a
                        href={buildTrainingShareWhatsAppUrl(act)}
                        target="_blank"
                        rel="noopener noreferrer"
                        title="Bagikan info & link pelatihan ini ke WhatsApp"
                        className={cn(
                          "px-3 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200/80 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer shadow-2xs whitespace-nowrap shrink-0",
                          isSingleCompactCard ? "py-2.5 lg:py-2" : "py-2.5"
                        )}
                      >
                        <Share2 size={14} className="text-emerald-600 shrink-0" />
                        <span>Share WA</span>
                      </a>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>
    );
  };

  return (
    <div className="space-y-8 pb-6">
      {/* Executive Greeting & Search Hero Band (Obsidian-Emerald Gold Luxury) */}
      <section className="relative bg-gradient-to-br from-slate-950 via-emerald-950 to-slate-900 text-white rounded-3xl shadow-[0_22px_54px_rgba(2,6,23,0.22)] border border-emerald-500/25 p-5 sm:p-7 space-y-5">
        {/* Top luminous gold hairline & ambient emerald glow clipped inside rounded frame */}
        <div className="absolute inset-0 rounded-3xl overflow-hidden pointer-events-none" aria-hidden="true">
          <div className="absolute inset-x-0 top-0 h-[1.5px] bg-gradient-to-r from-transparent via-amber-300/65 to-transparent" />
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(251,191,36,0.13),transparent_52%)]" />
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_bottom_left,rgba(16,185,129,0.22),transparent_55%)]" />
        </div>

        <div className="relative z-20 grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-6 items-stretch">
          <div className="lg:col-span-7 flex flex-col justify-between gap-3.5">
            <div className="space-y-1.5">
              <p className="text-xs font-semibold text-amber-300/90 tracking-wide">
                Kwartir Wilayah Hizbul Wathan Jawa Tengah
              </p>
              <h2 className="text-2xl sm:text-3xl lg:text-[32px] font-display font-extrabold text-white tracking-tight text-balance leading-tight">
                {isAuthenticated
                  ? `Assalamu'alaikum, ${user?.namaLengkap || 'Anggota'}`
                  : "Assalamu'alaikum, Sahabat HW"}
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-0.5">
              <div className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 rounded-xl bg-white/[0.08] border border-white/15 text-xs font-semibold text-slate-100 whitespace-nowrap backdrop-blur-sm">
                <Calendar size={14} className="text-amber-300 shrink-0" />
                <span>{formatDate(currentTime)}</span>
              </div>
              {isAuthenticated && (
                <>
                  <Link
                    to="/profile"
                    className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 rounded-xl bg-white/[0.08] hover:bg-white/[0.15] border border-white/15 text-xs font-semibold text-slate-100 transition-colors whitespace-nowrap backdrop-blur-sm"
                  >
                    <UserIcon size={14} className="text-emerald-300 shrink-0" />
                    <span>Edit Profil</span>
                  </Link>
                  <button
                    type="button"
                    onClick={() => setIsDigitalCardOpen(true)}
                    className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 rounded-xl bg-amber-400/15 hover:bg-amber-400/25 border border-amber-300/35 text-xs font-semibold text-amber-200 transition-colors cursor-pointer whitespace-nowrap backdrop-blur-sm"
                  >
                    <IdCard size={15} className="text-amber-300 shrink-0" />
                    <span>Kartu Anggota</span>
                  </button>
                </>
              )}
            </div>
          </div>

          <div className="lg:col-span-5 flex flex-col justify-between gap-3">
            {/* Search Bar */}
            <div className="relative">
              <form onSubmit={(e) => e.preventDefault()} className="relative">
                <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" size={17} />
                <input
                  type="text"
                  placeholder="Cari materi, audio, video..."
                  value={searchQuery || ''}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full bg-white/95 border border-amber-200/35 rounded-xl py-3 pl-10 pr-10 focus:bg-white focus:border-amber-300 focus:ring-4 focus:ring-amber-300/20 outline-none text-sm text-slate-900 placeholder:text-slate-400 shadow-lg shadow-slate-950/25 transition-all"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-emerald-800 transition-colors p-1 cursor-pointer"
                    aria-label="Hapus pencarian"
                  >
                    <X size={16} />
                  </button>
                )}
              </form>

              {/* Live Search Results */}
              <AnimatePresence>
                {searchQuery.trim().length > 1 && (
                  <motion.div
                    initial={{ opacity: 0, y: -6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.15 }}
                    className="bg-white rounded-2xl border border-slate-200 shadow-xl mt-2 overflow-hidden z-30 absolute inset-x-0 text-slate-900"
                  >
                    <div className="px-3.5 py-2.5 border-b border-slate-100 flex items-center justify-between bg-slate-50">
                      <span className="text-xs font-medium text-slate-500">Hasil Pencarian</span>
                      <span className="text-xs font-semibold text-emerald-700 tabular-nums">{searchResults.length} ditemukan</span>
                    </div>

                    {searchResults.length > 0 ? (
                      <div className="max-h-[320px] overflow-y-auto divide-y divide-slate-100">
                        {searchResults.map((m, index) => {
                          const isMateri = m.type === 'materi';
                          const isVideo = m.type === 'video';
                          const isAudio = m.type === 'audio';
                          const itemKey = `search-${m.type}-${m.id || index}`;

                          return (
                            <div key={itemKey} className="transition-colors hover:bg-slate-50">
                              {isMateri && (
                                <Link
                                  to="/materi"
                                  state={{ searchQuery: m.judul, selectedMateriId: m.id, filter: m.kategori || 'umum' }}
                                  className="flex items-start gap-3 p-3 sm:p-3.5 transition-colors"
                                >
                                  <div className="w-10 h-10 rounded-lg p-1 bg-slate-50 border border-slate-200/70 flex items-center justify-center shrink-0 overflow-hidden mt-0.5">
                                    {m.coverImage ? (
                                      <img
                                        src={getCorsSafeUrl(m.coverImage, m.updatedAt || m.id)}
                                        alt={m.judul || 'Materi HW'}
                                        referrerPolicy="no-referrer"
                                        className="w-full h-full object-contain"
                                      />
                                    ) : (
                                      <BookOpen size={16} className="text-emerald-700" />
                                    )}
                                  </div>
                                  <div className="flex-1 min-w-0 space-y-0.5">
                                    <h4 className="text-xs sm:text-[13px] font-semibold text-slate-900 leading-snug break-words">
                                      {m.judul || 'Tanpa Judul'}
                                    </h4>
                                    {m.konten && (
                                      <p className="text-[11px] text-slate-600 leading-relaxed text-justify line-clamp-2 break-words">
                                        {m.konten}
                                      </p>
                                    )}
                                    <div className="flex flex-wrap items-center gap-1.5 pt-0.5 text-[11px] text-slate-500">
                                      <span className="font-medium text-emerald-700">
                                        {m.kategori === 'umum_pandu' ? 'Umum Pandu' : 'Materi Umum'}
                                      </span>
                                      {m.kategori === 'umum_pandu' && !isAuthenticated && (
                                        <>
                                          <span aria-hidden="true">·</span>
                                          <span className="text-amber-700 inline-flex items-center gap-1">
                                            <Lock size={10} /> Perlu Login
                                          </span>
                                        </>
                                      )}
                                    </div>
                                  </div>
                                  <ChevronRight size={14} className="text-slate-400 shrink-0 mt-1" />
                                </Link>
                              )}

                              {isVideo && (
                                <a
                                  href={m.field1 || '#'}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="flex items-center gap-3 p-3 transition-colors"
                                >
                                  <div className="w-9 h-9 rounded-lg bg-rose-50 flex items-center justify-center text-rose-600 shrink-0">
                                    <Youtube size={16} />
                                  </div>
                                  <div className="flex-1 min-w-0">
                                    <h4 className="text-xs font-semibold text-slate-800 truncate">{m.field2 || 'Video HW'}</h4>
                                    <p className="text-[11px] text-slate-500 truncate">Video YouTube</p>
                                  </div>
                                  <ChevronRight size={14} className="text-slate-400 shrink-0" />
                                </a>
                              )}

                              {isAudio && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    const idx = playlistItems.findIndex(p => p.id === m.id);
                                    if (idx !== -1) handlePlayTrack(idx);
                                    setSearchQuery('');
                                  }}
                                  className="w-full flex items-center gap-3 p-3 text-left transition-colors cursor-pointer"
                                >
                                  <div className="w-9 h-9 rounded-lg bg-sky-50 flex items-center justify-center text-sky-700 shrink-0">
                                    <Music size={16} />
                                  </div>
                                  <div className="flex-1 min-w-0">
                                    <h4 className="text-xs font-semibold text-slate-800 truncate">{m.field2 || 'Audio HW'}</h4>
                                    <p className="text-[11px] text-slate-500 truncate">Lagu & Mars HW</p>
                                  </div>
                                  <ChevronRight size={14} className="text-slate-400 shrink-0" />
                                </button>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    ) : (
                      <div className="p-5 text-center">
                        <p className="text-xs text-slate-500">
                          Tidak ada hasil yang cocok dengan &quot;{searchQuery}&quot;
                        </p>
                      </div>
                    )}

                    <div className="px-3.5 py-2.5 bg-slate-50 border-t border-slate-100 flex items-center justify-between">
                      <span className="text-[11px] text-slate-500">Jelajahi katalog lengkap</span>
                      <button
                        type="button"
                        onClick={() => {
                          navigate('/materi');
                          setSearchQuery('');
                        }}
                        className="text-xs font-semibold text-emerald-700 hover:underline flex items-center gap-1 cursor-pointer"
                      >
                        Buka Materi <ChevronRight size={13} />
                      </button>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* Quick Channel Links */}
            <div className="flex flex-wrap items-center justify-start lg:justify-end gap-2 pt-0.5">
              <button
                type="button"
                onClick={handleInstallClick}
                className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 rounded-xl bg-white/[0.08] hover:bg-white/[0.15] border border-white/15 text-xs font-semibold text-slate-100 transition-colors cursor-pointer whitespace-nowrap backdrop-blur-sm"
              >
                <Smartphone size={14} className="text-amber-300 shrink-0" />
                <span>Simpan di HP</span>
              </button>
              <div className="flex items-center gap-1.5">
                <a
                  href="https://www.instagram.com/hwjateng"
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="Instagram HW Jateng"
                  title="Instagram @hwjateng"
                  className="w-10 h-10 rounded-xl bg-white/[0.08] hover:bg-white/[0.15] border border-white/15 flex items-center justify-center text-slate-100 hover:text-amber-300 transition-colors backdrop-blur-sm"
                >
                  <Instagram size={16} />
                </a>
                <a
                  href="https://www.tiktok.com/@hwjateng"
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="TikTok HW Jateng"
                  title="TikTok @hwjateng"
                  className="w-10 h-10 rounded-xl bg-white/[0.08] hover:bg-white/[0.15] border border-white/15 flex items-center justify-center text-slate-100 hover:text-amber-300 transition-colors backdrop-blur-sm"
                >
                  <svg viewBox="0 0 24 24" className="w-4 h-4 fill-current" aria-hidden="true">
                    <path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-2.88 2.5 2.89 2.89 0 0 1-2.89-2.89 2.89 2.89 0 0 1 2.89-2.89c.28 0 .54.04.79.1V9.01a6.33 6.33 0 0 0-.79-.05 6.34 6.34 0 0 0-6.34 6.34 6.34 6.34 0 0 0 6.34 6.34 6.34 6.34 0 0 0 6.33-6.34V8.69a8.18 8.18 0 0 0 4.78 1.52V6.76a4.85 4.85 0 0 1-1.01-.07Z" />
                  </svg>
                </a>
                <a
                  href="https://www.youtube.com/@hwjateng"
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="YouTube HW Jateng"
                  title="YouTube @hwjateng"
                  className="w-10 h-10 rounded-xl bg-white/[0.08] hover:bg-white/[0.15] border border-white/15 flex items-center justify-center text-slate-100 hover:text-amber-300 transition-colors backdrop-blur-sm"
                >
                  <Youtube size={16} />
                </a>
                <a
                  href="https://wa.me/6289688754000"
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="WhatsApp HW Jateng"
                  title="WhatsApp 6289688754000"
                  className="w-10 h-10 rounded-xl bg-white/[0.08] hover:bg-white/[0.15] border border-white/15 flex items-center justify-center text-slate-100 hover:text-emerald-300 transition-colors backdrop-blur-sm"
                >
                  <svg viewBox="0 0 24 24" className="w-4 h-4 fill-current" aria-hidden="true">
                    <path d="M12.04 2C6.51 2 2.02 6.48 2.02 12c0 1.77.46 3.5 1.34 5.02L2 22l5.11-1.34A9.96 9.96 0 0 0 12.04 22C17.57 22 22.06 17.52 22.06 12S17.57 2 12.04 2Zm5.82 14.12c-.25.7-1.45 1.34-2 1.42-.51.08-1.15.11-1.86-.12-.43-.14-.99-.32-1.7-.63-2.99-1.29-4.94-4.3-5.09-4.5-.15-.2-1.22-1.62-1.22-3.1 0-1.48.77-2.2 1.05-2.5.27-.3.6-.38.8-.38.2 0 .4.01.57.01.18.01.43-.07.67.51.25.6.84 2.05.91 2.2.08.15.13.33.03.53-.1.2-.15.33-.3.51-.15.18-.32.4-.45.54-.15.15-.31.32-.13.62.18.3.8 1.32 1.72 2.14 1.18 1.05 2.18 1.38 2.48 1.53.3.15.48.13.66-.08.18-.2.75-.88.95-1.18.2-.3.4-.25.67-.15.28.1 1.75.83 2.05.98.3.15.5.22.58.35.07.12.07.72-.18 1.42Z" />
                  </svg>
                </a>
              </div>
            </div>
          </div>
        </div>

        {/* Clean Announcement Strip */}
        {runningTextActive && runningText && (
          <div className="relative z-10 pt-3 border-t border-white/10 flex items-center gap-2.5 text-xs text-slate-200 overflow-hidden">
            <span className="font-semibold text-amber-300 shrink-0">{runningTextLabel || 'Info:'}</span>
            <div className="flex-1 overflow-hidden">
              <div className="animate-marquee text-slate-100/90">
                <span className="pr-12">{runningText}</span>
                <span className="pr-12" aria-hidden="true">{runningText}</span>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Main Services Grid (12 modules - public access) */}
      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1 sm:gap-4">
          <div className="flex items-center gap-2.5">
            <span className="w-1.5 h-5 rounded-full bg-gradient-to-b from-amber-400 via-emerald-700 to-slate-900 shrink-0" aria-hidden="true" />
            <h3 className="font-display font-bold text-base sm:text-lg text-slate-900">Layanan Utama</h3>
          </div>
          <span className="text-xs text-slate-500 pl-4 sm:pl-0">Akses cepat modul organisasi &amp; kepanduan</span>
        </div>

        <div className="grid grid-cols-3 sm:grid-cols-4 lg:grid-cols-6 xl:grid-cols-12 gap-2.5 sm:gap-3">
          <MenuCard to="/about" icon={UserIcon} label="Profil HW" gradient="from-emerald-800 to-teal-900 text-amber-200" />
          <MenuCard to="/gallery" icon={ImageIcon} label="Galeri" gradient="from-slate-800 to-slate-950 text-amber-300" />
          <MenuCard to="/playlist" icon={Music} label="Musik HW" gradient="from-amber-500 to-amber-700 text-white" />
          <MenuCard to="/kegiatan" icon={Calendar} label="Kegiatan" gradient="from-teal-700 to-emerald-900 text-emerald-100" />
          <MenuCard onClick={() => setShowTrainingModal(true)} icon={GraduationCap} label="Pelatihan" gradient="from-emerald-800 to-slate-900 text-amber-300" />
          <MenuCard href="https://kta.hwjateng.org/" target="_blank" icon={CreditCard} label="KTA" gradient="from-amber-600 to-yellow-700 text-white" />
          <MenuCard to="/materi" icon={BookOpen} label="Materi HW" gradient="from-emerald-700 to-teal-800 text-white" />
          <MenuCard to="/e-majalah" icon={Book} label="E-Majalah" gradient="from-teal-700 to-emerald-900 text-amber-200" />
          <MenuCard to="/bahasa-isyarat" icon={Hand} label="Bahasa Isyarat" gradient="from-teal-700 to-emerald-900 text-amber-200" />
          <MenuCard onClick={() => setShowSosmedModal(true)} icon={Share2} label="Media Sosial" gradient="from-slate-800 to-emerald-950 text-emerald-200" />
          <MenuCard onClick={() => setShowContactModal(true)} icon={Phone} label="Kontak" gradient="from-amber-500 to-orange-600 text-white" />
          <MenuCard href="https://kedaihw.com" target="_blank" icon={Store} label="Kedai HW" gradient="from-slate-900 to-slate-800 text-amber-300" />
        </div>
      </section>

      {/* HW GO – Survival Adventure (Additional Standalone Module) */}
      <HwGoHomeCard />

      {/* Authenticated Dashboard Section */}
      {isAuthenticated && user && (() => {
        const isSuperAdmin = isSuperAdminUser(user);
        const isDiklatAdmin = isDiklatAdminUser(user);
        const isPanduAdmin = isPanduAdminUser(user);
        const isBendaharaAdmin = isBendaharaAdminUser(user);
        const isAdminAccount = isAdminPortalUser(user);

        // Built-in Super Admin & Admin Diklat retain their dedicated Admin dashboard grid
        if (isSuperAdmin || isDiklatAdmin) {
          const adminTitle = isSuperAdmin ? 'Dasbor Super Admin' : 'Dasbor Admin';
          return (
            <section className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <span className="w-1.5 h-5 rounded-full bg-gradient-to-b from-amber-400 via-emerald-700 to-slate-900 shrink-0" aria-hidden="true" />
                  <h3 className="font-display font-bold text-base sm:text-lg text-slate-900">
                    {adminTitle}
                  </h3>
                </div>
                <Link
                  to="/admin"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-slate-900 via-emerald-950 to-teal-900 hover:opacity-95 text-white border border-emerald-500/30 text-xs font-semibold shadow-sm transition-all whitespace-nowrap"
                >
                  <Shield size={14} className="text-amber-300" />
                  <span>Buka {adminTitle}</span>
                  <ChevronRight size={14} className="text-emerald-300" />
                </Link>
              </div>
              <div className={cn("grid grid-cols-3 sm:grid-cols-4 gap-2.5 sm:gap-3", isSuperAdmin ? "lg:grid-cols-5 xl:grid-cols-10" : "lg:grid-cols-4 xl:grid-cols-8")}>
                <MenuCard to="/admin" icon={Shield} label="Dasbor Admin" gradient="from-slate-900 to-emerald-950 text-amber-300" />
                <MenuCard to="/admin?tab=kegiatan" icon={Calendar} label="Kegiatan" gradient="from-amber-500 to-amber-700 text-white" />
                <MenuCard to="/admin?tab=pelatihan" icon={GraduationCap} label="Pelatihan" gradient="from-emerald-800 to-teal-900 text-amber-200" />
                <MenuCard to="/admin?tab=kwarda-ptma" icon={Building2} label="Kwarda / PTMA" gradient="from-slate-800 to-slate-950 text-emerald-300" />
                <MenuCard to="/admin?tab=skt-hw" icon={Award} label="SKT HW" gradient="from-teal-700 to-emerald-900 text-amber-200" />
                <MenuCard to="/admin?tab=materi" icon={BookOpen} label="Materi" gradient="from-emerald-700 to-teal-800 text-white" />
                <MenuCard to="/admin?tab=konten" icon={Layers} label="Konten" gradient="from-amber-600 to-yellow-700 text-white" />
                {isSuperAdmin && (
                  <MenuCard to="/admin?tab=admin" icon={Users} label="Staff Admin" gradient="from-slate-800 to-slate-900 text-amber-300" />
                )}
                {isSuperAdmin && (
                  <MenuCard to="/admin?tab=pengaturan" icon={Sparkles} label="Pengaturan" gradient="from-emerald-900 to-slate-950 text-amber-300" />
                )}
                <MenuCard to="/profile" icon={UserIcon} label="Akun Saya" gradient="from-teal-800 to-slate-900 text-emerald-200" />
              </div>
            </section>
          );
        }

        const allUserRoles = [
          ...(Array.isArray(user.roles) ? user.roles : []),
          user.role,
          user.activeRole,
        ]
          .filter(Boolean)
          .map((r) => String(r).trim().toLowerCase());

        const hasKwardaPtmaRole = allUserRoles.some((r) =>
          ['kwarda', 'ptma', 'admin_kwarda', 'qabilah', 'qabilah_ptma'].includes(r)
        );
        const hasPelatihQabilahRole = isPelatihQabilahUser(user, sktPelatihList);

        const isStaffMemberAdmin = isAdminAccount;
        const staffAdminLabel = isBendaharaAdmin
          ? 'Dasbor Admin Bendahara'
          : isPanduAdmin
          ? 'Dasbor Admin Pandu'
          : 'Dasbor Admin Petugas';
        const staffAdminBadge = isBendaharaAdmin
          ? 'Admin Bendahara'
          : isPanduAdmin
          ? 'Admin Pandu'
          : 'Admin Petugas';
        const staffAdminTo = isBendaharaAdmin
          ? '/admin?tab=kwarda-ptma&subtab=keuangan'
          : isPanduAdmin
          ? '/admin?tab=kegiatan'
          : '/admin';

        const memberRoles = Array.from(
          new Set(
            [
              ...(Array.isArray(user.roles) ? user.roles : []),
              user.role,
              ...(hasPelatihQabilahRole ? ['pelatih_qabilah'] : []),
            ]
              .map((r) => String(r || '').trim())
              .filter((r) => Boolean(r) && !['admin', 'admin_pandu', 'admin_bendahara', 'superadmin', 'diklat', 'admin_diklat'].includes(r.toLowerCase()))
          )
        );
        const displayRoles = memberRoles.length > 0 ? memberRoles : ['umum'];

        const activeRoleKey = String(user.activeRole || user.role || '').trim().toLowerCase();
        const activeRoleDisplay =
          activeRoleKey === 'admin'
            ? 'Admin Petugas'
            : getMemberRoleLabel(user.activeRole || user.role);

        const assignedTrainerEntries = getAssignedTrainingActivitiesForUser(
          user,
          trainingSettingsState,
          trainingActivities.length > 0 ? trainingActivities : activitiesList
        );
        const isPelatihDasborVisible = !isStaffMemberAdmin && assignedTrainerEntries.length > 0;
        const trainerRoleLabel = assignedTrainerEntries.some((e) => e.isPelatih)
          ? 'Pelatih'
          : 'Asisten Pelatih';

        const memberMenuCount =
          7 +
          (hasKwardaPtmaRole ? 1 : 0) +
          (hasPelatihQabilahRole ? 1 : 0) +
          (isStaffMemberAdmin ? 1 : 0) +
          (isPelatihDasborVisible ? 1 : 0);
        const memberGridCols =
          memberMenuCount >= 9
            ? 'grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5'
            : memberMenuCount >= 8
            ? 'grid-cols-2 sm:grid-cols-4 lg:grid-cols-4'
            : memberMenuCount === 7
            ? 'grid-cols-2 sm:grid-cols-4 lg:grid-cols-7'
            : 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-6';

        return (
          <section className="space-y-4">
            <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-slate-950 via-emerald-950 to-slate-900 border border-emerald-500/25 p-5 sm:p-6 shadow-[0_20px_50px_rgba(2,6,23,0.22)] space-y-5">
              {/* Top luminous gold hairline & ambient radial depth */}
              <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-[1.5px] bg-gradient-to-r from-transparent via-amber-300/60 to-transparent" />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -top-20 -right-16 w-64 h-64 rounded-full bg-amber-300/12 blur-3xl"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -bottom-24 -left-16 w-72 h-72 rounded-full bg-emerald-400/18 blur-3xl"
              />

              <div className="relative flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3.5 min-w-0">
                  <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-amber-400 to-emerald-500 text-slate-950 flex items-center justify-center font-display font-bold text-base shrink-0 overflow-hidden ring-2 ring-amber-300/40 shadow-md">
                    <SmartAvatarImg
                      src={user.photo}
                      alt={user.namaLengkap || 'Anggota'}
                      fallback={(user.namaLengkap || 'A').charAt(0).toUpperCase()}
                    />
                  </div>
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="font-display font-bold text-base sm:text-lg text-white tracking-tight truncate">
                        Dasbor Anggota
                      </h3>
                      <span className="text-emerald-300/60 text-xs" aria-hidden="true">·</span>
                      <span className="text-xs font-semibold text-amber-300">
                        {activeRoleDisplay}
                      </span>
                    </div>
                    <p className="text-xs text-slate-300 truncate">
                      Selamat datang, <span className="font-semibold text-white">{user.namaLengkap || user.email}</span>
                      {user.asalKwarda ? ` · ${user.asalKwarda}` : ''}
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2 text-[11px] font-medium text-slate-300">
                  {displayRoles.slice(0, 5).map((roleKey, idx) => (
                    <React.Fragment key={roleKey}>
                      {idx > 0 && <span className="text-emerald-400/50" aria-hidden="true">/</span>}
                      <span className="text-white/95 font-semibold">
                        {getMemberRoleLabel(roleKey)}
                      </span>
                    </React.Fragment>
                  ))}
                  {isStaffMemberAdmin && (
                    <>
                      <span className="text-emerald-400/50" aria-hidden="true">/</span>
                      <span className="text-amber-300 font-bold">
                        {staffAdminBadge}
                      </span>
                    </>
                  )}
                  {isPelatihDasborVisible && (
                    <>
                      <span className="text-emerald-400/50" aria-hidden="true">/</span>
                      <span className="text-amber-300 font-bold">
                        {trainerRoleLabel} Pelatihan
                      </span>
                    </>
                  )}
                </div>
              </div>

              {isPelatihDasborVisible && (
                <div className="relative rounded-2xl bg-amber-400/12 border border-amber-300/30 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                  <div className="min-w-0">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-amber-300">
                      Ditugaskan Sebagai {trainerRoleLabel}
                    </div>
                    <p className="text-xs font-semibold text-white truncate mt-0.5">
                      {assignedTrainerEntries
                        .map((e) => `${e.activity?.namaKegiatan || e.activity?.jenisPelatihan} (${e.roleInTraining})`)
                        .join(' · ')}
                    </p>
                  </div>
                  <Link
                    to="/admin?tab=pelatihan"
                    className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-bold whitespace-nowrap shrink-0 transition-colors"
                  >
                    Buka Dasbor Pelatih <ChevronRight size={14} />
                  </Link>
                </div>
              )}

              <MemberAttendanceNotificationBanner user={user} />

              <div className={cn("relative grid gap-2.5 sm:gap-3.5", memberGridCols)}>
                <MenuCard surface="onDark" to="/materi" icon={BookOpen} label="Materi Saya" gradient="from-emerald-800 to-teal-900 text-amber-200" />
                <MenuCard
                  surface="onDark"
                  icon={BookPlus}
                  label="Kirim Materi"
                  gradient="from-emerald-700 via-emerald-800 to-teal-900 text-amber-300"
                  onClick={() => {
                    setKirimMateriInitialTab('form');
                    setIsKirimMateriOpen(true);
                  }}
                />
                <MenuCard surface="onDark" to="/kegiatan" icon={Calendar} label="Kegiatan" gradient="from-amber-500 to-amber-700 text-white" />
                <MenuCard surface="onDark" to="/pelatihan" icon={GraduationCap} label="Pelatihan" gradient="from-slate-800 to-slate-950 text-amber-300" />
                {isPelatihDasborVisible && (
                  <MenuCard surface="onDark" to="/admin?tab=pelatihan" icon={GraduationCap} label="Dasbor Pelatih" gradient="from-amber-600 to-yellow-700 text-white" />
                )}
                {hasPelatihQabilahRole && (
                  <MenuCard surface="onDark" to="/pelatih-qabilah" icon={Award} label="Pelatih Qabilah" gradient="from-teal-700 to-emerald-900 text-amber-200" />
                )}
                {hasKwardaPtmaRole && (
                  <MenuCard surface="onDark" to="/kwarda-ptma" icon={Building2} label="Kwarda / PTMA" gradient="from-slate-800 to-emerald-950 text-emerald-200" />
                )}
                {isStaffMemberAdmin && (
                  <MenuCard surface="onDark" to={staffAdminTo} icon={Shield} label={staffAdminLabel} gradient="from-slate-900 to-emerald-950 text-amber-300" />
                )}
                <MenuCard surface="onDark" to="/pesan-lagu" icon={Headphones} label="Pesan Lagu" gradient="from-teal-700 via-emerald-800 to-amber-700 text-amber-200" />
                <MenuCard surface="onDark" to="/upgrade" icon={ArrowUpCircle} label="Upgrade" gradient="from-amber-500 to-orange-600 text-white" />
                <MenuCard surface="onDark" to="/profile" icon={UserIcon} label="Akun Saya" gradient="from-emerald-700 to-teal-800 text-white" />
              </div>
            </div>
          </section>
        );
      })()}

      {/* Main 2-Column Content Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 lg:gap-8 items-start">
        {/* Primary Column: Media & Agendas */}
        <div className="lg:col-span-7 space-y-8">
          {/* Gallery Section Preview */}
          <section className="space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <span className="w-1.5 h-5 rounded-full bg-gradient-to-b from-amber-400 via-emerald-700 to-slate-900 shrink-0" aria-hidden="true" />
                <h3 className="font-display font-bold text-base sm:text-lg text-slate-900">Galeri Video</h3>
              </div>
              <Link
                to="/gallery"
                className="text-xs font-semibold text-emerald-700 hover:text-emerald-900 inline-flex items-center gap-1 group whitespace-nowrap transition-colors"
              >
                <span>Lihat Semua</span>
                <ChevronRight size={14} className="group-hover:translate-x-0.5 transition-transform" />
              </Link>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3.5">
              {renderVideoPreview()}
            </div>
          </section>

          {/* Agenda & Kegiatan Terbaru dan Pelatihan (kolom kiri saat keduanya aktif) */}
          {useDualLeftColumnLayout && (
            <>
              {renderAgendaSection(false)}
              {renderPelatihanSection(false)}
            </>
          )}
        </div>

        {/* Secondary Column: Playlist, Portal Layanan & Perangkat Pandu */}
        <div className="lg:col-span-5 space-y-8">
          {/* Playlist Section Preview */}
          <section className="space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <span className="w-1.5 h-5 rounded-full bg-gradient-to-b from-amber-400 via-emerald-700 to-slate-900 shrink-0" aria-hidden="true" />
                <h3 className="font-display font-bold text-base sm:text-lg text-slate-900">Playlist Lagu HW</h3>
              </div>
              <Link
                to="/playlist"
                state={{ selectedTrackId: currentTrackIndex !== null ? playlistItems[currentTrackIndex]?.id : undefined }}
                className="text-xs font-semibold text-emerald-700 hover:text-emerald-900 inline-flex items-center gap-1 group whitespace-nowrap transition-colors"
              >
                <span>Buka Pemutar</span>
                <ChevronRight size={14} className="group-hover:translate-x-0.5 transition-transform" />
              </Link>
            </div>
            {renderPlaylistPreview()}
          </section>

          {/* Program & Direktori + Perangkat Pandu tetap sejajar di kolom kanan saat Agenda & Pelatihan keduanya aktif */}
          {useDualLeftColumnLayout && (
            <>
              {renderProgramDirektoriSection(false)}
              {renderPerangkatPanduSection(false, false)}
            </>
          )}
        </div>
      </div>

      {/* Jika belum ada Pelatihan aktif namun ada Agenda & Kegiatan: tampilkan 3 kolom responsif dengan tinggi sejajar */}
      {useThreeColAgendaLayout && (
        <div className={cn("grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-7 lg:gap-8", isSingleAgendaThreeCol ? "items-stretch" : "items-start")}>
          {renderAgendaSection(true)}
          {renderProgramDirektoriSection(isSingleAgendaThreeCol)}
          {renderPerangkatPanduSection(true, isSingleAgendaThreeCol)}
        </div>
      )}

      {/* Jika belum ada Agenda & Kegiatan namun ada Pelatihan aktif: tampilkan 3 kolom responsif dengan tinggi sejajar */}
      {useThreeColTrainingLayout && (
        <div className={cn("grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-7 lg:gap-8", isSingleTrainingThreeCol ? "items-stretch" : "items-start")}>
          {renderPelatihanSection(true)}
          {renderProgramDirektoriSection(isSingleTrainingThreeCol)}
          {renderPerangkatPanduSection(true, isSingleTrainingThreeCol)}
        </div>
      )}

      {/* Jika Pelatihan dan Kegiatan keduanya kosong, tampilkan Program & Direktori dan Perangkat Pandu sejajar secara responsif */}
      {!hasHomeAgendaOrTraining && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-7 lg:gap-8 items-stretch">
          {renderProgramDirektoriSection(true)}
          {renderPerangkatPanduSection(true, true)}
        </div>
      )}

      {/* ARTIKEL & BERITA TERKINI — Tepat di atas Footer */}
      <HomeArticlesSection />

      {/* Institutional Footer (Obsidian-Emerald Gold Luxury) */}
      <footer className="relative overflow-hidden mt-4 bg-gradient-to-br from-slate-950 via-emerald-950 to-slate-900 text-slate-300 rounded-3xl p-6 sm:p-8 lg:p-10 border border-emerald-500/25 shadow-[0_20px_50px_rgba(2,6,23,0.24)]">
        <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-[1.5px] bg-gradient-to-r from-transparent via-amber-300/60 to-transparent" />
        <div className="relative grid grid-cols-1 md:grid-cols-12 gap-8">
          {/* Brand & Address Column */}
          <div className="md:col-span-5 space-y-4">
            <div className="flex items-center gap-3">
              <img
                src="https://upload.wikimedia.org/wikipedia/id/b/ba/Logo_Hizbul_Wathan.png"
                alt="Logo Hizbul Wathan"
                className="h-10 w-auto bg-white rounded-xl p-1 ring-1 ring-amber-300/30"
              />
              <div>
                <h4 className="font-display font-bold text-base text-white tracking-tight">SATU HW JATENG</h4>
                <p className="text-xs text-amber-300/90 font-medium">Kwartir Wilayah Hizbul Wathan Jawa Tengah</p>
              </div>
            </div>
            <p className="text-xs sm:text-sm text-slate-300/85 leading-relaxed max-w-md">
              Portal terpadu layanan kurikulum kepanduan, pelatihan kader, direktori pelatih, serta pusat media Gerakan Kepanduan Hizbul Wathan Jawa Tengah.
            </p>
            <div className="flex items-start gap-2 text-xs text-slate-300/85">
              <MapPin size={15} className="text-amber-300 shrink-0 mt-0.5" />
              <span>Jl. Singosari No. 33, Wonodri, Kec. Semarang Selatan, Kota Semarang, Jawa Tengah 50242</span>
            </div>
          </div>

          {/* Quick Navigation Column */}
          <div className="md:col-span-4 space-y-3">
            <h5 className="font-display font-semibold text-sm text-white">Navigasi Layanan</h5>
            <div className="grid grid-cols-2 gap-x-4 gap-y-2.5 text-xs">
              <Link to="/about" className="text-slate-300/85 hover:text-amber-200 transition-colors">Profil Organisasi</Link>
              <Link to="/materi" className="text-slate-300/85 hover:text-amber-200 transition-colors">Materi Pandu</Link>
              <Link to="/e-majalah" className="text-slate-300/85 hover:text-amber-200 transition-colors">E-Majalah HW</Link>
              <Link to="/kegiatan" className="text-slate-300/85 hover:text-amber-200 transition-colors">Agenda Kegiatan</Link>
              <Link to="/pelatihan" className="text-slate-300/85 hover:text-amber-200 transition-colors">Pelatihan HW</Link>
              <Link to="/pelatih-nasional" className="text-slate-300/85 hover:text-amber-200 transition-colors">Direktori Pelatih</Link>
              <Link to="/gallery" className="text-slate-300/85 hover:text-amber-200 transition-colors">Galeri Video</Link>
              <Link to="/playlist" className="text-slate-300/85 hover:text-amber-200 transition-colors">Musik & Mars HW</Link>
              <Link to="/bahasa-isyarat" className="text-slate-300/85 hover:text-amber-200 transition-colors">Bahasa Isyarat</Link>
              <Link to={isAuthenticated ? "/profile" : "/register"} className="text-slate-300/85 hover:text-amber-200 transition-colors">{isAuthenticated ? 'Akun Saya' : 'Daftar Anggota'}</Link>
            </div>
          </div>

          {/* Contact & Official Channels Column */}
          <div className="md:col-span-3 space-y-3">
            <h5 className="font-display font-semibold text-sm text-white">Kontak & Saluran Resmi</h5>
            <div className="space-y-2.5 text-xs">
              <a
                href={`https://wa.me/${String(kontak?.field2 || '6289688754000').replace(/[^0-9]/g, '') || '6289688754000'}`}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-2 text-slate-300/85 hover:text-amber-200 transition-colors"
              >
                <MessageCircle size={14} className="text-emerald-400 shrink-0" />
                <span className="truncate">{kontak?.field2 || 'WhatsApp Sekretariat'}</span>
              </a>
              <button
                type="button"
                onClick={() => setShowContactModal(true)}
                className="flex items-center gap-2 text-slate-300/85 hover:text-amber-200 transition-colors cursor-pointer text-left"
              >
                <Phone size={14} className="text-amber-300 shrink-0" />
                <span className="truncate">{kontak?.field1 || 'Informasi Kontak Resmi'}</span>
              </button>
              <a
                href="https://maps.google.com/?q=Jl.+Singosari+No.33+Wonodri+Semarang"
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-2 text-slate-300/85 hover:text-amber-200 transition-colors"
              >
                <Globe size={14} className="text-emerald-300 shrink-0" />
                <span>Peta Lokasi Kwarwil</span>
              </a>
              <button
                type="button"
                onClick={() => setShowSosmedModal(true)}
                className="flex items-center gap-2 text-slate-300/85 hover:text-amber-200 transition-colors cursor-pointer text-left"
              >
                <Share2 size={14} className="text-amber-300 shrink-0" />
                <span>Media Sosial Resmi</span>
              </button>
            </div>
          </div>
        </div>

        {/* Bottom Copyright Strip */}
        <div className="relative mt-8 pt-5 border-t border-white/10 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs text-slate-300/80">
          <p>© {new Date().getFullYear()} Kwartir Wilayah Hizbul Wathan Jawa Tengah. Fastabiqul Khairat.</p>
          <div className="flex items-center gap-4">
            <Link to="/about" className="hover:text-amber-200 transition-colors">Tentang</Link>
            <button type="button" onClick={() => setShowContactModal(true)} className="hover:text-amber-200 transition-colors cursor-pointer">
              Sekretariat
            </button>
            <button type="button" onClick={handleInstallClick} className="hover:text-amber-200 transition-colors cursor-pointer">
              Instal Aplikasi
            </button>
          </div>
        </div>
      </footer>

      {/* Centered Floating Audio Player Modal */}
      <AnimatePresence>
        {currentTrackIndex !== null && playlistItems[currentTrackIndex] && (
          <motion.div 
            key="home-audio-player-modal"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm"
          >
            {/* Background dismiss click listener */}
            <div 
              className="absolute inset-0"
              onClick={handleClosePlayer}
            />

            <motion.div 
              initial={{ scale: 0.9, opacity: 0, y: 20 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.9, opacity: 0, y: 20 }}
              transition={{ type: 'spring', damping: 25, stiffness: 300 }}
              className="relative w-full max-w-sm pointer-events-auto"
            >
              {(() => {
                const rawItem = playlistItems[currentTrackIndex];
                const fallbackMeta = resolveTrackMetadata(rawItem);
                const title = rawItem.title || rawItem.field2 || fallbackMeta.title;
                const creator = rawItem.creator || rawItem.field3 || fallbackMeta.creator;
                const vocalist = rawItem.vocalist || rawItem.field4 || fallbackMeta.vocalist;
                const lyrics = rawItem.lyrics || rawItem.field5 || fallbackMeta.lyrics;
                const category = rawItem.category || fallbackMeta.category;
                const theme = rawItem.theme || fallbackMeta.theme;

                return (
                  <div className="bg-linear-to-b from-slate-900 via-slate-950 to-emerald-950 text-white p-6 rounded-3xl shadow-2xl shadow-black/80 border border-emerald-500/30 relative overflow-hidden">
                    
                    {/* Background glow */}
                    <div className="absolute -right-8 -top-8 w-40 h-40 bg-emerald-500/10 rounded-full blur-2xl pointer-events-none" />
                    
                    {/* Top Header */}
                    <div className="flex items-center justify-between gap-2 mb-4 relative z-10">
                      <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-500/20 text-emerald-300 text-[10px] font-black uppercase tracking-wider border border-emerald-500/30">
                        <Radio size={11} className={isPlaying ? 'animate-pulse text-emerald-400' : ''} />
                        <span>{isPlaying ? 'Sedang Diputar' : category || 'Musik HW'}</span>
                      </div>

                      <button 
                        type="button"
                        onClick={handleClosePlayer}
                        className="w-8 h-8 rounded-full bg-white/10 hover:bg-rose-500 text-gray-300 hover:text-white flex items-center justify-center transition-all cursor-pointer border border-white/10 shadow-md active:scale-90"
                        title="Tutup Pemutar Musik"
                      >
                        <X size={16} />
                      </button>
                    </div>

                    {/* Vinyl Cover & Track Metadata */}
                    <div className="flex flex-col items-center text-center my-2 relative z-10">
                      <div className="relative my-2">
                        <div className={`w-24 h-24 sm:w-28 sm:h-28 rounded-full bg-linear-to-br ${theme?.gradient || 'from-emerald-600 to-sky-600'} flex items-center justify-center text-white shadow-2xl border-4 border-slate-800 ring-2 ring-emerald-500/30 relative overflow-hidden`}>
                          <Disc size={54} className={isPlaying ? 'animate-spin-slow' : ''} />
                          <div className="absolute w-6 h-6 rounded-full bg-slate-950 border-2 border-white/40 flex items-center justify-center">
                            <div className="w-2 h-2 rounded-full bg-hw-yellow" />
                          </div>
                        </div>
                      </div>

                      <h3 className="text-base sm:text-lg font-display font-black text-white px-2 mt-2 line-clamp-2 leading-tight">
                        {title}
                      </h3>

                      <div className="mt-2 flex flex-wrap items-center justify-center gap-1.5">
                        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-emerald-950/90 text-emerald-300 text-xs font-bold border border-emerald-500/40 shadow-xs">
                          <Sparkles size={12} className="text-amber-400 shrink-0" />
                          <span className="text-emerald-400 font-extrabold uppercase tracking-wider text-[10px]">Cipt:</span>
                          <span className="text-white font-black truncate max-w-[180px]">{creator}</span>
                        </div>
                        {vocalist && (
                          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-sky-950/90 text-sky-200 text-xs font-semibold border border-sky-500/30">
                            <Mic size={12} className="text-sky-400 shrink-0" />
                            <span className="text-white truncate max-w-[180px]">{vocalist}</span>
                          </div>
                        )}
                      </div>

                      {audioErrorNotice && (
                        <div className="mt-3 w-full bg-rose-950/80 border border-rose-500/40 rounded-xl p-2.5 text-[11px] text-rose-200 flex items-start gap-2 text-left">
                          <AlertCircle size={14} className="text-rose-400 shrink-0 mt-0.5" />
                          <span>{audioErrorNotice}</span>
                        </div>
                      )}

                      {lyrics && (
                        <div className="mt-3 w-full">
                          <button
                            type="button"
                            onClick={() => setShowModalLyrics(prev => !prev)}
                            className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-teal-300 hover:text-white transition-colors cursor-pointer"
                          >
                            <FileText size={13} />
                            <span>{showModalLyrics ? 'Sembunyikan Lirik' : 'Lihat Lirik Lagu'}</span>
                          </button>
                          {showModalLyrics && (
                            <div className="mt-2 max-h-36 overflow-y-auto bg-slate-900/80 border border-white/10 rounded-xl p-3 text-left text-xs text-slate-200 leading-relaxed whitespace-pre-line">
                              {lyrics}
                            </div>
                          )}
                        </div>
                      )}
                    </div>

                    {/* Equalizer animation when playing */}
                    {isPlaying && (
                      <div className="flex justify-center items-end gap-1 h-4 my-2">
                        {[0.4, 0.7, 0.3, 0.9, 0.5, 0.8, 0.6].map((h, i) => (
                          <motion.div
                            key={i}
                            animate={{ height: ['25%', '100%', '30%'] }}
                            transition={{ repeat: Infinity, duration: h + 0.3, delay: i * 0.1 }}
                            className="w-1 bg-hw-yellow rounded-full"
                          />
                        ))}
                      </div>
                    )}

                    {/* Playback Controls */}
                    <div className="flex items-center justify-center gap-2.5 sm:gap-3 mt-4 pt-4 border-t border-white/10 relative z-10">
                      <button 
                        type="button"
                        onClick={() => setAutoPlayEnabled(!autoPlayEnabled)}
                        className={`p-2 rounded-xl transition-all cursor-pointer ${
                          autoPlayEnabled ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30' : 'text-gray-400 hover:text-white bg-white/5'
                        }`}
                        title={autoPlayEnabled ? "Putar Otomatis: Aktif" : "Putar Otomatis: Nonaktif"}
                      >
                        <RefreshCw size={14} className={autoPlayEnabled ? 'animate-spin-slow' : ''} />
                      </button>

                      <button 
                        type="button"
                        onClick={handlePrevTrack}
                        className="p-2 text-gray-300 hover:text-white active:scale-90 transition-transform cursor-pointer"
                        title="Lagu Sebelumnya"
                      >
                        <SkipBack size={20} fill="currentColor" />
                      </button>

                      <button 
                        type="button"
                        onClick={handleStopTrack}
                        className="w-10 h-10 bg-white/10 hover:bg-rose-500/80 active:scale-95 text-gray-300 hover:text-white rounded-full flex items-center justify-center border border-white/10 shadow-md transition-all cursor-pointer"
                        title="Hentikan Lagu (Stop)"
                      >
                        <Square size={16} fill="currentColor" />
                      </button>

                      <button 
                        type="button"
                        onClick={() => handlePlayTrack(currentTrackIndex)}
                        className="w-13 h-13 bg-hw-green hover:bg-emerald-400 active:scale-95 text-slate-950 rounded-full flex items-center justify-center shadow-xl shadow-emerald-500/30 transition-all cursor-pointer"
                        title={isPlaying ? "Jeda" : "Putar"}
                      >
                        {isPlaying ? (
                          <Pause size={22} fill="currentColor" />
                        ) : (
                          <Play size={22} fill="currentColor" className="ml-0.5" />
                        )}
                      </button>

                      <button 
                        type="button"
                        onClick={handleNextTrack}
                        className="p-2 text-gray-300 hover:text-white active:scale-90 transition-transform cursor-pointer"
                        title="Lagu Selanjutnya"
                      >
                        <SkipForward size={20} fill="currentColor" />
                      </button>

                      <Link 
                        to="/playlist"
                        state={{ selectedTrackId: rawItem.id }}
                        className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-gray-300 hover:text-white transition-all cursor-pointer"
                        title="Buka Playlist Lengkap"
                      >
                        <Music size={14} />
                      </Link>
                    </div>

                  </div>
                );
              })()}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Video Modal Overlay */}
      {activeVideoId && (
        <div className="fixed inset-0 bg-black/85 backdrop-blur-md z-50 flex items-center justify-center p-4">
          <div className="relative w-full max-w-4xl flex flex-col gap-3">
            {/* Elegant Floating Close Button outside the iframe video space to prevent overlaps */}
            <div className="flex justify-end">
              <button 
                onClick={() => setActiveVideoId(null)}
                className="bg-white/10 hover:bg-white/20 active:scale-95 text-white px-4 py-2 rounded-full text-xs font-bold border border-white/10 transition-all flex items-center gap-1.5 backdrop-blur-sm shadow-md"
              >
                <span>Tutup</span>
                <X size={14} />
              </button>
            </div>
            
            <motion.div 
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              className="w-full aspect-video bg-black rounded-2xl md:rounded-3xl overflow-hidden shadow-2xl relative border border-gray-800"
            >
              <iframe 
                width="100%" 
                height="100%" 
                src={`https://www.youtube.com/embed/${activeVideoId}?autoplay=1`} 
                title="YouTube video player" 
                frameBorder="0" 
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" 
                allowFullScreen 
                className="w-full h-full"
              />
            </motion.div>
          </div>
        </div>
      )}

      <audio 
        ref={audioRef}
        onEnded={handleAudioEnded}
        onPlay={() => setIsPlaying(true)}
        onPause={() => setIsPlaying(false)}
        onError={handleHomeAudioError}
      />

      {/* Install App / Add to Home Screen Interactive Guide Modal */}
      <AnimatePresence>
        {showInstallModal && (
          <motion.div 
            key="home-install-modal"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs"
          >
            <div className="absolute inset-0" onClick={() => setShowInstallModal(false)} />
            <motion.div 
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className="bg-white rounded-[2.25rem] border border-gray-100 max-w-sm w-full p-6 shadow-2xl relative space-y-4 z-10"
            >
              {/* Close Button */}
              <button 
                onClick={() => setShowInstallModal(false)}
                className="absolute right-4 top-4 p-2 text-gray-400 hover:text-gray-600 rounded-full bg-gray-50 hover:bg-gray-100 transition-colors cursor-pointer"
              >
                <X size={16} />
              </button>

              <div className="text-center space-y-1 pt-2">
                <div className="w-12 h-12 bg-hw-green/10 text-hw-green rounded-2xl flex items-center justify-center mx-auto mb-2">
                  <Smartphone size={24} />
                </div>
                <h3 className="font-display font-black text-gray-800 text-sm tracking-tight">Simpan di Layar Utama HP</h3>
                <p className="text-[10.5px] text-gray-500 font-medium">Buka SATU HW JATENG langsung dari layar HP Anda seperti aplikasi bawaan</p>
              </div>

              {/* Device Selector Tabs */}
              <div className="grid grid-cols-2 p-1 bg-gray-50 rounded-2xl border border-gray-100">
                <button
                  onClick={() => setActiveDeviceTab('android')}
                  className={cn(
                    "py-2 text-[10px] font-black uppercase tracking-wider rounded-xl transition-all",
                    activeDeviceTab === 'android' ? "bg-white text-hw-green shadow-xs" : "text-gray-400 hover:text-gray-600"
                  )}
                >
                  Android
                </button>
                <button
                  onClick={() => setActiveDeviceTab('ios')}
                  className={cn(
                    "py-2 text-[10px] font-black uppercase tracking-wider rounded-xl transition-all",
                    activeDeviceTab === 'ios' ? "bg-white text-hw-green shadow-xs" : "text-gray-400 hover:text-gray-600"
                  )}
                >
                  iPhone / iOS
                </button>
              </div>

              {/* Instructions Content */}
              <div className="space-y-3.5 py-1">
                {activeDeviceTab === 'android' ? (
                  <div className="space-y-3">
                    <div className="flex gap-3 items-start">
                      <div className="w-5 h-5 bg-hw-green/10 text-hw-green rounded-full flex items-center justify-center text-[10px] font-bold shrink-0 mt-0.5">1</div>
                      <p className="text-[11px] text-gray-600 leading-normal font-medium text-left">
                        Buka browser <strong className="text-gray-800">Google Chrome</strong> di HP Anda.
                      </p>
                    </div>
                    <div className="flex gap-3 items-start">
                      <div className="w-5 h-5 bg-hw-green/10 text-hw-green rounded-full flex items-center justify-center text-[10px] font-bold shrink-0 mt-0.5">2</div>
                      <p className="text-[11px] text-gray-600 leading-normal font-medium text-left">
                        Klik tombol menu <strong className="text-gray-800">titik tiga (⋮)</strong> di pojok kanan atas layar.
                      </p>
                    </div>
                    <div className="flex gap-3 items-start">
                      <div className="w-5 h-5 bg-hw-green/10 text-hw-green rounded-full flex items-center justify-center text-[10px] font-bold shrink-0 mt-0.5">3</div>
                      <p className="text-[11px] text-gray-600 leading-normal font-medium text-left">
                        Pilih menu <strong className="text-gray-800">&quot;Tambahkan ke Layar Utama&quot;</strong> atau <strong className="text-gray-800">&quot;Instal Aplikasi&quot;</strong>.
                      </p>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-3">
                    <div className="flex gap-3 items-start">
                      <div className="w-5 h-5 bg-amber-100 text-amber-700 rounded-full flex items-center justify-center text-[10px] font-bold shrink-0 mt-0.5">1</div>
                      <p className="text-[11px] text-gray-600 leading-normal font-medium text-left">
                        Buka browser <strong className="text-gray-800">Safari</strong> di iPhone Anda.
                      </p>
                    </div>
                    <div className="flex gap-3 items-start">
                      <div className="w-5 h-5 bg-amber-100 text-amber-700 rounded-full flex items-center justify-center text-[10px] font-bold shrink-0 mt-0.5">2</div>
                      <div className="text-[11px] text-gray-600 leading-normal font-medium flex flex-wrap items-center gap-1 text-left">
                        Tap tombol <strong className="text-gray-800">Bagikan (Share)</strong> 
                        <div className="inline-flex p-1 bg-gray-50 border border-gray-100 rounded-lg text-hw-blue"><Share size={12} /></div>
                        di bagian bawah layar.
                      </div>
                    </div>
                    <div className="flex gap-3 items-start">
                      <div className="w-5 h-5 bg-amber-100 text-amber-700 rounded-full flex items-center justify-center text-[10px] font-bold shrink-0 mt-0.5">3</div>
                      <p className="text-[11px] text-gray-600 leading-normal font-medium text-left">
                        Gulir ke bawah, lalu pilih menu <strong className="text-gray-800">&quot;Tambahkan ke Layar Utama&quot;</strong>.
                      </p>
                    </div>
                  </div>
                )}
              </div>

              {/* Confirm / Action button */}
              <button 
                onClick={() => setShowInstallModal(false)}
                className="w-full bg-hw-green hover:bg-hw-green/95 text-white font-black py-3 rounded-2xl text-[11px] uppercase tracking-wider shadow-md transition-all active:scale-[0.98] cursor-pointer"
              >
                Mengerti & Selesai
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Modal Jenis Pelatihan HW Jateng */}
      <AnimatePresence>
        {showTrainingModal && (
          <motion.div 
            key="home-training-modal"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm"
          >
            <div className="absolute inset-0" onClick={() => setShowTrainingModal(false)} />
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 10 }}
              className="bg-white w-full max-w-lg rounded-3xl overflow-hidden shadow-2xl border border-gray-100 flex flex-col max-h-[85vh] relative z-10"
            >
              {/* Header */}
              <div className="p-5 bg-gradient-to-r from-emerald-600 via-teal-500 to-sky-500 text-white flex items-center justify-between relative">
                <div className="flex items-center gap-3">
                  <div className="p-2.5 bg-white/20 rounded-2xl text-white backdrop-blur-md">
                    <GraduationCap size={22} />
                  </div>
                  <div>
                    <h3 className="font-display font-black text-base uppercase tracking-wider">Jenis Pelatihan HW Jateng</h3>
                    <p className="text-[10px] text-emerald-100 font-medium">Diatur & dikelola resmi dari Dasbor Admin HW Jateng</p>
                  </div>
                </div>
                <button
                  onClick={() => setShowTrainingModal(false)}
                  className="p-2 bg-white/20 hover:bg-white/30 rounded-full text-white transition-colors cursor-pointer"
                >
                  <X size={18} />
                </button>
              </div>

              {/* Body */}
              <div className="p-5 space-y-4 overflow-y-auto flex-1">
                <div className="bg-amber-50 border border-amber-200/80 rounded-2xl p-3.5 flex items-start gap-3">
                  <Shield size={18} className="text-amber-600 shrink-0 mt-0.5" />
                  <div className="text-xs text-amber-900 leading-relaxed">
                    <span className="font-black block uppercase tracking-wider text-[10px] text-amber-700">Persyaratan Utama</span>
                    Peserta wajib memiliki <strong>Akun Anggota SATU HW Jateng</strong>. Jika belum punya akun, sistem akan mengarahkan ke pendaftaran akun terlebih dahulu.
                  </div>
                </div>

                <div className="space-y-3">
                  {activeTrainings.length > 0 ? (
                    activeTrainings.map((act: any, idx: number) => {
                      const title = act.namaKegiatan || act.jenisPelatihan || `Pelatihan HW ${idx + 1}`;
                      const loc = act.lokasiPelatihan || 'Pusdiklat HW Jateng';
                      const date = act.tanggalPelatihan || 'Jadwal Aktif';
                      const tingkatan = act.jenisPelatihan || act.tingkatan || 'Jaya Melati';
                      const rawImg = act.gambarUrl || act.imageUrl || act.gambar || act.posterUrl || act.coverImage || act.thumbnailUrl;
                      const img = rawImg ? (getDriveDirectLink(rawImg) || rawImg) : '';

                      return (
                        <div key={act.id || idx} className="bg-gray-50/80 rounded-2xl p-4 border border-gray-100 space-y-3 hover:border-amber-300 hover:bg-white transition-all shadow-xs overflow-hidden">
                          {img && (
                            <div className="h-36 w-full rounded-xl overflow-hidden bg-gray-100 relative -mt-1">
                              <img 
                                src={getCorsSafeUrl(img, act.id) || img} 
                                alt={title} 
                                loading="lazy"
                                decoding="async"
                                referrerPolicy="no-referrer"
                                className="w-full h-full object-cover" 
                                onError={(e) => {
                                  (e.target as HTMLImageElement).style.display = 'none';
                                }}
                              />
                              <div className="absolute top-2 left-2 bg-black/60 backdrop-blur-md text-white text-[9px] font-black uppercase px-2 py-0.5 rounded-lg border border-white/20">
                                {tingkatan}
                              </div>
                              {act.status && (
                                <div className={cn(
                                  "absolute top-2 right-2 text-[9px] font-black uppercase px-2 py-0.5 rounded-lg border shadow-xs",
                                  act.status === 'Buka' ? "bg-emerald-500 text-white border-emerald-400" : "bg-gray-800/80 text-white border-gray-600"
                                )}>
                                  {act.status}
                                </div>
                              )}
                            </div>
                          )}

                          <div className="flex items-start justify-between gap-2">
                            <div className="space-y-0.5">
                              {!img && (
                                <span className="inline-block px-2 py-0.5 bg-orange-100 text-orange-700 font-black text-[9px] rounded-md uppercase tracking-wider">
                                  {tingkatan}
                                </span>
                              )}
                              <h4 className="text-sm font-black text-gray-800 leading-snug font-display">{title}</h4>
                            </div>
                          </div>

                          {act.deskripsi && (
                            <p className="text-xs text-gray-500 leading-relaxed line-clamp-2 font-medium">
                              {act.deskripsi}
                            </p>
                          )}

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px] font-bold text-gray-600 bg-white p-2.5 rounded-xl border border-gray-100">
                            <div className="flex items-center gap-1.5 truncate">
                              <MapPin size={13} className="text-amber-600 shrink-0" />
                              <span className="truncate">{loc}</span>
                            </div>
                            <div className="flex items-center gap-1.5 truncate">
                              <Calendar size={13} className="text-emerald-600 shrink-0" />
                              <span className="truncate">{date}</span>
                            </div>
                          </div>

                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => handleSelectTrainingForRegistration(act)}
                              className="flex-1 py-2.5 px-3 bg-gradient-to-r from-emerald-600 to-blue-600 hover:from-emerald-700 hover:to-blue-700 text-white rounded-xl text-xs font-black uppercase tracking-wider shadow-md shadow-teal-600/15 flex items-center justify-center gap-1.5 cursor-pointer active:scale-98 transition-all whitespace-nowrap"
                            >
                              <GraduationCap size={16} className="shrink-0" />
                              <span>Daftar Pelatihan Ini</span>
                              <ChevronRight size={14} className="shrink-0" />
                            </button>
                            <a
                              href={buildTrainingShareWhatsAppUrl(act)}
                              target="_blank"
                              rel="noopener noreferrer"
                              title="Bagikan info & link pelatihan ini ke WhatsApp"
                              className="py-2.5 px-3.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200/80 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer shadow-2xs whitespace-nowrap shrink-0"
                            >
                              <Share2 size={14} className="text-emerald-600 shrink-0" />
                              <span>Share WA</span>
                            </a>
                          </div>
                        </div>
                      );
                    })
                  ) : (
                    <div className="text-center py-8 px-4 bg-gray-50 rounded-2xl border border-dashed border-gray-200 space-y-2">
                      <GraduationCap className="mx-auto text-gray-300" size={40} />
                      <p className="text-xs font-bold text-gray-700">Belum Ada Pelatihan Aktif</p>
                      <p className="text-[11px] text-gray-500 max-w-xs mx-auto">
                        Saat ini belum ada data kegiatan pelatihan yang dibuka. Silakan tunggu informasi pembukaan pendaftaran dari Admin HW Jateng.
                      </p>
                    </div>
                  )}
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Modal Syarat & Ketentuan */}
      <AnimatePresence>
        {showRequirementModal && (
          <motion.div 
            key="home-req-modal"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm"
          >
            <div className="absolute inset-0" onClick={() => setShowRequirementModal(false)} />
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 10 }}
              className="bg-white w-full max-w-sm rounded-3xl overflow-hidden shadow-2xl border border-gray-100 p-6 space-y-5 text-center relative z-10"
            >
              <button
                onClick={() => setShowRequirementModal(false)}
                className="absolute top-4 right-4 p-1.5 bg-gray-100 hover:bg-gray-200 rounded-full text-gray-500 transition-colors cursor-pointer"
              >
                <X size={16} />
              </button>

              <div className="w-16 h-16 bg-gradient-to-br from-emerald-600 to-sky-600 text-white rounded-3xl flex items-center justify-center mx-auto shadow-lg shadow-teal-600/20 border border-emerald-300/30">
                <UserPlus size={30} />
              </div>

              <div className="space-y-2">
                <h3 className="text-lg font-black text-gray-800 font-display">
                  Masuk / Daftar Akun Anggota HW
                </h3>
                <p className="text-xs text-gray-600 leading-relaxed font-medium">
                  Untuk mendaftar <strong className="text-gray-900">{selectedTrainingForReg?.namaKegiatan || selectedTrainingForReg?.jenisPelatihan || 'Pelatihan HW'}</strong>, silakan masuk atau buat akun anggota SATU HW Jateng terlebih dahulu.
                </p>
              </div>

              <div className="space-y-2.5 pt-1">
                <button
                  onClick={() => {
                    setShowRequirementModal(false);
                    navigate('/register', { state: { redirectTo: '/daftar-pelatihan', activity: selectedTrainingForReg } });
                  }}
                  className="w-full py-3.5 bg-gradient-to-r from-hw-green to-emerald-700 hover:from-emerald-700 hover:to-emerald-800 text-white rounded-2xl text-xs font-black uppercase tracking-wider shadow-md flex items-center justify-center gap-2 cursor-pointer active:scale-98 transition-all"
                >
                  <UserPlus size={16} /> Belum Punya Akun? Daftar Akun
                </button>

                <button
                  onClick={() => {
                    setShowRequirementModal(false);
                    navigate('/login', { state: { redirectTo: '/daftar-pelatihan', activity: selectedTrainingForReg } });
                  }}
                  className="w-full py-3.5 bg-white hover:bg-orange-50/50 text-orange-600 border border-orange-200 rounded-2xl text-xs font-extrabold uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer transition-all"
                >
                  <LogIn size={16} className="text-orange-500" /> Sudah Punya Akun? Login & Daftar
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Modal Social Media HW */}
      <AnimatePresence>
        {showSosmedModal && (
          <motion.div 
            key="home-sosmed-modal"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm"
          >
            <div className="absolute inset-0" onClick={() => setShowSosmedModal(false)} />
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 10 }}
              className="bg-white w-full max-w-sm rounded-3xl overflow-hidden shadow-2xl border border-gray-100 flex flex-col max-h-[85vh] relative z-10"
            >
              {/* Header */}
              <div className="p-5 bg-gradient-to-r from-blue-600 via-indigo-600 to-purple-600 text-white flex items-center justify-between relative">
                <div className="flex items-center gap-3">
                  <div className="p-2.5 bg-white/20 rounded-2xl text-white backdrop-blur-md">
                    <Share2 size={22} />
                  </div>
                  <div>
                    <h3 className="font-display font-black text-base uppercase tracking-wider">Media Sosial HW</h3>
                    <p className="text-[10px] text-blue-100 font-medium">Akun Resmi Hizbul Wathan Jawa Tengah</p>
                  </div>
                </div>
                <button
                  onClick={() => setShowSosmedModal(false)}
                  className="p-2 bg-white/20 hover:bg-white/30 rounded-full text-white transition-colors cursor-pointer"
                >
                  <X size={18} />
                </button>
              </div>

              {/* Body */}
              <div className="p-5 space-y-4 overflow-y-auto flex-1">
                <div className="grid grid-cols-1 gap-3">
                  {parseSosmedList(sosmed).map((item) => {
                    const displayName = getSosmedDisplayName(item);
                    const visual = getSosmedVisualStyle(displayName || item.platform);
                    const link = formatPlatformLink(displayName || item.platform, item.url);
                    const IconComp =
                      visual.kind === 'instagram'
                        ? Instagram
                        : visual.kind === 'youtube'
                        ? Youtube
                        : visual.kind === 'facebook'
                        ? Facebook
                        : visual.kind === 'twitter'
                        ? Twitter
                        : visual.kind === 'telegram'
                        ? Send
                        : visual.kind === 'whatsapp'
                        ? MessageCircle
                        : visual.kind === 'website'
                        ? Globe
                        : Share2;
                    return (
                      <a
                        key={item.id}
                        href={link}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center gap-3 bg-gray-50/80 p-3.5 rounded-2xl border border-gray-100 hover:border-blue-300 hover:bg-white transition-all shadow-xs group"
                      >
                        <div className={`w-11 h-11 rounded-xl ${visual.colorClass} text-white flex items-center justify-center shadow-md shrink-0`}>
                          <IconComp size={22} />
                        </div>
                        <div className="flex-1 min-w-0">
                          <h4 className="font-bold text-gray-800 text-xs truncate">{displayName}</h4>
                          <p className="text-[11px] text-gray-400 font-medium truncate">{item.url}</p>
                        </div>
                        <div className="text-gray-300 group-hover:text-blue-600 transition-colors">
                          <ChevronRight size={18} />
                        </div>
                      </a>
                    );
                  })}
                </div>

                {String(sosmed?.field4 || '').trim() && (
                  <div className="p-4 bg-gray-900 rounded-2xl text-center space-y-3">
                    <h4 className="text-white font-display font-bold text-xs">Join Community HW Jateng</h4>
                    <p className="text-gray-400 text-[11px] leading-relaxed">
                      Dapatkan info terbaru seputar kegiatan & materi HW langsung di WhatsApp.
                    </p>
                    <a
                      href={String(sosmed?.field4 || 'https://chat.whatsapp.com/')}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="w-full py-2.5 bg-gradient-to-r from-hw-green to-emerald-600 text-white font-bold text-xs rounded-xl shadow-lg flex items-center justify-center gap-2 active:scale-98 transition-all"
                    >
                      <MessageCircle size={16} /> Gabung Grup WhatsApp
                    </a>
                  </div>
                )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Modal Kontak & Hubungi Kami */}
      <AnimatePresence>
        {showContactModal && (() => {
          const kontakInfo = parseKontakData(kontak);
          return (
          <motion.div 
            key="home-contact-modal"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm"
          >
            <div className="absolute inset-0" onClick={() => setShowContactModal(false)} />
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 10 }}
              className="bg-white w-full max-w-sm rounded-3xl overflow-hidden shadow-2xl border border-gray-100 flex flex-col max-h-[85vh] relative z-10"
            >
              {/* Header */}
              <div className="p-5 bg-gradient-to-r from-slate-800 via-gray-800 to-slate-900 text-white flex items-center justify-between relative">
                <div className="flex items-center gap-3">
                  <div className="p-2.5 bg-white/10 rounded-2xl text-white backdrop-blur-md">
                    <Phone size={22} />
                  </div>
                  <div>
                    <h3 className="font-display font-black text-base uppercase tracking-wider">Hubungi Kami</h3>
                    <p className="text-[10px] text-gray-300 font-medium">Layanan Informasi Hizbul Wathan Jateng</p>
                  </div>
                </div>
                <button
                  onClick={() => setShowContactModal(false)}
                  className="p-2 bg-white/10 hover:bg-white/20 rounded-full text-white transition-colors cursor-pointer"
                >
                  <X size={18} />
                </button>
              </div>

              {/* Body */}
              <div className="p-5 space-y-4 overflow-y-auto flex-1">
                <div className="space-y-2.5">
                  <a
                    href={kontakInfo.waLink}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center gap-3 bg-gray-50/80 p-3.5 rounded-2xl border border-gray-100 hover:border-emerald-400 hover:bg-white transition-all shadow-xs group"
                  >
                    <div className="w-10 h-10 rounded-xl bg-emerald-500 text-white flex items-center justify-center shadow-md shrink-0">
                      <MessageCircle size={20} />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-[9px] font-black text-gray-400 uppercase tracking-wider">WhatsApp Admin</p>
                      <p className="text-xs font-bold text-gray-800 truncate">{kontakInfo.noWa}</p>
                    </div>
                    <div className="text-gray-300 group-hover:text-emerald-600 transition-colors">
                      <ChevronRight size={18} />
                    </div>
                  </a>

                  <div className="flex items-center gap-3 bg-gray-50/80 p-3.5 rounded-2xl border border-gray-100 shadow-xs">
                    <div className="w-10 h-10 rounded-xl bg-blue-500 text-white flex items-center justify-center shadow-md shrink-0">
                      <Phone size={20} />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-[9px] font-black text-gray-400 uppercase tracking-wider">Nama Kontak</p>
                      <p className="text-xs font-bold text-gray-800 truncate">{kontakInfo.namaKontak}</p>
                    </div>
                  </div>

                  {kontakInfo.website && (
                    <a
                      href={kontakInfo.websiteLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center gap-3 bg-gray-50/80 p-3.5 rounded-2xl border border-gray-100 hover:border-blue-400 hover:bg-white transition-all shadow-xs group"
                    >
                      <div className="w-10 h-10 rounded-xl bg-blue-600 text-white flex items-center justify-center shadow-md shrink-0">
                        <Globe size={20} />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-[9px] font-black text-gray-400 uppercase tracking-wider">Website Resmi</p>
                        <p className="text-xs font-bold text-gray-800 truncate">{kontakInfo.website}</p>
                      </div>
                      <div className="text-gray-300 group-hover:text-blue-600 transition-colors">
                        <ChevronRight size={18} />
                      </div>
                    </a>
                  )}
                </div>

                <div className="bg-hw-dark p-5 rounded-2xl text-white space-y-3 relative overflow-hidden shadow-lg">
                  <div className="relative z-10 space-y-2 text-center">
                    <div className="w-10 h-10 rounded-xl bg-white/10 backdrop-blur-md flex items-center justify-center mx-auto text-amber-400">
                      <MapPin size={22} />
                    </div>
                    <div>
                      <h4 className="text-xs font-display font-bold">{kontakInfo.namaKontak}</h4>
                      <p className="text-[10px] text-white/70 leading-relaxed mt-0.5">
                        {kontakInfo.alamatKantor}
                      </p>
                    </div>
                    <a
                      href={kontakInfo.mapsUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-block px-4 py-2 bg-white text-hw-dark font-bold text-[10px] rounded-lg shadow-sm hover:scale-105 transition-transform"
                    >
                      Buka di Google Maps
                    </a>
                  </div>
                </div>
              </div>
            </motion.div>
          </motion.div>
          );
        })()}
      </AnimatePresence>

      {/* Modal Pop-up Kartu Anggota Digital HW Jateng */}
      {isAuthenticated && (
        <DigitalMemberCardModal
          isOpen={isDigitalCardOpen}
          onClose={() => setIsDigitalCardOpen(false)}
          user={user}
          onRequestEditKta={() => {
            setIsDigitalCardOpen(false);
            navigate('/profile');
          }}
        />
      )}

      {/* Modal Pop-up Kirim Materi Anggota & Riwayat */}
      {isAuthenticated && (
        <KirimMateriModal
          isOpen={isKirimMateriOpen}
          onClose={() => setIsKirimMateriOpen(false)}
          user={user}
          initialTab={kirimMateriInitialTab}
        />
      )}
    </div>
  );
}
