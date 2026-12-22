/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useMemo, Suspense, lazy } from 'react';
import { HashRouter as Router, Routes, Route, Navigate, Link, useLocation, useNavigate } from 'react-router-dom';
import { 
  Home as HomeIcon, 
  User as UserIcon, 
  LogIn, 
  UserPlus, 
  LogOut, 
  BookOpen, 
  LayoutDashboard, 
  GraduationCap, 
  Calendar,
  Building2,
  Shield,
  Layers,
  Wallet,
  Menu,
  X,
  Music,
  Video,
  PhoneCall,
  Eye,
  ArrowLeft
} from 'lucide-react';
import { useAuthStore } from './store/useAuthStore';
import { cn } from './lib/utils';
import { sheetsService } from './services/sheetsService';
import { ErrorBoundary } from './components/ErrorBoundary';
import { NotificationBell } from './components/NotificationBell';
import { GPTWidgetRoot } from './components/gptHw/GPTWidgetRoot';
import { SmartAvatarImg } from './components/common/SmartAvatarImg';
import LoadingPage from './pages/LoadingPage';
import { isAdminPortalUser, isDiklatAdminUser, isPanduAdminUser, isBendaharaAdminUser } from './utils/authRoles';
import {
  getAssignedTrainingActivitiesForUser,
  resolveTrainingRoleFromApp,
  mergeMemberWithTrainingRoles,
  isActiveRegisteredTrainingApp,
  doesTrainingRecordMatchMember
} from './utils/trainingUtils';

function isDynamicImportLoadError(err: any): boolean {
  const msg = String(err?.message || err || '').toLowerCase();
  const name = String(err?.name || '').toLowerCase();
  return (
    name === 'chunkloaderror' ||
    msg.includes('failed to fetch dynamically imported module') ||
    msg.includes('importing a module script failed') ||
    msg.includes('error loading dynamically imported module') ||
    msg.includes('dynamically imported module') ||
    msg.includes('outdated optimize dep') ||
    msg.includes('module script') ||
    msg.includes('load failed') ||
    msg.includes('failed to fetch') ||
    msg.includes('networkerror')
  );
}

function lazyWithRetry<T extends React.ComponentType<any>>(
  factory: () => Promise<{ default: T }>
): React.LazyExoticComponent<T> {
  return lazy(async () => {
    const retryDelays = [450, 1000];
    let lastErr: any = null;

    for (let attempt = 0; attempt <= retryDelays.length; attempt++) {
      try {
        return await factory();
      } catch (err: any) {
        lastErr = err;
        if (attempt < retryDelays.length) {
          await new Promise((r) => setTimeout(r, retryDelays[attempt]));
        }
      }
    }

    if (isDynamicImportLoadError(lastErr) && typeof window !== 'undefined') {
      try {
        const lastReload = Number(sessionStorage.getItem('hw_chunk_reload_at') || '0');
        if (!lastReload || Date.now() - lastReload > 15000) {
          sessionStorage.setItem('hw_chunk_reload_at', String(Date.now()));
          window.location.reload();
          return new Promise<{ default: T }>(() => {});
        }
      } catch {
        // fallback to throwing so ErrorBoundary displays recovery UI
      }
      const friendlyErr = new Error(
        'Gagal memuat modul halaman terbaru karena koneksi terputus atau pembaruan sistem. Silakan tekan Muat Ulang.'
      );
      friendlyErr.name = 'ChunkLoadError';
      throw friendlyErr;
    }

    throw lastErr;
  });
}

// Page components (keep HomePage & LoginPage eager for instant initial load; code-split heavy/secondary routes)
import HomePage from './pages/HomePage';
import LoginPage from './pages/LoginPage';
const RegisterPage = lazyWithRetry(() => import('./pages/RegisterPage'));
const ProfilePage = lazyWithRetry(() => import('./pages/ProfilePage'));
const MateriPage = lazyWithRetry(() => import('./pages/MateriPage'));
const EmagazinePage = lazyWithRetry(() => import('./pages/EmagazinePage'));
const QuranPage = lazyWithRetry(() => import('./pages/QuranPage'));
const ToolsPage = lazyWithRetry(() => import('./pages/ToolsPage'));
const BahasaIsyaratPage = lazyWithRetry(() => import('./pages/BahasaIsyaratPage'));
const ContactPage = lazyWithRetry(() => import('./pages/ContactPage'));
const AdminDashboard = lazyWithRetry(() => import('./pages/AdminDashboard'));
const DoaPage = lazyWithRetry(() => import('./pages/DoaPage'));
const GalleryPage = lazyWithRetry(() => import('./pages/GalleryPage'));
const SosmedPage = lazyWithRetry(() => import('./pages/SosmedPage'));
const UpgradePage = lazyWithRetry(() => import('./pages/UpgradePage'));
const AboutPage = lazyWithRetry(() => import('./pages/AboutPage'));
const PlaylistPage = lazyWithRetry(() => import('./pages/PlaylistPage'));
const DaftarPelatihanPage = lazyWithRetry(() => import('./pages/DaftarPelatihanPage'));
const PelatihanPage = lazyWithRetry(() => import('./pages/PelatihanPage'));
const KegiatanPage = lazyWithRetry(() => import('./pages/KegiatanPage'));
const PelatihNasionalPage = lazyWithRetry(() => import('./pages/PelatihNasionalPage'));
const KwardaPtmaPage = lazyWithRetry(() => import('./pages/KwardaPtmaPage'));
const ArticlesListPage = lazyWithRetry(() => import('./pages/ArticlesListPage'));
const ArticleDetailPage = lazyWithRetry(() => import('./pages/ArticleDetailPage'));
const PelatihQabilahPage = lazyWithRetry(() => import('./pages/PelatihQabilahPage'));
const PesanLaguPage = lazyWithRetry(() => import('./pages/PesanLaguPage'));
const HwGoPage = lazyWithRetry(() => import('./pages/HwGoPage'));

