/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useMemo, Suspense, lazy } from 'react';
import { HashRouter as Router, Routes, Route, Navigate, Link, useLocation } from 'react-router-dom';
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
  Wallet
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
import { getAssignedTrainingActivitiesForUser } from './utils/trainingUtils';

function lazyWithRetry<T extends React.ComponentType<any>>(
  factory: () => Promise<{ default: T }>
): React.LazyExoticComponent<T> {
  return lazy(async () => {
    try {
      return await factory();
    } catch (firstErr: any) {
      await new Promise((r) => setTimeout(r, 350));
      try {
        return await factory();
      } catch (secondErr: any) {
        const msg = String(secondErr?.message || firstErr?.message || '');
        const isChunkLoadErr =
          msg.includes('Failed to fetch dynamically imported module') ||
          msg.includes('Importing a module script failed') ||
          msg.includes('dynamically imported module') ||
          secondErr?.name === 'ChunkLoadError';

        if (isChunkLoadErr && typeof window !== 'undefined') {
          try {
            const lastReload = Number(sessionStorage.getItem('hw_chunk_reload_at') || '0');
            if (!lastReload || Date.now() - lastReload > 10000) {
              sessionStorage.setItem('hw_chunk_reload_at', String(Date.now()));
              window.location.reload();
              return new Promise<{ default: T }>(() => {});
            }
          } catch {
            // fallback to throwing so ErrorBoundary displays recovery UI
          }
        }
        throw secondErr;
      }
    }
  });
}

// Page components (keep HomePage & LoginPage eager for instant initial load; code-split heavy/secondary routes)
import HomePage from './pages/HomePage';
import LoginPage from './pages/LoginPage';
const RegisterPage = lazyWithRetry(() => import('./pages/RegisterPage'));
const ProfilePage = lazyWithRetry(() => import('./pages/ProfilePage'));
const MateriPage = lazyWithRetry(() => import('./pages/MateriPage'));
const QuranPage = lazyWithRetry(() => import('./pages/QuranPage'));
const ToolsPage = lazyWithRetry(() => import('./pages/ToolsPage'));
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

