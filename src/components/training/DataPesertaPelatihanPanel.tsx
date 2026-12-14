import React, { useState, useMemo, useRef, useEffect } from 'react';
import {
  Search, Plus, FileSpreadsheet, FileText, CheckCircle2, Clock, XCircle,
  Edit2, Trash2, MessageCircle, Eye, UserCheck, AlertTriangle, X, Users, Wallet, ArrowRightLeft, Loader2, LogIn
} from 'lucide-react';
import {
  normalizeTrainingKey,
  isLegacySoloOrPlainJayaMelati1Activity,
  isLegacySoloTrainingParticipant,
  getAppPreTestScore,
  getAppPostTestScore,
  resolveTrainingMember,
  getUnifiedParticipantIdentity
} from '../../utils/trainingUtils';
import { getQuestionsForTarget } from '../../data/trainingQuestions';
import { buildWhatsappUrl } from '../../utils/profilPengurusUtils';
import { DEFAULT_JENJANG_CONFIGS } from '../../data/trainingData';
import { SmartAvatarImg } from '../common/SmartAvatarImg';

const WhatsAppBadgeIcon: React.FC<{ className?: string }> = ({ className = 'w-3.5 h-3.5 shrink-0' }) => (
  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={className}>
    <path d="M12.031 2c-5.516 0-9.969 4.453-9.969 9.969 0 1.766.469 3.484 1.344 5l-1.406 5.156 5.281-1.375c1.469.797 3.109 1.219 4.75 1.219 5.516 0 9.969-4.453 9.969-9.969S17.547 2 12.031 2zm5.813 14.125c-.25.703-1.453 1.344-2 1.422-.516.078-1.172.109-1.891-.125-.438-.141-1-.328-1.719-.641-3.016-1.313-4.984-4.375-5.141-4.578-.156-.203-1.234-1.641-1.234-3.125s.781-2.219 1.063-2.516c.281-.297.609-.375.813-.375.203 0 .406 0 .578.016.188.016.438-.078.688.516.25.609.859 2.094.938 2.25.078.156.125.344.031.547-.094.203-.156.328-.313.516-.156.188-.328.422-.469.563-.156.156-.313.328-.141.641.172.313.781 1.297 1.672 2.094 1.156 1.031 2.125 1.344 2.438 1.5.313.156.484.125.672-.078.188-.203.781-.906.984-1.219.203-.313.406-.266.688-.156.281.109 1.797.844 2.109 1 .313.156.516.234.594.359.078.125.078.734-.172 1.438z" />
  </svg>
);

interface DataPesertaPelatihanPanelProps {
  trainingApps: any[];
  memberLookupMap: Map<string, any>;
  settings: any;
  onOpenAddModal: () => void;
  onOpenEditModal: (app: any) => void;
  onApprove: (app: any) => Promise<void>;
  onSetPending: (app: any) => Promise<void>;
  onReject: (app: any) => void;
  onTogglePayment: (app: any) => Promise<void>;
  onDelete: (app: any) => Promise<void>;
  onBulkUpdateStatus?: (apps: any[], nextStatus: 'approved' | 'pending', onProgress?: (done: number, total: number) => void) => Promise<void>;
  onBulkUpdatePayment?: (apps: any[], nextPayment: 'Lunas' | 'Belum Lunas', onProgress?: (done: number, total: number) => void) => Promise<void>;
  onBulkMoveTraining?: (apps: any[], targetActivity: any, onProgress?: (done: number, total: number) => void) => Promise<void>;
  onBulkDelete?: (apps: any[], onProgress?: (done: number, total: number) => void) => Promise<void>;
  onSendWaTagihan: (app: any) => void;
  onExportExcel: (filteredRows: any[]) => void;
  onExportPdf: (filteredRows: any[]) => void;
  onOpenTestViewer?: (app: any) => void;
  onOpenParticipantDashboard?: (app: any) => void;
  isSuperAdmin?: boolean;
  canDeleteParticipant?: boolean;
  canMoveTraining?: boolean;
}

