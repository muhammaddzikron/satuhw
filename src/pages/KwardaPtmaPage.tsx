import React, { useState, useEffect, useMemo } from 'react';
import { 
  Building2, 
  Users, 
  Shield, 
  School, 
  Calendar, 
  Search, 
  Filter, 
  ChevronRight, 
  CheckCircle2, 
  AlertTriangle, 
  ArrowLeft,
  Sparkles,
  ExternalLink,
  Layers,
  TrendingUp,
  Lock,
  Wallet
} from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import { useAuthStore } from '../store/useAuthStore';
import { KwardaPtmaEntity, KwardaPtmaSummaryItem } from '../types';
import { 
  getKwardaPtmaMasterList, 
  getKwardaPtmaByCode, 
  resolveUserOrgAccess 
} from '../utils/kwardaPtmaUtils';
import { kwardaPtmaService } from '../services/kwardaPtmaService';
import { OrgDetailWorkspace } from '../components/kwarda/OrgDetailWorkspace';
import { AdminFinanceWorkspace } from '../components/kwarda/keuangan/AdminFinanceWorkspace';
import { canManageKwardaFinance, isBendaharaAdminUser } from '../utils/authRoles';

export default function KwardaPtmaPage() {
  const { user, isAuthenticated } = useAuthStore();
  const [searchParams, setSearchParams] = useSearchParams();
  
  // Resolve RBAC access
  const access = useMemo(() => resolveUserOrgAccess(user), [user]);
  const canManageFinance = useMemo(() => canManageKwardaFinance(user), [user]);
  const isBendaharaOnly = useMemo(() => isBendaharaAdminUser(user), [user]);

  // Top-level admin tab for Kwarda / PTMA module (Monitoring vs Keuangan)
  const [adminMainTab, setAdminMainTab] = useState<'monitoring' | 'keuangan'>(() =>
    searchParams.get('subtab') === 'keuangan' || searchParams.get('tab') === 'keuangan'
      ? 'keuangan'
      : 'monitoring'
  );
  
  // Selected Org for Super Admin drilldown
  const [selectedOrgCode, setSelectedOrgCode] = useState<string | null>(() => {
    const fromUrl = searchParams.get('org');
    return fromUrl || null;
  });

  // Filter & Search state for Super Admin monitoring
  const [activeFilter, setActiveFilter] = useState<'all' | 'kwarda' | 'ptma'>('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Summary stats state
  const [summaryData, setSummaryData] = useState<{
    totalKwarda: number;
    totalQabilahPtma: number;
    totalQabilahCount: number;
    totalAnggotaCount: number;
    totalPengurusCount: number;
    totalDewanSugliCount: number;
    totalKegiatanCount: number;
    totalMateriCount: number;
    items: KwardaPtmaSummaryItem[];
  }>({
    totalKwarda: 35,
    totalQabilahPtma: 23,
    totalQabilahCount: 0,
    totalAnggotaCount: 0,
    totalPengurusCount: 0,
    totalDewanSugliCount: 0,
    totalKegiatanCount: 0,
    totalMateriCount: 0,
    items: []
  });
  const [loading, setLoading] = useState(true);

  const loadSummary = async (forceRefresh = false, silent = false) => {
    if (!silent) setLoading(true);
    try {
      const data = await kwardaPtmaService.getAllSummaryStats(forceRefresh);
      setSummaryData(data);
    } catch (err) {
      console.error('Failed to load summary stats:', err);
    } finally {
      if (!silent) setLoading(false);
    }
  };

  useEffect(() => {
    loadSummary(false, false);
    return kwardaPtmaService.subscribeToKwardaPtma((info) => {
      loadSummary(Boolean(info?.forceRefresh), true);
    });
  }, []);

  // Synchronize URL query params while preserving parent route params (e.g. AdminDashboard ?tab=kwarda-ptma)
  const handleSelectOrg = (code: string | null) => {
    setSelectedOrgCode(code);
    const nextParams = new URLSearchParams(searchParams);
    if (code) {
      nextParams.set('org', code);
      nextParams.delete('subtab');
    } else {
      nextParams.delete('org');
      if (adminMainTab === 'keuangan') {
        nextParams.set('subtab', 'keuangan');
      } else {
        nextParams.delete('subtab');
      }
    }
    setSearchParams(nextParams, { replace: true });
  };

  const handleSwitchAdminMainTab = (nextTab: 'monitoring' | 'keuangan') => {
    setAdminMainTab(nextTab);
    const nextParams = new URLSearchParams(searchParams);
    nextParams.delete('org');
    if (nextTab === 'keuangan') {
      nextParams.set('subtab', 'keuangan');
    } else {
      nextParams.delete('subtab');
    }
    setSearchParams(nextParams, { replace: true });
  };

  // Filtered monitoring table (strictly preserving natural region sequence)
  const filteredItems = useMemo(() => {
    return summaryData.items.filter(item => {
      // 1. Filter by entity type
      if (activeFilter === 'kwarda' && item.type !== 'Kwarda') return false;
      if (activeFilter === 'ptma' && item.type !== 'Qabilah PTMA') return false;

      // 2. Search query matching
      if (searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase();
        const matchName = item.name.toLowerCase().includes(q);
        const matchCode = item.code.includes(q) || item.kodeWilayah.toLowerCase().includes(q);
        const matchType = item.type.toLowerCase().includes(q);
        return matchName || matchCode || matchType;
      }

      return true;
    });
  }, [summaryData.items, activeFilter, searchQuery]);

  // ---------------------------------------------------------------------------
  // 0. ADMIN BENDAHARA VIEW (STRICTLY SCOPED TO KEUANGAN KWARDA / PTMA ONLY)
  // ---------------------------------------------------------------------------
  if (isBendaharaOnly && canManageFinance) {
    return (
      <div className="max-w-7xl mx-auto space-y-5 pb-12">
        <div className="bg-gradient-to-br from-slate-900 via-emerald-950 to-amber-950 rounded-[2rem] p-5 sm:p-7 text-white shadow-xl relative overflow-hidden">
          <div className="absolute top-0 right-0 w-72 h-72 bg-amber-400/10 rounded-full -mr-20 -mt-20 blur-3xl pointer-events-none" />
          <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <div className="inline-flex items-center gap-2 px-3 py-1 bg-amber-500/20 border border-amber-400/30 rounded-full text-[11px] font-bold text-amber-200 mb-2">
                <Wallet size={13} />
                <span>Admin Bendahara • Keuangan Kwarda / PTMA</span>
              </div>
              <h1 className="text-xl sm:text-2xl font-display font-black tracking-tight">
                Pengelolaan Keuangan Kwarda &amp; Qabilah PTMA
              </h1>
              <p className="text-xs sm:text-sm text-emerald-100/80 mt-1 max-w-2xl">
                Kelola jenis iuran, pencatatan pembayaran, rekapitulasi keuangan seluruh 35 Kwarda &amp; 23 Qabilah PTMA, serta kontak Bendahara Wilayah.
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <div className="px-3.5 py-2 rounded-2xl bg-white/10 border border-white/15 text-right">
                <span className="block text-[10px] font-bold uppercase tracking-wider text-amber-200">Cakupan Entitas</span>
                <span className="text-sm font-black text-white">35 Kwarda • 23 PTMA</span>
              </div>
            </div>
          </div>
        </div>

        <AdminFinanceWorkspace />
      </div>
    );
  }

  // ---------------------------------------------------------------------------
  // 1. ACCESS GUARD FOR UNAUTHORIZED USERS & REGULAR MEMBERS
  // ---------------------------------------------------------------------------
  if (!access.isSuperAdmin && !access.isOrgAdmin) {
    return (
      <div className="max-w-2xl mx-auto py-10 px-4">
        <div className="bg-white rounded-[2rem] border border-slate-200/80 shadow-sm p-6 sm:p-8 text-center space-y-5">
          <div className="w-16 h-16 rounded-2xl bg-amber-50 border border-amber-200 text-amber-600 flex items-center justify-center mx-auto">
            <Lock size={30} />
          </div>
          <div className="space-y-2">
            <span className="inline-block px-3 py-1 rounded-full bg-amber-50 text-amber-700 border border-amber-200 text-[10px] font-black uppercase tracking-widest">
              Akses Terbatas • Kwarda / Qabilah PTMA
            </span>
            <h2 className="text-xl sm:text-2xl font-display font-black text-slate-800">
              {access.hasKwardaRole
                ? 'Asal Kwarda / Qabilah PTMA Belum Terdaftar'
                : 'Akses Kelola Dasbor Kwarda / Qabilah PTMA Dibatasi'}
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed max-w-lg mx-auto">
              {access.hasKwardaRole
                ? 'Akun Anda memiliki izin Kwarda / Qabilah PTMA, namun data Asal Kwarda atau Qabilah PTMA pada profil Anda belum sesuai. Lengkapi profil Anda agar dasbor wilayah asal Anda dapat dibuka.'
                : 'Kelola Dasbor Kwarda / Qabilah PTMA hanya dapat diakses oleh anggota yang berasal dari Kwarda / Qabilah PTMA terkait dan telah diangkat atau diizinkan oleh Super Admin.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            {!isAuthenticated ? (
              <Link
                to="/login"
                className="px-5 py-2.5 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl text-xs font-bold shadow-sm transition-colors"
              >
                Masuk Akun
              </Link>
            ) : access.hasKwardaRole ? (
              <Link
                to="/profile"
                className="px-5 py-2.5 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl text-xs font-bold shadow-sm transition-colors"
              >
                Lengkapi Asal Kwarda / PTMA di Profil
              </Link>
            ) : (
              <Link
                to="/upgrade"
                className="px-5 py-2.5 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl text-xs font-bold shadow-sm transition-colors"
              >
                Ajukan Akses Kwarda / Qabilah PTMA
              </Link>
            )}
            <Link
              to="/"
              className="px-5 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold transition-colors"
            >
              Kembali ke Beranda
            </Link>
          </div>
        </div>
      </div>
    );
  }

  // ---------------------------------------------------------------------------
  // 2. APPOINTED ORG ADMIN VIEW (STRICTLY LOCKED TO OWN ORIGIN REGION ONLY)
  // ---------------------------------------------------------------------------
  if (!access.isSuperAdmin && access.isOrgAdmin && access.assignedOrg) {
    const requestedOrgCode = selectedOrgCode || searchParams.get('org');
    const normalizedRequested = requestedOrgCode ? requestedOrgCode.trim().padStart(2, '0') : null;
    const isTryingOtherRegion = Boolean(normalizedRequested && normalizedRequested !== access.assignedOrg.code);

    return (
      <div className="max-w-6xl mx-auto py-2 space-y-4">
        {isTryingOtherRegion && (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-rose-50 border border-rose-200 px-4 py-3.5 rounded-2xl">
            <div className="flex items-start gap-2.5 text-xs text-rose-800">
              <AlertTriangle size={16} className="text-rose-600 shrink-0 mt-0.5" />
              <span>
                <strong>Akses Dibatasi:</strong> Anda hanya diizinkan mengelola dasbor <strong>{access.assignedOrg.name}</strong> dan tidak dapat mengakses Kwarda / Qabilah PTMA daerah lainnya.
              </span>
            </div>
            <button
              type="button"
              onClick={() => handleSelectOrg(null)}
              className="shrink-0 px-3.5 py-1.5 bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold rounded-xl cursor-pointer"
            >
              Buka Dasbor Wilayah Saya
            </button>
          </div>
        )}
        <div className="flex flex-wrap justify-between items-center gap-2 bg-emerald-50 border border-emerald-200 px-4 py-3 rounded-2xl">
          <span className="text-xs font-bold text-emerald-800 flex items-center gap-2">
            <CheckCircle2 size={15} className="text-emerald-600 shrink-0" />
            <span>
              Anda terautentikasi sebagai Pengurus <strong>{access.assignedOrg.name}</strong> ({access.assignedOrg.kodeWilayah}) yang diizinkan oleh Super Admin.
            </span>
          </span>
          <span className="text-[11px] font-bold text-emerald-700 bg-white/80 border border-emerald-200 px-2.5 py-1 rounded-lg">
            Akses Khusus Wilayah Asal
          </span>
        </div>
        <OrgDetailWorkspace 
          org={access.assignedOrg} 
          canManage={true} 
          showBack={false} 
        />
      </div>
    );
  }

  // ---------------------------------------------------------------------------
  // 3. SUPER ADMIN / ADMIN PETUGAS DRILLDOWN VIEW (Managing any of 58 orgs)
  // ---------------------------------------------------------------------------
  if (access.isSuperAdmin && selectedOrgCode) {
    const targetOrg = getKwardaPtmaByCode(selectedOrgCode);
    if (targetOrg) {
      return (
        <div className="max-w-6xl mx-auto py-2">
          <OrgDetailWorkspace 
            org={targetOrg} 
            canManage={true} 
            showBack={true} 
            onBack={() => handleSelectOrg(null)} 
          />
        </div>
      );
    }
  }

  // ---------------------------------------------------------------------------
  // 4. GLOBAL DIRECTORY & MONITORING VIEW (Super Admin & Admin Petugas Only)
  // ---------------------------------------------------------------------------
  return (
    <div className="max-w-7xl mx-auto space-y-4 sm:space-y-6 py-2">
      {/* Header Banner */}
      <div className="bg-gradient-to-r from-hw-dark via-slate-900 to-emerald-950 text-white p-4 sm:p-7 lg:p-8 rounded-3xl sm:rounded-[2.5rem] shadow-xl relative overflow-hidden">
        <div className="absolute right-0 top-0 w-96 h-96 bg-emerald-500/10 rounded-full blur-3xl pointer-events-none -mr-24 -mt-24" />
        
        <div className="relative z-10">
          <div className="flex flex-wrap items-center gap-2 mb-2">
            <span className="px-2.5 py-1 bg-emerald-500/20 text-emerald-300 text-[11px] font-black rounded-lg border border-emerald-500/30 uppercase tracking-wider inline-flex items-center gap-1.5">
              <Building2 size={13} />
              Super Admin Monitoring
            </span>
            <span className="px-2.5 py-1 bg-white/10 text-white/90 text-[11px] font-bold rounded-lg border border-white/10">
              Master Data Wilayah Jawa Tengah
            </span>
          </div>
          <h1 className="text-xl sm:text-3xl font-display font-black text-white tracking-tight">
            Kwarda / Qabilah PTMA
          </h1>
          <p className="text-xs sm:text-sm text-gray-300 mt-1 max-w-2xl leading-relaxed">
            Pusat monitoring dan pengelolaan struktur organisasi Kwarda (Kabupaten/Kota) dan Qabilah PTMA (Perguruan Tinggi) se-Jawa Tengah terintegrasi SATU HW Jateng.
          </p>
        </div>

        {/* 8 Core Stat Cards for Super Admin */}
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2 sm:gap-2.5 mt-4 sm:mt-6 pt-4 sm:pt-6 border-t border-white/10">
          <div className="bg-white/10 backdrop-blur-md p-3 rounded-2xl border border-white/10">
            <span className="text-[10px] font-bold text-emerald-300 uppercase tracking-wider block">Total Kwarda</span>
            <p className="text-xl font-black text-white mt-1 tabular-nums">{summaryData.totalKwarda}</p>
            <span className="text-[10px] text-gray-300">Kab / Kota</span>
          </div>

          <div className="bg-white/10 backdrop-blur-md p-3 rounded-2xl border border-white/10">
            <span className="text-[10px] font-bold text-indigo-300 uppercase tracking-wider block">Qabilah PTMA</span>
            <p className="text-xl font-black text-white mt-1 tabular-nums">{summaryData.totalQabilahPtma}</p>
            <span className="text-[10px] text-gray-300">Kampus PTMA</span>
          </div>

          <div className="bg-white/10 backdrop-blur-md p-3 rounded-2xl border border-white/10">
            <span className="text-[10px] font-bold text-blue-300 uppercase tracking-wider block">Total Qabilah</span>
            <p className="text-xl font-black text-white mt-1 tabular-nums">{summaryData.totalQabilahCount}</p>
            <span className="text-[10px] text-gray-300">Pangkalan sekolah</span>
          </div>

          <div className="bg-white/10 backdrop-blur-md p-3 rounded-2xl border border-white/10">
            <span className="text-[10px] font-bold text-cyan-300 uppercase tracking-wider block">Total Anggota</span>
            <p className="text-xl font-black text-white mt-1 tabular-nums">{summaryData.totalAnggotaCount.toLocaleString('id-ID')}</p>
            <span className="text-[10px] text-gray-300">Pandu terdaftar</span>
          </div>

          <div className="bg-white/10 backdrop-blur-md p-3 rounded-2xl border border-white/10">
            <span className="text-[10px] font-bold text-teal-300 uppercase tracking-wider block">Total Pengurus</span>
            <p className="text-xl font-black text-white mt-1 tabular-nums">{summaryData.totalPengurusCount}</p>
            <span className="text-[10px] text-gray-300">Pimpinan struktural</span>
          </div>

          <div className="bg-white/10 backdrop-blur-md p-3 rounded-2xl border border-white/10">
            <span className="text-[10px] font-bold text-purple-300 uppercase tracking-wider block">Dewan Sugli</span>
            <p className="text-xl font-black text-white mt-1 tabular-nums">{summaryData.totalDewanSugliCount}</p>
            <span className="text-[10px] text-gray-300">Sugli & Kafilah</span>
          </div>

          <div className="bg-white/10 backdrop-blur-md p-3 rounded-2xl border border-white/10">
            <span className="text-[10px] font-bold text-amber-300 uppercase tracking-wider block">Kegiatan</span>
            <p className="text-xl font-black text-white mt-1 tabular-nums">{summaryData.totalKegiatanCount}</p>
            <span className="text-[10px] text-gray-300">Agenda aktif</span>
          </div>

          <div className="bg-white/10 backdrop-blur-md p-3 rounded-2xl border border-white/10">
            <span className="text-[10px] font-bold text-violet-300 uppercase tracking-wider block">Materi Kwarda</span>
            <p className="text-xl font-black text-white mt-1 tabular-nums">{summaryData.totalMateriCount || 0}</p>
            <span className="text-[10px] text-gray-300">Google Drive arsip</span>
          </div>
        </div>
      </div>

      {/* Tab Administrasi Kwarda / PTMA: Monitoring & Keuangan (Boxy Tiles on Mobile) */}
      {canManageFinance && (
        <div className="bg-white p-2.5 sm:p-2 rounded-2xl sm:rounded-3xl border border-slate-200/80 shadow-xs">
          <div className="grid grid-cols-2 gap-2.5 sm:flex sm:flex-wrap sm:items-center sm:gap-2">
            <button
              type="button"
              onClick={() => handleSwitchAdminMainTab('monitoring')}
              className={`min-h-[72px] sm:min-h-[44px] flex flex-col sm:flex-row items-start sm:items-center justify-between sm:justify-start gap-2 p-3.5 sm:px-4 sm:py-2.5 rounded-2xl sm:rounded-xl border text-left transition-all cursor-pointer touch-manipulation active:scale-[0.98] ${
                adminMainTab === 'monitoring'
                  ? 'bg-slate-900 text-white border-slate-900 shadow-sm'
                  : 'bg-slate-50/80 sm:bg-transparent text-slate-700 border-slate-200/80 sm:border-transparent hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <span
                className={`w-8 h-8 sm:w-auto sm:h-auto rounded-xl sm:rounded-none flex items-center justify-center shrink-0 ${
                  adminMainTab === 'monitoring'
                    ? 'bg-white/15 sm:bg-transparent text-white'
                    : 'bg-white sm:bg-transparent text-slate-700 border border-slate-200 sm:border-0'
                }`}
              >
                <Building2 size={16} />
              </span>
              <div className="min-w-0">
                <span className="block text-xs font-bold leading-snug">Monitoring Kwarda / PTMA</span>
                <span
                  className={`block sm:hidden text-[10px] mt-0.5 ${
                    adminMainTab === 'monitoring' ? 'text-slate-300' : 'text-slate-500'
                  }`}
                >
                  Data {summaryData.items.length} wilayah & kampus
                </span>
              </div>
            </button>

            <button
              type="button"
              onClick={() => handleSwitchAdminMainTab('keuangan')}
              className={`min-h-[72px] sm:min-h-[44px] flex flex-col sm:flex-row items-start sm:items-center justify-between sm:justify-start gap-2 p-3.5 sm:px-4 sm:py-2.5 rounded-2xl sm:rounded-xl border text-left transition-all cursor-pointer touch-manipulation active:scale-[0.98] ${
                adminMainTab === 'keuangan'
                  ? 'bg-emerald-700 text-white border-emerald-700 shadow-sm'
                  : 'bg-emerald-50/50 sm:bg-transparent text-slate-700 border-emerald-200/70 sm:border-transparent hover:bg-emerald-50 hover:text-emerald-900'
              }`}
            >
              <span
                className={`w-8 h-8 sm:w-auto sm:h-auto rounded-xl sm:rounded-none flex items-center justify-center shrink-0 ${
                  adminMainTab === 'keuangan'
                    ? 'bg-white/15 sm:bg-transparent text-white'
                    : 'bg-white sm:bg-transparent text-emerald-700 border border-emerald-200 sm:border-0'
                }`}
              >
                <Wallet size={16} />
              </span>
              <div className="min-w-0">
                <span className="block text-xs font-bold leading-snug">Keuangan</span>
                <span
                  className={`block sm:hidden text-[10px] mt-0.5 ${
                    adminMainTab === 'keuangan' ? 'text-emerald-100' : 'text-slate-500'
                  }`}
                >
                  Iuran, setor & rekap
                </span>
              </div>
            </button>
          </div>
        </div>
      )}

      {canManageFinance && adminMainTab === 'keuangan' ? (
        <AdminFinanceWorkspace />
      ) : (
        <>
          {/* Filter & Search Bar */}
          <div className="bg-white p-3.5 sm:p-4 rounded-3xl border border-slate-200/80 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-3">
            {/* Filter Tabs: Boxy 3-column grid on mobile */}
            <div className="grid grid-cols-3 gap-2 sm:inline-flex sm:items-center sm:gap-1.5 p-1.5 sm:p-1 bg-slate-100 rounded-2xl w-full md:w-auto">
              <button
                type="button"
                onClick={() => setActiveFilter('all')}
                className={`min-h-[50px] sm:min-h-[38px] flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1.5 px-2 sm:px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer touch-manipulation ${
                  activeFilter === 'all'
                    ? 'bg-white text-slate-900 shadow-xs ring-1 ring-slate-200/80'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <span>Semua</span>
                <span className={`text-[11px] tabular-nums ${activeFilter === 'all' ? 'text-slate-600' : 'text-slate-400'}`}>
                  ({summaryData.items.length})
                </span>
              </button>
              <button
                type="button"
                onClick={() => setActiveFilter('kwarda')}
                className={`min-h-[50px] sm:min-h-[38px] flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1.5 px-2 sm:px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer touch-manipulation ${
                  activeFilter === 'kwarda'
                    ? 'bg-emerald-600 text-white shadow-xs'
                    : 'text-slate-600 hover:text-emerald-700'
                }`}
              >
                <span>Kwarda</span>
                <span className={`text-[11px] tabular-nums ${activeFilter === 'kwarda' ? 'text-emerald-100' : 'text-slate-400'}`}>
                  ({summaryData.totalKwarda})
                </span>
              </button>
              <button
                type="button"
                onClick={() => setActiveFilter('ptma')}
                className={`min-h-[50px] sm:min-h-[38px] flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1.5 px-2 sm:px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer touch-manipulation ${
                  activeFilter === 'ptma'
                    ? 'bg-indigo-600 text-white shadow-xs'
                    : 'text-slate-600 hover:text-indigo-700'
                }`}
              >
                <span className="sm:hidden">PTMA</span>
                <span className="hidden sm:inline">Qabilah PTMA</span>
                <span className={`text-[11px] tabular-nums ${activeFilter === 'ptma' ? 'text-indigo-100' : 'text-slate-400'}`}>
                  ({summaryData.totalQabilahPtma})
                </span>
              </button>
            </div>

            {/* Search Input */}
            <div className="relative flex-1 md:max-w-md">
              <div className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400">
                <Search size={16} />
              </div>
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari nama kabupaten/kota, kampus, kode wilayah..."
                className="w-full min-h-[44px] pl-10 pr-9 py-2.5 text-xs bg-slate-50 border border-slate-200 rounded-2xl focus:bg-white focus:border-emerald-500 focus:outline-none transition-all"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Hapus pencarian"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 w-7 h-7 rounded-lg flex items-center justify-center text-xs font-bold text-slate-400 hover:text-slate-700 hover:bg-slate-200/70"
                >
                  ✕
                </button>
              )}
            </div>
          </div>

          {/* Mobile & Tablet Responsive Boxy Card Grid (Zero Horizontal Scroll) */}
          <div className="xl:hidden">
            {loading ? (
              <div className="bg-white rounded-3xl border border-slate-200/80 p-10 text-center text-slate-400">
                <div className="w-8 h-8 border-3 border-emerald-500 border-t-transparent rounded-full animate-spin mx-auto mb-2" />
                <span className="text-xs">Memuat master data Kwarda &amp; Qabilah PTMA...</span>
              </div>
            ) : filteredItems.length === 0 ? (
              <div className="bg-white rounded-3xl border border-slate-200/80 p-10 text-center text-xs text-slate-400">
                Tidak ditemukan data yang sesuai dengan filter pencarian.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 sm:gap-3.5">
                {filteredItems.map((item) => {
                  const isManageable =
                    access.isSuperAdmin || (access.isOrgAdmin && access.assignedOrg?.code === item.code);
                  return (
                    <div
                      key={item.code}
                      className="bg-white rounded-2xl border border-slate-200/85 hover:border-emerald-300/90 hover:shadow-sm transition-all shadow-2xs p-4 flex flex-col justify-between gap-3"
                    >
                      <div className="space-y-3">
                        <div className="flex items-start justify-between gap-2.5">
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-1.5 mb-1.5">
                              <span className="text-[10px] font-mono font-bold text-slate-500 bg-slate-100 px-2 py-0.5 rounded-md tabular-nums">
                                #{String(item.order).padStart(2, '0')}
                              </span>
                              <span
                                className={`px-2 py-0.5 text-[10px] font-black rounded-md border ${
                                  item.type === 'Kwarda'
                                    ? 'bg-emerald-50 text-emerald-800 border-emerald-200/70'
                                    : 'bg-indigo-50 text-indigo-800 border-indigo-200/70'
                                }`}
                              >
                                {item.type}
                              </span>
                              <span className="font-mono text-[10px] font-bold text-slate-600 bg-slate-100 px-2 py-0.5 rounded-md">
                                {item.kodeWilayah}
                              </span>
                            </div>
                            <h3 className="font-display text-sm font-bold text-slate-900 leading-snug">
                              {item.name}
                            </h3>
                          </div>
                        </div>

                        {/* Boxy Metric Grid */}
                        <div
                          className={`grid gap-1.5 ${
                            item.type === 'Kwarda' ? 'grid-cols-3' : 'grid-cols-2'
                          }`}
                        >
                          {item.type === 'Kwarda' && (
                            <>
                              <div className="p-2 rounded-xl bg-slate-50 border border-slate-100 text-center">
                                <span className="block text-[10px] font-semibold text-slate-500">Qabilah</span>
                                <span className="block text-sm font-black text-slate-800 tabular-nums mt-0.5">
                                  {item.totalQabilah}
                                </span>
                              </div>
                              <div className="p-2 rounded-xl bg-slate-50 border border-slate-100 text-center">
                                <span className="block text-[10px] font-semibold text-slate-500">Anggota</span>
                                <span className="block text-sm font-black text-slate-800 tabular-nums mt-0.5">
                                  {item.totalAnggota.toLocaleString('id-ID')}
                                </span>
                              </div>
                            </>
                          )}
                          <div className="p-2 rounded-xl bg-emerald-50/60 border border-emerald-100 text-center">
                            <span className="block text-[10px] font-semibold text-emerald-700">Pengurus</span>
                            <span className="block text-sm font-black text-emerald-800 tabular-nums mt-0.5">
                              {item.totalPengurus}
                            </span>
                          </div>
                          <div className="p-2 rounded-xl bg-cyan-50/60 border border-cyan-100 text-center">
                            <span className="block text-[10px] font-semibold text-cyan-700">Dewan Sugli</span>
                            <span className="block text-sm font-black text-cyan-800 tabular-nums mt-0.5">
                              {item.totalDewanSugli}
                            </span>
                          </div>
                          <div className="p-2 rounded-xl bg-amber-50/60 border border-amber-100 text-center">
                            <span className="block text-[10px] font-semibold text-amber-700">Kegiatan</span>
                            <span className="block text-sm font-black text-amber-800 tabular-nums mt-0.5">
                              {item.totalKegiatan}
                            </span>
                          </div>
                          <div className="p-2 rounded-xl bg-violet-50/60 border border-violet-100 text-center">
                            <span className="block text-[10px] font-semibold text-violet-700">Materi</span>
                            <span className="block text-sm font-black text-violet-800 tabular-nums mt-0.5">
                              {item.totalMateri || 0}
                            </span>
                          </div>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleSelectOrg(item.code)}
                        className="w-full min-h-[42px] inline-flex items-center justify-center gap-1.5 px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold rounded-xl shadow-2xs transition-all cursor-pointer active:scale-[0.98] touch-manipulation"
                      >
                        <span>{isManageable ? 'Kelola Data Wilayah' : 'Buka Detail'}</span>
                        <ChevronRight size={15} />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Wide Desktop Monitoring Table (xl+ only, streamlined columns so ZERO horizontal scroll) */}
          <div className="hidden xl:block bg-white rounded-3xl border border-slate-200/80 shadow-xs overflow-hidden">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50/90 border-b border-slate-200/80 text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                  <th className="py-3.5 px-3 text-center w-11">No</th>
                  <th className="py-3.5 px-3">Nama Entitas</th>
                  <th className="py-3.5 px-2.5 text-center w-20">Qabilah</th>
                  <th className="py-3.5 px-2.5 text-center w-24">Anggota</th>
                  <th className="py-3.5 px-2.5 text-center w-20">Pengurus</th>
                  <th className="py-3.5 px-2.5 text-center w-20">Sugli</th>
                  <th className="py-3.5 px-2.5 text-center w-20">Kegiatan</th>
                  <th className="py-3.5 px-2.5 text-center w-20">Materi</th>
                  <th className="py-3.5 px-3 text-right w-28">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {loading ? (
                  <tr>
                    <td colSpan={9} className="py-16 text-center text-slate-400">
                      <div className="w-8 h-8 border-3 border-emerald-500 border-t-transparent rounded-full animate-spin mx-auto mb-2" />
                      <span>Memuat master data Kwarda &amp; Qabilah PTMA...</span>
                    </td>
                  </tr>
                ) : filteredItems.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="py-12 text-center text-slate-400">
                      Tidak ditemukan data yang sesuai dengan filter pencarian.
                    </td>
                  </tr>
                ) : (
                  filteredItems.map((item) => (
                    <tr
                      key={item.code}
                      className="hover:bg-emerald-50/35 transition-colors group"
                    >
                      <td className="py-3 px-3 text-center font-bold text-slate-400 tabular-nums">
                        {item.order}
                      </td>
                      <td className="py-3 px-3 min-w-0">
                        <div className="font-bold text-slate-900 group-hover:text-emerald-800 transition-colors leading-snug">
                          {item.name}
                        </div>
                        <div className="flex items-center gap-1.5 mt-1">
                          <span
                            className={`inline-block px-2 py-0.5 text-[10px] font-black rounded-md ${
                              item.type === 'Kwarda'
                                ? 'bg-emerald-50 text-emerald-800 border border-emerald-100'
                                : 'bg-indigo-50 text-indigo-800 border border-indigo-100'
                            }`}
                          >
                            {item.type}
                          </span>
                          <span className="font-mono text-[10px] font-bold text-slate-600 bg-slate-100 px-1.5 py-0.5 rounded">
                            {item.kodeWilayah}
                          </span>
                        </div>
                      </td>
                      <td className="py-3 px-2.5 text-center font-bold text-slate-700 tabular-nums">
                        {item.type === 'Kwarda' ? item.totalQabilah : <span className="text-slate-300 font-normal">-</span>}
                      </td>
                      <td className="py-3 px-2.5 text-center font-bold text-slate-700 tabular-nums">
                        {item.type === 'Kwarda' ? item.totalAnggota.toLocaleString('id-ID') : <span className="text-slate-300 font-normal">-</span>}
                      </td>
                      <td className="py-3 px-2.5 text-center font-bold text-emerald-700 tabular-nums">
                        {item.totalPengurus}
                      </td>
                      <td className="py-3 px-2.5 text-center font-bold text-cyan-700 tabular-nums">
                        {item.totalDewanSugli}
                      </td>
                      <td className="py-3 px-2.5 text-center font-bold text-amber-700 tabular-nums">
                        {item.totalKegiatan}
                      </td>
                      <td className="py-3 px-2.5 text-center font-bold text-violet-700 tabular-nums">
                        {item.totalMateri || 0}
                      </td>
                      <td className="py-3 px-3 text-right">
                        <button
                          type="button"
                          onClick={() => handleSelectOrg(item.code)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold rounded-xl shadow-2xs transition-all cursor-pointer active:scale-95 whitespace-nowrap"
                        >
                          <span>{access.isSuperAdmin || (access.isOrgAdmin && access.assignedOrg?.code === item.code) ? 'Kelola' : 'Detail'}</span>
                          <ChevronRight size={14} />
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
