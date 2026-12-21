import React, { useEffect, useMemo, useState } from 'react';
import {
  Award,
  Backpack,
  BarChart3,
  BookOpen,
  Compass,
  Database,
  FileSpreadsheet,
  FileText,
  Pencil,
  Plus,
  RefreshCw,
  ScrollText,
  Search,
  Sparkles,
  Target,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import {
  HwGoBadge,
  HwGoDifficulty,
  HwGoInventoryCategory,
  HwGoInventoryItem,
  HwGoLevel,
  HwGoMission,
  HwGoPlayer,
  HwGoScenario,
  HwGoSession,
  resolveHwGoRank,
} from '../../types/hwGo';
import {
  HwGoCatalog,
  deleteHwGoBadge,
  deleteHwGoInventoryItem,
  deleteHwGoLevel,
  deleteHwGoMission,
  deleteHwGoScenario,
  exportHwGoRecapExcel,
  exportHwGoRecapPdf,
  loadAllHwGoPlayersForAdmin,
  loadAllHwGoSessionsForAdmin,
  loadHwGoCatalog,
  saveHwGoBadge,
  saveHwGoInventoryItem,
  saveHwGoLevel,
  saveHwGoMission,
  saveHwGoScenario,
  seedHwGoCatalogToFirestore,
} from '../../services/hwGoService';
import { HwGoIcon } from './HwGoIcon';

type AdminTab =
  | 'statistik'
  | 'level'
  | 'skenario'
  | 'inventory'
  | 'misi'
  | 'lencana'
  | 'rekap';

const ADMIN_TABS: Array<{ id: AdminTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'statistik', label: 'Statistik Permainan', icon: BarChart3 },
  { id: 'level', label: 'Kelola Level', icon: Compass },
  { id: 'skenario', label: 'Kelola Skenario', icon: BookOpen },
  { id: 'inventory', label: 'Kelola Inventory', icon: Backpack },
  { id: 'misi', label: 'Kelola Misi', icon: Target },
  { id: 'lencana', label: 'Kelola Lencana', icon: Award },
  { id: 'rekap', label: 'Rekap Permainan', icon: ScrollText },
];

const DIFFICULTIES: HwGoDifficulty[] = ['Pemula', 'Menengah', 'Tantangan', 'Mahir', 'Ekspedisi'];
const INV_CATEGORIES: HwGoInventoryCategory[] = [
  'Perlindungan',
  'Navigasi',
  'Keselamatan',
  'Logistik',
  'Pakaian',
  'Peralatan',
];