export const DataPesertaPelatihanPanel: React.FC<DataPesertaPelatihanPanelProps> = ({
  trainingApps,
  memberLookupMap,
  settings,
  onOpenAddModal,
  onOpenEditModal,
  onApprove,
  onSetPending,
  onReject,
  onTogglePayment,
  onDelete,
  onBulkUpdateStatus,
  onBulkUpdatePayment,
  onBulkMoveTraining,
  onBulkDelete,
  onSendWaTagihan,
  onExportExcel,
  onExportPdf,
  onOpenTestViewer,
  onOpenParticipantDashboard,
  isSuperAdmin = false,
  canDeleteParticipant = true,
  canMoveTraining = true
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [filterActivity, setFilterActivity] = useState('Semua');
  const [filterJenjang, setFilterJenjang] = useState('Semua');
  const [filterYear, setFilterYear] = useState('Semua');
  const [filterPayment, setFilterPayment] = useState('Semua');
  const [filterStatus, setFilterStatus] = useState('Semua');
  const [filterKwarda, setFilterKwarda] = useState('Semua');
  const [filterGender, setFilterGender] = useState('Semua');
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 25;

  const [detailApp, setDetailApp] = useState<any | null>(null);
  const [confirmDeleteApp, setConfirmDeleteApp] = useState<any | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  // Bulk selection state
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [bulkProgressText, setBulkProgressText] = useState<string | null>(null);
  const [bulkTargetActivityId, setBulkTargetActivityId] = useState('');
  const [confirmBulkDeleteOpen, setConfirmBulkDeleteOpen] = useState(false);
  const selectAllCheckboxRef = useRef<HTMLInputElement | null>(null);

  const resolveMember = (app: any) => resolveTrainingMember(app, memberLookupMap);

  const getJenjangOfApp = (app: any) => {
    const raw = app.jenisPelatihan || app.pelatihanAkanDiikuti || app.tingkatan || '';
    const activities = Array.isArray(settings?.trainingActivities) ? settings.trainingActivities : [];
    const matchedAct = activities.find(
      (a: any) =>
        a &&
        (String(a.id || '') === String(app.activityId || '') ||
          String(a.namaKegiatan || '').toLowerCase().trim() === String(app.pelatihanAkanDiikuti || '').toLowerCase().trim())
    );
    return normalizeTrainingKey(matchedAct?.jenisPelatihan || raw) || 'jati1';
  };

  const getYearOfApp = (app: any): string => {
    const source = String(app.createdAt || app.tanggalDaftar || app.tanggalPelatihan || '');
    const m = source.match(/\b(20\d{2})\b/);
    return m ? m[1] : String(new Date().getFullYear());
  };

  const visibleTrainingApps = useMemo(() => {
    const activeActs = Array.isArray(settings?.trainingActivities)
      ? settings.trainingActivities.filter((a: any) => a && !isLegacySoloOrPlainJayaMelati1Activity(a))
      : [];
    return trainingApps.filter((app) => {
      if (isLegacySoloTrainingParticipant(app)) return false;
      const prog = String(app?.pelatihanAkanDiikuti || '').trim();
      if (isLegacySoloOrPlainJayaMelati1Activity(prog)) {
        const actId = String(app?.activityId || '').trim();
        const loc = String(app?.lokasiPelatihan || app?.lokasi || '').toLowerCase().trim();
        return activeActs.some((a: any) => {
          const aId = String(a.id || '').trim();
          const aLoc = String(a.lokasiPelatihan || a.lokasi || '').toLowerCase().trim();
          return (actId && aId && actId === aId) || (loc && aLoc && (aLoc.includes(loc) || loc.includes(aLoc)));
        });
      }
      return true;
    });
  }, [trainingApps, settings?.trainingActivities]);

  const activityOptions = useMemo(() => {
    const set = new Set<string>();
    (settings?.trainingActivities || []).forEach((a: any) => {
      if (a?.namaKegiatan && !isLegacySoloOrPlainJayaMelati1Activity(a)) {
        set.add(a.namaKegiatan);
      }
    });
    visibleTrainingApps.forEach((app) => {
      if (app.pelatihanAkanDiikuti && !isLegacySoloOrPlainJayaMelati1Activity(app.pelatihanAkanDiikuti)) {
        set.add(app.pelatihanAkanDiikuti);
      }
    });
    return Array.from(set);
  }, [settings?.trainingActivities, visibleTrainingApps]);

  const jenjangOptions = useMemo(() => {
    const list = Array.isArray(settings?.trainingJenjangs) && settings.trainingJenjangs.length > 0
      ? settings.trainingJenjangs
      : DEFAULT_JENJANG_CONFIGS;
    return list;
  }, [settings?.trainingJenjangs]);

  const yearOptions = useMemo(() => {
    const set = new Set<string>();
    visibleTrainingApps.forEach((app) => set.add(getYearOfApp(app)));
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [visibleTrainingApps]);

  const kwardaOptions = useMemo(() => {
    const set = new Set<string>();
    visibleTrainingApps.forEach((app) => {
      const m = resolveMember(app);
      const kw = String(app.asalDaerah || m?.asalKwarda || '').trim();
      if (kw) set.add(kw);
    });
    return Array.from(set).sort();
  }, [visibleTrainingApps, memberLookupMap]);

  const isAppLunas = (app: any) => {
    const p = String(app?.statusPembayaran || '').toLowerCase();
    return p.includes('lunas') && !p.includes('belum');
  };

  const getGenderOfApp = (app: any, member?: any): 'L' | 'P' => {
    const raw = String(app?.jenisKelamin || app?.gender || member?.jenisKelamin || member?.gender || 'L')
      .trim()
      .toLowerCase();
    if (
      raw === 'p' ||
      raw.startsWith('perempuan') ||
      raw.startsWith('putri') ||
      raw.startsWith('wanita') ||
      raw.startsWith('female')
    ) {
      return 'P';
    }
    return 'L';
  };

  const baseScopedApps = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    return visibleTrainingApps.filter((app) => {
      const m = resolveMember(app);
      const nama = String(m?.namaLengkap || app.nama || app.namaLengkap || '').toLowerCase();
      const kta = String(app.noKta || app.nomorKta || app.nbm || m?.noKta || m?.nbm || '').toLowerCase();
      const wa = String(app.noWa || app.noHp || m?.noHp || '').toLowerCase();
      const email = String(app.email || m?.email || '').toLowerCase();
      const kwarda = String(app.asalDaerah || m?.asalKwarda || '').trim();
      const qabilah = String(app.qabilah || m?.qabilah || '').toLowerCase();
      const gender = getGenderOfApp(app, m);

      if (q && !nama.includes(q) && !kta.includes(q) && !wa.includes(q) && !email.includes(q) && !kwarda.toLowerCase().includes(q) && !qabilah.includes(q)) {
        return false;
      }
      if (filterActivity !== 'Semua' && String(app.pelatihanAkanDiikuti || '') !== filterActivity) {
        return false;
      }
      if (filterJenjang !== 'Semua' && getJenjangOfApp(app) !== filterJenjang) {
        return false;
      }
      if (filterYear !== 'Semua' && getYearOfApp(app) !== filterYear) {
        return false;
      }
      if (filterKwarda !== 'Semua' && kwarda !== filterKwarda) return false;
      if (filterGender !== 'Semua' && gender !== filterGender) return false;
      return true;
    });
  }, [visibleTrainingApps, searchQuery, filterActivity, filterJenjang, filterYear, filterKwarda, filterGender, memberLookupMap, settings]);

  const filteredApps = useMemo(() => {
    return baseScopedApps.filter((app) => {
      const lunas = isAppLunas(app);
      if (filterPayment === 'Lunas' && !lunas) return false;
      if (filterPayment === 'Belum Lunas' && lunas) return false;

      const st = String(app.status || 'pending').toLowerCase();
      if (filterStatus !== 'Semua' && st !== filterStatus) return false;
      return true;
    });
  }, [baseScopedApps, filterPayment, filterStatus]);

  const stats = useMemo(() => {
    const total = baseScopedApps.length;
    const approved = baseScopedApps.filter((a) => String(a.status || '').toLowerCase() === 'approved').length;
    const pending = baseScopedApps.filter((a) => !a.status || String(a.status).toLowerCase() === 'pending').length;
    const lunas = baseScopedApps.filter((a) => isAppLunas(a)).length;
    const belumLunas = Math.max(0, total - lunas);
    return { total, approved, pending, lunas, belumLunas };
  }, [baseScopedApps]);

  const totalPages = Math.max(1, Math.ceil(filteredApps.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedRows = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return filteredApps.slice(start, start + pageSize);
  }, [filteredApps, safePage]);

  const handleConfirmDelete = async () => {
    if (!canDeleteParticipant || !confirmDeleteApp) return;
    setBusyId(confirmDeleteApp.id);
    try {
      await onDelete(confirmDeleteApp);
      setSelectedIds(prev => prev.filter(id => id !== String(confirmDeleteApp.id)));
      setConfirmDeleteApp(null);
    } finally {
      setBusyId(null);
    }
  };

  const validSelectedIds = useMemo(() => {
    const existing = new Set(filteredApps.map(a => String(a.id)));
    return selectedIds.filter(id => existing.has(id));
  }, [selectedIds, filteredApps]);

  const selectedApps = useMemo(() => {
    const set = new Set(validSelectedIds);
    return filteredApps.filter(a => set.has(String(a.id)));
  }, [filteredApps, validSelectedIds]);

  const allPageSelected =
    paginatedRows.length > 0 && paginatedRows.every(row => validSelectedIds.includes(String(row.id)));
  const somePageSelected =
    paginatedRows.some(row => validSelectedIds.includes(String(row.id))) && !allPageSelected;
  const allFilteredSelected =
    filteredApps.length > 0 && validSelectedIds.length === filteredApps.length;

  useEffect(() => {
    if (selectAllCheckboxRef.current) {
      selectAllCheckboxRef.current.indeterminate = somePageSelected;
    }
  }, [somePageSelected]);

  const toggleSelectPage = () => {
    const pageIds = paginatedRows.map(r => String(r.id));
    if (allPageSelected) {
      setSelectedIds(prev => prev.filter(id => !pageIds.includes(id)));
    } else {
      setSelectedIds(prev => Array.from(new Set([...prev, ...pageIds])));
    }
  };

  const toggleSelectRow = (id: string) => {
    setSelectedIds(prev => (prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]));
  };

  const availableTrainingActivities = useMemo(() => {
    return Array.isArray(settings?.trainingActivities)
      ? settings.trainingActivities.filter((a: any) => a && (a.id || a.namaKegiatan) && !isLegacySoloOrPlainJayaMelati1Activity(a))
      : [];
  }, [settings?.trainingActivities]);

  const runBulkAction = async (
    label: string,
    fn: (onProgress: (done: number, total: number) => void) => Promise<void>,
    clearSelection = true
  ) => {
    if (selectedApps.length === 0 || bulkBusy) return;
    setBulkBusy(true);
    setBulkProgressText(`${label} (${selectedApps.length} peserta)...`);
    try {
      await fn((done, total) => {
        setBulkProgressText(`${label} (${done}/${total} peserta)...`);
      });
      if (clearSelection) setSelectedIds([]);
    } catch (err) {
      console.error('Bulk training action error:', err);
    } finally {
      setBulkBusy(false);
      setBulkProgressText(null);
    }
  };

  return (
    <div className="space-y-4">
      {/* Interactive KPI Filter Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        {[
          {
            key: 'all',
            label: 'Total Peserta',
            value: stats.total,
            sub: 'Tampilkan semua peserta',
            icon: Users,
            iconClass: 'text-slate-500',
            valueClass: 'text-slate-900',
            activeCardClass: 'bg-slate-50 border-slate-400 ring-2 ring-slate-300/60',
            hoverCardClass: 'hover:border-slate-300 hover:bg-slate-50/50',
            isActive: filterStatus === 'Semua' && filterPayment === 'Semua',
            onClick: () => {
              setFilterStatus('Semua');
              setFilterPayment('Semua');
              setCurrentPage(1);
            }
          },
          {
            key: 'approved',
            label: 'Terverifikasi',
            value: stats.approved,
            sub: 'Aktif mengikuti pelatihan',
            icon: UserCheck,
            iconClass: 'text-emerald-600',
            valueClass: 'text-emerald-700',
            activeCardClass: 'bg-emerald-50/70 border-emerald-500 ring-2 ring-emerald-400/35',
            hoverCardClass: 'hover:border-emerald-300 hover:bg-emerald-50/30',
            isActive: filterStatus === 'approved' && filterPayment === 'Semua',
            onClick: () => {
              const next = filterStatus === 'approved' && filterPayment === 'Semua' ? 'Semua' : 'approved';
              setFilterStatus(next);
              setFilterPayment('Semua');
              setCurrentPage(1);
            }
          },
          {
            key: 'lunas',
            label: 'Pembayaran Lunas',
            value: stats.lunas,
            sub: 'Administrasi terkonfirmasi',
            icon: Wallet,
            iconClass: 'text-teal-600',
            valueClass: 'text-teal-700',
            activeCardClass: 'bg-teal-50/70 border-teal-500 ring-2 ring-teal-400/35',
            hoverCardClass: 'hover:border-teal-300 hover:bg-teal-50/30',
            isActive: filterPayment === 'Lunas' && filterStatus === 'Semua',
            onClick: () => {
              const next = filterPayment === 'Lunas' && filterStatus === 'Semua' ? 'Semua' : 'Lunas';
              setFilterPayment(next);
              setFilterStatus('Semua');
              setCurrentPage(1);
            }
          },
          {
            key: 'belum_lunas',
            label: 'Belum Lunas',
            value: stats.belumLunas,
            sub: 'Menunggu pelunasan biaya',
            icon: AlertTriangle,
            iconClass: 'text-rose-600',
            valueClass: 'text-rose-700',
            activeCardClass: 'bg-rose-50/70 border-rose-500 ring-2 ring-rose-400/35',
            hoverCardClass: 'hover:border-rose-300 hover:bg-rose-50/30',
            isActive: filterPayment === 'Belum Lunas' && filterStatus === 'Semua',
            onClick: () => {
              const next = filterPayment === 'Belum Lunas' && filterStatus === 'Semua' ? 'Semua' : 'Belum Lunas';
              setFilterPayment(next);
              setFilterStatus('Semua');
              setCurrentPage(1);
            }
          },
          {
            key: 'pending',
            label: 'Menunggu Verifikasi',
            value: stats.pending,
            sub: 'Perlu persetujuan admin',
            icon: Clock,
            iconClass: 'text-amber-600',
            valueClass: 'text-amber-700',
            activeCardClass: 'bg-amber-50/70 border-amber-500 ring-2 ring-amber-400/35',
            hoverCardClass: 'hover:border-amber-300 hover:bg-amber-50/30',
            isActive: filterStatus === 'pending' && filterPayment === 'Semua',
            onClick: () => {
              const next = filterStatus === 'pending' && filterPayment === 'Semua' ? 'Semua' : 'pending';
              setFilterStatus(next);
              setFilterPayment('Semua');
              setCurrentPage(1);
            }
          }
        ].map((card) => {
          const Icon = card.icon;
          return (
            <button
              key={card.key}
              type="button"
              aria-pressed={card.isActive}
              onClick={card.onClick}
              title={`Filter: ${card.label}`}
              className={`rounded-xl p-4 border text-left transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 ${
                card.isActive
                  ? `${card.activeCardClass} shadow-sm`
                  : `bg-white border-slate-200 shadow-xs ${card.hoverCardClass}`
              }`}
            >
              <div className="flex items-center justify-between gap-2 text-xs font-medium text-slate-600">
                <span className="truncate">{card.label}</span>
                <Icon size={15} className={`shrink-0 ${card.iconClass}`} />
              </div>
              <div className={`mt-1.5 text-2xl font-bold tabular-nums ${card.valueClass}`}>{card.value}</div>
              <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500 mt-0.5">
                <span className="truncate">{card.sub}</span>
                {card.isActive && (
                  <span className="font-semibold text-emerald-700 shrink-0">Aktif</span>
                )}
              </div>
            </button>
          );
        })}
      </div>

      {/* Action & Filter Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="relative flex-1 min-w-0">
            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setCurrentPage(1);
              }}
              placeholder="Cari nama, Nomor KTA HW Jateng, email, WhatsApp, Kwarda..."
              className="w-full pl-9 pr-9 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setCurrentPage(1);
                }}
                aria-label="Hapus pencarian"
                title="Hapus pencarian"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 rounded-full text-slate-400 hover:text-slate-600 hover:bg-slate-200/70 transition-colors cursor-pointer"
              >
                <X size={14} />
              </button>
            )}
          </div>

          <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onOpenAddModal}
              className="col-span-2 sm:col-span-1 inline-flex items-center justify-center gap-1.5 px-3.5 py-2 min-h-[38px] rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus size={14} /> Tambah Peserta
            </button>
            <button
              type="button"
              onClick={() => onExportExcel(filteredApps)}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 min-h-[38px] rounded-lg bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <FileSpreadsheet size={14} className="text-emerald-700" /> Export Excel
            </button>
            <button
              type="button"
              onClick={() => onExportPdf(filteredApps)}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 min-h-[38px] rounded-lg bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <FileText size={14} className="text-rose-600" /> Export PDF
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-7 gap-2.5 pt-2 border-t border-slate-100">
          <select
            value={filterActivity}
            onChange={(e) => { setFilterActivity(e.target.value); setCurrentPage(1); }}
            className="col-span-2 lg:col-span-1 w-full min-w-0 px-2.5 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-700 font-medium"
          >
            <option value="Semua">Semua Kegiatan</option>
            {activityOptions.map((act) => (
              <option key={act} value={act}>{act}</option>
            ))}
          </select>

          <select
            value={filterJenjang}
            onChange={(e) => { setFilterJenjang(e.target.value); setCurrentPage(1); }}
            className="w-full min-w-0 px-2.5 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-700 font-medium"
          >
            <option value="Semua">Semua Jenjang</option>
            {jenjangOptions.map((j: any) => (
              <option key={j.id} value={j.id}>{j.name} ({j.code})</option>
            ))}
          </select>

          <select
            value={filterYear}
            onChange={(e) => { setFilterYear(e.target.value); setCurrentPage(1); }}
            className="w-full min-w-0 px-2.5 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-700 font-medium"
          >
            <option value="Semua">Semua Tahun</option>
            {yearOptions.map((y) => (
              <option key={y} value={y}>{y}</option>
            ))}
          </select>

          <select
            value={filterPayment}
            onChange={(e) => { setFilterPayment(e.target.value); setCurrentPage(1); }}
            className="w-full min-w-0 px-2.5 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-700 font-medium"
          >
            <option value="Semua">Semua Pembayaran</option>
            <option value="Lunas">Lunas</option>
            <option value="Belum Lunas">Belum Lunas</option>
          </select>

          <select
            value={filterStatus}
            onChange={(e) => { setFilterStatus(e.target.value); setCurrentPage(1); }}
            className="w-full min-w-0 px-2.5 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-700 font-medium"
          >
            <option value="Semua">Semua Status</option>
            <option value="approved">Terverifikasi</option>
            <option value="pending">Menunggu</option>
            <option value="rejected">Ditolak</option>
          </select>

          <select
            value={filterKwarda}
            onChange={(e) => { setFilterKwarda(e.target.value); setCurrentPage(1); }}
            className="w-full min-w-0 px-2.5 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-700 font-medium"
          >
            <option value="Semua">Semua Kwarda</option>
            {kwardaOptions.map((kw) => (
              <option key={kw} value={kw}>{kw}</option>
            ))}
          </select>

          <select
            value={filterGender}
            onChange={(e) => { setFilterGender(e.target.value); setCurrentPage(1); }}
            aria-label="Filter Jenis Kelamin"
            className="w-full min-w-0 px-2.5 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-700 font-medium"
          >
            <option value="Semua">Semua Jenis Kelamin</option>
            <option value="L">Laki-laki</option>
            <option value="P">Perempuan</option>
          </select>
        </div>
      </div>

      {/* Bulk Action Bar */}
      {(validSelectedIds.length > 0 || bulkBusy) && (
        <div className="bg-emerald-50/90 border border-emerald-200 rounded-xl p-3.5 shadow-xs flex flex-col gap-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="px-2.5 py-1 rounded-lg bg-emerald-700 text-white font-bold tabular-nums">
                {validSelectedIds.length} dipilih
              </span>
              {bulkBusy && bulkProgressText ? (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white border border-emerald-200 text-emerald-800 font-semibold tabular-nums">
                  <Loader2 size={13} className="animate-spin text-emerald-700" />
                  {bulkProgressText}
                </span>
              ) : (
                <>
                  {filteredApps.length > paginatedRows.length && !allFilteredSelected && (
                    <button
                      type="button"
                      onClick={() => setSelectedIds(filteredApps.map(a => String(a.id)))}
                      className="text-emerald-800 hover:underline font-semibold cursor-pointer"
                    >
                      Pilih semua {filteredApps.length} hasil filter
                    </button>
                  )}
                  {allFilteredSelected && filteredApps.length > paginatedRows.length && (
                    <span className="text-emerald-800 font-semibold">
                      Semua {filteredApps.length} hasil filter dipilih
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => setSelectedIds([])}
                    className="text-slate-500 hover:text-slate-800 font-semibold cursor-pointer"
                  >
                    Batal Pilih
                  </button>
                </>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                disabled={bulkBusy || selectedApps.length === 0}
                onClick={() =>
                  runBulkAction('Mengaktifkan peserta', async (onProgress) => {
                    if (onBulkUpdateStatus) {
                      await onBulkUpdateStatus(selectedApps, 'approved', onProgress);
                    } else {
                      for (let i = 0; i < selectedApps.length; i++) {
                        await onApprove(selectedApps[i]);
                        onProgress(i + 1, selectedApps.length);
                      }
                    }
                  })
                }
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-[11px] font-bold cursor-pointer disabled:opacity-50"
              >
                <CheckCircle2 size={13} /> Aktifkan / Verifikasi
              </button>
              <button
                type="button"
                disabled={bulkBusy || selectedApps.length === 0}
                onClick={() =>
                  runBulkAction('Mengubah ke Menunggu', async (onProgress) => {
                    if (onBulkUpdateStatus) {
                      await onBulkUpdateStatus(selectedApps, 'pending', onProgress);
                    } else {
                      for (let i = 0; i < selectedApps.length; i++) {
                        await onSetPending(selectedApps[i]);
                        onProgress(i + 1, selectedApps.length);
                      }
                    }
                  })
                }
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-white text-[11px] font-bold cursor-pointer disabled:opacity-50"
              >
                <Clock size={13} /> Menunggu
              </button>
              {onBulkUpdatePayment && (
                <>
                  <button
                    type="button"
                    disabled={bulkBusy || selectedApps.length === 0}
                    onClick={() =>
                      runBulkAction('Menandai Lunas', (onProgress) =>
                        onBulkUpdatePayment(selectedApps, 'Lunas', onProgress)
                      )
                    }
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-[11px] font-bold cursor-pointer disabled:opacity-50"
                  >
                    <Wallet size={13} /> Lunas
                  </button>
                  <button
                    type="button"
                    disabled={bulkBusy || selectedApps.length === 0}
                    onClick={() =>
                      runBulkAction('Menandai Belum Lunas', (onProgress) =>
                        onBulkUpdatePayment(selectedApps, 'Belum Lunas', onProgress)
                      )
                    }
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white border border-amber-300 hover:bg-amber-50 text-amber-800 text-[11px] font-bold cursor-pointer disabled:opacity-50"
                  >
                    Belum Lunas
                  </button>
                </>
              )}
              {canDeleteParticipant && (
                <button
                  type="button"
                  disabled={bulkBusy || selectedApps.length === 0}
                  onClick={() => setConfirmBulkDeleteOpen(true)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-bold cursor-pointer disabled:opacity-50"
                >
                  <Trash2 size={13} /> Hapus ({validSelectedIds.length})
                </button>
              )}
            </div>
          </div>

          {canMoveTraining && onBulkMoveTraining && availableTrainingActivities.length > 1 && (
            <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-emerald-200/70 text-xs">
              <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-900">
                <ArrowRightLeft size={13} /> Pindahkan ke Pelatihan:
              </span>
              <select
                value={bulkTargetActivityId}
                onChange={(e) => setBulkTargetActivityId(e.target.value)}
                disabled={bulkBusy}
                className="px-2.5 py-1.5 bg-white border border-emerald-200 rounded-lg text-xs font-semibold text-slate-800 outline-none max-w-xs"
              >
                <option value="">-- Pilih Pelatihan Tujuan --</option>
                {availableTrainingActivities.map((act: any) => (
                  <option key={act.id || act.namaKegiatan} value={String(act.id || act.namaKegiatan)}>
                    {act.namaKegiatan}
                  </option>
                ))}
              </select>
              <button
                type="button"
                disabled={bulkBusy || !bulkTargetActivityId || selectedApps.length === 0}
                onClick={() => {
                  const targetAct = availableTrainingActivities.find(
                    (a: any) => String(a.id || a.namaKegiatan) === bulkTargetActivityId
                  );
                  if (!targetAct) return;
                  runBulkAction('Memindahkan peserta', async (onProgress) => {
                    await onBulkMoveTraining(selectedApps, targetAct, onProgress);
                    setBulkTargetActivityId('');
                  });
                }}
                className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-bold cursor-pointer disabled:opacity-40"
              >
                {bulkBusy ? 'Memproses...' : 'Pindahkan'}
              </button>
            </div>
          )}
        </div>
      )}

      {/* Data List (Responsive Cards on Mobile/Tablet + Full Table on Desktop) */}
      <div className="bg-white border border-slate-200 rounded-xl shadow-xs overflow-hidden">
        {/* Mobile & Tablet Card View (< xl) */}
        <div className="xl:hidden">
          <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-2 text-xs">
            <label className="inline-flex items-center gap-2 font-semibold text-slate-700 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={allPageSelected}
                onChange={toggleSelectPage}
                disabled={bulkBusy || paginatedRows.length === 0}
                className="w-4 h-4 rounded border-slate-300 text-emerald-700 focus:ring-emerald-600 cursor-pointer accent-emerald-700 disabled:opacity-50"
              />
              <span>Pilih semua di halaman ini ({paginatedRows.length})</span>
            </label>
            <span className="text-[11px] font-medium text-slate-500 tabular-nums">
              {filteredApps.length} peserta
            </span>
          </div>

          {paginatedRows.length === 0 ? (
            <div className="py-10 px-4 text-center text-xs text-slate-500">
              Tidak ada data peserta pelatihan yang sesuai filter.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 sm:p-4 bg-slate-50/40">
              {paginatedRows.map((app, idx) => {
                const rowNumber = (safePage - 1) * pageSize + idx + 1;
                const idn = getUnifiedParticipantIdentity(app, memberLookupMap);
                const photo = idn.photo;
                const displayName = idn.nama;
                const displayKta = idn.noKta;
                const displayWa = idn.noWa;
                const displayEmail = idn.email;
                const displayKwarda = idn.asalDaerah;
                const displayQabilah = idn.qabilah;
                const displayJk = idn.genderShort;
                const statusStr = String(app.status || 'pending').toLowerCase();
                const isLunas = String(app.statusPembayaran || '').toLowerCase().includes('lunas') && !String(app.statusPembayaran || '').toLowerCase().includes('belum');
                const regDate = app.createdAt ? new Date(app.createdAt).toLocaleDateString('id-ID') : (app.tanggalPelatihan || '-');
                const isSelected = validSelectedIds.includes(String(app.id));
                const waHref = displayWa !== '-' ? buildWhatsappUrl(displayWa) : '';
                const targetKey = app.activityId || app.pelatihanAkanDiikuti || getJenjangOfApp(app);
                const preSc = getAppPreTestScore(app, getQuestionsForTarget(settings, targetKey, 'pre_test'));
                const postSc = getAppPostTestScore(app, getQuestionsForTarget(settings, targetKey, 'post_test'));

                return (
                  <div
                    key={app.id}
                    className={`rounded-xl border p-3.5 space-y-3 transition-colors ${
                      isSelected
                        ? 'bg-emerald-50/50 border-emerald-300 shadow-xs'
                        : 'bg-white border-slate-200 shadow-2xs'
                    }`}
                  >
                    {/* Card Meta Row: Checkbox, Row #, Verification Status */}
                    <div className="flex items-start justify-between gap-2">
                      <label className="inline-flex items-center gap-2 cursor-pointer select-none pt-0.5">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => toggleSelectRow(String(app.id))}
                          aria-label={`Pilih ${displayName}`}
                          className="w-4 h-4 rounded border-slate-300 text-emerald-700 focus:ring-emerald-600 cursor-pointer accent-emerald-700 shrink-0"
                        />
                        <span className="text-[11px] font-bold text-slate-500 tabular-nums">#{rowNumber}</span>
                      </label>

                      <div className="shrink-0 text-right space-y-1">
                        <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold whitespace-nowrap ${
                          statusStr === 'approved'
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : statusStr === 'rejected'
                              ? 'bg-rose-50 text-rose-700 border border-rose-200'
                              : 'bg-amber-50 text-amber-800 border border-amber-200'
                        }`}>
                          {statusStr === 'approved' ? 'Terverifikasi' : statusStr === 'rejected' ? 'Ditolak' : 'Menunggu'}
                        </span>
                        {app.statusKelulusan && (
                          <div className="text-[10px] font-medium text-slate-500">{app.statusKelulusan}</div>
                        )}
                      </div>
                    </div>

                    {/* Full-width Identity Row (Full name & KTA never truncated) */}
                    <div className="flex items-start gap-2.5 min-w-0">
                      <div className="w-10 h-10 rounded-full bg-slate-100 border border-slate-200 overflow-hidden shrink-0 flex items-center justify-center text-slate-600 font-bold text-xs">
                        <SmartAvatarImg
                          src={photo}
                          alt={displayName}
                          fallback={displayName.charAt(0).toUpperCase()}
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <h4 className="text-[13px] font-bold text-slate-900 leading-snug break-words">{displayName}</h4>
                        <p className="text-[11px] text-slate-500 tabular-nums mt-0.5 leading-snug break-words">
                          KTA HW Jateng: {displayKta} · {displayJk}
                        </p>
                      </div>
                    </div>

                    {/* Card Details Grid */}
                    <div className="grid grid-cols-2 gap-x-3 gap-y-2 pt-2.5 border-t border-slate-100 text-[11px]">
                      <div className="min-w-0">
                        <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-400 block">Kontak</span>
                        {waHref ? (
                          <a
                            href={waHref}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 font-mono font-semibold text-emerald-700 hover:underline tabular-nums mt-0.5"
                          >
                            <WhatsAppBadgeIcon className="w-3 h-3 text-[#25D366] shrink-0" />
                            <span className="break-all">{displayWa}</span>
                          </a>
                        ) : (
                          <div className="font-mono text-slate-700 tabular-nums mt-0.5 break-all">{displayWa}</div>
                        )}
                        <div className="text-slate-500 break-all leading-snug">{displayEmail}</div>
                      </div>

                      <div className="min-w-0">
                        <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-400 block">Kwarda &amp; Qabilah</span>
                        <div className="font-medium text-slate-800 leading-snug break-words mt-0.5">{displayKwarda}</div>
                        <div className="text-slate-500 leading-snug break-words">{displayQabilah}</div>
                      </div>

                      <div className="col-span-2 flex flex-wrap items-center justify-between gap-2 pt-1">
                        <div className="min-w-0 flex-1">
                          <div className="font-semibold text-slate-900 leading-snug break-words" title={app.pelatihanAkanDiikuti}>
                            {app.pelatihanAkanDiikuti || 'Pelatihan HW'}
                          </div>
                          <div className="text-slate-500 tabular-nums">
                            {getJenjangOfApp(app).toUpperCase()} · {regDate}
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => onTogglePayment(app)}
                          className={`inline-flex items-center justify-center px-2.5 py-1.5 min-h-[34px] rounded-lg text-[11px] font-semibold cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                            isLunas
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100'
                              : 'bg-amber-50 text-amber-800 border border-amber-200 hover:bg-amber-100'
                          }`}
                          title="Klik untuk ubah status pembayaran"
                        >
                          {isLunas ? 'Lunas' : 'Belum Lunas'}
                        </button>
                      </div>

                      {(preSc !== null || postSc !== null) && (
                        <div className="col-span-2">
                          <button
                            type="button"
                            onClick={() => onOpenTestViewer && onOpenTestViewer(app)}
                            className={`inline-flex flex-wrap items-center gap-1.5 text-[10px] font-bold tabular-nums ${
                              onOpenTestViewer ? 'cursor-pointer hover:opacity-85' : 'cursor-default'
                            }`}
                          >
                            {preSc !== null && (
                              <span className="px-2 py-0.5 rounded bg-teal-50 text-teal-800 border border-teal-200">
                                Pre: {preSc}
                              </span>
                            )}
                            {postSc !== null && (
                              <span className="px-2 py-0.5 rounded bg-blue-50 text-blue-800 border border-blue-200">
                                Post: {postSc}
                              </span>
                            )}
                          </button>
                        </div>
                      )}
                    </div>

                    {/* Card Responsive Actions */}
                    <div className="pt-2.5 border-t border-slate-100 space-y-2">
                      {isSuperAdmin && onOpenParticipantDashboard && (
                        <button
                          type="button"
                          onClick={() => onOpenParticipantDashboard(app)}
                          className="w-full min-h-[40px] inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer shadow-2xs"
                        >
                          <LogIn size={14} />
                          <span>Masuk Dasbor Pelatihan</span>
                        </button>
                      )}

                      <div className="grid grid-cols-3 gap-1.5">
                        <button
                          type="button"
                          onClick={() => setDetailApp(app)}
                          className="min-h-[38px] inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200/80 text-[11px] font-semibold whitespace-nowrap cursor-pointer transition-colors"
                        >
                          <Eye size={13} className="shrink-0" />
                          <span>Detail</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onOpenEditModal(app)}
                          className="min-h-[38px] inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg bg-slate-50 hover:bg-teal-50 text-slate-700 hover:text-teal-800 border border-slate-200/80 text-[11px] font-semibold whitespace-nowrap cursor-pointer transition-colors"
                        >
                          <Edit2 size={13} className="shrink-0" />
                          <span>Edit</span>
                        </button>
                        {statusStr !== 'approved' ? (
                          <button
                            type="button"
                            onClick={() => onApprove(app)}
                            className="min-h-[38px] inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200/80 text-[11px] font-semibold whitespace-nowrap cursor-pointer transition-colors"
                          >
                            <CheckCircle2 size={13} className="shrink-0" />
                            <span>Verifikasi</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => onSetPending(app)}
                            className="min-h-[38px] inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200/80 text-[11px] font-semibold whitespace-nowrap cursor-pointer transition-colors"
                          >
                            <Clock size={13} className="shrink-0" />
                            <span>Menunggu</span>
                          </button>
                        )}
                        {statusStr !== 'rejected' && (
                          <button
                            type="button"
                            onClick={() => onReject(app)}
                            className="min-h-[38px] inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg bg-rose-50/70 hover:bg-rose-100 text-rose-700 border border-rose-200/70 text-[11px] font-semibold whitespace-nowrap cursor-pointer transition-colors"
                          >
                            <XCircle size={13} className="shrink-0" />
                            <span>Tolak</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onSendWaTagihan(app)}
                          className="min-h-[38px] inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg bg-emerald-50/70 hover:bg-emerald-100 text-emerald-800 border border-emerald-200/70 text-[11px] font-semibold whitespace-nowrap cursor-pointer transition-colors"
                        >
                          <MessageCircle size={13} className="shrink-0" />
                          <span>WhatsApp</span>
                        </button>
                        {canDeleteParticipant && (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteApp(app)}
                            className="min-h-[38px] inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg bg-rose-50/70 hover:bg-rose-100 text-rose-700 border border-rose-200/70 text-[11px] font-semibold whitespace-nowrap cursor-pointer transition-colors"
                          >
                            <Trash2 size={13} className="shrink-0" />
                            <span>Hapus</span>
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

        {/* Desktop Table View (>= xl) */}
        <div className="hidden xl:block overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-600 uppercase tracking-wider">
                <th className="py-3 pl-3 pr-1.5 w-8">
                  <input
                    ref={selectAllCheckboxRef}
                    type="checkbox"
                    checked={allPageSelected}
                    onChange={toggleSelectPage}
                    disabled={bulkBusy || paginatedRows.length === 0}
                    aria-label="Pilih semua peserta pelatihan di halaman ini"
                    className="w-4 h-4 rounded border-slate-300 text-emerald-700 focus:ring-emerald-600 cursor-pointer accent-emerald-700 disabled:opacity-50"
                  />
                </th>
                <th className="py-3 px-1.5 w-8 text-center">No</th>
                <th className="py-3 px-2.5">Peserta</th>
                <th className="py-3 px-2.5">Kontak</th>
                <th className="py-3 px-2.5">Kwarda &amp; Qabilah</th>
                <th className="py-3 px-2.5">Pelatihan &amp; Jenjang</th>
                <th className="py-3 px-2">Pembayaran</th>
                <th className="py-3 px-2">Status</th>
                <th className="py-3 pl-2 pr-3 text-right w-[184px]">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {paginatedRows.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-10 text-center text-slate-500">
                    Tidak ada data peserta pelatihan yang sesuai filter.
                  </td>
                </tr>
              ) : (
                paginatedRows.map((app, idx) => {
                  const rowNumber = (safePage - 1) * pageSize + idx + 1;
                  const idn = getUnifiedParticipantIdentity(app, memberLookupMap);
                  const photo = idn.photo;
                  const displayName = idn.nama;
                  const displayKta = idn.noKta;
                  const displayWa = idn.noWa;
                  const displayEmail = idn.email;
                  const displayKwarda = idn.asalDaerah;
                  const displayQabilah = idn.qabilah;
                  const displayJk = idn.genderShort;
                  const statusStr = String(app.status || 'pending').toLowerCase();
                  const isLunas = String(app.statusPembayaran || '').toLowerCase().includes('lunas') && !String(app.statusPembayaran || '').toLowerCase().includes('belum');
                  const regDate = app.createdAt ? new Date(app.createdAt).toLocaleDateString('id-ID') : (app.tanggalPelatihan || '-');
                  const isSelected = validSelectedIds.includes(String(app.id));

                  return (
                    <tr key={app.id} className={`${isSelected ? 'bg-emerald-50/50' : 'hover:bg-slate-50/70'} transition-colors`}>
                      <td className="py-2.5 pl-3 pr-1.5">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => toggleSelectRow(String(app.id))}
                          aria-label={`Pilih ${displayName}`}
                          className="w-4 h-4 rounded border-slate-300 text-emerald-700 focus:ring-emerald-600 cursor-pointer accent-emerald-700"
                        />
                      </td>
                      <td className="py-2.5 px-1.5 text-center font-semibold text-slate-500 tabular-nums">
                        {rowNumber}
                      </td>
                      <td className="py-2.5 px-2.5">
                        <div className="flex items-start gap-2.5">
                          <div className="w-8 h-8 rounded-full bg-slate-100 border border-slate-200 overflow-hidden shrink-0 flex items-center justify-center text-slate-600 font-bold text-xs mt-0.5">
                            <SmartAvatarImg
                              src={photo}
                              alt={displayName}
                              fallback={displayName.charAt(0).toUpperCase()}
                            />
                          </div>
                          <div className="min-w-[175px] max-w-[270px]">
                            <div className="font-semibold text-slate-900 leading-snug break-words">{displayName}</div>
                            <div className="text-[11px] text-slate-500 tabular-nums leading-snug break-words mt-0.5">
                              KTA: {displayKta} · {displayJk}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="py-2.5 px-2.5">
                        <div className="max-w-[140px] 2xl:max-w-[175px]">
                          {(() => {
                            const waHref = displayWa !== '-' ? buildWhatsappUrl(displayWa) : '';
                            return waHref ? (
                              <a
                                href={waHref}
                                target="_blank"
                                rel="noopener noreferrer"
                                title={`Chat WhatsApp ${displayName} (${displayWa})`}
                                className="inline-flex items-center gap-1 font-mono text-[11px] font-semibold text-emerald-700 hover:text-emerald-800 hover:underline tabular-nums max-w-full"
                              >
                                <WhatsAppBadgeIcon className="w-3.5 h-3.5 text-[#25D366] shrink-0" />
                                <span className="truncate">{displayWa}</span>
                              </a>
                            ) : (
                              <div className="font-mono text-[11px] text-slate-800 tabular-nums truncate">{displayWa}</div>
                            );
                          })()}
                          <div className="text-[11px] text-slate-500 truncate" title={displayEmail}>{displayEmail}</div>
                        </div>
                      </td>
                      <td className="py-2.5 px-2.5">
                        <div className="max-w-[125px] 2xl:max-w-[160px]">
                          <div className="font-medium text-slate-800 truncate" title={displayKwarda}>{displayKwarda}</div>
                          <div className="text-[11px] text-slate-500 truncate" title={displayQabilah}>{displayQabilah}</div>
                        </div>
                      </td>
                      <td className="py-2.5 px-2.5">
                        <div className="max-w-[155px] 2xl:max-w-[200px]">
                          <div className="font-medium text-slate-900 truncate" title={app.pelatihanAkanDiikuti}>
                            {app.pelatihanAkanDiikuti || 'Pelatihan HW'}
                          </div>
                          <div className="text-[11px] text-slate-500 tabular-nums truncate">
                            {getJenjangOfApp(app).toUpperCase()} · {regDate}
                          </div>
                          {(() => {
                            const targetKey = app.activityId || app.pelatihanAkanDiikuti || getJenjangOfApp(app);
                            const preSc = getAppPreTestScore(app, getQuestionsForTarget(settings, targetKey, 'pre_test'));
                            const postSc = getAppPostTestScore(app, getQuestionsForTarget(settings, targetKey, 'post_test'));
                            if (preSc === null && postSc === null) return null;
                            return (
                              <button
                                type="button"
                                onClick={() => onOpenTestViewer && onOpenTestViewer(app)}
                                title="Klik untuk melihat detail lembar jawaban Pre Test & Post Test"
                                className={`mt-1 inline-flex flex-wrap items-center gap-1 text-[10px] font-bold tabular-nums ${
                                  onOpenTestViewer ? 'cursor-pointer hover:opacity-85' : 'cursor-default'
                                }`}
                              >
                                {preSc !== null && (
                                  <span className="px-1.5 py-0.5 rounded bg-teal-50 text-teal-800 border border-teal-200">
                                    Pre: {preSc}
                                  </span>
                                )}
                                {postSc !== null && (
                                  <span className="px-1.5 py-0.5 rounded bg-blue-50 text-blue-800 border border-blue-200">
                                    Post: {postSc}
                                  </span>
                                )}
                              </button>
                            );
                          })()}
                        </div>
                      </td>
                      <td className="py-2.5 px-2">
                        <button
                          type="button"
                          onClick={() => onTogglePayment(app)}
                          className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-semibold cursor-pointer transition-colors whitespace-nowrap ${
                            isLunas
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100'
                              : 'bg-amber-50 text-amber-800 border border-amber-200 hover:bg-amber-100'
                          }`}
                          title="Klik untuk ubah status pembayaran"
                        >
                          {isLunas ? 'Lunas' : 'Belum Lunas'}
                        </button>
                      </td>
                      <td className="py-2.5 px-2">
                        <div className="space-y-0.5">
                          <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold whitespace-nowrap ${
                            statusStr === 'approved'
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : statusStr === 'rejected'
                                ? 'bg-rose-50 text-rose-700 border border-rose-200'
                                : 'bg-amber-50 text-amber-800 border border-amber-200'
                          }`}>
                            {statusStr === 'approved' ? 'Terverifikasi' : statusStr === 'rejected' ? 'Ditolak' : 'Menunggu'}
                          </span>
                          {app.statusKelulusan && (
                            <div className="text-[10.5px] font-medium text-slate-500 whitespace-nowrap">{app.statusKelulusan}</div>
                          )}
                        </div>
                      </td>
                      <td className="py-2.5 pl-2 pr-3">
                        <div className="flex flex-col items-end gap-1.5">
                          {isSuperAdmin && onOpenParticipantDashboard && (
                            <button
                              type="button"
                              onClick={() => onOpenParticipantDashboard(app)}
                              className="w-full max-w-[168px] inline-flex items-center justify-center gap-1.5 px-2.5 py-1 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200/80 text-[11px] font-semibold whitespace-nowrap cursor-pointer transition-colors"
                              title="Masuk ke Dasbor Pelatihan Peserta (Khusus Super Admin)"
                            >
                              <LogIn size={12} className="shrink-0" />
                              <span>Masuk Dasbor</span>
                            </button>
                          )}
                          <div className="inline-flex items-center gap-0.5 bg-slate-50 border border-slate-200/80 rounded-lg p-0.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => setDetailApp(app)}
                              className="w-[26px] h-[26px] flex items-center justify-center rounded-md text-slate-600 hover:text-slate-900 hover:bg-white cursor-pointer transition-colors"
                              title="Detail Peserta"
                            >
                              <Eye size={13} />
                            </button>
                            <button
                              type="button"
                              onClick={() => onOpenEditModal(app)}
                              className="w-[26px] h-[26px] flex items-center justify-center rounded-md text-slate-600 hover:text-teal-700 hover:bg-white cursor-pointer transition-colors"
                              title="Edit Pendaftaran"
                            >
                              <Edit2 size={13} />
                            </button>
                            {statusStr !== 'approved' ? (
                              <button
                                type="button"
                                onClick={() => onApprove(app)}
                                className="w-[26px] h-[26px] flex items-center justify-center rounded-md text-emerald-700 hover:bg-white cursor-pointer transition-colors"
                                title="Setujui & Verifikasi"
                              >
                                <CheckCircle2 size={13} />
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => onSetPending(app)}
                                className="w-[26px] h-[26px] flex items-center justify-center rounded-md text-amber-600 hover:bg-white cursor-pointer transition-colors"
                                title="Kembalikan ke Menunggu"
                              >
                                <Clock size={13} />
                              </button>
                            )}
                            {statusStr !== 'rejected' && (
                              <button
                                type="button"
                                onClick={() => onReject(app)}
                                className="w-[26px] h-[26px] flex items-center justify-center rounded-md text-rose-600 hover:bg-white cursor-pointer transition-colors"
                                title="Tolak Pendaftaran"
                              >
                                <XCircle size={13} />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => onSendWaTagihan(app)}
                              className="w-[26px] h-[26px] flex items-center justify-center rounded-md text-emerald-700 hover:bg-white cursor-pointer transition-colors"
                              title="Kirim WhatsApp Tagihan / Info"
                            >
                              <MessageCircle size={13} />
                            </button>
                            {canDeleteParticipant && (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteApp(app)}
                                className="w-[26px] h-[26px] flex items-center justify-center rounded-md text-rose-600 hover:bg-white cursor-pointer transition-colors"
                                title="Hapus Pendaftaran Pelatihan"
                              >
                                <Trash2 size={13} />
                              </button>
                            )}
                          </div>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="px-4 py-3 border-t border-slate-100 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-600">
            <span className="tabular-nums">
              Menampilkan {paginatedRows.length} dari {filteredApps.length} peserta
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={currentPage <= 1}
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                className="px-3 py-1.5 min-h-[34px] rounded-lg border border-slate-200 bg-white disabled:opacity-40 cursor-pointer whitespace-nowrap"
              >
                Sebelumnya
              </button>
              <span className="px-2 font-semibold tabular-nums whitespace-nowrap">
                {currentPage} / {totalPages}
              </span>
              <button
                type="button"
                disabled={currentPage >= totalPages}
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                className="px-3 py-1.5 min-h-[34px] rounded-lg border border-slate-200 bg-white disabled:opacity-40 cursor-pointer whitespace-nowrap"
              >
                Berikutnya
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Modal Detail Peserta */}
      {detailApp && (() => {
        const m = resolveMember(detailApp);
        return (
          <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl max-w-xl w-full border border-slate-200 shadow-xl overflow-hidden text-left">
              <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Detail Peserta Pelatihan</h3>
                  <p className="text-xs text-slate-500">Data tersinkronisasi dengan master database Anggota</p>
                </div>
                <button
                  type="button"
                  onClick={() => setDetailApp(null)}
                  className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
                >
                  <X size={16} />
                </button>
              </div>
              <div className="p-5 space-y-4 max-h-[75vh] overflow-y-auto text-xs">
                <div className="flex items-center gap-4 pb-4 border-b border-slate-100">
                  <div className="w-14 h-14 rounded-full bg-slate-100 border border-slate-200 overflow-hidden shrink-0 flex items-center justify-center text-lg font-bold text-slate-600">
                    <SmartAvatarImg
                      src={detailApp.photo || m?.photo}
                      alt={m?.namaLengkap || detailApp.nama || 'Peserta'}
                      fallback={(m?.namaLengkap || detailApp.nama || 'P').charAt(0)}
                    />
                  </div>
                  <div>
                    <div className="text-base font-bold text-slate-900">{m?.namaLengkap || detailApp.nama || '-'}</div>
                    <div className="text-slate-500 mt-0.5">
                      KTA HW Jateng: <span className="font-mono text-slate-800">{detailApp.noKta || detailApp.nomorKta || detailApp.nbm || m?.noKta || m?.nbm || '-'}</span> · {(detailApp.jenisKelamin || m?.jenisKelamin) === 'P' ? 'Putri' : 'Putra'}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <div className="text-slate-400 font-semibold uppercase text-[10px]">Email</div>
                    <div className="text-slate-800 font-medium mt-0.5">{detailApp.email || m?.email || '-'}</div>
                  </div>
                  <div>
                    <div className="text-slate-400 font-semibold uppercase text-[10px]">WhatsApp</div>
                    {(() => {
                      const rawWa = detailApp.noWa || detailApp.noHp || m?.noHp || '-';
                      const waHref = rawWa !== '-' ? buildWhatsappUrl(rawWa) : '';
                      return waHref ? (
                        <a
                          href={waHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 text-emerald-700 hover:text-emerald-800 hover:underline font-mono font-semibold mt-0.5"
                        >
                          <WhatsAppBadgeIcon className="w-3.5 h-3.5 text-[#25D366] shrink-0" />
                          <span>{rawWa}</span>
                        </a>
                      ) : (
                        <div className="text-slate-800 font-mono mt-0.5">{rawWa}</div>
                      );
                    })()}
                  </div>
                  <div>
                    <div className="text-slate-400 font-semibold uppercase text-[10px]">Asal Kwarda</div>
                    <div className="text-slate-800 font-medium mt-0.5">{detailApp.asalDaerah || m?.asalKwarda || '-'}</div>
                  </div>
                  <div>
                    <div className="text-slate-400 font-semibold uppercase text-[10px]">Qabilah / Pangkalan</div>
                    <div className="text-slate-800 font-medium mt-0.5">{detailApp.qabilah || m?.qabilah || '-'}</div>
                  </div>
                  <div>
                    <div className="text-slate-400 font-semibold uppercase text-[10px]">Pelatihan Diikuti</div>
                    <div className="text-slate-800 font-semibold mt-0.5">{detailApp.pelatihanAkanDiikuti || '-'}</div>
                  </div>
                  <div>
                    <div className="text-slate-400 font-semibold uppercase text-[10px]">Lokasi &amp; Jadwal</div>
                    <div className="text-slate-800 mt-0.5">{detailApp.lokasiPelatihan || '-'} · {detailApp.tanggalPelatihan || '-'}</div>
                  </div>
                  <div>
                    <div className="text-slate-400 font-semibold uppercase text-[10px]">Biaya &amp; Pembayaran</div>
                    <div className="text-slate-800 font-medium mt-0.5">{detailApp.biayaPelatihan || '-'} ({detailApp.statusPembayaran || 'Belum Lunas'})</div>
                  </div>
                  <div>
                    <div className="text-slate-400 font-semibold uppercase text-[10px]">Status &amp; Kelulusan</div>
                    <div className="text-slate-800 font-medium mt-0.5">{detailApp.status || 'pending'} · {detailApp.statusKelulusan || 'Proses Pelatihan'}</div>
                  </div>
                </div>
              </div>
              <div className="px-5 py-3 bg-slate-50 border-t border-slate-100 flex flex-wrap items-center justify-end gap-2">
                {isSuperAdmin && onOpenParticipantDashboard && (
                  <button
                    type="button"
                    onClick={() => {
                      const target = detailApp;
                      setDetailApp(null);
                      onOpenParticipantDashboard(target);
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
                  >
                    <LogIn size={14} />
                    <span>Masuk Dasbor Pelatihan</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    const target = detailApp;
                    setDetailApp(null);
                    onOpenEditModal(target);
                  }}
                  className="px-3.5 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
                >
                  Edit Pendaftaran
                </button>
                <button
                  type="button"
                  onClick={() => setDetailApp(null)}
                  className="px-3.5 py-2 rounded-lg bg-white border border-slate-200 text-slate-700 text-xs font-semibold cursor-pointer whitespace-nowrap"
                >
                  Tutup
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Delete Confirmation Modal */}
      {canDeleteParticipant && confirmDeleteApp && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full border border-slate-200 shadow-xl p-5 space-y-4 text-left">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
                <AlertTriangle size={20} />
              </div>
              <div>
                <h4 className="text-sm font-bold text-slate-900">Hapus Pendaftaran Pelatihan?</h4>
                <p className="text-xs text-slate-600 mt-1">
                  Pendaftaran atas nama <span className="font-semibold text-slate-900">{confirmDeleteApp.nama || confirmDeleteApp.namaLengkap}</span> pada kegiatan <span className="font-semibold">{confirmDeleteApp.pelatihanAkanDiikuti}</span> akan dihapus. Data akun utama di menu Anggota tetap aman.
                </p>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={!!busyId}
                onClick={() => setConfirmDeleteApp(null)}
                className="px-3.5 py-2 rounded-lg border border-slate-200 bg-white text-slate-700 text-xs font-semibold cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={!!busyId}
                onClick={handleConfirmDelete}
                className="px-3.5 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold cursor-pointer"
              >
                {busyId ? 'Menghapus...' : 'Ya, Hapus'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Bulk Delete Confirmation Modal */}
      {canDeleteParticipant && confirmBulkDeleteOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full border border-slate-200 shadow-xl p-5 space-y-4 text-left">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
                <AlertTriangle size={20} />
              </div>
              <div>
                <h4 className="text-sm font-bold text-slate-900">Hapus {validSelectedIds.length} Peserta Pelatihan?</h4>
                <p className="text-xs text-slate-600 mt-1">
                  Sebanyak <span className="font-bold text-slate-900">{validSelectedIds.length} data pendaftaran pelatihan</span> yang dipilih akan dihapus dari daftar pelatihan dan Spreadsheet. Data akun utama di menu Anggota tetap aman.
                </p>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={bulkBusy}
                onClick={() => setConfirmBulkDeleteOpen(false)}
                className="px-3.5 py-2 rounded-lg border border-slate-200 bg-white text-slate-700 text-xs font-semibold cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={bulkBusy}
                onClick={() =>
                  runBulkAction('Menghapus peserta', async (onProgress) => {
                    if (onBulkDelete) {
                      await onBulkDelete(selectedApps, onProgress);
                    } else {
                      for (let i = 0; i < selectedApps.length; i++) {
                        await onDelete(selectedApps[i]);
                        onProgress(i + 1, selectedApps.length);
                      }
                    }
                    setConfirmBulkDeleteOpen(false);
                  })
                }
                className="px-3.5 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
              >
                {bulkBusy ? (bulkProgressText || 'Menghapus...') : `Ya, Hapus ${validSelectedIds.length} Peserta`}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