const Header = React.memo(() => {
  const location = useLocation();
  const { isAuthenticated, user } = useAuthStore();
  const assignedTrainerEntries = useTrainerAssignmentState(user, isAuthenticated);
  const isRealAdmin = isAdminPortalUser(user);
  const isPelatihOnly = Boolean(isAuthenticated && !isRealAdmin && assignedTrainerEntries.length > 0);
  const primaryTrainerRole = assignedTrainerEntries.some((e) => e.isPelatih) ? 'Pelatih' : 'Asisten Pelatih';

  const navLinkClass = (active: boolean) =>
    cn(
      "text-sm font-medium transition-colors whitespace-nowrap shrink-0 py-1 border-b-2",
      active
        ? "text-teal-700 font-semibold border-teal-600"
        : "text-slate-600 hover:text-slate-900 border-transparent"
    );

  return (
    <header className="sticky top-0 z-40 w-full max-w-full bg-white/95 backdrop-blur-md border-b border-slate-200/80 px-3 sm:px-6 h-14 flex items-center isolate">
      <div className="mx-auto w-full max-w-7xl min-w-0 flex items-center justify-between gap-2 sm:gap-4 lg:gap-8">
        {/* Zone 1: Single-line Brand Wordmark */}
        <Link to="/" className="flex items-center gap-2 sm:gap-2.5 group cursor-pointer touch-manipulation min-w-0 shrink">
          <img
            src="https://upload.wikimedia.org/wikipedia/id/b/ba/Logo_Hizbul_Wathan.png"
            alt="Logo Gerakan Kepanduan Hizbul Wathan"
            className="h-7 sm:h-8 w-auto shrink-0 transition-transform duration-150 group-hover:scale-105"
          />
          <span className="text-sm sm:text-lg font-display font-bold tracking-tight bg-gradient-to-r from-emerald-800 via-teal-700 to-sky-700 bg-clip-text text-transparent whitespace-nowrap truncate">
            SATU HW JATENG
          </span>
        </Link>

        {/* Zone 2: Clean Single-Line Nav Links on Desktop across all pages */}
        <nav className="hidden md:flex items-center gap-4 lg:gap-6 shrink-0" aria-label="Navigasi Utama">
          <Link to="/" className={navLinkClass(location.pathname === '/')}>
            Beranda
          </Link>
          <Link to="/materi" className={navLinkClass(location.pathname === '/materi')}>
            Materi
          </Link>
          <Link to="/kegiatan" className={navLinkClass(location.pathname === '/kegiatan')}>
            Kegiatan
          </Link>
          <Link to="/pelatihan" className={navLinkClass(location.pathname === '/pelatihan')}>
            Pelatihan
          </Link>
          <Link to="/playlist" className={navLinkClass(location.pathname === '/playlist')}>
            Musik
          </Link>
          <Link to="/gallery" className={navLinkClass(location.pathname === '/gallery')}>
            Video
          </Link>
          <Link to="/contact" className={navLinkClass(location.pathname === '/contact')}>
            Kontak
          </Link>
        </nav>

        {/* Zone 3: Primary Action + Notification */}
        <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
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
                    "flex items-center gap-1 sm:gap-1.5 py-1.5 px-2 sm:px-3 rounded-lg border transition-colors text-[11px] sm:text-xs font-semibold whitespace-nowrap shrink-0 touch-manipulation cursor-pointer",
                    location.pathname === '/admin'
                      ? "bg-gradient-to-r from-emerald-600 to-sky-600 text-white border-transparent shadow-xs"
                      : "bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border-emerald-200"
                  )}
                >
                  <Shield size={14} className={cn("shrink-0", location.pathname === '/admin' ? "text-white" : "text-emerald-700")} />
                  <span className="sm:hidden">Admin</span>
                  <span className="hidden sm:inline">Dasbor Admin</span>
                </Link>
              )}
              {isPelatihOnly && (
                <Link
                  to="/admin?tab=pelatihan"
                  title={`Dasbor Pelatihan (${primaryTrainerRole})`}
                  className={cn(
                    "flex items-center gap-1 sm:gap-1.5 py-1.5 px-2 sm:px-3 rounded-lg border transition-colors text-[11px] sm:text-xs font-semibold whitespace-nowrap shrink-0 touch-manipulation cursor-pointer",
                    location.pathname === '/admin'
                      ? "bg-gradient-to-r from-amber-500 to-orange-600 text-white border-transparent shadow-xs"
                      : "bg-amber-50 hover:bg-amber-100 text-amber-900 border-amber-200"
                  )}
                >
                  <GraduationCap size={14} className={cn("shrink-0", location.pathname === '/admin' ? "text-white" : "text-amber-700")} />
                  <span className="sm:hidden">Pelatih</span>
                  <span className="hidden sm:inline">Dasbor Pelatih</span>
                </Link>
              )}
              <Link
                to="/profile"
                title="Akun Saya"
                aria-label="Akun Saya"
                className={cn(
                  "flex items-center justify-center gap-2 p-1.5 sm:py-1.5 sm:px-3 rounded-lg border transition-colors text-xs font-semibold whitespace-nowrap shrink-0 touch-manipulation cursor-pointer",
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
                <span className="hidden sm:inline">Akun Saya</span>
              </Link>
            </>
          ) : (
            <Link
              to="/login"
              className="px-3 sm:px-4 py-1.5 sm:py-2 rounded-lg bg-gradient-to-r from-emerald-600 via-teal-600 to-sky-600 hover:from-emerald-700 hover:via-teal-700 hover:to-sky-700 text-white text-xs font-semibold shadow-xs transition-all whitespace-nowrap shrink-0 touch-manipulation"
            >
              Masuk
            </Link>
          )}
        </div>
      </div>
    </header>
  );
});