const useTrainerAssignmentState = (user: any, isAuthenticated: boolean) => {
  const [settingsSnapshot, setSettingsSnapshot] = useState<any>(() => {
    try {
      const raw = localStorage.getItem('hw_settings');
      if (raw) return JSON.parse(raw);
    } catch {}
    return (typeof window !== 'undefined' && (window as any)?.hw_settings) || null;
  });
  const [activitiesSnapshot, setActivitiesSnapshot] = useState<any[]>(() => {
    try {
      const raw = localStorage.getItem('hw_activities');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {}
    return [];
  });

  useEffect(() => {
    const handleSettingsUpdated = (e: Event) => {
      const detail = (e as CustomEvent)?.detail;
      if (detail && typeof detail === 'object') {
        setSettingsSnapshot(detail);
      } else {
        try {
          const raw = localStorage.getItem('hw_settings');
          if (raw) setSettingsSnapshot(JSON.parse(raw));
        } catch {}
      }
    };
    const handleStorage = (e: StorageEvent) => {
      if (e.key === 'hw_settings' && e.newValue) {
        try { setSettingsSnapshot(JSON.parse(e.newValue)); } catch {}
      }
      if (e.key === 'hw_activities' && e.newValue) {
        try {
          const parsed = JSON.parse(e.newValue);
          if (Array.isArray(parsed)) setActivitiesSnapshot(parsed);
        } catch {}
      }
    };

    window.addEventListener('hw_settings_updated', handleSettingsUpdated);
    window.addEventListener('storage', handleStorage);

    const unsubSettings = sheetsService.subscribeToSettings((sData: any) => {
      if (sData && typeof sData === 'object') setSettingsSnapshot(sData);
    });
    const unsubActivities = sheetsService.subscribeToActivities((acts: any[]) => {
      if (Array.isArray(acts)) setActivitiesSnapshot(acts);
    });

    if (isAuthenticated && (!settingsSnapshot || !Array.isArray(settingsSnapshot?.trainingActivities))) {
      sheetsService.getSettings().then((sData) => {
        if (sData && typeof sData === 'object') setSettingsSnapshot(sData);
      }).catch(() => {});
    }

    return () => {
      window.removeEventListener('hw_settings_updated', handleSettingsUpdated);
      window.removeEventListener('storage', handleStorage);
      unsubSettings();
      unsubActivities();
    };
  }, [isAuthenticated]);

  return useMemo(
    () => getAssignedTrainingActivitiesForUser(user, settingsSnapshot, activitiesSnapshot),
    [user, settingsSnapshot, activitiesSnapshot]
  );
};

const MemberPreviewBanner = React.memo(() => {
  const { user, adminImpersonator, exitMemberPreview } = useAuthStore();
  const location = useLocation();
  const navigate = useNavigate();

  if (!adminImpersonator || !user) return null;

  const handleExitPreview = () => {
    const returnPath = exitMemberPreview();
    navigate(returnPath || '/admin?tab=anggota');
  };

  const quickLinks = [
    { to: '/profile', label: 'Profil & KTA' },
    { to: '/pelatihan', label: 'Pelatihan' },
    { to: '/kegiatan', label: 'Kegiatan' },
    { to: '/materi', label: 'Materi' },
    { to: '/', label: 'Beranda' },
  ];

  return (
    <div
      role="region"
      aria-label="Mode Tampilan Dasbor Anggota"
      className="w-full bg-gradient-to-r from-emerald-950 via-emerald-900 to-teal-900 text-white border-b border-amber-400/40 px-3 sm:px-5 lg:px-6 py-2 shadow-sm print:hidden"
    >
      <div className="mx-auto w-full max-w-7xl flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-400/20 border border-amber-300/45 text-amber-200 text-[11px] font-bold uppercase tracking-wide shrink-0">
            <Eye size={13} className="shrink-0" />
            <span>Mode Dasbor Anggota</span>
          </span>
          <div className="min-w-0 text-xs leading-tight">
            <span className="font-bold text-white truncate block sm:inline">
              {user.namaLengkap || user.nama || 'Anggota'}
            </span>
            {user.email && (
              <span className="hidden md:inline text-emerald-200/85 ml-1.5 text-[11px]">
                ({user.email})
              </span>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap">
          <div className="hidden lg:flex items-center gap-1 mr-1">
            {quickLinks.map((item) => {
              const active = location.pathname === item.to;
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  className={cn(
                    'px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors whitespace-nowrap',
                    active
                      ? 'bg-white/20 text-white border border-white/25'
                      : 'text-emerald-100/85 hover:text-white hover:bg-white/10 border border-transparent'
                  )}
                >
                  {item.label}
                </Link>
              );
            })}
          </div>

          <button
            type="button"
            onClick={handleExitPreview}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-emerald-950 text-xs font-bold shadow-xs transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <ArrowLeft size={14} className="shrink-0" />
            <span>Kembali ke Admin</span>
          </button>
        </div>
      </div>
    </div>
  );
});

const Header = React.memo(() => {
  const location = useLocation();
  const { isAuthenticated, user, adminImpersonator } = useAuthStore();
  const assignedTrainerEntries = useTrainerAssignmentState(user, isAuthenticated);
  const isMemberPreview = Boolean(adminImpersonator);
  const isRealAdmin = !isMemberPreview && isAdminPortalUser(user);
  const isPelatihOnly = Boolean(isAuthenticated && !isRealAdmin && assignedTrainerEntries.length > 0);
  const primaryTrainerRole = assignedTrainerEntries.some((e) => e.isPelatih) ? 'Pelatih' : 'Asisten Pelatih';
  const [tabletMenuOpen, setTabletMenuOpen] = useState(false);

  useEffect(() => {
    setTabletMenuOpen(false);
  }, [location.pathname, location.search]);

  const navItems = useMemo(
    () => [
      { to: '/', label: 'Beranda', icon: HomeIcon },
      { to: '/materi', label: 'Materi', icon: BookOpen },
      { to: '/e-majalah', label: 'E-Majalah', icon: BookOpen },
      { to: '/kegiatan', label: 'Kegiatan', icon: Calendar },
      { to: '/pelatihan', label: 'Pelatihan', icon: GraduationCap },
      { to: '/playlist', label: 'Musik', icon: Music },
      { to: '/gallery', label: 'Video', icon: Video },
      { to: '/contact', label: 'Kontak', icon: PhoneCall },
    ],
    []
  );

  const navLinkClass = (active: boolean) =>
    cn(
      "text-[13px] xl:text-sm font-medium transition-colors whitespace-nowrap shrink-0 py-1 border-b-2",
      active
        ? "text-teal-700 font-semibold border-teal-600"
        : "text-slate-600 hover:text-slate-900 border-transparent"
    );

  return (
    <header className="w-full max-w-full bg-white/95 backdrop-blur-md border-b border-slate-200/80 px-3 sm:px-5 lg:px-6 h-14 sm:h-15 flex items-center isolate print:hidden">
      <div className="mx-auto w-full max-w-7xl min-w-0 flex items-center justify-between gap-2 sm:gap-3 lg:gap-4 xl:gap-8">
        {/* Zone 1: Protected Brand Logo + Wordmark (never squishes on tablet/mobile) */}
        <Link to="/" className="flex items-center gap-2 sm:gap-2.5 group cursor-pointer touch-manipulation shrink-0">
          <div className="w-8 h-8 sm:w-9 sm:h-9 shrink-0 flex items-center justify-center">
            <img
              src="https://upload.wikimedia.org/wikipedia/id/b/ba/Logo_Hizbul_Wathan.png"
              alt="Logo Gerakan Kepanduan Hizbul Wathan"
              className="w-full h-full object-contain transition-transform duration-150 group-hover:scale-105"
            />
          </div>
          <span className="text-sm sm:text-base xl:text-lg font-display font-bold tracking-tight bg-gradient-to-r from-emerald-800 via-teal-700 to-sky-700 bg-clip-text text-transparent whitespace-nowrap shrink-0">
            SATU HW JATENG
          </span>
        </Link>

        {/* Zone 2: Clean Single-Line Nav Links on Desktop (lg+ so tablet 768-1023px stays spacious) */}
        <nav className="hidden lg:flex items-center gap-3 xl:gap-5 shrink-0" aria-label="Navigasi Utama">
          {navItems.map((item) => (
            <Link key={item.to} to={item.to} className={navLinkClass(location.pathname === item.to)}>
              {item.label}
            </Link>
          ))}
        </nav>

        {/* Zone 3: Primary Action + Notification + Tablet/Mobile Menu Trigger */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <NotificationBell />
          {isAuthenticated ? (
            <>
              {isRealAdmin && (
                <Link
                  to={
                    isBendaharaAdminUser(user)
                      ? '/admin?tab=kwarda-ptma&subtab=keuangan'
                      : isPanduAdminUser(user)
                      ? '/admin?tab=kegiatan'
                      : '/admin'
                  }
                  title="Dasbor Admin"
                  className={cn(
                    "flex items-center gap-1 sm:gap-1.5 min-h-[36px] py-1.5 px-2.5 sm:px-3 rounded-lg border transition-colors text-[11px] sm:text-xs font-semibold whitespace-nowrap shrink-0 touch-manipulation cursor-pointer",
                    location.pathname === '/admin'
                      ? "bg-gradient-to-r from-emerald-600 to-sky-600 text-white border-transparent shadow-xs"
                      : "bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border-emerald-200"
                  )}
                >
                  <Shield size={14} className={cn("shrink-0", location.pathname === '/admin' ? "text-white" : "text-emerald-700")} />
                  <span className="sm:hidden lg:inline xl:hidden">Admin</span>
                  <span className="hidden sm:inline lg:hidden xl:inline">Dasbor Admin</span>
                </Link>
              )}
              {isPelatihOnly && (
                <Link
                  to="/admin?tab=pelatihan"
                  title={`Dasbor Pelatihan (${primaryTrainerRole})`}
                  className={cn(
                    "flex items-center gap-1 sm:gap-1.5 min-h-[36px] py-1.5 px-2.5 sm:px-3 rounded-lg border transition-colors text-[11px] sm:text-xs font-semibold whitespace-nowrap shrink-0 touch-manipulation cursor-pointer",
                    location.pathname === '/admin'
                      ? "bg-gradient-to-r from-amber-500 to-orange-600 text-white border-transparent shadow-xs"
                      : "bg-amber-50 hover:bg-amber-100 text-amber-900 border-amber-200"
                  )}
                >
                  <GraduationCap size={14} className={cn("shrink-0", location.pathname === '/admin' ? "text-white" : "text-amber-700")} />
                  <span className="sm:hidden lg:inline xl:hidden">Pelatih</span>
                  <span className="hidden sm:inline lg:hidden xl:inline">Dasbor Pelatih</span>
                </Link>
              )}
              <Link
                to="/profile"
                title="Akun Saya"
                aria-label="Akun Saya"
                className={cn(
                  "flex items-center justify-center gap-2 min-h-[36px] p-1.5 sm:py-1.5 sm:px-2.5 xl:px-3 rounded-lg border transition-colors text-xs font-semibold whitespace-nowrap shrink-0 touch-manipulation cursor-pointer",
                  location.pathname === '/profile'
                    ? "bg-gradient-to-r from-emerald-600 to-sky-600 text-white border-transparent"
                    : "bg-slate-50 hover:bg-teal-50 text-slate-800 border-slate-200 hover:border-teal-300"
                )}
              >
                <div className="w-6 h-6 sm:w-5 sm:h-5 rounded-full overflow-hidden border border-teal-500/40 flex items-center justify-center shrink-0">
                  <SmartAvatarImg
                    src={user?.photo}
                    alt={user?.namaLengkap || 'Profil'}
                    size={120}
                    fallback={<UserIcon size={14} className={location.pathname === '/profile' ? "text-white" : "text-teal-700"} />}
                  />
                </div>
                <span className="hidden sm:inline lg:hidden xl:inline">Akun Saya</span>
                <span className="hidden lg:inline xl:hidden">Akun</span>
              </Link>
            </>
          ) : (
            <Link
              to="/login"
              className="min-h-[36px] inline-flex items-center px-3 sm:px-4 py-1.5 sm:py-2 rounded-lg bg-gradient-to-r from-emerald-600 via-teal-600 to-sky-600 hover:from-emerald-700 hover:via-teal-700 hover:to-sky-700 text-white text-xs font-semibold shadow-xs transition-all whitespace-nowrap shrink-0 touch-manipulation"
            >
              Masuk
            </Link>
          )}

          {/* Tablet & Mobile Menu Button */}
          <button
            type="button"
            onClick={() => setTabletMenuOpen((prev) => !prev)}
            aria-label={tabletMenuOpen ? 'Tutup menu navigasi' : 'Buka menu navigasi'}
            aria-expanded={tabletMenuOpen}
            className={cn(
              "lg:hidden inline-flex items-center justify-center gap-1.5 min-h-[36px] min-w-[36px] px-2 sm:px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors cursor-pointer touch-manipulation shrink-0",
              tabletMenuOpen
                ? "bg-slate-900 text-white border-slate-900"
                : "bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200"
            )}
          >
            {tabletMenuOpen ? <X size={16} /> : <Menu size={16} />}
            <span className="hidden sm:inline">Menu</span>
          </button>
        </div>
      </div>

      {/* Tablet & Mobile Boxy Grid Dropdown Menu */}
      {tabletMenuOpen && (
        <div className="lg:hidden absolute top-full inset-x-0 bg-white/98 backdrop-blur-xl border-b border-slate-200 shadow-xl px-3 sm:px-6 py-4 z-50">
          <div className="mx-auto max-w-4xl">
            <nav aria-label="Menu Navigasi Tablet dan Mobile" className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = location.pathname === item.to;
                return (
                  <Link
                    key={item.to}
                    to={item.to}
                    onClick={() => setTabletMenuOpen(false)}
                    className={cn(
                      "flex items-center gap-2.5 min-h-[48px] px-3.5 py-2.5 rounded-xl border text-xs font-bold transition-all touch-manipulation",
                      active
                        ? "bg-emerald-700 text-white border-emerald-700 shadow-xs"
                        : "bg-slate-50 hover:bg-emerald-50 text-slate-700 hover:text-emerald-800 border-slate-200/80"
                    )}
                  >
                    <span
                      className={cn(
                        "w-7 h-7 rounded-lg flex items-center justify-center shrink-0",
                        active ? "bg-white/15 text-white" : "bg-white text-emerald-700 border border-slate-200/80"
                      )}
                    >
                      <Icon size={15} />
                    </span>
                    <span className="truncate">{item.label}</span>
                  </Link>
                );
              })}
            </nav>
          </div>
        </div>
      )}
    </header>
  );
});

