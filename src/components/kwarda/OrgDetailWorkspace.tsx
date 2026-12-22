import React, { useState, useEffect } from 'react';
import { 
  Building2, 
  Users, 
  Shield, 
  School, 
  Calendar, 
  ArrowLeft, 
  CheckCircle2, 
  MapPin, 
  LayoutDashboard,
  Sparkles,
  ExternalLink,
  BookOpen,
  FolderOpen,
  Copy,
  Check,
  Share2,
  Wallet,
  Award,
  Landmark,
  Send,
  Mail
} from 'lucide-react';
import { KwardaPtmaEntity, MateriOrgItem, ProfilOrgItem } from '../../types';
import { useAuthStore } from '../../store/useAuthStore';
import { ProfilSejarahPanel } from './ProfilSejarahPanel';
import { PengurusListPanel } from './PengurusListPanel';
import { DewanSugliListPanel } from './DewanSugliListPanel';
import { QabilahListPanel } from './QabilahListPanel';
import { KegiatanListPanel } from './KegiatanListPanel';
import { MateriKwardaListPanel } from './MateriKwardaListPanel';
import { KwardaFinanceSection } from './keuangan/KwardaFinanceSection';
import { KwardaUktQabilahPanel } from '../skt/KwardaUktQabilahPanel';
import { KwardaSubmitArticleModal } from '../articles/KwardaSubmitArticleModal';
import { KwardaEsuratPanel } from '../esurat/KwardaEsuratPanel';
import {
  ESURAT_SYNC_CHANNEL,
  countUnreadDistribusiForOrg,
  fetchEsuratBundle,
  filterPengajuanForOrg,
  getCachedEsuratBundle,
  getOrgUnreadEsuratBadge,
  subscribeToOrgEsuratRealtime,
} from '../../services/esuratService';
import { kwardaPtmaService } from '../../services/kwardaPtmaService';
import { getKwardaPtmaByCode } from '../../utils/kwardaPtmaUtils';
import { formatDate } from '../../lib/utils';

interface OrgDetailWorkspaceProps {
  org: KwardaPtmaEntity;
  canManage: boolean;
  onBack?: () => void;
  showBack?: boolean;
}