const NavigationLink = React.memo(({ to, icon: Icon, label, active }: { to: string, icon: any, label: string, active?: boolean }) => (
  <Link
    to={to}
    aria-current={active ? 'page' : undefined}
    className={cn(
      "group relative flex flex-col md:flex-row items-center justify-center gap-1 md:gap-2 min-h-[44px] min-w-[52px] md:min-w-0 px-2.5 md:px-3.5 py-1.5 rounded-xl transition-colors duration-150 touch-manipulation cursor-pointer select-none whitespace-nowrap shrink-0",
      active
        ? "text-emerald-800 bg-emerald-50/95 font-semibold"
        : "text-slate-500 hover:text-slate-900 hover:bg-slate-100/80 font-medium active:scale-95"
    )}
  >
    <Icon
      size={19}
      strokeWidth={active ? 2.25 : 1.85}
      className={cn(
        "shrink-0 transition-colors",
        active ? "text-emerald-700" : "text-slate-500 group-hover:text-slate-800"
      )}
    />
    <span className="text-[10px] md:text-xs tracking-tight leading-none whitespace-nowrap">{label}</span>
    {active && (
      <span
        aria-hidden="true"
        className="md:hidden absolute top-0 left-1/2 -translate-x-1/2 w-6 h-0.5 rounded-full bg-emerald-700"
      />
    )}
  </Link>
));