const NavigationLink = React.memo(({
  to,
  icon: Icon,
  label,
  mobileLabel,
  active
}: {
  to: string;
  icon: any;
  label: string;
  mobileLabel?: string;
  active?: boolean;
}) => (
  <Link
    to={to}
    aria-current={active ? 'page' : undefined}
    className={cn(
      "group relative flex flex-col md:flex-row items-center justify-center gap-1 md:gap-2 min-h-[46px] flex-1 md:flex-initial md:min-w-0 px-1.5 sm:px-2.5 md:px-3.5 py-1.5 rounded-xl transition-all duration-150 touch-manipulation cursor-pointer select-none whitespace-nowrap shrink-0",
      active
        ? "text-white bg-gradient-to-b from-emerald-500/25 via-emerald-500/15 to-teal-500/10 ring-1 ring-emerald-400/40 shadow-[inset_0_1px_0_rgba(255,255,255,0.14)] font-semibold"
        : "text-slate-300/80 hover:text-white hover:bg-white/[0.08] font-medium active:scale-[0.97]"
    )}
  >
    {active && (
      <span
        aria-hidden="true"
        className="absolute top-0 left-1/2 -translate-x-1/2 w-5 md:w-6 h-[2px] rounded-full bg-gradient-to-r from-amber-300 via-emerald-300 to-teal-300"
      />
    )}
    <Icon
      size={18}
      strokeWidth={active ? 2.2 : 1.8}
      className={cn(
        "shrink-0 transition-colors",
        active ? "text-amber-300" : "text-slate-400 group-hover:text-emerald-200"
      )}
    />
    {mobileLabel ? (
      <>
        <span className="md:hidden text-[10px] tracking-tight leading-none whitespace-nowrap">{mobileLabel}</span>
        <span className="hidden md:inline text-xs tracking-tight leading-none whitespace-nowrap">{label}</span>
      </>
    ) : (
      <span className="text-[10px] md:text-xs tracking-tight leading-none whitespace-nowrap">{label}</span>
    )}
  </Link>
));