export const OrgDetailWorkspace: React.FC<OrgDetailWorkspaceProps> = ({
  org,
  canManage,
  onBack,
  showBack = false
}) => {
  const { user } = useAuthStore();
  const [activeSubTab, setActiveSubTab] = useState<'dashboard' | 'profil' | 'pengurus' | 'sugli' | 'qabilah' | 'kegiatan' | 'materi' | 'keuangan' | 'ukt_qabilah' | 'e_surat'>(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      if (params.get('subtab') === 'e_surat') return 'e_surat';
    }
    return 'dashboard';
  });
  const [isKirimBeritaOpen, setIsKirimBeritaOpen] = useState(false);
  const [esuratBadge, setEsuratBadge] = useState<number>(() => getOrgUnreadEsuratBadge(org.code, org.type));
  const [esuratUnreadInbox, setEsuratUnreadInbox] = useState<number>(() => {
    const cached = getCachedEsuratBundle();
    return countUnreadDistribusiForOrg(cached.distribusi, cached.penerima, org.code, org.type);
  });

  useEffect(() => {
    let active = true;
    const syncCounts = (bundleData?: ReturnType<typeof getCachedEsuratBundle>) => {
      if (!active) return;
      const data = bundleData || getCachedEsuratBundle();
      const unread = countUnreadDistribusiForOrg(data.distribusi, data.penerima, org.code, org.type);
      const rev = filterPengajuanForOrg(data.pengajuan, org.code).filter((p) => p.status === 'Perlu Perbaikan').length;
      setEsuratUnreadInbox(unread);
      setEsuratBadge(unread + rev);
    };

    syncCounts();
    fetchEsuratBundle({ orgCode: org.code, orgType: org.type })
      .then((fresh) => syncCounts(fresh))
      .catch(() => {});

    const unsubRealtime = subscribeToOrgEsuratRealtime(org.code, org.type, (liveBundle) => {
      syncCounts(liveBundle);
    });

    const onEsuratSync = () => {
      syncCounts();
    };
    window.addEventListener(ESURAT_SYNC_CHANNEL, onEsuratSync);
    return () => {
      active = false;
      unsubRealtime();
      window.removeEventListener(ESURAT_SYNC_CHANNEL, onEsuratSync);
    };
  }, [org.code, org.type]);

  // Stats state
  const [profilData, setProfilData] = useState<ProfilOrgItem | null>(null);
  const [pengurusCount, setPengurusCount] = useState(0);
  const [sugliCount, setSugliCount] = useState(0);
  const [qabilahCount, setQabilahCount] = useState(0);
  const [totalAnggota, setTotalAnggota] = useState(0);
  const [kegiatanCount, setKegiatanCount] = useState(0);
  const [materiCount, setMateriCount] = useState(0);
  const [totalAllMateriCount, setTotalAllMateriCount] = useState(0);
  const [recentKegiatan, setRecentKegiatan] = useState<any[]>([]);
  const [recentMateri, setRecentMateri] = useState<MateriOrgItem[]>([]);
  const [copiedMateriId, setCopiedMateriId] = useState<string | null>(null);

  const loadStats = async (forceRefresh = false) => {
    try {
      const { profil, pengurus, sugli, qabilah, kegiatan, materi, allMateri } =
        await kwardaPtmaService.getOrgWorkspaceData(org.code, org.type === 'Kwarda', forceRefresh);

      const resolvedProfil = profil || (await kwardaPtmaService.getProfilByOrg(org.code, false));
      setProfilData(resolvedProfil);
      setPengurusCount(pengurus.length);
      setSugliCount(sugli.length);
      setQabilahCount(qabilah.length);
      setTotalAnggota(qabilah.reduce((acc, curr) => acc + (Number(curr.jumlahAnggota) || 0), 0));
      setKegiatanCount(kegiatan.length);
      setMateriCount(materi.length);
      setTotalAllMateriCount(allMateri.length);
      setRecentKegiatan(kegiatan.slice(0, 3));
      // Display latest shared materials across all Kwarda / PTMA entities (visible to all users with role kwarda)
      setRecentMateri(allMateri.slice(0, 5));
    } catch (err) {
      console.error('Failed to load workspace stats:', err);
    }
  };

  const handleCopyDriveLink = (id: string, url: string) => {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(url);
      setCopiedMateriId(id);
      setTimeout(() => setCopiedMateriId(null), 2500);
    }
  };

  useEffect(() => {
    loadStats(false);
    return kwardaPtmaService.subscribeToKwardaPtma((info) => {
      loadStats(Boolean(info?.forceRefresh));
    });
  }, [org.code, org.type]);

  useEffect(() => {
    if (org.type !== 'Kwarda' && activeSubTab === 'ukt_qabilah') {
      setActiveSubTab('dashboard');
    }
  }, [org.type, activeSubTab]);

  return (
    <div className="space-y-6">
      {/* Workspace Header */}
      <div className="bg-gradient-to-r from-hw-dark via-slate-900 to-emerald-950 text-white p-6 sm:p-7 rounded-[2rem] shadow-xl relative overflow-hidden">
        <div className="absolute right-0 top-0 w-80 h-80 bg-emerald-500/10 rounded-full blur-3xl pointer-events-none -mr-20 -mt-20" />
        
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-start gap-4">
            {showBack && onBack && (
              <button
                type="button"
                onClick={onBack}
                className="p-2.5 bg-white/10 hover:bg-white/20 text-white rounded-2xl transition-all cursor-pointer backdrop-blur-md shrink-0 active:scale-95"
                title="Kembali ke Monitoring"
              >
                <ArrowLeft size={20} />
              </button>
            )}
            <div>
              <div className="flex flex-wrap items-center gap-2 mb-2">
                <span className={`px-3 py-1 text-xs font-black rounded-full uppercase tracking-wider ${
                  org.type === 'Kwarda' 
                    ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30' 
                    : 'bg-indigo-500/20 text-indigo-300 border border-indigo-500/30'
                }`}>
                  {org.type}
                </span>
                <span className="px-3 py-1 bg-white/10 text-white/90 text-xs font-bold rounded-full border border-white/10 flex items-center gap-1.5">
                  <MapPin size={13} className="text-amber-300" />
                  Kode Wilayah: {org.kodeWilayah}
                </span>
                {canManage && (
                  <span className="px-2.5 py-0.5 bg-emerald-500 text-white text-[10px] font-black rounded-md flex items-center gap-1">
                    <CheckCircle2 size={11} />
                    Akses Kelola Aktif
                  </span>
                )}
              </div>
              <h2 className="text-xl sm:text-2xl font-display font-black text-white tracking-tight">
                {org.name}
              </h2>
              <p className="text-xs text-gray-300 mt-1 max-w-xl">
                {org.type === 'Kwarda' 
                  ? `Kwartir Daerah Gerakan Kepanduan Hizbul Wathan ${org.name}`
                  : `Qabilah Hizbul Wathan Perguruan Tinggi Muhammadiyah 'Aisyiyah ${org.name}`}
              </p>
            </div>
          </div>
        </div>

        {/* Dynamic Stat Cards */}
        <div className="mt-6 pt-6 border-t border-white/10">
          {org.type === 'Kwarda' ? (
            /* Cards for Kwarda */
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
              <div className="bg-white/10 backdrop-blur-md p-3.5 rounded-2xl border border-white/10">
                <div className="flex items-center justify-between text-emerald-300 mb-1">
                  <span className="text-[11px] font-bold uppercase tracking-wider">Total Qabilah</span>
                  <School size={16} />
                </div>
                <p className="text-xl font-black text-white">{qabilahCount}</p>
                <span className="text-[10px] text-gray-300">Pangkalan sekolah/ranting</span>
              </div>

              <div className="bg-white/10 backdrop-blur-md p-3.5 rounded-2xl border border-white/10">
                <div className="flex items-center justify-between text-blue-300 mb-1">
                  <span className="text-[11px] font-bold uppercase tracking-wider">Total Anggota</span>
                  <Users size={16} />
                </div>
                <p className="text-xl font-black text-white">{totalAnggota.toLocaleString('id-ID')}</p>
                <span className="text-[10px] text-gray-300">Pandu terdata</span>
              </div>

              <div className="bg-white/10 backdrop-blur-md p-3.5 rounded-2xl border border-white/10">
                <div className="flex items-center justify-between text-teal-300 mb-1">
                  <span className="text-[11px] font-bold uppercase tracking-wider">Pengurus</span>
                  <Users size={16} />
                </div>
                <p className="text-xl font-black text-white">{pengurusCount}</p>
                <span className="text-[10px] text-gray-300">Struktur pimpinan</span>
              </div>

              <div className="bg-white/10 backdrop-blur-md p-3.5 rounded-2xl border border-white/10">
                <div className="flex items-center justify-between text-cyan-300 mb-1">
                  <span className="text-[11px] font-bold uppercase tracking-wider">Dewan Sugli</span>
                  <Shield size={16} />
                </div>
                <p className="text-xl font-black text-white">{sugliCount}</p>
                <span className="text-[10px] text-gray-300">Dewan Sugli Daerah</span>
              </div>

              <div className="bg-white/10 backdrop-blur-md p-3.5 rounded-2xl border border-white/10">
                <div className="flex items-center justify-between text-amber-300 mb-1">
                  <span className="text-[11px] font-bold uppercase tracking-wider">Kegiatan</span>
                  <Calendar size={16} />
                </div>
                <p className="text-xl font-black text-white">{kegiatanCount}</p>
                <span className="text-[10px] text-gray-300">Agenda daerah</span>
              </div>

              <div className="bg-white/10 backdrop-blur-md p-3.5 rounded-2xl border border-white/10">
                <div className="flex items-center justify-between text-violet-300 mb-1">
                  <span className="text-[11px] font-bold uppercase tracking-wider">Materi Kwarda</span>
                  <BookOpen size={16} />
                </div>
                <p className="text-xl font-black text-white">{materiCount}</p>
                <span className="text-[10px] text-gray-300">Google Drive modul</span>
              </div>
            </div>
          ) : (
            /* Cards for Qabilah PTMA */
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="bg-white/10 backdrop-blur-md p-4 rounded-2xl border border-white/10">
                <div className="flex items-center justify-between text-indigo-300 mb-1">
                  <span className="text-xs font-bold uppercase tracking-wider">Pengurus Qabilah</span>
                  <Users size={18} />
                </div>
                <p className="text-2xl font-black text-white">{pengurusCount}</p>
                <span className="text-[11px] text-gray-300">Struktur pimpinan kampus</span>
              </div>

              <div className="bg-white/10 backdrop-blur-md p-4 rounded-2xl border border-white/10">
                <div className="flex items-center justify-between text-cyan-300 mb-1">
                  <span className="text-xs font-bold uppercase tracking-wider">Kafilah Penuntun</span>
                  <Shield size={18} />
                </div>
                <p className="text-2xl font-black text-white">{sugliCount}</p>
                <span className="text-[11px] text-gray-300">Kafilah Penuntun PTMA</span>
              </div>

              <div className="bg-white/10 backdrop-blur-md p-4 rounded-2xl border border-white/10">
                <div className="flex items-center justify-between text-amber-300 mb-1">
                  <span className="text-xs font-bold uppercase tracking-wider">Kegiatan PTMA</span>
                  <Calendar size={18} />
                </div>
                <p className="text-2xl font-black text-white">{kegiatanCount}</p>
                <span className="text-[11px] text-gray-300">Agenda & kegiatan qabilah</span>
              </div>

              <div className="bg-white/10 backdrop-blur-md p-4 rounded-2xl border border-white/10">
                <div className="flex items-center justify-between text-violet-300 mb-1">
                  <span className="text-xs font-bold uppercase tracking-wider">Materi PTMA</span>
                  <BookOpen size={18} />
                </div>
                <p className="text-2xl font-black text-white">{materiCount}</p>
                <span className="text-[11px] text-gray-300">Google Drive arsip & modul</span>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Tab Navigation Menu: Boxy Grid on Mobile/Tablet, Compact Row on Desktop */}
      <div className="bg-white p-2.5 lg:p-2 rounded-2xl sm:rounded-3xl border border-slate-200/80 shadow-xs grid grid-cols-2 sm:grid-cols-3 lg:flex lg:flex-wrap lg:items-center gap-2">
        <button
          type="button"
          onClick={() => setActiveSubTab('dashboard')}
          className={`min-h-[52px] lg:min-h-0 flex items-center gap-2 px-3.5 lg:px-4 py-2.5 rounded-xl border text-xs font-bold transition-all cursor-pointer text-left touch-manipulation active:scale-[0.98] ${
            activeSubTab === 'dashboard'
              ? 'bg-slate-900 text-white border-slate-900 shadow-sm'
              : 'bg-slate-50/70 lg:bg-transparent text-slate-700 border-slate-200/80 lg:border-transparent hover:bg-slate-100'
          }`}
        >
          <LayoutDashboard size={16} className="shrink-0" />
          <span className="leading-snug">Dashboard</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveSubTab('profil')}
          className={`min-h-[52px] lg:min-h-0 flex items-center gap-2 px-3.5 lg:px-4 py-2.5 rounded-xl border text-xs font-bold transition-all cursor-pointer text-left touch-manipulation active:scale-[0.98] ${
            activeSubTab === 'profil'
              ? 'bg-teal-600 text-white border-teal-600 shadow-sm'
              : 'bg-slate-50/70 lg:bg-transparent text-slate-700 border-slate-200/80 lg:border-transparent hover:bg-slate-100'
          }`}
        >
          <Landmark size={16} className="shrink-0" />
          <span className="leading-snug">Profil</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveSubTab('pengurus')}
          className={`min-h-[52px] lg:min-h-0 flex items-center gap-2 px-3.5 lg:px-4 py-2.5 rounded-xl border text-xs font-bold transition-all cursor-pointer text-left touch-manipulation active:scale-[0.98] ${
            activeSubTab === 'pengurus'
              ? 'bg-emerald-600 text-white border-emerald-600 shadow-sm'
              : 'bg-slate-50/70 lg:bg-transparent text-slate-700 border-slate-200/80 lg:border-transparent hover:bg-slate-100'
          }`}
        >
          <Users size={16} className="shrink-0" />
          <span className="leading-snug">Pengurus {org.type === 'Kwarda' ? 'Kwarda' : 'Qabilah'} ({pengurusCount})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveSubTab('sugli')}
          className={`min-h-[52px] lg:min-h-0 flex items-center gap-2 px-3.5 lg:px-4 py-2.5 rounded-xl border text-xs font-bold transition-all cursor-pointer text-left touch-manipulation active:scale-[0.98] ${
            activeSubTab === 'sugli'
              ? 'bg-cyan-600 text-white border-cyan-600 shadow-sm'
              : 'bg-slate-50/70 lg:bg-transparent text-slate-700 border-slate-200/80 lg:border-transparent hover:bg-slate-100'
          }`}
        >
          <Shield size={16} className="shrink-0" />
          <span className="leading-snug">{org.type === 'Kwarda' ? 'Dewan Sugli' : 'Kafilah Penuntun'} ({sugliCount})</span>
        </button>

        {org.type === 'Kwarda' && (
          <button
            type="button"
            onClick={() => setActiveSubTab('qabilah')}
            className={`min-h-[52px] lg:min-h-0 flex items-center gap-2 px-3.5 lg:px-4 py-2.5 rounded-xl border text-xs font-bold transition-all cursor-pointer text-left touch-manipulation active:scale-[0.98] ${
              activeSubTab === 'qabilah'
                ? 'bg-blue-600 text-white border-blue-600 shadow-sm'
                : 'bg-slate-50/70 lg:bg-transparent text-slate-700 border-slate-200/80 lg:border-transparent hover:bg-slate-100'
            }`}
          >
            <School size={16} className="shrink-0" />
            <span className="leading-snug">Data Qabilah ({qabilahCount})</span>
          </button>
        )}

        <button
          type="button"
          onClick={() => setActiveSubTab('kegiatan')}
          className={`min-h-[52px] lg:min-h-0 flex items-center gap-2 px-3.5 lg:px-4 py-2.5 rounded-xl border text-xs font-bold transition-all cursor-pointer text-left touch-manipulation active:scale-[0.98] ${
            activeSubTab === 'kegiatan'
              ? 'bg-amber-600 text-white border-amber-600 shadow-sm'
              : 'bg-slate-50/70 lg:bg-transparent text-slate-700 border-slate-200/80 lg:border-transparent hover:bg-slate-100'
          }`}
        >
          <Calendar size={16} className="shrink-0" />
          <span className="leading-snug">Kegiatan ({kegiatanCount})</span>
        </button>

        {/* 1 Fitur Tab setelah Kegiatan: Materi Kwarda / PTMA */}
        <button
          type="button"
          onClick={() => setActiveSubTab('materi')}
          className={`min-h-[52px] lg:min-h-0 flex items-center gap-2 px-3.5 lg:px-4 py-2.5 rounded-xl border text-xs font-bold transition-all cursor-pointer text-left touch-manipulation active:scale-[0.98] ${
            activeSubTab === 'materi'
              ? 'bg-violet-600 text-white border-violet-600 shadow-sm'
              : 'bg-slate-50/70 lg:bg-transparent text-slate-700 border-slate-200/80 lg:border-transparent hover:bg-slate-100'
          }`}
        >
          <BookOpen size={16} className="shrink-0" />
          <span className="leading-snug">Materi ({materiCount})</span>
        </button>

        {/* Tab Keuangan Kwarda / PTMA */}
        <button
          type="button"
          onClick={() => setActiveSubTab('keuangan')}
          className={`min-h-[52px] lg:min-h-0 flex items-center gap-2 px-3.5 lg:px-4 py-2.5 rounded-xl border text-xs font-bold transition-all cursor-pointer text-left touch-manipulation active:scale-[0.98] ${
            activeSubTab === 'keuangan'
              ? 'bg-emerald-700 text-white border-emerald-700 shadow-sm'
              : 'bg-emerald-50/60 lg:bg-transparent text-emerald-800 lg:text-slate-700 border-emerald-200/80 lg:border-transparent hover:bg-emerald-50'
          }`}
        >
          <Wallet size={16} className="shrink-0" />
          <span className="leading-snug">Keuangan</span>
        </button>

        {/* Tab UKT Qabilah (Monitoring SKT HW Read-Only - Khusus Kwarda) */}
        {org.type === 'Kwarda' && (
          <button
            type="button"
            onClick={() => setActiveSubTab('ukt_qabilah')}
            className={`min-h-[52px] lg:min-h-0 flex items-center gap-2 px-3.5 lg:px-4 py-2.5 rounded-xl border text-xs font-bold transition-all cursor-pointer text-left touch-manipulation active:scale-[0.98] ${
              activeSubTab === 'ukt_qabilah'
                ? 'bg-teal-700 text-white border-teal-700 shadow-sm'
                : 'bg-slate-50/70 lg:bg-transparent text-slate-700 border-slate-200/80 lg:border-transparent hover:bg-slate-100'
            }`}
          >
            <Award size={16} className="shrink-0" />
            <span className="leading-snug">UKT Qabilah</span>
          </button>
        )}

        {/* Tab Kirim Berita (Pop-Up Pengiriman Berita untuk Review Admin - Khusus Akses Kelola Kwarda/PTMA) */}
        {canManage && (
          <button
            type="button"
            onClick={() => setIsKirimBeritaOpen(true)}
            className="min-h-[52px] lg:min-h-0 flex items-center gap-2 px-3.5 lg:px-4 py-2.5 rounded-xl border text-xs font-bold transition-all cursor-pointer text-left touch-manipulation active:scale-[0.98] bg-emerald-50/90 text-emerald-800 border-emerald-200 hover:bg-emerald-600 hover:text-white hover:border-emerald-600 shadow-2xs"
          >
            <Send size={16} className="shrink-0" />
            <span className="leading-snug">Kirim Berita</span>
          </button>
        )}

        {/* Tab E-Surat (Persuratan Terintegrasi Kwarwil - tepat di kanan Kirim Berita) */}
        <button
          type="button"
          onClick={() => setActiveSubTab('e_surat')}
          className={`min-h-[52px] lg:min-h-0 flex items-center gap-2 px-3.5 lg:px-4 py-2.5 rounded-xl border text-xs font-bold transition-all cursor-pointer text-left touch-manipulation active:scale-[0.98] ${
            activeSubTab === 'e_surat'
              ? 'bg-emerald-700 text-white border-emerald-700 shadow-sm'
              : 'bg-slate-50/70 lg:bg-transparent text-slate-700 border-slate-200/80 lg:border-transparent hover:bg-slate-100'
          }`}
        >
          <Mail size={16} className="shrink-0" />
          <span className="leading-snug">E-Surat</span>
          {esuratBadge > 0 && (
            <span
              className={`ml-0.5 inline-flex min-w-[18px] items-center justify-center rounded-full px-1.5 py-0.5 text-[10px] font-extrabold leading-none ${
                activeSubTab === 'e_surat' ? 'bg-amber-400 text-emerald-950' : 'bg-rose-500 text-white'
              }`}
            >
              {esuratBadge}
            </span>
          )}
        </button>
      </div>

      {/* Banner Notifikasi Surat Masuk Baru dari Kwarwil (otomatis hilang saat semua surat sudah dibuka) */}
      {esuratUnreadInbox > 0 && activeSubTab !== 'e_surat' && (
        <div className="mt-4 flex flex-col gap-3 rounded-2xl border border-amber-300 bg-gradient-to-r from-amber-50 via-white to-emerald-50 p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <div className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-700 text-white shadow-xs">
              <Mail size={18} />
              <span className="absolute -right-1.5 -top-1.5 inline-flex min-w-[20px] items-center justify-center rounded-full bg-rose-500 px-1.5 py-0.5 text-[10px] font-extrabold text-white ring-2 ring-white">
                {esuratUnreadInbox}
              </span>
            </div>
            <div>
              <p className="text-sm font-bold text-slate-900">
                Ada {esuratUnreadInbox} Surat Masuk Baru dari Kwarwil HW Jawa Tengah
              </p>
              <p className="text-xs text-slate-600">
                Buka menu <strong>E-Surat</strong> untuk membaca dan mengunduh surat resmi. Notifikasi akan hilang otomatis setelah surat dibuka.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setActiveSubTab('e_surat')}
            className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-emerald-700 px-4 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-emerald-800 cursor-pointer"
          >
            <Mail size={14} />
            Buka E-Surat
          </button>
        </div>
      )}

      {/* Main Tab Content */}
      <div className="mt-4">
        {activeSubTab === 'dashboard' && (
          <div className="space-y-6">
            {/* Bagian Baru: INFORMASI IURAN & TAGIHAN + Kontak Bendahara */}
            <KwardaFinanceSection
              org={org}
              compact={true}
              onOpenFullTab={() => setActiveSubTab('keuangan')}
            />

            {/* Overview Quick Stats & Info */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* Left 2 Cols: Profil Sejarah Preview, Recent Kegiatan & Materi */}
              <div className="lg:col-span-2 space-y-6">
                {/* Profil & Sejarah Ringkas Card */}
                <div className="bg-white p-6 rounded-3xl border border-gray-100 shadow-xs space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-base font-bold text-gray-900 flex items-center gap-2">
                      <Landmark className="text-teal-600" size={20} />
                      <span>Sejarah Berdirinya Hizbul Wathan</span>
                    </h3>
                    <button
                      type="button"
                      onClick={() => setActiveSubTab('profil')}
                      className="text-xs font-bold text-teal-700 hover:text-teal-800 whitespace-nowrap cursor-pointer"
                    >
                      {profilData?.sejarahLengkap ? 'Baca Profil →' : 'Buka Profil →'}
                    </button>
                  </div>
                  {profilData && (profilData.sejarahSingkat || profilData.sejarahLengkap || profilData.tahunBerdiri) ? (
                    <div className="p-4 rounded-2xl bg-teal-50/50 border border-teal-100/80 space-y-2">
                      <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold text-teal-800">
                        {(profilData.tanggalBerdiri || profilData.tahunBerdiri) && (
                          <span className="px-2 py-0.5 rounded-md bg-white border border-teal-200/80">
                            Berdiri: {profilData.tanggalBerdiri || profilData.tahunBerdiri}
                          </span>
                        )}
                        {profilData.tokohPendiri && (
                          <span className="text-teal-900/80 truncate max-w-full">
                            Perintis: {profilData.tokohPendiri}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-gray-700 leading-relaxed line-clamp-3">
                        {profilData.sejarahSingkat || profilData.sejarahLengkap}
                      </p>
                    </div>
                  ) : (
                    <div className="text-center py-6 text-gray-400 bg-gray-50/70 rounded-2xl border border-dashed border-gray-200">
                      <p className="text-xs font-medium">
                        Profil sejarah berdirinya Hizbul Wathan di {org.type === 'Kwarda' ? `Kwarda ${org.name}` : `Qabilah ${org.name}`} belum diisi.
                      </p>
                      {canManage && (
                        <button
                          type="button"
                          onClick={() => setActiveSubTab('profil')}
                          className="mt-2 text-xs font-bold text-teal-700 hover:underline cursor-pointer"
                        >
                          + Tulis Profil Sejarah
                        </button>
                      )}
                    </div>
                  )}
                </div>

                {/* Recent Kegiatan */}
                <div className="bg-white p-6 rounded-3xl border border-gray-100 shadow-xs space-y-4">
                  <div className="flex items-center justify-between">
                    <h3 className="text-base font-bold text-gray-900 flex items-center gap-2">
                      <Calendar className="text-amber-600" size={20} />
                      Agenda Kegiatan Terkini
                    </h3>
                    <button
                      type="button"
                      onClick={() => setActiveSubTab('kegiatan')}
                      className="text-xs font-bold text-emerald-600 hover:text-emerald-700 cursor-pointer"
                    >
                      Lihat Semua →
                    </button>
                  </div>

                  {recentKegiatan.length === 0 ? (
                    <div className="text-center py-8 text-gray-400 bg-gray-50/70 rounded-2xl border border-dashed border-gray-200">
                      <p className="text-xs font-medium">Belum ada agenda kegiatan yang dicatat.</p>
                      {canManage && (
                        <button
                          type="button"
                          onClick={() => setActiveSubTab('kegiatan')}
                          className="mt-2 text-xs font-bold text-emerald-600 hover:underline cursor-pointer"
                        >
                          + Tambah Agenda
                        </button>
                      )}
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {recentKegiatan.map((act) => (
                        <div
                          key={act.id}
                          className="p-3.5 bg-gray-50/80 rounded-2xl border border-gray-100 flex items-center justify-between gap-3"
                        >
                          <div className="min-w-0 flex-1">
                            <span className="text-[10px] font-bold text-amber-700 bg-amber-100/80 px-2 py-0.5 rounded-md">
                              {act.jadwal ? formatDate(act.jadwal) : 'Tanggal belum ditentukan'}
                            </span>
                            <h4 className="text-xs sm:text-sm font-bold text-gray-900 mt-1 truncate">
                              {act.jenisKegiatan}
                            </h4>
                          </div>
                          {act.linkProposal && (
                            <a
                              href={act.linkProposal}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="p-2 text-blue-600 hover:bg-blue-50 rounded-xl transition-colors shrink-0"
                              title="Lihat Proposal"
                            >
                              <ExternalLink size={16} />
                            </a>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Recent Materi Kwarda */}
                <div className="bg-white p-6 rounded-3xl border border-gray-100 shadow-xs space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <h3 className="text-base font-bold text-gray-900 flex items-center gap-2">
                        <BookOpen className="text-violet-600" size={20} />
                        <span>Materi & Arsip Google Drive Terbaru</span>
                      </h3>
                      <p className="text-[11px] text-gray-500 mt-0.5">
                        Bank materi & arsip Google Drive bersama dari seluruh Kwarda & Qabilah PTMA se-Jawa Tengah (dapat dilihat oleh semua role Kwarda).
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveSubTab('materi')}
                      className="text-xs font-bold text-violet-600 hover:text-violet-700 whitespace-nowrap self-start sm:self-auto cursor-pointer"
                    >
                      Buka Semua Materi ({totalAllMateriCount}) →
                    </button>
                  </div>

                  {recentMateri.length === 0 ? (
                    <div className="text-center py-8 text-gray-400 bg-gray-50/70 rounded-2xl border border-dashed border-gray-200">
                      <p className="text-xs font-medium">Belum ada berkas materi yang ditambahkan.</p>
                      {canManage && (
                        <button
                          type="button"
                          onClick={() => setActiveSubTab('materi')}
                          className="mt-2 text-xs font-bold text-violet-600 hover:underline cursor-pointer"
                        >
                          + Tambah Materi
                        </button>
                      )}
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {recentMateri.map((mat) => {
                        const originEntity = getKwardaPtmaByCode(mat.orgCode);
                        const originName = originEntity ? originEntity.name : `Kwarda/PTMA (${mat.orgCode})`;
                        const isOwnOrg = String(mat.orgCode || '').trim().padStart(2, '0') === String(org.code || '').trim().padStart(2, '0');

                        return (
                          <div
                            key={mat.id}
                            className="p-3.5 bg-gray-50/80 hover:bg-violet-50/30 transition-colors rounded-2xl border border-gray-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                          >
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-1.5 mb-1">
                                <span className={`text-[10px] font-bold px-2 py-0.5 rounded-md border ${
                                  isOwnOrg 
                                    ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                    : 'bg-violet-50 text-violet-800 border-violet-200'
                                }`}>
                                  {originName}
                                </span>
                                <span className="text-[10px] font-medium text-gray-600 bg-gray-200/70 px-2 py-0.5 rounded-md">
                                  {mat.kategoriMateri || 'Kepanduan HW'}
                                </span>
                                {mat.pemateri && (
                                  <span className="text-[10px] text-gray-500 hidden md:inline">
                                    • Oleh: <span className="font-semibold text-gray-700">{mat.pemateri}</span>
                                  </span>
                                )}
                              </div>
                              <h4 className="text-xs sm:text-sm font-bold text-gray-900 truncate">
                                {mat.namaMateri}
                              </h4>
                              {mat.keterangan && (
                                <p className="text-[11px] text-gray-500 line-clamp-1 mt-0.5 font-normal">
                                  {mat.keterangan}
                                </p>
                              )}
                            </div>

                            <div className="flex items-center gap-2 shrink-0 self-end sm:self-auto">
                              {mat.linkDrive && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => handleCopyDriveLink(mat.id, mat.linkDrive)}
                                    className="p-2 text-gray-400 hover:text-gray-700 hover:bg-white rounded-xl border border-transparent hover:border-gray-200 transition-colors cursor-pointer"
                                    title="Salin Link Google Drive"
                                  >
                                    {copiedMateriId === mat.id ? (
                                      <Check size={14} className="text-emerald-600" />
                                    ) : (
                                      <Copy size={14} />
                                    )}
                                  </button>

                                  <a
                                    href={mat.linkDrive}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-blue-50 hover:bg-blue-100 text-blue-700 hover:text-blue-800 rounded-xl text-xs font-bold transition-colors shadow-2xs border border-blue-200/70"
                                    title="Buka Berkas di Google Drive"
                                  >
                                    <FolderOpen size={13} className="text-blue-600" />
                                    <span>Buka Drive</span>
                                    <ExternalLink size={11} />
                                  </a>
                                </>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Quick Guidelines Card */}
                <div className="bg-gradient-to-br from-emerald-50 to-teal-50/50 p-6 rounded-3xl border border-emerald-100/80 space-y-3">
                  <h4 className="text-sm font-bold text-emerald-950 flex items-center gap-2">
                    <Sparkles className="text-emerald-600" size={18} />
                    Informasi & Ketentuan Modul {org.type}
                  </h4>
                  <ul className="text-xs text-emerald-900/80 space-y-1.5 list-disc list-inside">
                    <li>Data Kwarda / Qabilah PTMA ini terintegrasi penuh dengan Master Data SATU HW Jateng.</li>
                    <li>Pengurus dan {org.type === 'Kwarda' ? 'Dewan Sugli / Kafilah' : 'Kafilah Penuntun'} dapat diatur urutannya secara fleksibel menggunakan fitur drag & drop.</li>
                    {org.type === 'Kwarda' && (
                      <li>Data Qabilah menampilkan seluruh pangkalan satuan pandu di daerah beserta jumlah anggota aktif.</li>
                    )}
                    <li>Agenda kegiatan mendukung tautan proposal resmi (Google Drive / Cloud document).</li>
                    <li>Tab Materi {org.type} memuat nama materi dan link Google Drive langsung untuk berkas panduan & modul.</li>
                  </ul>
                </div>
              </div>

              {/* Right Col: Quick Access Nav */}
              <div className="space-y-4">
                <div className="bg-white p-6 rounded-3xl border border-gray-100 shadow-xs space-y-3">
                  <h3 className="text-sm font-bold text-gray-900">Kelola Data Entitas</h3>
                  <div className="space-y-2">
                    <button
                      type="button"
                      onClick={() => setActiveSubTab('profil')}
                      className="w-full flex items-center justify-between p-3 bg-teal-50/60 hover:bg-teal-100/70 text-teal-900 rounded-2xl border border-teal-100 transition-all text-xs font-bold text-left cursor-pointer group"
                    >
                      <div className="flex items-center gap-2.5">
                        <Landmark size={16} className="text-teal-600" />
                        <span>Profil &amp; Sejarah HW</span>
                      </div>
                      <span className="bg-white text-teal-700 px-2 py-0.5 rounded-lg text-[10px] font-black shadow-2xs">
                        {profilData?.sejarahLengkap ? 'Terisi' : 'Profil'}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setActiveSubTab('pengurus')}
                      className="w-full flex items-center justify-between p-3 bg-emerald-50/60 hover:bg-emerald-100/70 text-emerald-900 rounded-2xl border border-emerald-100 transition-all text-xs font-bold text-left cursor-pointer group"
                    >
                      <div className="flex items-center gap-2.5">
                        <Users size={16} className="text-emerald-600" />
                        <span>Susunan Pengurus</span>
                      </div>
                      <span className="bg-white text-emerald-700 px-2 py-0.5 rounded-lg text-[10px] font-black shadow-2xs">
                        {pengurusCount}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setActiveSubTab('sugli')}
                      className="w-full flex items-center justify-between p-3 bg-cyan-50/60 hover:bg-cyan-100/70 text-cyan-900 rounded-2xl border border-cyan-100 transition-all text-xs font-bold text-left cursor-pointer group"
                    >
                      <div className="flex items-center gap-2.5">
                        <Shield size={16} className="text-cyan-600" />
                        <span>{org.type === 'Kwarda' ? 'Dewan Sugli / Kafilah' : 'Kafilah Penuntun'}</span>
                      </div>
                      <span className="bg-white text-cyan-700 px-2 py-0.5 rounded-lg text-[10px] font-black shadow-2xs">
                        {sugliCount}
                      </span>
                    </button>

                    {org.type === 'Kwarda' && (
                      <button
                        type="button"
                        onClick={() => setActiveSubTab('qabilah')}
                        className="w-full flex items-center justify-between p-3 bg-blue-50/60 hover:bg-blue-100/70 text-blue-900 rounded-2xl border border-blue-100 transition-all text-xs font-bold text-left cursor-pointer group"
                      >
                        <div className="flex items-center gap-2.5">
                          <School size={16} className="text-blue-600" />
                          <span>Data Qabilah Satuan</span>
                        </div>
                        <span className="bg-white text-blue-700 px-2 py-0.5 rounded-lg text-[10px] font-black shadow-2xs">
                          {qabilahCount}
                        </span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => setActiveSubTab('kegiatan')}
                      className="w-full flex items-center justify-between p-3 bg-amber-50/60 hover:bg-amber-100/70 text-amber-900 rounded-2xl border border-amber-100 transition-all text-xs font-bold text-left cursor-pointer group"
                    >
                      <div className="flex items-center gap-2.5">
                        <Calendar size={16} className="text-amber-600" />
                        <span>Agenda Kegiatan & Pelatihan</span>
                      </div>
                      <span className="bg-white text-amber-700 px-2 py-0.5 rounded-lg text-[10px] font-black shadow-2xs">
                        {kegiatanCount}
                      </span>
                    </button>

                    {/* Materi Kwarda Link */}
                    <button
                      type="button"
                      onClick={() => setActiveSubTab('materi')}
                      className="w-full flex items-center justify-between p-3 bg-violet-50/60 hover:bg-violet-100/70 text-violet-900 rounded-2xl border border-violet-100 transition-all text-xs font-bold text-left cursor-pointer group"
                    >
                      <div className="flex items-center gap-2.5">
                        <BookOpen size={16} className="text-violet-600" />
                        <span>Materi & Google Drive</span>
                      </div>
                      <span className="bg-white text-violet-700 px-2 py-0.5 rounded-lg text-[10px] font-black shadow-2xs">
                        {materiCount}
                      </span>
                    </button>

                    {/* Informasi Iuran & Tagihan Link */}
                    <button
                      type="button"
                      onClick={() => setActiveSubTab('keuangan')}
                      className="w-full flex items-center justify-between p-3 bg-emerald-50/80 hover:bg-emerald-100/80 text-emerald-950 rounded-2xl border border-emerald-200/80 transition-all text-xs font-bold text-left cursor-pointer group"
                    >
                      <div className="flex items-center gap-2.5">
                        <Wallet size={16} className="text-emerald-700" />
                        <span>Informasi Iuran &amp; Tagihan</span>
                      </div>
                      <span className="bg-white text-emerald-700 px-2 py-0.5 rounded-lg text-[10px] font-black shadow-2xs">
                        Keuangan
                      </span>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {activeSubTab === 'profil' && (
          <ProfilSejarahPanel org={org} canManage={canManage} />
        )}

        {activeSubTab === 'pengurus' && (
          <PengurusListPanel org={org} canManage={canManage} />
        )}

        {activeSubTab === 'sugli' && (
          <DewanSugliListPanel org={org} canManage={canManage} />
        )}

        {activeSubTab === 'qabilah' && org.type === 'Kwarda' && (
          <QabilahListPanel org={org} canManage={canManage} />
        )}

        {activeSubTab === 'kegiatan' && (
          <KegiatanListPanel org={org} canManage={canManage} />
        )}

        {activeSubTab === 'materi' && (
          <MateriKwardaListPanel org={org} canManage={canManage} />
        )}

        {activeSubTab === 'keuangan' && (
          <KwardaFinanceSection org={org} />
        )}

        {activeSubTab === 'ukt_qabilah' && org.type === 'Kwarda' && (
          <KwardaUktQabilahPanel org={org} />
        )}

        {activeSubTab === 'e_surat' && (
          <KwardaEsuratPanel
            org={org}
            currentUser={user}
            canManage={canManage}
            onBadgeChange={setEsuratBadge}
          />
        )}
      </div>

      {/* Pop-Up Pengiriman Berita Kwarda untuk Review Admin */}
      {canManage && (
        <KwardaSubmitArticleModal
          isOpen={isKirimBeritaOpen}
          onClose={() => setIsKirimBeritaOpen(false)}
          org={org}
          senderName={user?.namaLengkap || user?.email || `Pengurus ${org.type} ${org.name}`}
        />
      )}
    </div>
  );
};