function formatDateShort(iso?: string): string {
  if (!iso) return '-';
  try {
    return new Date(iso).toLocaleString('id-ID', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

export const AdminHwGoManager: React.FC = () => {
  const [activeTab, setActiveTab] = useState<AdminTab>('statistik');
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [catalog, setCatalog] = useState<HwGoCatalog | null>(null);
  const [players, setPlayers] = useState<HwGoPlayer[]>([]);
  const [sessions, setSessions] = useState<HwGoSession[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [scenarioFilterLevel, setScenarioFilterLevel] = useState('all');
  const [toast, setToast] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Modal editors
  const [editingLevel, setEditingLevel] = useState<HwGoLevel | null>(null);
  const [editingScenario, setEditingScenario] = useState<HwGoScenario | null>(null);
  const [editingItem, setEditingItem] = useState<HwGoInventoryItem | null>(null);
  const [editingMission, setEditingMission] = useState<HwGoMission | null>(null);
  const [editingBadge, setEditingBadge] = useState<HwGoBadge | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<{
    type: 'level' | 'skenario' | 'inventory' | 'misi' | 'lencana';
    id: string;
    label: string;
  } | null>(null);
  const [saving, setSaving] = useState(false);

  const showNotice = (type: 'ok' | 'err', text: string) => {
    setToast({ type, text });
    window.setTimeout(() => setToast(null), 4000);
  };

  const refreshAll = async () => {
    setLoading(true);
    try {
      const [cat, pls, ses] = await Promise.all([
        loadHwGoCatalog({ includeInactive: true }),
        loadAllHwGoPlayersForAdmin(),
        loadAllHwGoSessionsForAdmin(),
      ]);
      setCatalog(cat);
      setPlayers(pls);
      setSessions(ses);
    } catch {
      showNotice('err', 'Gagal memuat data HW GO.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void refreshAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSeedToFirestore = async () => {
    setSyncing(true);
    try {
      await seedHwGoCatalogToFirestore();
      showNotice('ok', 'Konten awal HW GO berhasil disimpan ke database Firestore.');
      await refreshAll();
    } catch {
      showNotice('err', 'Gagal menginisialisasi konten awal ke Firestore.');
    } finally {
      setSyncing(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setSaving(true);
    try {
      if (deleteTarget.type === 'level') await deleteHwGoLevel(deleteTarget.id);
      if (deleteTarget.type === 'skenario') await deleteHwGoScenario(deleteTarget.id);
      if (deleteTarget.type === 'inventory') await deleteHwGoInventoryItem(deleteTarget.id);
      if (deleteTarget.type === 'misi') await deleteHwGoMission(deleteTarget.id);
      if (deleteTarget.type === 'lencana') await deleteHwGoBadge(deleteTarget.id);
      showNotice('ok', `Berhasil menghapus ${deleteTarget.label}.`);
      setDeleteTarget(null);
      await refreshAll();
    } catch {
      showNotice('err', 'Gagal menghapus data. Silakan coba kembali.');
    } finally {
      setSaving(false);
    }
  };

  const stats = useMemo(() => {
    const completedSessions = sessions.filter((s) => s.status === 'selesai');
    const avgScore =
      completedSessions.length > 0
        ? Math.round(
            completedSessions.reduce((sum, s) => sum + Number(s.score || 0), 0) /
              completedSessions.length
          )
        : 0;
    const totalXP = players.reduce((sum, p) => sum + Number(p.totalXP || 0), 0);
    const totalBadgesEarned = players.reduce((sum, p) => sum + (p.badges?.length || 0), 0);

    const kwardaCounts = new Map<string, number>();
    players.forEach((p) => {
      const k = p.asalKwarda || 'Belum Tercatat';
      kwardaCounts.set(k, (kwardaCounts.get(k) || 0) + 1);
    });
    const topKwardas = Array.from(kwardaCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6);

    return {
      totalPlayers: players.length,
      totalSessions: sessions.length,
      completedCount: completedSessions.length,
      avgScore,
      totalXP,
      totalBadgesEarned,
      topKwardas,
    };
  }, [players, sessions]);

  const filteredScenarios = useMemo(() => {
    const list = catalog?.scenarios || [];
    const q = searchQuery.trim().toLowerCase();
    return list.filter((s) => {
      if (scenarioFilterLevel !== 'all' && s.levelId !== scenarioFilterLevel) return false;
      if (!q) return true;
      return (
        s.title.toLowerCase().includes(q) ||
        s.description.toLowerCase().includes(q) ||
        s.scenarioId.toLowerCase().includes(q)
      );
    });
  }, [catalog, scenarioFilterLevel, searchQuery]);

  const filteredSessions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return sessions;
    return sessions.filter(
      (s) =>
        s.displayName.toLowerCase().includes(q) ||
        s.asalKwarda.toLowerCase().includes(q) ||
        s.qabilah.toLowerCase().includes(q) ||
        s.levelTitle.toLowerCase().includes(q)
    );
  }, [sessions, searchQuery]);

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="rounded-[1.75rem] bg-gradient-to-r from-[#072B24] via-[#0B3D32] to-[#082032] p-6 sm:p-7 text-white shadow-lg">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start gap-4">
            <div className="w-12 h-12 rounded-2xl bg-amber-400/20 border border-amber-300/30 text-amber-300 flex items-center justify-center shrink-0">
              <Compass className="w-6 h-6" />
            </div>
            <div>
              <div className="text-[11px] font-bold uppercase tracking-[0.16em] text-amber-300">
                Modul Permainan Edukasi · satuhw.com
              </div>
              <h2 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight">
                Kelola HW GO – Survival Adventure
              </h2>
              <p className="text-xs sm:text-sm text-emerald-100/85 mt-0.5">
                Sumber katalog:{' '}
                <strong className="text-white">
                  {catalog?.source === 'firestore'
                    ? 'Database Firestore'
                    : catalog?.source === 'hybrid'
                      ? 'Campuran Firestore & Bawaan'
                      : 'Konten Bawaan (belum dimuat ke Firestore)'}
                </strong>
                {' · '}KTA pemain selalu tersamarkan.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {catalog?.source !== 'firestore' && (
              <button
                type="button"
                disabled={syncing}
                onClick={handleSeedToFirestore}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 disabled:opacity-60 text-[#071D2E] text-xs sm:text-sm font-extrabold transition-colors cursor-pointer"
              >
                <Database className="w-4 h-4" />
                <span>{syncing ? 'Menyimpan...' : 'Muat Konten Awal ke Database'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={refreshAll}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white/12 hover:bg-white/20 text-white text-xs sm:text-sm font-semibold transition-colors cursor-pointer"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
              <span>Segarkan</span>
            </button>
          </div>
        </div>
      </div>

      {/* Inline Toast */}
      {toast && (
        <div
          className={`rounded-2xl px-4 py-3 text-sm font-semibold border ${
            toast.type === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          {toast.text}
        </div>
      )}

      {/* Sub-navigation Tabs */}
      <div className="bg-white rounded-2xl border border-slate-200/90 p-1.5 flex items-center gap-1 overflow-x-auto shadow-xs">
        {ADMIN_TABS.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setActiveTab(tab.id);
                setSearchQuery('');
              }}
              className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold whitespace-nowrap transition-all cursor-pointer ${
                active
                  ? 'bg-emerald-700 text-white shadow-sm'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {loading && !catalog ? (
        <div className="bg-white rounded-3xl border border-slate-200 p-12 text-center text-sm text-slate-500">
          Memuat data pengelolaan HW GO...
        </div>
      ) : (
        <>
          {/* TAB 1: STATISTIK PERMAINAN */}
          {activeTab === 'statistik' && (
            <div className="space-y-6">
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                {[
                  { label: 'Total Pemain', value: stats.totalPlayers, icon: Users, color: 'text-emerald-700' },
                  { label: 'Total Sesi Dimainkan', value: stats.totalSessions, icon: Compass, color: 'text-sky-700' },
                  { label: 'Rata-rata Skor', value: stats.avgScore, icon: Sparkles, color: 'text-amber-600' },
                  { label: 'Lencana Terkumpul', value: stats.totalBadgesEarned, icon: Award, color: 'text-emerald-700' },
                ].map((card) => {
                  const Icon = card.icon;
                  return (
                    <div
                      key={card.label}
                      className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-xs space-y-2"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-slate-500">{card.label}</span>
                        <Icon className={`w-4 h-4 ${card.color}`} />
                      </div>
                      <div className="font-display text-3xl font-extrabold text-slate-900">
                        {card.value.toLocaleString('id-ID')}
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="bg-white rounded-3xl border border-slate-200/90 p-6 space-y-4">
                  <h3 className="font-display font-bold text-slate-900">Ringkasan Katalog Permainan</h3>
                  <div className="grid grid-cols-2 gap-3 text-sm">
                    <div className="p-3.5 rounded-2xl bg-slate-50">
                      <div className="text-xs text-slate-500">Level Petualangan</div>
                      <div className="font-display text-xl font-extrabold text-slate-900">
                        {catalog?.levels.length || 0}
                      </div>
                    </div>
                    <div className="p-3.5 rounded-2xl bg-slate-50">
                      <div className="text-xs text-slate-500">Skenario &amp; Darurat</div>
                      <div className="font-display text-xl font-extrabold text-slate-900">
                        {catalog?.scenarios.length || 0}
                      </div>
                    </div>
                    <div className="p-3.5 rounded-2xl bg-slate-50">
                      <div className="text-xs text-slate-500">Item Inventory</div>
                      <div className="font-display text-xl font-extrabold text-slate-900">
                        {catalog?.inventory.length || 0}
                      </div>
                    </div>
                    <div className="p-3.5 rounded-2xl bg-slate-50">
                      <div className="text-xs text-slate-500">Misi &amp; Lencana</div>
                      <div className="font-display text-xl font-extrabold text-slate-900">
                        {(catalog?.missions.length || 0)} / {(catalog?.badges.length || 0)}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="bg-white rounded-3xl border border-slate-200/90 p-6 space-y-4">
                  <h3 className="font-display font-bold text-slate-900">Partisipasi Kwarda Teraktif</h3>
                  {stats.topKwardas.length === 0 ? (
                    <p className="text-sm text-slate-500 py-6 text-center">
                      Belum ada pemain yang menyelesaikan permainan HW GO.
                    </p>
                  ) : (
                    <div className="space-y-3">
                      {stats.topKwardas.map(([kwarda, count]) => (
                        <div key={kwarda} className="space-y-1">
                          <div className="flex justify-between text-xs font-semibold text-slate-700">
                            <span>{kwarda}</span>
                            <span>{count} pemain</span>
                          </div>
                          <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                            <div
                              className="h-full rounded-full bg-emerald-600"
                              style={{
                                width: `${Math.max(8, (count / Math.max(1, stats.totalPlayers)) * 100)}%`,
                              }}
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: KELOLA LEVEL */}
          {activeTab === 'level' && (
            <div className="bg-white rounded-3xl border border-slate-200/90 overflow-hidden shadow-xs">
              <div className="p-5 flex flex-wrap items-center justify-between gap-3 border-b border-slate-100">
                <h3 className="font-display font-bold text-slate-900">Daftar Level Alam Indonesia</h3>
                <button
                  type="button"
                  onClick={() =>
                    setEditingLevel({
                      levelId: `lvl_custom_${Date.now()}`,
                      key: 'hutan',
                      title: '',
                      subtitle: '',
                      description: '',
                      storyIntro: '',
                      location: '',
                      thumbnail: '',
                      difficulty: 'Menengah',
                      order: (catalog?.levels.length || 0) + 1,
                      maxWeightKg: 8.5,
                      recommendedItems: ['tas_ransel', 'tenda', 'botol_air', 'p3k'],
                      rewardXP: 300,
                      isActive: true,
                    })
                  }
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs sm:text-sm font-bold cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>Tambah Level</span>
                </button>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="bg-slate-50 text-xs font-bold uppercase text-slate-500">
                    <tr>
                      <th className="py-3 px-4">Urutan</th>
                      <th className="py-3 px-4">Level &amp; Lokasi</th>
                      <th className="py-3 px-4">Kesulitan</th>
                      <th className="py-3 px-4">Batas Berat</th>
                      <th className="py-3 px-4">Reward XP</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {(catalog?.levels || []).map((lvl) => (
                      <tr key={lvl.levelId} className="hover:bg-slate-50/70">
                        <td className="py-3 px-4 font-mono font-bold text-slate-600">{lvl.order}</td>
                        <td className="py-3 px-4">
                          <div className="font-bold text-slate-900">{lvl.title}</div>
                          <div className="text-xs text-slate-500">{lvl.location}</div>
                        </td>
                        <td className="py-3 px-4 text-xs font-semibold text-slate-700">{lvl.difficulty}</td>
                        <td className="py-3 px-4 font-mono text-xs">{lvl.maxWeightKg} kg</td>
                        <td className="py-3 px-4 font-mono text-xs font-bold text-amber-700">+{lvl.rewardXP}</td>
                        <td className="py-3 px-4 text-xs font-semibold">
                          <span className={lvl.isActive ? 'text-emerald-700' : 'text-slate-400'}>
                            {lvl.isActive ? 'Aktif' : 'Nonaktif'}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap space-x-1.5">
                          <button
                            type="button"
                            onClick={() => setEditingLevel({ ...lvl })}
                            className="p-2 rounded-lg hover:bg-slate-100 text-slate-600 cursor-pointer"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget({ type: 'level', id: lvl.levelId, label: lvl.title })}
                            className="p-2 rounded-lg hover:bg-rose-50 text-rose-600 cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB 3: KELOLA SKENARIO */}
          {activeTab === 'skenario' && (
            <div className="bg-white rounded-3xl border border-slate-200/90 overflow-hidden shadow-xs">
              <div className="p-5 flex flex-wrap items-center justify-between gap-3 border-b border-slate-100">
                <div className="flex flex-wrap items-center gap-2.5 flex-1">
                  <div className="relative flex-1 min-w-[200px] max-w-sm">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Cari skenario..."
                      className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
                    />
                  </div>
                  <select
                    value={scenarioFilterLevel}
                    onChange={(e) => setScenarioFilterLevel(e.target.value)}
                    className="px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white"
                  >
                    <option value="all">Semua Level</option>
                    <option value="global_emergency">Kejadian Darurat Acak</option>
                    {(catalog?.levels || []).map((l) => (
                      <option key={l.levelId} value={l.levelId}>
                        Level {l.order}: {l.title}
                      </option>
                    ))}
                  </select>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setEditingScenario({
                      scenarioId: `scn_custom_${Date.now()}`,
                      levelId: catalog?.levels[0]?.levelId || 'lvl_1_hutan',
                      order: 5,
                      isEmergencyEvent: false,
                      title: '',
                      description: '',
                      weatherLabel: 'Berawan',
                      correctAnswer: 'a',
                      explanation: '',
                      points: 100,
                      safetyNotes: '',
                      isActive: true,
                      options: [
                        { id: 'a', label: '', quality: 'sangat_tepat', consequence: '', explanation: '', energyDelta: 5, hydrationDelta: 0, safetyDelta: 10 },
                        { id: 'b', label: '', quality: 'tepat', consequence: '', explanation: '', energyDelta: 0, hydrationDelta: 0, safetyDelta: 4 },
                        { id: 'c', label: '', quality: 'kurang_tepat', consequence: '', explanation: '', energyDelta: -8, hydrationDelta: -5, safetyDelta: -10 },
                        { id: 'd', label: '', quality: 'tidak_tepat', consequence: '', explanation: '', energyDelta: -15, hydrationDelta: -5, safetyDelta: -20 },
                      ],
                    })
                  }
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs sm:text-sm font-bold cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>Tambah Skenario</span>
                </button>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="bg-slate-50 text-xs font-bold uppercase text-slate-500">
                    <tr>
                      <th className="py-3 px-4">Judul Skenario</th>
                      <th className="py-3 px-4">Level / Jenis</th>
                      <th className="py-3 px-4">Cuaca / Konteks</th>
                      <th className="py-3 px-4">Poin</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredScenarios.map((scn) => (
                      <tr key={scn.scenarioId} className="hover:bg-slate-50/70">
                        <td className="py-3 px-4">
                          <div className="font-bold text-slate-900">{scn.title}</div>
                          <div className="text-xs text-slate-500 line-clamp-1">{scn.description}</div>
                        </td>
                        <td className="py-3 px-4 text-xs font-semibold text-slate-700 whitespace-nowrap">
                          {scn.isEmergencyEvent || scn.levelId === 'global_emergency'
                            ? 'Darurat Acak'
                            : catalog?.levels.find((l) => l.levelId === scn.levelId)?.title || scn.levelId}
                        </td>
                        <td className="py-3 px-4 text-xs text-slate-600">{scn.weatherLabel}</td>
                        <td className="py-3 px-4 font-mono text-xs font-bold">{scn.points}</td>
                        <td className="py-3 px-4 text-xs font-semibold">
                          <span className={scn.isActive ? 'text-emerald-700' : 'text-slate-400'}>
                            {scn.isActive ? 'Aktif' : 'Nonaktif'}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap space-x-1.5">
                          <button
                            type="button"
                            onClick={() => setEditingScenario({ ...scn, options: scn.options.map((o) => ({ ...o })) })}
                            className="p-2 rounded-lg hover:bg-slate-100 text-slate-600 cursor-pointer"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget({ type: 'skenario', id: scn.scenarioId, label: scn.title })}
                            className="p-2 rounded-lg hover:bg-rose-50 text-rose-600 cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB 4: KELOLA INVENTORY */}
          {activeTab === 'inventory' && (
            <div className="bg-white rounded-3xl border border-slate-200/90 overflow-hidden shadow-xs">
              <div className="p-5 flex flex-wrap items-center justify-between gap-3 border-b border-slate-100">
                <h3 className="font-display font-bold text-slate-900">Daftar Perlengkapan Berkemah</h3>
                <button
                  type="button"
                  onClick={() =>
                    setEditingItem({
                      itemId: `item_${Date.now()}`,
                      name: '',
                      description: '',
                      functionText: '',
                      iconKey: 'backpack',
                      category: 'Peralatan',
                      weight: 0.5,
                      maxQty: 1,
                      isEssential: false,
                      isActive: true,
                    })
                  }
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs sm:text-sm font-bold cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>Tambah Perlengkapan</span>
                </button>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="bg-slate-50 text-xs font-bold uppercase text-slate-500">
                    <tr>
                      <th className="py-3 px-4">Item</th>
                      <th className="py-3 px-4">Kategori</th>
                      <th className="py-3 px-4">Berat</th>
                      <th className="py-3 px-4">Prioritas</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {(catalog?.inventory || []).map((item) => (
                      <tr key={item.itemId} className="hover:bg-slate-50/70">
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-3">
                            <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
                              <HwGoIcon iconKey={item.iconKey} className="w-4 h-4" />
                            </div>
                            <div>
                              <div className="font-bold text-slate-900">{item.name}</div>
                              <div className="text-xs text-slate-500 line-clamp-1">{item.functionText}</div>
                            </div>
                          </div>
                        </td>
                        <td className="py-3 px-4 text-xs font-semibold text-slate-700">{item.category}</td>
                        <td className="py-3 px-4 font-mono text-xs">{item.weight} kg</td>
                        <td className="py-3 px-4 text-xs font-semibold text-amber-700">
                          {item.isEssential ? 'Prioritas' : 'Opsional'}
                        </td>
                        <td className="py-3 px-4 text-xs font-semibold">
                          <span className={item.isActive ? 'text-emerald-700' : 'text-slate-400'}>
                            {item.isActive ? 'Aktif' : 'Nonaktif'}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap space-x-1.5">
                          <button
                            type="button"
                            onClick={() => setEditingItem({ ...item })}
                            className="p-2 rounded-lg hover:bg-slate-100 text-slate-600 cursor-pointer"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget({ type: 'inventory', id: item.itemId, label: item.name })}
                            className="p-2 rounded-lg hover:bg-rose-50 text-rose-600 cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB 5: KELOLA MISI */}
          {activeTab === 'misi' && (
            <div className="bg-white rounded-3xl border border-slate-200/90 overflow-hidden shadow-xs">
              <div className="p-5 flex flex-wrap items-center justify-between gap-3 border-b border-slate-100">
                <h3 className="font-display font-bold text-slate-900">Daftar Misi Ekspedisi</h3>
                <button
                  type="button"
                  onClick={() =>
                    setEditingMission({
                      missionId: `msn_${Date.now()}`,
                      levelId: '',
                      title: '',
                      description: '',
                      difficulty: 'Menengah',
                      xpReward: 100,
                      conditionType: 'safe_decisions',
                      conditionTarget: 3,
                      isActive: true,
                    })
                  }
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs sm:text-sm font-bold cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>Tambah Misi</span>
                </button>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="bg-slate-50 text-xs font-bold uppercase text-slate-500">
                    <tr>
                      <th className="py-3 px-4">Misi</th>
                      <th className="py-3 px-4">Target Kondisi</th>
                      <th className="py-3 px-4">Kesulitan</th>
                      <th className="py-3 px-4">XP</th>
                      <th className="py-3 px-4 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {(catalog?.missions || []).map((m) => (
                      <tr key={m.missionId} className="hover:bg-slate-50/70">
                        <td className="py-3 px-4">
                          <div className="font-bold text-slate-900">{m.title}</div>
                          <div className="text-xs text-slate-500">{m.description}</div>
                        </td>
                        <td className="py-3 px-4 text-xs text-slate-600 font-mono">
                          {m.conditionType} ≥ {m.conditionTarget}
                        </td>
                        <td className="py-3 px-4 text-xs font-semibold">{m.difficulty}</td>
                        <td className="py-3 px-4 font-mono text-xs font-bold text-amber-700">+{m.xpReward}</td>
                        <td className="py-3 px-4 text-right whitespace-nowrap space-x-1.5">
                          <button
                            type="button"
                            onClick={() => setEditingMission({ ...m })}
                            className="p-2 rounded-lg hover:bg-slate-100 text-slate-600 cursor-pointer"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget({ type: 'misi', id: m.missionId, label: m.title })}
                            className="p-2 rounded-lg hover:bg-rose-50 text-rose-600 cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB 6: KELOLA LENCANA */}
          {activeTab === 'lencana' && (
            <div className="bg-white rounded-3xl border border-slate-200/90 overflow-hidden shadow-xs">
              <div className="p-5 flex flex-wrap items-center justify-between gap-3 border-b border-slate-100">
                <h3 className="font-display font-bold text-slate-900">Daftar Lencana Digital</h3>
                <button
                  type="button"
                  onClick={() =>
                    setEditingBadge({
                      badgeId: `bdg_${Date.now()}`,
                      name: '',
                      subtitle: '',
                      description: '',
                      iconKey: 'award',
                      accent: 'emerald',
                      requirement: '',
                      xpBonus: 100,
                      ruleType: 'first_level',
                      isActive: true,
                    })
                  }
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs sm:text-sm font-bold cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>Tambah Lencana</span>
                </button>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="bg-slate-50 text-xs font-bold uppercase text-slate-500">
                    <tr>
                      <th className="py-3 px-4">Lencana</th>
                      <th className="py-3 px-4">Syarat Perolehan</th>
                      <th className="py-3 px-4">Bonus XP</th>
                      <th className="py-3 px-4 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {(catalog?.badges || []).map((b) => (
                      <tr key={b.badgeId} className="hover:bg-slate-50/70">
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-3">
                            <div className="w-9 h-9 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center shrink-0">
                              <HwGoIcon iconKey={b.iconKey} className="w-4 h-4" />
                            </div>
                            <div>
                              <div className="font-bold text-slate-900">{b.name}</div>
                              <div className="text-xs text-slate-500">{b.subtitle}</div>
                            </div>
                          </div>
                        </td>
                        <td className="py-3 px-4 text-xs text-slate-600">{b.requirement}</td>
                        <td className="py-3 px-4 font-mono text-xs font-bold text-amber-700">+{b.xpBonus}</td>
                        <td className="py-3 px-4 text-right whitespace-nowrap space-x-1.5">
                          <button
                            type="button"
                            onClick={() => setEditingBadge({ ...b })}
                            className="p-2 rounded-lg hover:bg-slate-100 text-slate-600 cursor-pointer"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget({ type: 'lencana', id: b.badgeId, label: b.name })}
                            className="p-2 rounded-lg hover:bg-rose-50 text-rose-600 cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB 7: REKAP PERMAINAN + EXPORT */}
          {activeTab === 'rekap' && (
            <div className="bg-white rounded-3xl border border-slate-200/90 overflow-hidden shadow-xs">
              <div className="p-5 flex flex-wrap items-center justify-between gap-3 border-b border-slate-100">
                <div className="relative flex-1 min-w-[200px] max-w-sm">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Cari nama, Kwarda, Qabilah, level..."
                    className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
                  />
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => exportHwGoRecapExcel(filteredSessions, players)}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs sm:text-sm font-bold cursor-pointer"
                  >
                    <FileSpreadsheet className="w-4 h-4" />
                    <span>Export Excel</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => exportHwGoRecapPdf(filteredSessions)}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#0B2336] hover:bg-slate-800 text-white text-xs sm:text-sm font-bold cursor-pointer"
                  >
                    <FileText className="w-4 h-4" />
                    <span>Export PDF</span>
                  </button>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="bg-slate-50 text-xs font-bold uppercase text-slate-500">
                    <tr>
                      <th className="py-3 px-4">Pemain</th>
                      <th className="py-3 px-4">KTA</th>
                      <th className="py-3 px-4">Kwarda / Qabilah</th>
                      <th className="py-3 px-4">Level</th>
                      <th className="py-3 px-4">Skor / XP</th>
                      <th className="py-3 px-4">Siap Alat</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4">Tanggal</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredSessions.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="py-12 text-center text-sm text-slate-500">
                          Belum ada riwayat sesi permainan HW GO yang tercatat.
                        </td>
                      </tr>
                    ) : (
                      filteredSessions.map((ses) => (
                        <tr key={ses.sessionId} className="hover:bg-slate-50/70">
                          <td className="py-3 px-4 font-bold text-slate-900 whitespace-nowrap">
                            {ses.displayName}
                          </td>
                          <td className="py-3 px-4 font-mono text-xs text-slate-500 whitespace-nowrap">
                            {ses.maskedKta || '-'}
                          </td>
                          <td className="py-3 px-4 text-xs text-slate-600">
                            <div className="font-semibold text-slate-800">{ses.asalKwarda}</div>
                            <div>{ses.qabilah}</div>
                          </td>
                          <td className="py-3 px-4 text-xs font-semibold text-emerald-800 whitespace-nowrap">
                            {ses.levelTitle}
                          </td>
                          <td className="py-3 px-4 font-mono text-xs whitespace-nowrap">
                            <span className="font-bold text-slate-900">{ses.score}</span>
                            <span className="text-slate-400"> / </span>
                            <span className="font-bold text-amber-700">+{ses.xpEarned} XP</span>
                          </td>
                          <td className="py-3 px-4 font-mono text-xs">{ses.gearReadinessScore}%</td>
                          <td className="py-3 px-4 text-xs font-semibold capitalize">
                            <span className={ses.status === 'selesai' ? 'text-emerald-700' : 'text-amber-600'}>
                              {ses.status}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-xs text-slate-500 whitespace-nowrap">
                            {formatDateShort(ses.completedAt || ses.startedAt)}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              {players.length > 0 && (
                <div className="p-5 border-t border-slate-100 bg-slate-50/60 text-xs text-slate-600 flex flex-wrap gap-4">
                  <span>Total Pemain Terdaftar: <strong>{players.length}</strong></span>
                  <span>·</span>
                  <span>
                    Peringkat Tertinggi:{' '}
                    <strong>{resolveHwGoRank(players[0]?.totalXP || 0).tier.name}</strong>
                  </span>
                </div>
              )}
            </div>
          )}
        </>
      )}

      {/* EDITOR MODAL: LEVEL */}
      {editingLevel && (
        <EditorModal title="Edit Level HW GO" onClose={() => setEditingLevel(null)}>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
            <label className="space-y-1">
              <span className="text-xs font-bold text-slate-600">Judul Level</span>
              <input
                value={editingLevel.title}
                onChange={(e) => setEditingLevel({ ...editingLevel, title: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-200"
              />
            </label>
            <label className="space-y-1">
              <span className="text-xs font-bold text-slate-600">Subjudul</span>
              <input
                value={editingLevel.subtitle}
                onChange={(e) => setEditingLevel({ ...editingLevel, subtitle: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-200"
              />
            </label>
            <label className="space-y-1">
              <span className="text-xs font-bold text-slate-600">Lokasi Alam</span>
              <input
                value={editingLevel.location}
                onChange={(e) => setEditingLevel({ ...editingLevel, location: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-200"
              />
            </label>
            <label className="space-y-1">
              <span className="text-xs font-bold text-slate-600">Kesulitan</span>
              <select
                value={editingLevel.difficulty}
                onChange={(e) => setEditingLevel({ ...editingLevel, difficulty: e.target.value as HwGoDifficulty })}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white"
              >
                {DIFFICULTIES.map((d) => <option key={d} value={d}>{d}</option>)}
              </select>
            </label>
            <label className="space-y-1">
              <span className="text-xs font-bold text-slate-600">Urutan</span>
              <input
                type="number"
                value={editingLevel.order}
                onChange={(e) => setEditingLevel({ ...editingLevel, order: Number(e.target.value) || 1 })}
                className="w-full px-3 py-2 rounded-xl border border-slate-200"
              />
            </label>
            <label className="space-y-1">
              <span className="text-xs font-bold text-slate-600">Batas Berat (kg)</span>
              <input
                type="number"
                step="0.5"
                value={editingLevel.maxWeightKg}
                onChange={(e) => setEditingLevel({ ...editingLevel, maxWeightKg: Number(e.target.value) || 8 })}
                className="w-full px-3 py-2 rounded-xl border border-slate-200"
              />
            </label>
            <label className="space-y-1 sm:col-span-2">
              <span className="text-xs font-bold text-slate-600">Reward XP</span>
              <input
                type="number"
                value={editingLevel.rewardXP}
                onChange={(e) => setEditingLevel({ ...editingLevel, rewardXP: Number(e.target.value) || 200 })}
                className="w-full px-3 py-2 rounded-xl border border-slate-200"
              />
            </label>
            <label className="space-y-1 sm:col-span-2">
              <span className="text-xs font-bold text-slate-600">Deskripsi Singkat</span>
              <textarea
                rows={2}
                value={editingLevel.description}
                onChange={(e) => setEditingLevel({ ...editingLevel, description: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-200"
              />
            </label>
            <label className="space-y-1 sm:col-span-2">
              <span className="text-xs font-bold text-slate-600">Pembukaan Cerita</span>
              <textarea
                rows={3}
                value={editingLevel.storyIntro}
                onChange={(e) => setEditingLevel({ ...editingLevel, storyIntro: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-200"
              />
            </label>
          </div>
          <div className="flex justify-end gap-2 pt-4">
            <button type="button" onClick={() => setEditingLevel(null)} className="px-4 py-2 rounded-xl bg-slate-100 text-sm font-semibold cursor-pointer">Batal</button>
            <button
              type="button"
              disabled={saving || !editingLevel.title.trim()}
              onClick={async () => {
                setSaving(true);
                try {
                  await saveHwGoLevel(editingLevel);
                  showNotice('ok', 'Level HW GO berhasil disimpan.');
                  setEditingLevel(null);
                  await refreshAll();
                } catch {
                  showNotice('err', 'Gagal menyimpan level.');
                } finally {
                  setSaving(false);
                }
              }}
              className="px-5 py-2 rounded-xl bg-emerald-700 text-white text-sm font-bold cursor-pointer disabled:opacity-60"
            >
              Simpan
            </button>
          </div>
        </EditorModal>
      )}

      {/* EDITOR MODAL: SKENARIO */}
      {editingScenario && (
        <EditorModal title="Edit Skenario HW GO" onClose={() => setEditingScenario(null)}>
          <div className="space-y-3 text-sm">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="space-y-1">
                <span className="text-xs font-bold text-slate-600">Judul Skenario</span>
                <input
                  value={editingScenario.title}
                  onChange={(e) => setEditingScenario({ ...editingScenario, title: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200"
                />
              </label>
              <label className="space-y-1">
                <span className="text-xs font-bold text-slate-600">Level</span>
                <select
                  value={editingScenario.levelId}
                  onChange={(e) =>
                    setEditingScenario({
                      ...editingScenario,
                      levelId: e.target.value,
                      isEmergencyEvent: e.target.value === 'global_emergency',
                    })
                  }
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white"
                >
                  <option value="global_emergency">Kejadian Darurat Acak</option>
                  {(catalog?.levels || []).map((l) => (
                    <option key={l.levelId} value={l.levelId}>{l.title}</option>
                  ))}
                </select>
              </label>
            </div>
            <label className="space-y-1 block">
              <span className="text-xs font-bold text-slate-600">Situasi / Deskripsi</span>
              <textarea
                rows={2}
                value={editingScenario.description}
                onChange={(e) => setEditingScenario({ ...editingScenario, description: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-200"
              />
            </label>
            <label className="space-y-1 block">
              <span className="text-xs font-bold text-slate-600">Catatan Keselamatan</span>
              <input
                value={editingScenario.safetyNotes}
                onChange={(e) => setEditingScenario({ ...editingScenario, safetyNotes: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-200"
              />
            </label>
            <div className="space-y-2 pt-2">
              <div className="text-xs font-bold uppercase text-slate-500">Pilihan Tindakan (4 Opsi)</div>
              {editingScenario.options.map((opt, idx) => (
                <div key={opt.id} className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-xs uppercase text-slate-700">Opsi {opt.id}</span>
                    <select
                      value={opt.quality}
                      onChange={(e) => {
                        const next = [...editingScenario.options];
                        next[idx] = { ...opt, quality: e.target.value as any };
                        setEditingScenario({ ...editingScenario, options: next });
                      }}
                      className="px-2 py-1 rounded-lg border border-slate-200 text-xs bg-white"
                    >
                      <option value="sangat_tepat">Sangat Tepat (100)</option>
                      <option value="tepat">Tepat (75)</option>
                      <option value="kurang_tepat">Kurang Tepat (25)</option>
                      <option value="tidak_tepat">Tidak Tepat (0)</option>
                    </select>
                  </div>
                  <input
                    placeholder="Teks pilihan tindakan..."
                    value={opt.label}
                    onChange={(e) => {
                      const next = [...editingScenario.options];
                      next[idx] = { ...opt, label: e.target.value };
                      setEditingScenario({ ...editingScenario, options: next });
                    }}
                    className="w-full px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs"
                  />
                  <input
                    placeholder="Penjelasan edukatif..."
                    value={opt.explanation}
                    onChange={(e) => {
                      const next = [...editingScenario.options];
                      next[idx] = { ...opt, explanation: e.target.value };
                      setEditingScenario({ ...editingScenario, options: next });
                    }}
                    className="w-full px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs"
                  />
                </div>
              ))}
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-4">
            <button type="button" onClick={() => setEditingScenario(null)} className="px-4 py-2 rounded-xl bg-slate-100 text-sm font-semibold cursor-pointer">Batal</button>
            <button
              type="button"
              disabled={saving || !editingScenario.title.trim()}
              onClick={async () => {
                setSaving(true);
                try {
                  await saveHwGoScenario(editingScenario);
                  showNotice('ok', 'Skenario HW GO berhasil disimpan.');
                  setEditingScenario(null);
                  await refreshAll();
                } catch {
                  showNotice('err', 'Gagal menyimpan skenario.');
                } finally {
                  setSaving(false);
                }
              }}
              className="px-5 py-2 rounded-xl bg-emerald-700 text-white text-sm font-bold cursor-pointer disabled:opacity-60"
            >
              Simpan
            </button>
          </div>
        </EditorModal>
      )}

      {/* EDITOR MODAL: INVENTORY */}
      {editingItem && (
        <EditorModal title="Edit Perlengkapan HW GO" onClose={() => setEditingItem(null)}>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
            <label className="space-y-1">
              <span className="text-xs font-bold text-slate-600">Nama Perlengkapan</span>
              <input
                value={editingItem.name}
                onChange={(e) => setEditingItem({ ...editingItem, name: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-200"
              />
            </label>
            <label className="space-y-1">
              <span className="text-xs font-bold text-slate-600">Kategori</span>
              <select
                value={editingItem.category}
                onChange={(e) => setEditingItem({ ...editingItem, category: e.target.value as HwGoInventoryCategory })}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white"
              >
                {INV_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </label>
            <label className="space-y-1">
              <span className="text-xs font-bold text-slate-600">Berat (kg)</span>
              <input
                type="number"
                step="0.1"
                value={editingItem.weight}
                onChange={(e) => setEditingItem({ ...editingItem, weight: Number(e.target.value) || 0.1 })}
                className="w-full px-3 py-2 rounded-xl border border-slate-200"
              />
            </label>
            <label className="space-y-1 flex items-center gap-2 pt-5">
              <input
                type="checkbox"
                checked={Boolean(editingItem.isEssential)}
                onChange={(e) => setEditingItem({ ...editingItem, isEssential: e.target.checked })}
              />
              <span className="text-xs font-bold text-slate-700">Perlengkapan Prioritas</span>
            </label>
            <label className="space-y-1 sm:col-span-2">
              <span className="text-xs font-bold text-slate-600">Fungsi Edukatif</span>
              <textarea
                rows={2}
                value={editingItem.functionText}
                onChange={(e) => setEditingItem({ ...editingItem, functionText: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-200"
              />
            </label>
          </div>
          <div className="flex justify-end gap-2 pt-4">
            <button type="button" onClick={() => setEditingItem(null)} className="px-4 py-2 rounded-xl bg-slate-100 text-sm font-semibold cursor-pointer">Batal</button>
            <button
              type="button"
              disabled={saving || !editingItem.name.trim()}
              onClick={async () => {
                setSaving(true);
                try {
                  await saveHwGoInventoryItem(editingItem);
                  showNotice('ok', 'Perlengkapan berhasil disimpan.');
                  setEditingItem(null);
                  await refreshAll();
                } catch {
                  showNotice('err', 'Gagal menyimpan perlengkapan.');
                } finally {
                  setSaving(false);
                }
              }}
              className="px-5 py-2 rounded-xl bg-emerald-700 text-white text-sm font-bold cursor-pointer disabled:opacity-60"
            >
              Simpan
            </button>
          </div>
        </EditorModal>
      )}

      {/* EDITOR MODAL: MISI */}
      {editingMission && (
        <EditorModal title="Edit Misi HW GO" onClose={() => setEditingMission(null)}>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
            <label className="space-y-1 sm:col-span-2">
              <span className="text-xs font-bold text-slate-600">Judul Misi</span>
              <input
                value={editingMission.title}
                onChange={(e) => setEditingMission({ ...editingMission, title: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-200"
              />
            </label>
            <label className="space-y-1 sm:col-span-2">
              <span className="text-xs font-bold text-slate-600">Deskripsi</span>
              <textarea
                rows={2}
                value={editingMission.description}
                onChange={(e) => setEditingMission({ ...editingMission, description: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-200"
              />
            </label>
            <label className="space-y-1">
              <span className="text-xs font-bold text-slate-600">Reward XP</span>
              <input
                type="number"
                value={editingMission.xpReward}
                onChange={(e) => setEditingMission({ ...editingMission, xpReward: Number(e.target.value) || 100 })}
                className="w-full px-3 py-2 rounded-xl border border-slate-200"
              />
            </label>
            <label className="space-y-1">
              <span className="text-xs font-bold text-slate-600">Target</span>
              <input
                type="number"
                value={editingMission.conditionTarget}
                onChange={(e) => setEditingMission({ ...editingMission, conditionTarget: Number(e.target.value) || 1 })}
                className="w-full px-3 py-2 rounded-xl border border-slate-200"
              />
            </label>
          </div>
          <div className="flex justify-end gap-2 pt-4">
            <button type="button" onClick={() => setEditingMission(null)} className="px-4 py-2 rounded-xl bg-slate-100 text-sm font-semibold cursor-pointer">Batal</button>
            <button
              type="button"
              disabled={saving || !editingMission.title.trim()}
              onClick={async () => {
                setSaving(true);
                try {
                  await saveHwGoMission(editingMission);
                  showNotice('ok', 'Misi berhasil disimpan.');
                  setEditingMission(null);
                  await refreshAll();
                } catch {
                  showNotice('err', 'Gagal menyimpan misi.');
                } finally {
                  setSaving(false);
                }
              }}
              className="px-5 py-2 rounded-xl bg-emerald-700 text-white text-sm font-bold cursor-pointer disabled:opacity-60"
            >
              Simpan
            </button>
          </div>
        </EditorModal>
      )}

      {/* EDITOR MODAL: LENCANA */}
      {editingBadge && (
        <EditorModal title="Edit Lencana HW GO" onClose={() => setEditingBadge(null)}>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
            <label className="space-y-1">
              <span className="text-xs font-bold text-slate-600">Nama Lencana</span>
              <input
                value={editingBadge.name}
                onChange={(e) => setEditingBadge({ ...editingBadge, name: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-200"
              />
            </label>
            <label className="space-y-1">
              <span className="text-xs font-bold text-slate-600">Subjudul</span>
              <input
                value={editingBadge.subtitle}
                onChange={(e) => setEditingBadge({ ...editingBadge, subtitle: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-200"
              />
            </label>
            <label className="space-y-1 sm:col-span-2">
              <span className="text-xs font-bold text-slate-600">Syarat Perolehan</span>
              <input
                value={editingBadge.requirement}
                onChange={(e) => setEditingBadge({ ...editingBadge, requirement: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-200"
              />
            </label>
            <label className="space-y-1 sm:col-span-2">
              <span className="text-xs font-bold text-slate-600">Bonus XP</span>
              <input
                type="number"
                value={editingBadge.xpBonus}
                onChange={(e) => setEditingBadge({ ...editingBadge, xpBonus: Number(e.target.value) || 100 })}
                className="w-full px-3 py-2 rounded-xl border border-slate-200"
              />
            </label>
          </div>
          <div className="flex justify-end gap-2 pt-4">
            <button type="button" onClick={() => setEditingBadge(null)} className="px-4 py-2 rounded-xl bg-slate-100 text-sm font-semibold cursor-pointer">Batal</button>
            <button
              type="button"
              disabled={saving || !editingBadge.name.trim()}
              onClick={async () => {
                setSaving(true);
                try {
                  await saveHwGoBadge(editingBadge);
                  showNotice('ok', 'Lencana berhasil disimpan.');
                  setEditingBadge(null);
                  await refreshAll();
                } catch {
                  showNotice('err', 'Gagal menyimpan lencana.');
                } finally {
                  setSaving(false);
                }
              }}
              className="px-5 py-2 rounded-xl bg-emerald-700 text-white text-sm font-bold cursor-pointer disabled:opacity-60"
            >
              Simpan
            </button>
          </div>
        </EditorModal>
      )}

      {/* DELETE CONFIRMATION MODAL */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white rounded-3xl p-6 shadow-2xl space-y-4">
            <h3 className="font-display text-lg font-bold text-slate-900">Konfirmasi Hapus</h3>
            <p className="text-sm text-slate-600">
              Apakah Anda yakin ingin menghapus <strong>{deleteTarget.label}</strong> dari HW GO?
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="px-4 py-2 rounded-xl bg-slate-100 text-sm font-semibold cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={handleConfirmDelete}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-bold cursor-pointer disabled:opacity-60"
              >
                {saving ? 'Menghapus...' : 'Hapus'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

const EditorModal: React.FC<{ title: string; onClose: () => void; children: React.ReactNode }> = ({
  title,
  onClose,
  children,
}) => (
  <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
    <div className="w-full max-w-2xl bg-white rounded-3xl shadow-2xl overflow-hidden max-h-[90vh] flex flex-col">
      <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100">
        <h3 className="font-display text-lg font-bold text-slate-900">{title}</h3>
        <button type="button" onClick={onClose} className="p-2 rounded-xl hover:bg-slate-100 text-slate-500 cursor-pointer">
          <X className="w-5 h-5" />
        </button>
      </div>
      <div className="p-6 overflow-y-auto">{children}</div>
    </div>
  </div>
);