const Navigation = () => {
  const { isAuthenticated, user, logout, activeRole, adminImpersonator } = useAuthStore();
  const location = useLocation();
  const assignedTrainerEntries = useTrainerAssignmentState(user, isAuthenticated);

  const isMemberPreview = Boolean(adminImpersonator);
  const isSuperOrAdmin = !isMemberPreview && isAdminPortalUser(user);
  const isDiklatAdmin = !isMemberPreview && isDiklatAdminUser(user);
  const isPanduAdmin = !isMemberPreview && isPanduAdminUser(user);
  const isBendaharaAdmin = !isMemberPreview && isBendaharaAdminUser(user);

  const isPelatihOnly = Boolean(isAuthenticated && user && !isSuperOrAdmin && assignedTrainerEntries.length > 0);
  const canAccessAdmin = Boolean(isSuperOrAdmin || isPelatihOnly);
  const isMemberView = isMemberPreview || !canAccessAdmin || (!isSuperOrAdmin && !isPelatihOnly && activeRole === 'umum') || (isPelatihOnly && location.pathname !== '/admin');

  const logoutBtnClass =
    "group flex flex-col md:flex-row items-center justify-center gap-1 md:gap-2 min-h-[46px] flex-1 md:flex-initial md:min-w-0 px-1.5 sm:px-2.5 md:px-3.5 py-1.5 rounded-xl text-slate-300/80 hover:text-rose-200 hover:bg-rose-500/15 transition-all duration-150 cursor-pointer touch-manipulation select-none whitespace-nowrap shrink-0 active:scale-[0.97]";

  return (
    <nav
      aria-label="Footer Menu"
      className="fixed bottom-0 inset-x-0 z-40 bg-gradient-to-r from-slate-950/[0.97] via-emerald-950/[0.97] to-slate-950/[0.97] backdrop-blur-xl border-t border-emerald-400/20 shadow-[0_-12px_36px_rgba(2,6,23,0.32)] safe-bottom pointer-events-auto md:bottom-4 md:left-1/2 md:right-auto md:-translate-x-1/2 md:w-auto md:max-w-[94vw] md:rounded-2xl md:border md:border-emerald-400/25 md:shadow-[0_18px_44px_rgba(2,6,23,0.38)] md:pb-0 overflow-hidden print:hidden"
    >
      <div
        aria-hidden="true"
        className="h-[1px] w-full bg-gradient-to-r from-transparent via-amber-300/50 to-transparent"
      />
      <div className="w-full max-w-lg md:max-w-none mx-auto flex items-center justify-between md:justify-center gap-0.5 sm:gap-1 py-1.5 px-1.5 sm:px-2.5 md:px-2.5 overflow-x-auto no-scrollbar">
        {isAuthenticated && !isMemberView ? (
          /* Admin/Staff view */
          (isDiklatAdmin || isPelatihOnly) ? (
            <>
              <NavigationLink
                to="/"
                icon={HomeIcon}
                label="Beranda"
                active={location.pathname === '/'}
              />
              <NavigationLink
                to="/admin?tab=pelatihan"
                icon={GraduationCap}
                label={isPelatihOnly ? "Dasbor Pelatih" : "Pelatihan"}
                mobileLabel={isPelatihOnly ? "Pelatih" : undefined}
                active={location.pathname === '/admin'}
              />
              {isPelatihOnly && (
                <NavigationLink
                  to="/pelatihan"
                  icon={BookOpen}
                  label="Portal Peserta"
                  mobileLabel="Peserta"
                  active={location.pathname === '/pelatihan'}
                />
              )}
              <NavigationLink
                to="/profile"
                icon={UserIcon}
                label="Akun"
                active={location.pathname === '/profile'}
              />
              <span aria-hidden="true" className="hidden md:block w-px h-6 bg-white/12 mx-1 shrink-0" />
              <button
                type="button"
                onClick={logout}
                className={logoutBtnClass}
              >
                <LogOut size={18} strokeWidth={1.8} className="shrink-0 text-slate-400 group-hover:text-rose-300 transition-colors" />
                <span className="text-[10px] md:text-xs font-medium leading-none">Keluar</span>
              </button>
            </>
          ) : isBendaharaAdmin ? (
            <>
              <NavigationLink
                to="/"
                icon={HomeIcon}
                label="Beranda"
                active={location.pathname === '/'}
              />
              <NavigationLink
                to="/admin?tab=kwarda-ptma&subtab=keuangan"
                icon={Wallet}
                label="Keuangan"
                active={location.pathname === '/admin' || location.pathname === '/kwarda-ptma'}
              />
              <NavigationLink
                to="/profile"
                icon={UserIcon}
                label="Akun"
                active={location.pathname === '/profile'}
              />
              <span aria-hidden="true" className="hidden md:block w-px h-6 bg-white/12 mx-1 shrink-0" />
              <button
                type="button"
                onClick={logout}
                className={logoutBtnClass}
              >
                <LogOut size={18} strokeWidth={1.8} className="shrink-0 text-slate-400 group-hover:text-rose-300 transition-colors" />
                <span className="text-[10px] md:text-xs font-medium leading-none">Keluar</span>
              </button>
            </>
          ) : isPanduAdmin ? (
            <>
              <NavigationLink
                to="/"
                icon={HomeIcon}
                label="Beranda"
                active={location.pathname === '/'}
              />
              <NavigationLink
                to="/admin?tab=kegiatan"
                icon={Calendar}
                label="Kegiatan"
                active={location.pathname === '/admin' && (!new URLSearchParams(location.search).get('tab') || new URLSearchParams(location.search).get('tab') === 'kegiatan')}
              />
              <NavigationLink
                to="/admin?tab=pelatihan"
                icon={GraduationCap}
                label="Pelatihan"
                active={location.pathname === '/admin' && new URLSearchParams(location.search).get('tab') === 'pelatihan'}
              />
              <NavigationLink
                to="/admin?tab=konten"
                icon={Layers}
                label="Konten"
                active={location.pathname === '/admin' && new URLSearchParams(location.search).get('tab') === 'konten'}
              />
              <NavigationLink
                to="/profile"
                icon={UserIcon}
                label="Akun"
                active={location.pathname === '/profile' || (location.pathname === '/admin' && new URLSearchParams(location.search).get('tab') === 'akun')}
              />
              <span aria-hidden="true" className="hidden md:block w-px h-6 bg-white/12 mx-1 shrink-0" />
              <button
                type="button"
                onClick={logout}
                className={logoutBtnClass}
              >
                <LogOut size={18} strokeWidth={1.8} className="shrink-0 text-slate-400 group-hover:text-rose-300 transition-colors" />
                <span className="text-[10px] md:text-xs font-medium leading-none">Keluar</span>
              </button>
            </>
          ) : (
            <>
              <NavigationLink
                to="/"
                icon={HomeIcon}
                label="Beranda"
                active={location.pathname === '/'}
              />
              <NavigationLink
                to="/admin"
                icon={LayoutDashboard}
                label="Dasbor Admin"
                mobileLabel="Dasbor"
                active={location.pathname === '/admin' && !['kwarda-ptma', 'pelatihan', 'materi'].includes(new URLSearchParams(location.search).get('tab') || '')}
              />
              <NavigationLink
                to="/kwarda-ptma"
                icon={Building2}
                label="Kwarda"
                active={location.pathname === '/kwarda-ptma' || (location.pathname === '/admin' && new URLSearchParams(location.search).get('tab') === 'kwarda-ptma')}
              />
              <NavigationLink
                to="/admin?tab=pelatihan"
                icon={GraduationCap}
                label="Pelatihan"
                active={location.pathname === '/admin' && new URLSearchParams(location.search).get('tab') === 'pelatihan'}
              />
              <NavigationLink
                to="/admin?tab=materi"
                icon={BookOpen}
                label="Materi"
                active={location.pathname === '/admin' && new URLSearchParams(location.search).get('tab') === 'materi'}
              />
              <span aria-hidden="true" className="hidden md:block w-px h-6 bg-white/12 mx-1 shrink-0" />
              <button
                type="button"
                onClick={logout}
                className={logoutBtnClass}
              >
                <LogOut size={18} strokeWidth={1.8} className="shrink-0 text-slate-400 group-hover:text-rose-300 transition-colors" />
                <span className="text-[10px] md:text-xs font-medium leading-none">Keluar</span>
              </button>
            </>
          )
        ) : (
          /* Standard view (Unauthenticated or Member/Participant) */
          <>
            <NavigationLink
              to="/"
              icon={HomeIcon}
              label="Beranda"
              active={location.pathname === '/'}
            />

            {isAuthenticated ? (
              /* Member/Participant view */
              <>
                <NavigationLink
                  to="/materi"
                  icon={BookOpen}
                  label="Materi"
                  active={location.pathname === '/materi'}
                />
                <NavigationLink
                  to="/kegiatan"
                  icon={Calendar}
                  label="Kegiatan"
                  active={location.pathname === '/kegiatan'}
                />
                <NavigationLink
                  to="/pelatihan"
                  icon={GraduationCap}
                  label="Pelatihan"
                  active={location.pathname === '/pelatihan'}
                />
                <NavigationLink
                  to="/kwarda-ptma"
                  icon={Building2}
                  label="Kwarda"
                  active={location.pathname === '/kwarda-ptma'}
                />
                <span aria-hidden="true" className="hidden md:block w-px h-6 bg-white/12 mx-1 shrink-0" />
                <button
                  type="button"
                  onClick={logout}
                  className={logoutBtnClass}
                >
                  <LogOut size={18} strokeWidth={1.8} className="shrink-0 text-slate-400 group-hover:text-rose-300 transition-colors" />
                  <span className="text-[10px] md:text-xs font-medium leading-none">Keluar</span>
                </button>
              </>
            ) : (
              /* Guest/Unauthenticated view */
              <>
                <NavigationLink
                  to="/materi"
                  icon={BookOpen}
                  label="Materi"
                  active={location.pathname === '/materi'}
                />
                <NavigationLink
                  to="/kegiatan"
                  icon={Calendar}
                  label="Kegiatan"
                  active={location.pathname === '/kegiatan'}
                />
                <NavigationLink
                  to="/login"
                  icon={LogIn}
                  label="Masuk"
                  active={location.pathname === '/login'}
                />
                <Link
                  to="/register"
                  aria-current={location.pathname === '/register' ? 'page' : undefined}
                  className={cn(
                    "relative overflow-hidden flex flex-col md:flex-row items-center justify-center gap-1 md:gap-2 min-h-[46px] flex-1 md:flex-initial md:min-w-0 px-2.5 md:px-4 py-1.5 rounded-xl transition-all duration-150 touch-manipulation cursor-pointer select-none whitespace-nowrap shrink-0 active:scale-[0.97] border-2 border-emerald-800",
                    location.pathname === '/register'
                      ? "bg-gradient-to-b from-amber-300 via-amber-400 to-yellow-500 text-emerald-950 font-bold shadow-[0_6px_20px_rgba(245,158,11,0.38)]"
                      : "bg-gradient-to-b from-amber-300 via-amber-400 to-amber-500 hover:from-amber-200 hover:via-amber-300 hover:to-amber-400 text-emerald-950 font-bold shadow-[0_6px_18px_rgba(245,158,11,0.3)]"
                  )}
                >
                  <UserPlus size={18} strokeWidth={2.2} className="text-emerald-950 shrink-0" />
                  <span className="text-[10px] md:text-xs leading-none whitespace-nowrap tracking-wide text-emerald-950">Daftar</span>
                </Link>
              </>
            )}
          </>
        )}
      </div>
    </nav>
  );
};