const Navigation = () => {
  const { isAuthenticated, user, logout, activeRole } = useAuthStore();
  const location = useLocation();
  const assignedTrainerEntries = useTrainerAssignmentState(user, isAuthenticated);

  const isSuperOrAdmin = isAdminPortalUser(user);
  const isDiklatAdmin = isDiklatAdminUser(user);
  const isPanduAdmin = isPanduAdminUser(user);
  const isBendaharaAdmin = isBendaharaAdminUser(user);

  const isPelatihOnly = Boolean(isAuthenticated && user && !isSuperOrAdmin && assignedTrainerEntries.length > 0);
  const canAccessAdmin = Boolean(isSuperOrAdmin || isPelatihOnly);
  const isMemberView = !canAccessAdmin || (!isSuperOrAdmin && !isPelatihOnly && activeRole === 'umum') || (isPelatihOnly && location.pathname !== '/admin');

  return (
    <nav
      aria-label="Footer Menu"
      className="fixed bottom-0 inset-x-0 z-40 bg-white/95 backdrop-blur-xl border-t border-slate-200/90 shadow-[0_-8px_28px_rgba(15,23,42,0.06)] safe-bottom pointer-events-auto md:bottom-4 md:left-1/2 md:right-auto md:-translate-x-1/2 md:w-auto md:rounded-2xl md:border md:border-slate-200/90 md:shadow-[0_12px_36px_rgba(15,23,42,0.10)] md:pb-0"
    >
      <div className="max-w-md md:max-w-none mx-auto flex items-center justify-around md:justify-center gap-0.5 md:gap-1 py-1.5 md:py-1.5 px-2 md:px-2.5 overflow-x-auto no-scrollbar">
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
                active={location.pathname === '/admin'}
              />
              {isPelatihOnly && (
                <NavigationLink
                  to="/pelatihan"
                  icon={BookOpen}
                  label="Portal Peserta"
                  active={location.pathname === '/pelatihan'}
                />
              )}
              <NavigationLink
                to="/profile"
                icon={UserIcon}
                label="Akun"
                active={location.pathname === '/profile'}
              />
              <button
                type="button"
                onClick={logout}
                className="flex flex-col md:flex-row items-center justify-center gap-1 md:gap-2 min-h-[44px] min-w-[52px] md:min-w-0 px-2.5 md:px-3.5 py-1.5 rounded-xl text-slate-500 hover:text-rose-600 hover:bg-rose-50/80 transition-colors cursor-pointer touch-manipulation whitespace-nowrap shrink-0"
              >
                <LogOut size={19} strokeWidth={1.85} />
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
              <button
                type="button"
                onClick={logout}
                className="flex flex-col md:flex-row items-center justify-center gap-1 md:gap-2 min-h-[44px] min-w-[52px] md:min-w-0 px-2.5 md:px-3.5 py-1.5 rounded-xl text-slate-500 hover:text-rose-600 hover:bg-rose-50/80 transition-colors cursor-pointer touch-manipulation whitespace-nowrap shrink-0"
              >
                <LogOut size={19} strokeWidth={1.85} />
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
              <button
                type="button"
                onClick={logout}
                className="flex flex-col md:flex-row items-center justify-center gap-1 md:gap-2 min-h-[44px] min-w-[52px] md:min-w-0 px-2.5 md:px-3.5 py-1.5 rounded-xl text-slate-500 hover:text-rose-600 hover:bg-rose-50/80 transition-colors cursor-pointer touch-manipulation whitespace-nowrap shrink-0"
              >
                <LogOut size={19} strokeWidth={1.85} />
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
              <button
                type="button"
                onClick={logout}
                className="flex flex-col md:flex-row items-center justify-center gap-1 md:gap-2 min-h-[44px] min-w-[52px] md:min-w-0 px-2.5 md:px-3.5 py-1.5 rounded-xl text-slate-500 hover:text-rose-600 hover:bg-rose-50/80 transition-colors cursor-pointer touch-manipulation whitespace-nowrap shrink-0"
              >
                <LogOut size={19} strokeWidth={1.85} />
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
                <button
                  type="button"
                  onClick={logout}
                  className="flex flex-col md:flex-row items-center justify-center gap-1 md:gap-2 min-h-[44px] min-w-[52px] md:min-w-0 px-2.5 md:px-3.5 py-1.5 rounded-xl text-slate-500 hover:text-rose-600 hover:bg-rose-50/80 transition-colors cursor-pointer touch-manipulation whitespace-nowrap shrink-0"
                >
                  <LogOut size={19} strokeWidth={1.85} />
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
                    "flex flex-col md:flex-row items-center justify-center gap-1 md:gap-2 min-h-[44px] min-w-[54px] md:min-w-0 px-3 md:px-4 py-1.5 rounded-xl transition-all duration-150 touch-manipulation cursor-pointer select-none whitespace-nowrap shrink-0",
                    location.pathname === '/register'
                      ? "bg-gradient-to-r from-emerald-700 to-sky-700 text-white font-semibold"
                      : "bg-gradient-to-r from-emerald-600 via-teal-600 to-sky-600 hover:from-emerald-700 hover:to-sky-700 text-white font-semibold shadow-xs"
                  )}
                >
                  <UserPlus size={18} strokeWidth={2} />
                  <span className="text-[10px] md:text-xs leading-none whitespace-nowrap">Daftar</span>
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
  <div className="pb-24 sm:pb-28 pt-4 sm:pt-6 px-4 sm:px-6 w-full">
    <div className={cn("mx-auto w-full", fullWidth ? "max-w-[1440px]" : "max-w-7xl")}>
      {children}
    </div>
  </div>
);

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
          <Route path="/quran" element={<PageTransition><QuranPage /></PageTransition>} />
          <Route path="/tools" element={<PageTransition><ToolsPage /></PageTransition>} />
          <Route path="/contact" element={<PageTransition><ContactPage /></PageTransition>} />
          <Route path="/doa" element={<PageTransition><DoaPage /></PageTransition>} />
          <Route path="/gallery" element={<PageTransition homeWidth><GalleryPage /></PageTransition>} />
          <Route path="/sosmed" element={<PageTransition><SosmedPage /></PageTransition>} />
          <Route path="/upgrade" element={<PageTransition><UpgradePage /></PageTransition>} />
          <Route path="/playlist" element={<PageTransition homeWidth><PlaylistPage /></PageTransition>} />
          <Route path="/daftar-pelatihan" element={<PageTransition><DaftarPelatihanPage /></PageTransition>} />
          <Route path="/pelatihan" element={<PageTransition><PelatihanPage /></PageTransition>} />
          <Route path="/kegiatan" element={<PageTransition><KegiatanPage /></PageTransition>} />
          <Route path="/pelatih-nasional" element={<PageTransition><PelatihNasionalPage /></PageTransition>} />
          <Route path="/kwarda-ptma" element={<PageTransition fullWidth><KwardaPtmaPage /></PageTransition>} />
          <Route path="/pelatih-qabilah" element={<PageTransition fullWidth><PelatihQabilahPage /></PageTransition>} />
          <Route path="/artikel" element={<PageTransition><ArticlesListPage /></PageTransition>} />
          <Route path="/artikel/:slug" element={<PageTransition><ArticleDetailPage /></PageTransition>} />
          <Route path="/admin" element={<PageTransition fullWidth><AdminDashboard /></PageTransition>} />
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
      const unsub = sheetsService.subscribeToMember(user.id, (freshUser) => {
        if (freshUser) {
          const currentUser = useAuthStore.getState().user;
          if (currentUser) {
            const freshRoles = Array.isArray(freshUser.roles) && freshUser.roles.length > 0
              ? freshUser.roles
              : [freshUser.role || 'umum'];
            const nextPrimaryRole = freshUser.role || freshRoles[0] || 'umum';
            const nextActiveRole =
              currentUser.activeRole && freshRoles.includes(currentUser.activeRole)
                ? currentUser.activeRole
                : nextPrimaryRole;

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
              Boolean(freshUser.isVerified) !== Boolean(currentUser.isVerified) ||
              freshUser.statusAktivasi !== currentUser.statusAktivasi ||
              freshUser.status !== currentUser.status ||
              freshUser.statusPembayaran !== currentUser.statusPembayaran ||
              freshUser.tempatLahir !== currentUser.tempatLahir ||
              freshUser.tanggalLahir !== currentUser.tanggalLahir ||
              String((freshUser as any).trainingAppId || '') !== String((currentUser as any).trainingAppId || '') ||
              JSON.stringify(freshUser.pelatihan || []) !== JSON.stringify(currentUser.pelatihan || []) ||
              JSON.stringify(freshRoles) !== JSON.stringify(currentUser.roles) ||
              JSON.stringify(freshUser.upgradeRequests || []) !== JSON.stringify(currentUser.upgradeRequests || []);

            if (isChanged) {
              updateUser({
                ...currentUser,
                ...freshUser,
                role: nextPrimaryRole as any,
                roles: freshRoles as any,
                activeRole: nextActiveRole as any,
                pelatihan: Array.isArray(freshUser.pelatihan) ? freshUser.pelatihan : [],
                trainingAppId: (freshUser as any).trainingAppId ?? '',
                adminType: (freshUser as any).adminType !== undefined ? (freshUser as any).adminType : (currentUser as any).adminType,
                isVerified: Boolean(freshUser.isVerified),
                namaLengkap: freshUser.namaLengkap || currentUser.namaLengkap,
                photo: freshUser.photo || currentUser.photo || '',
                statusAktivasi: freshUser.statusAktivasi || (freshUser.isVerified ? 'Aktif' : 'Belum Aktif'),
                status: freshUser.status || (freshUser.isVerified ? 'approved' : 'pending'),
                statusPembayaran: freshUser.statusPembayaran || currentUser.statusPembayaran || 'Belum Bayar',
                tempatLahir: freshUser.tempatLahir || currentUser.tempatLahir || '',
                tanggalLahir: freshUser.tanggalLahir || currentUser.tanggalLahir || ''
              } as any);
            }
          }
        }
      });
      return () => unsub();
    }
  }, [isAuthenticated, user?.id]);

  return (
    <Router>
      <div className="min-h-screen w-full max-w-full overflow-x-clip bg-gray-50 flex flex-col relative">
        <Header />
        <main className="flex-1 relative w-full max-w-full min-w-0 overflow-x-clip">
          <ErrorBoundary>
            <AnimatedRoutes />
          </ErrorBoundary>
        </main>
        <Navigation />
        <GPTWidgetRoot />
      </div>
    </Router>
  );
}