const PageTransition = ({ children, fullWidth }: { children: React.ReactNode, fullWidth?: boolean, homeWidth?: boolean }) => (
  <div className="pb-24 sm:pb-28 pt-4 sm:pt-6 px-3 sm:px-5 lg:px-6 w-full print:p-0">
    <div className={cn("mx-auto w-full min-w-0 print:max-w-none", fullWidth ? "max-w-[1440px]" : "max-w-7xl")}>
      {children}
    </div>
  </div>
);

const FormSupervisorRouteGuard = () => {
  const { isAuthenticated, user } = useAuthStore();
  const assignedTrainerEntries = useTrainerAssignmentState(user, isAuthenticated);
  const canAccessSupervisorForm = Boolean(
    isAuthenticated && user && (isAdminPortalUser(user) || assignedTrainerEntries.length > 0)
  );
  if (!canAccessSupervisorForm) {
    return <Navigate to="/" replace />;
  }
  return <Navigate to="/admin?tab=pelatihan&subtab=form_supervisor" replace />;
};

const AnimatedRoutes = () => {
  const location = useLocation();

  return (
    <ErrorBoundary resetKeys={[location.pathname, location.search]}>
      <Suspense fallback={<PageTransition><LoadingPage /></PageTransition>}>
        <Routes location={location}>
          <Route path="/" element={<PageTransition homeWidth><HomePage /></PageTransition>} />
          <Route path="/login" element={<PageTransition><LoginPage /></PageTransition>} />
          <Route path="/register" element={<PageTransition><RegisterPage /></PageTransition>} />
          <Route path="/profile" element={<PageTransition><ProfilePage /></PageTransition>} />
          <Route path="/about" element={<PageTransition><AboutPage /></PageTransition>} />
          <Route path="/materi" element={<PageTransition><MateriPage /></PageTransition>} />
          <Route path="/e-majalah" element={<PageTransition fullWidth><EmagazinePage /></PageTransition>} />
          <Route path="/quran" element={<PageTransition><QuranPage /></PageTransition>} />
          <Route path="/tools" element={<PageTransition><ToolsPage /></PageTransition>} />
          <Route path="/bahasa-isyarat" element={<PageTransition><BahasaIsyaratPage /></PageTransition>} />
          <Route path="/contact" element={<PageTransition><ContactPage /></PageTransition>} />
          <Route path="/doa" element={<PageTransition><DoaPage /></PageTransition>} />
          <Route path="/gallery" element={<PageTransition homeWidth><GalleryPage /></PageTransition>} />
          <Route path="/sosmed" element={<PageTransition><SosmedPage /></PageTransition>} />
          <Route path="/upgrade" element={<PageTransition><UpgradePage /></PageTransition>} />
          <Route path="/playlist" element={<PageTransition homeWidth><PlaylistPage /></PageTransition>} />
          <Route path="/daftar-pelatihan" element={<PageTransition><DaftarPelatihanPage /></PageTransition>} />
          <Route path="/pelatihan" element={<PageTransition><PelatihanPage /></PageTransition>} />
          <Route path="/form-supervisor" element={<FormSupervisorRouteGuard />} />
          <Route path="/pelatihan/form-supervisor" element={<FormSupervisorRouteGuard />} />
          <Route path="/kegiatan" element={<PageTransition><KegiatanPage /></PageTransition>} />
          <Route path="/pelatih-nasional" element={<PageTransition><PelatihNasionalPage /></PageTransition>} />
          <Route path="/kwarda-ptma" element={<PageTransition fullWidth><KwardaPtmaPage /></PageTransition>} />
          <Route path="/pelatih-qabilah" element={<PageTransition fullWidth><PelatihQabilahPage /></PageTransition>} />
          <Route path="/artikel" element={<PageTransition><ArticlesListPage /></PageTransition>} />
          <Route path="/artikel/:slug" element={<PageTransition><ArticleDetailPage /></PageTransition>} />
          <Route path="/pesan-lagu" element={<PageTransition><PesanLaguPage /></PageTransition>} />
          <Route path="/hw-go" element={<PageTransition fullWidth><HwGoPage /></PageTransition>} />
          <Route path="/admin" element={<PageTransition homeWidth><AdminDashboard /></PageTransition>} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
    </ErrorBoundary>
  );
};

export default function App() {
  const { isAuthenticated, user, updateUser } = useAuthStore();

  useEffect(() => {
    // Check API status for debugging in browser console
    const isApiActive = !sheetsService.isMock();
    console.log(`[MATERI HW] API Status: ${isApiActive ? 'ACTIVE (VITE_GSHEET_API_URL detected)' : 'MOCK MODE (VITE_GSHEET_API_URL missing or invalid)'}`);
    
    // Log helpful diagnostic info
    let warmTimer: number | undefined;
    if (isApiActive) {
      console.log(`[MATERI HW] Endpoint: ${import.meta.env.VITE_GSHEET_API_URL}`);
      // Pre-warm full member directory from Spreadsheet in background so Admin & Pelatih Nasional load instantly
      warmTimer = window.setTimeout(() => {
        sheetsService.getMembers(false).catch(() => {});
      }, 300);
    } else {
      console.log('[MATERI HW] Instructions: Please set VITE_GSHEET_API_URL in Settings > Environment Variables.');
      console.log('[MATERI HW] Also ensure the variable is prefixed with "VITE_" so the frontend can read it.');
    }

    // One-time guarded cleanup ONLY for historical JM1 Solo post-test migration
    try {
      if (!localStorage.getItem('training_jm1_solo_posttest_cleared_v2')) {
        const stored = localStorage.getItem('training_applications');
        if (stored) {
          const apps = JSON.parse(stored);
          if (Array.isArray(apps) && apps.length > 0) {
            let hasPostData = false;
            const cleaned = apps.map((app: any) => {
              const appKegiatan = (app?.namaKegiatan || app?.pelatihanAkanDiikuti || '').toLowerCase();
              const isSolo = app?.activityId === 'act-jm1-solo' || appKegiatan.includes('solo') || appKegiatan.includes('jaya melati 1 solo');
              if (app && isSolo && (app.postTestScore !== undefined || app.postTestData || app.postTestSubmittedAt || app.posttestscore || app.post_test_score)) {
                hasPostData = true;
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
                return copy;
              }
              return app;
            });
            if (hasPostData) {
              localStorage.setItem('training_applications', JSON.stringify(cleaned));
              window.dispatchEvent(new Event('training_applications_updated'));
            }
          }
        }
        localStorage.removeItem('offline_post_test_submissions');
        localStorage.removeItem('post_test_submissions');
        localStorage.setItem('training_jm1_solo_posttest_cleared_v2', 'true');
      }
    } catch (e) {}

    // Purge legacy "Pelatihan Jaya Melati 1 Solo" & plain "Jaya Melati 1" cache, Firestore, and Sheets once per browser
    sheetsService.purgeLegacySoloAndPlainJm1TrainingData().catch(() => {});

    return () => {
      if (warmTimer !== undefined) {
        window.clearTimeout(warmTimer);
      }
    };
  }, []);

  // Real-time synchronization of current logged-in user roles, activation & profile from Spreadsheet
  useEffect(() => {
    if (isAuthenticated && user?.id && user.id !== 'super-admin' && user.role !== 'superadmin') {
      const readLocalActiveTrainingRoles = (candidateUser: any) => {
        try {
          const rawApps = JSON.parse(localStorage.getItem('training_applications') || '[]');
          const delIds = new Set<string>(
            (() => {
              try {
                const d = JSON.parse(localStorage.getItem('hw_deleted_training_ids') || '[]');
                return Array.isArray(d) ? d.map((x: any) => String(x || '').trim()) : [];
              } catch {
                return [];
              }
            })()
          );
          if (!Array.isArray(rawApps)) return { roleKeys: [] as string[], labels: [] as string[] };
          const matchedApps = rawApps.filter(
            (a: any) => isActiveRegisteredTrainingApp(a, delIds) && doesTrainingRecordMatchMember(a, candidateUser)
          );
          const roleKeys = matchedApps.map((a: any) => resolveTrainingRoleFromApp(a).roleKey);
          const labels = matchedApps.flatMap((a: any) => {
            const r = resolveTrainingRoleFromApp(a);
            return [a?.pelatihanAkanDiikuti, r.shortLabel].filter(Boolean);
          });
          return { roleKeys, labels };
        } catch {
          return { roleKeys: [] as string[], labels: [] as string[] };
        }
      };

      const applyTrainingSyncToUser = (appsList: any[]) => {
        const currentUser = useAuthStore.getState().user;
        if (!currentUser || !Array.isArray(appsList)) return;
        const delIds = new Set<string>(
          (() => {
            try {
              const d = JSON.parse(localStorage.getItem('hw_deleted_training_ids') || '[]');
              return Array.isArray(d) ? d.map((x: any) => String(x || '').trim()) : [];
            } catch {
              return [];
            }
          })()
        );
        const matched = appsList.filter(
          (a: any) => isActiveRegisteredTrainingApp(a, delIds) && doesTrainingRecordMatchMember(a, currentUser)
        );
        if (matched.length === 0) return;
        const roleKeys = matched.map((a: any) => resolveTrainingRoleFromApp(a).roleKey);
        const labels = matched.flatMap((a: any) => {
          const r = resolveTrainingRoleFromApp(a);
          return [a?.pelatihanAkanDiikuti, r.shortLabel].filter(Boolean);
        });
        const merged = mergeMemberWithTrainingRoles(currentUser, roleKeys, labels);
        if (merged.changed) {
          updateUser({
            role: merged.role as any,
            roles: merged.roles as any,
            activeRole: merged.activeRole as any,
            pelatihan: merged.pelatihan,
            statusAktivasi: merged.statusAktivasi as any,
            status: merged.status as any,
            isVerified: merged.isVerified
          } as any);
        }
      };

      const unsub = sheetsService.subscribeToMember(user.id, (freshUser) => {
        if (freshUser) {
          const currentUser = useAuthStore.getState().user;
          if (currentUser) {
            const { roleKeys: trainRoleKeys, labels: trainLabels } = readLocalActiveTrainingRoles(freshUser);
            const mergedTraining = trainRoleKeys.length > 0
              ? mergeMemberWithTrainingRoles(freshUser, trainRoleKeys, trainLabels)
              : null;

            const freshRoles = mergedTraining
              ? mergedTraining.roles
              : Array.isArray(freshUser.roles) && freshUser.roles.length > 0
              ? freshUser.roles
              : [freshUser.role || 'umum'];
            const nextPrimaryRole = mergedTraining ? mergedTraining.role : (freshUser.role || freshRoles[0] || 'umum');
            const nextActiveRole =
              currentUser.activeRole && freshRoles.includes(currentUser.activeRole) &&
              !(trainRoleKeys.length > 0 && (currentUser.activeRole === 'umum' || currentUser.activeRole === 'umum_pandu'))
                ? currentUser.activeRole
                : mergedTraining
                ? mergedTraining.activeRole
                : nextPrimaryRole;
            const nextPelatihan = mergedTraining
              ? mergedTraining.pelatihan
              : (Array.isArray(freshUser.pelatihan) ? freshUser.pelatihan : []);
            const nextIsVerified = mergedTraining ? mergedTraining.isVerified : Boolean(freshUser.isVerified);
            const nextStatusAktivasi = mergedTraining
              ? mergedTraining.statusAktivasi
              : (freshUser.statusAktivasi || (freshUser.isVerified ? 'Aktif' : 'Belum Aktif'));
            const nextStatus = mergedTraining
              ? mergedTraining.status
              : (freshUser.status || (freshUser.isVerified ? 'approved' : 'pending'));

            const isChanged = 
              freshUser.namaLengkap !== currentUser.namaLengkap ||
              freshUser.photo !== currentUser.photo ||
              freshUser.noHp !== currentUser.noHp ||
              freshUser.alamat !== currentUser.alamat ||
              freshUser.qabilah !== currentUser.qabilah ||
              freshUser.asalKwarda !== currentUser.asalKwarda ||
              nextPrimaryRole !== currentUser.role ||
              nextActiveRole !== currentUser.activeRole ||
              String((freshUser as any).adminType || '') !== String((currentUser as any).adminType || '') ||
              nextIsVerified !== Boolean(currentUser.isVerified) ||
              nextStatusAktivasi !== currentUser.statusAktivasi ||
              nextStatus !== currentUser.status ||
              freshUser.statusPembayaran !== currentUser.statusPembayaran ||
              freshUser.tempatLahir !== currentUser.tempatLahir ||
              freshUser.tanggalLahir !== currentUser.tanggalLahir ||
              String((freshUser as any).trainingAppId || '') !== String((currentUser as any).trainingAppId || '') ||
              JSON.stringify(nextPelatihan) !== JSON.stringify(currentUser.pelatihan || []) ||
              JSON.stringify(freshRoles) !== JSON.stringify(currentUser.roles) ||
              JSON.stringify(freshUser.upgradeRequests || []) !== JSON.stringify(currentUser.upgradeRequests || []);

            if (isChanged) {
              updateUser({
                ...currentUser,
                ...freshUser,
                role: nextPrimaryRole as any,
                roles: freshRoles as any,
                activeRole: nextActiveRole as any,
                pelatihan: nextPelatihan,
                trainingAppId: (freshUser as any).trainingAppId ?? '',
                adminType: (freshUser as any).adminType !== undefined ? (freshUser as any).adminType : (currentUser as any).adminType,
                isVerified: nextIsVerified,
                namaLengkap: freshUser.namaLengkap || currentUser.namaLengkap,
                photo: freshUser.photo || currentUser.photo || '',
                statusAktivasi: nextStatusAktivasi as any,
                status: nextStatus as any,
                statusPembayaran: freshUser.statusPembayaran || currentUser.statusPembayaran || 'Belum Bayar',
                tempatLahir: freshUser.tempatLahir || currentUser.tempatLahir || '',
                tanggalLahir: freshUser.tanggalLahir || currentUser.tanggalLahir || ''
              } as any);
            }
          }
        }
      });

      const unsubTrainings = sheetsService.subscribeToTrainingApplications((appsList) => {
        applyTrainingSyncToUser(appsList);
      });

      return () => {
        unsub();
        unsubTrainings();
      };
    }
  }, [isAuthenticated, user?.id]);

  return (
    <Router>
      <div className="min-h-screen w-full max-w-full overflow-x-clip bg-gray-50 flex flex-col relative">
        <div className="sticky top-0 z-40 w-full max-w-full print:hidden">
          <MemberPreviewBanner />
          <Header />
        </div>
        <main className="flex-1 relative w-full max-w-full min-w-0 overflow-x-clip">
          <ErrorBoundary>
            <AnimatedRoutes />
          </ErrorBoundary>
        </main>
        <Navigation />
        <div className="print:hidden">
          <GPTWidgetRoot />
        </div>
      </div>
    </Router>
  );
}

