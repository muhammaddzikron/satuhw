import React, { useState, useMemo, useEffect, useRef } from 'react';
import {
  Search, FileSpreadsheet, FileText, CheckCircle2, Eye, X, CalendarCheck2, AlertCircle, RefreshCw,
  BookOpen, Plus, Trash2, Save, RotateCcw, ChevronDown, ChevronUp, ArrowUp, ArrowDown, Loader2
} from 'lucide-react';
import {
  DEFAULT_JENJANG_CONFIGS,
  resolveJenjangKey,
  resolveProgramAndCurriculum,
  buildSyncedCurriculaMap
} from '../../data/trainingData';
import {
  getAttendanceStatsForApp,
  normalizeTrainingKey,
  isLegacySoloOrPlainJayaMelati1Activity,
  isLegacySoloTrainingParticipant,
  getUnifiedParticipantIdentity,
  extractAttendanceStatus
} from '../../utils/trainingUtils';
import {
  exportAttendanceSummaryExcel,
  exportAttendanceSummaryPdf,
  exportParticipantAttendanceDetailExcel,
  exportParticipantAttendanceDetailPdf
} from '../../utils/trainingReportExport';
import { TrainingCurriculumItem } from '../../types';

interface RekapPresensiPanelProps {
  trainingApps: any[];
  memberLookupMap: Map<string, any>;
  settings: any;
  onUpdateAttendance: (
    app: any,
    sessionId: string,
    newStatus: 'hadir' | 'izin' | 'absen' | null,
    note?: string
  ) => Promise<void>;
  onSaveSettings?: (updatedSettings: any) => Promise<void>;
  onRefreshLive?: () => Promise<void>;
  onExportExcel?: (rows: any[], levelLabel: string) => void;
  onExportPdf?: (rows: any[], levelLabel: string) => void;
  showToast?: (type: 'success' | 'error' | 'info', msg: string) => void;
}

export const RekapPresensiPanel: React.FC<RekapPresensiPanelProps> = ({
  trainingApps,
  memberLookupMap,
  settings,
  onUpdateAttendance,
  onSaveSettings,
  onRefreshLive,
  showToast
}) => {
  const jenjangList = useMemo(() => {
    return Array.isArray(settings?.trainingJenjangs) && settings.trainingJenjangs.length > 0
      ? settings.trainingJenjangs
      : DEFAULT_JENJANG_CONFIGS;
  }, [settings?.trainingJenjangs]);

  const [selectedJenjang, setSelectedJenjang] = useState<string>('semua');
  const [selectedActivity, setSelectedActivity] = useState<string>('Semua');
  const [statusFilter, setStatusFilter] = useState<'Semua' | 'memenuhi' | 'kurang'>('Semua');
  const [searchQuery, setSearchQuery] = useState('');
  const [detailAppId, setDetailAppId] = useState<string | null>(null);
  const [updatingSessionKey, setUpdatingSessionKey] = useState<string | null>(null);
  const [isRefreshingLive, setIsRefreshingLive] = useState(false);

  // State for Daftar & Custom Nama Materi Presensi
  const [showMateriManager, setShowMateriManager] = useState(true);
  const [materiTargetKey, setMateriTargetKey] = useState<string>('');
  const [draftSessions, setDraftSessions] = useState<TrainingCurriculumItem[]>([]);
  const [isMateriDirty, setIsMateriDirty] = useState(false);
  const [isSavingMateri, setIsSavingMateri] = useState(false);
  const [newMateriTitle, setNewMateriTitle] = useState('');
  const [newMateriDesc, setNewMateriDesc] = useState('');
  const [materiSearchQuery, setMateriSearchQuery] = useState('');

  const allValidActivities = useMemo(() => {
    return (Array.isArray(settings?.trainingActivities) ? settings.trainingActivities : [])
      .filter((a: any) => a && a.namaKegiatan && !isLegacySoloOrPlainJayaMelati1Activity(a));
  }, [settings?.trainingActivities]);

  const activitiesForJenjang = useMemo(() => {
    if (selectedJenjang === 'semua') return allValidActivities;
    return allValidActivities.filter((a: any) => {
      const key = resolveJenjangKey(a.jenisPelatihan || a.namaKegiatan, allValidActivities);
      return key === selectedJenjang;
    });
  }, [allValidActivities, selectedJenjang]);

  const materiTargetOptions = useMemo(() => {
    const options: { key: string; label: string; group: 'program' | 'jenjang' }[] = [];
    allValidActivities.forEach((a: any) => {
      const key = String(a.id || a.namaKegiatan).trim();
      if (key) {
        options.push({
          key,
          label: `Program: ${a.namaKegiatan}`,
          group: 'program'
        });
      }
    });
    jenjangList.forEach((j: any) => {
      const normId = normalizeTrainingKey(j.id || j.code || j.name) || j.id;
      if (normId) {
        options.push({
          key: normId,
          label: `Jenjang: ${j.name} (${j.code})`,
          group: 'jenjang'
        });
      }
    });
    return options;
  }, [allValidActivities, jenjangList]);

  const effectiveMateriTargetKey = useMemo(() => {
    if (materiTargetKey && materiTargetOptions.some((o) => o.key === materiTargetKey)) {
      return materiTargetKey;
    }
    if (selectedActivity !== 'Semua') {
      const matchedAct = allValidActivities.find((a: any) => String(a.namaKegiatan) === selectedActivity);
      if (matchedAct?.id) return String(matchedAct.id);
      return selectedActivity;
    }
    if (selectedJenjang !== 'semua') {
      return selectedJenjang;
    }
    if (allValidActivities.length > 0 && allValidActivities[0]?.id) {
      return String(allValidActivities[0].id);
    }
    return 'jati1';
  }, [materiTargetKey, materiTargetOptions, selectedActivity, selectedJenjang, allValidActivities]);

  const resolvedMateriCurriculum = useMemo(
    () => resolveProgramAndCurriculum(settings, effectiveMateriTargetKey),
    [settings, effectiveMateriTargetKey]
  );

  // Sync target selector automatically when user changes top activity/jenjang filter (if no unsaved edits)
  useEffect(() => {
    if (isMateriDirty) return;
    if (selectedActivity !== 'Semua') {
      const matchedAct = allValidActivities.find((a: any) => String(a.namaKegiatan) === selectedActivity);
      if (matchedAct?.id) {
        setMateriTargetKey(String(matchedAct.id));
      }
    } else if (selectedJenjang !== 'semua') {
      setMateriTargetKey(selectedJenjang);
    }
  }, [selectedActivity, selectedJenjang, allValidActivities, isMateriDirty]);

  const lastLoadedTargetKeyRef = useRef<string>('');
  const isMateriDirtyRef = useRef<boolean>(false);

  useEffect(() => {
    isMateriDirtyRef.current = isMateriDirty;
  }, [isMateriDirty]);

  // Load current curriculum sessions into editable draft whenever target or saved settings change
  // Preserve unsaved edits if settings refresh in the background on the same target
  useEffect(() => {
    if (lastLoadedTargetKeyRef.current === effectiveMateriTargetKey && isMateriDirtyRef.current) {
      return;
    }
    lastLoadedTargetKeyRef.current = effectiveMateriTargetKey;
    setDraftSessions(
      resolvedMateriCurriculum.sessions.map((s, idx) => ({
        id: s.id || `Sesi ${idx + 1}`,
        code: s.code || `S${idx + 1}`,
        title: s.title || `Materi ${idx + 1}`,
        description: s.description || '',
        materiUrl: s.materiUrl || '',
        durationMinutes: Number(s.durationMinutes) || 60,
        required: s.required !== false
      }))
    );
    setIsMateriDirty(false);
  }, [effectiveMateriTargetKey, resolvedMateriCurriculum.sessions]);

  const activeCurriculum = useMemo(() => {
    const targetInput =
      selectedActivity !== 'Semua'
        ? selectedActivity
        : selectedJenjang === 'semua'
          ? 'jati1'
          : selectedJenjang;
    return resolveProgramAndCurriculum(settings, targetInput);
  }, [settings, selectedJenjang, selectedActivity]);

  const approvedParticipants = useMemo(() => {
    const acts = (Array.isArray(settings?.trainingActivities) ? settings.trainingActivities : [])
      .filter((a: any) => a && !isLegacySoloOrPlainJayaMelati1Activity(a));
    const q = searchQuery.toLowerCase().trim();

    return trainingApps
      .filter((app) => {
        if (isLegacySoloTrainingParticipant(app)) return false;
        const st = String(app.status || '').toLowerCase();
        if (st !== 'approved' && st !== 'aktif' && st !== 'terverifikasi' && st !== 'disetujui') return false;

        if (selectedJenjang !== 'semua') {
          const appJenjang = resolveJenjangKey(
            app.jenisPelatihan || app.pelatihanAkanDiikuti || app.tingkatan || app.activityId,
            acts
          );
          if (appJenjang !== selectedJenjang) return false;
        }

        if (selectedActivity !== 'Semua' && String(app.pelatihanAkanDiikuti || '') !== selectedActivity) {
          return false;
        }

        if (q) {
          const idn = getUnifiedParticipantIdentity(app, memberLookupMap);
          const matchAny =
            idn.nama.toLowerCase().includes(q) ||
            idn.noKta.toLowerCase().includes(q) ||
            idn.noWa.toLowerCase().includes(q) ||
            idn.email.toLowerCase().includes(q) ||
            idn.asalDaerah.toLowerCase().includes(q) ||
            idn.qabilah.toLowerCase().includes(q) ||
            idn.programPelatihan.toLowerCase().includes(q);
          if (!matchAny) return false;
        }
        return true;
      })
      .map((app) => {
        const rowCurriculum = resolveProgramAndCurriculum(
          settings,
          app.activityId || app.pelatihanAkanDiikuti || app.jenisPelatihan || app.tingkatan || 'jati1'
        );
        const stats = getAttendanceStatsForApp(app, rowCurriculum.sessions);
        const meetsMin = stats.percentage >= rowCurriculum.minAttendancePercent;
        return {
          app,
          curriculum: rowCurriculum,
          stats,
          meetsMin
        };
      })
      .filter((row) => {
        if (statusFilter === 'memenuhi') return row.meetsMin;
        if (statusFilter === 'kurang') return !row.meetsMin;
        return true;
      });
  }, [trainingApps, settings, selectedJenjang, selectedActivity, searchQuery, statusFilter, memberLookupMap]);

  const summaryKpi = useMemo(() => {
    const total = approvedParticipants.length;
    const avgPct = total > 0
      ? Math.round(approvedParticipants.reduce((acc, r) => acc + r.stats.percentage, 0) / total)
      : 0;
    const meetingReq = approvedParticipants.filter((r) => r.meetsMin).length;
    return {
      total,
      avgPct,
      meetingReq,
      needAttention: Math.max(0, total - meetingReq)
    };
  }, [approvedParticipants]);

  const detailRow = useMemo(() => {
    if (!detailAppId) return null;
    return approvedParticipants.find((r) => String(r.app.id) === String(detailAppId)) || null;
  }, [approvedParticipants, detailAppId]);

  const handleToggleSessionStatus = async (
    app: any,
    sessionId: string,
    newStatus: 'hadir' | 'izin' | 'absen' | null
  ) => {
    const key = `${app.id}:${sessionId}`;
    setUpdatingSessionKey(key);
    try {
      await onUpdateAttendance(app, sessionId, newStatus);
    } finally {
      setUpdatingSessionKey(null);
    }
  };

  // Count how many active participants have recorded 'hadir' for each session ID
  const sessionHadirCountMap = useMemo(() => {
    const counts = new Map<string, number>();
    approvedParticipants.forEach(({ app }) => {
      let mapObj: Record<string, any> = {};
      try {
        const raw = app?.kehadiran || app?.presensi || app?.attendance;
        if (raw) {
          mapObj = typeof raw === 'string' ? JSON.parse(raw) : raw;
        }
      } catch {}
      if (!mapObj || typeof mapObj !== 'object') return;
      draftSessions.forEach((s) => {
        const numMatch = String(s.id || '').match(/(\d+)/);
        const num = numMatch ? numMatch[1] : '';
        const candidates = [s.id, num ? `Sesi ${num}` : '', num ? `sesi-${num}` : '', num ? `materi-${num}` : '', num].filter(Boolean);
        let isHadir = false;
        for (const k of candidates) {
          if (extractAttendanceStatus(mapObj[k]) === 'hadir') {
            isHadir = true;
            break;
          }
        }
        if (isHadir) {
          counts.set(s.id, (counts.get(s.id) || 0) + 1);
        }
      });
    });
    return counts;
  }, [approvedParticipants, draftSessions]);

  const handleUpdateDraftSession = (idx: number, patch: Partial<TrainingCurriculumItem>) => {
    setDraftSessions((prev) => prev.map((item, i) => (i === idx ? { ...item, ...patch } : item)));
    setIsMateriDirty(true);
  };

  const handleAddDraftSession = () => {
    const cleanTitle = newMateriTitle.trim();
    if (!cleanTitle) {
      showToast?.('error', 'Nama materi presensi wajib diisi.');
      return;
    }
    const existingNums = draftSessions
      .map((s) => {
        const m = String(s.id || '').match(/(\d+)/);
        return m ? Number(m[1]) : 0;
      })
      .filter((n) => Number.isFinite(n));
    const nextNum = Math.max(draftSessions.length, existingNums.length > 0 ? Math.max(...existingNums) : 0) + 1;
    const newItem: TrainingCurriculumItem = {
      id: `Sesi ${nextNum}`,
      code: `S${nextNum}`,
      title: cleanTitle,
      description: newMateriDesc.trim(),
      materiUrl: '',
      durationMinutes: 60,
      required: true
    };
    setDraftSessions((prev) => [...prev, newItem]);
    setNewMateriTitle('');
    setNewMateriDesc('');
    setIsMateriDirty(true);
  };

  const handleRemoveDraftSession = (idx: number) => {
    if (draftSessions.length <= 1) {
      showToast?.('error', 'Minimal harus tersedia 1 materi presensi.');
      return;
    }
    setDraftSessions((prev) => prev.filter((_, i) => i !== idx));
    setIsMateriDirty(true);
  };

  const handleMoveDraftSession = (idx: number, dir: -1 | 1) => {
    const nextIdx = idx + dir;
    if (nextIdx < 0 || nextIdx >= draftSessions.length) return;
    setDraftSessions((prev) => {
      const copy = [...prev];
      const [moved] = copy.splice(idx, 1);
      copy.splice(nextIdx, 0, moved);
      return copy;
    });
    setIsMateriDirty(true);
  };

  const handleResetDefaultMateri = () => {
    const baseCurriculum = resolveProgramAndCurriculum(
      { ...(settings || {}), trainingCurricula: {} },
      effectiveMateriTargetKey
    );
    const defaults = baseCurriculum.sessions.map((s, idx) => ({
      id: s.id || `Sesi ${idx + 1}`,
      code: s.code || `S${idx + 1}`,
      title: s.title || `Materi ${idx + 1}`,
      description: s.description || '',
      materiUrl: s.materiUrl || '',
      durationMinutes: Number(s.durationMinutes) || 60,
      required: s.required !== false
    }));
    setDraftSessions(defaults);
    setIsMateriDirty(true);
    showToast?.('info', `Daftar materi dikembalikan ke default (${defaults.length} materi). Klik "Simpan Materi" untuk menerapkan.`);
  };

  const handleSaveDraftMateri = async () => {
    if (!onSaveSettings) {
      showToast?.('error', 'Penyimpanan pengaturan belum tersedia.');
      return;
    }
    const cleaned = draftSessions
      .map((s, idx) => ({
        ...s,
        id: String(s.id || `Sesi ${idx + 1}`).trim() || `Sesi ${idx + 1}`,
        code: String(s.code || `S${idx + 1}`).trim() || `S${idx + 1}`,
        title: String(s.title || '').trim() || `Materi ${idx + 1}`,
        description: String(s.description || '').trim(),
        durationMinutes: Number(s.durationMinutes) || 60,
        required: s.required !== false
      }));

    if (cleaned.length === 0) {
      showToast?.('error', 'Minimal harus ada 1 materi presensi.');
      return;
    }

    setIsSavingMateri(true);
    try {
      const syncedMap = buildSyncedCurriculaMap(
        settings?.trainingCurricula,
        allValidActivities,
        effectiveMateriTargetKey,
        cleaned
      );
      await onSaveSettings({
        ...settings,
        trainingCurricula: syncedMap
      });
      setDraftSessions(cleaned);
      setIsMateriDirty(false);
      showToast?.('success', `${cleaned.length} materi presensi tersimpan & otomatis sinkron dengan Kurikulum Manajemen Pelatihan dan peserta.`);
    } catch (err: any) {
      showToast?.('error', `Gagal menyimpan materi presensi: ${err?.message || 'Cek koneksi'}`);
    } finally {
      setIsSavingMateri(false);
    }
  };

  const filteredDraftMateri = useMemo(() => {
    const q = materiSearchQuery.toLowerCase().trim();
    return draftSessions
      .map((item, originalIndex) => ({ item, originalIndex }))
      .filter(({ item }) => {
        if (!q) return true;
        return (
          String(item.id || '').toLowerCase().includes(q) ||
          String(item.title || '').toLowerCase().includes(q) ||
          String(item.description || '').toLowerCase().includes(q)
        );
      });
  }, [draftSessions, materiSearchQuery]);

  return (
    <div className="space-y-4">
      {/* Jenjang Isolation Header + Filters */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900">Rekap Presensi Peserta Pelatihan (Realtime)</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              {selectedJenjang === 'semua'
                ? 'Menampilkan seluruh peserta aktif dengan kurikulum masing-masing program pelatihan · Bobot Evaluasi Piagam: 25%'
                : <>Kurikulum aktif: <span className="font-semibold text-slate-800">{activeCurriculum.subtitle} ({activeCurriculum.id})</span> · {activeCurriculum.sessions.length} Sesi Materi · Min. Syarat {activeCurriculum.minAttendancePercent}%</>}
            </p>
          </div>

          <div className="grid grid-cols-1 sm:flex sm:flex-wrap items-center gap-2">
            {onRefreshLive && (
              <button
                type="button"
                disabled={isRefreshingLive}
                onClick={async () => {
                  setIsRefreshingLive(true);
                  try {
                    await onRefreshLive();
                  } finally {
                    setIsRefreshingLive(false);
                  }
                }}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-3 py-2 min-h-[38px] rounded-lg bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 text-emerald-800 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
              >
                <RefreshCw size={14} className={isRefreshingLive ? 'animate-spin' : ''} />
                {isRefreshingLive ? 'Menyinkronkan...' : 'Refresh Live'}
              </button>
            )}
            <div className="grid grid-cols-2 sm:flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  const label = selectedActivity !== 'Semua'
                    ? selectedActivity
                    : selectedJenjang === 'semua'
                      ? 'Semua Jenjang'
                      : activeCurriculum.subtitle;
                  exportAttendanceSummaryExcel(approvedParticipants, label, memberLookupMap);
                  showToast?.('success', 'Rekap Presensi berhasil diekspor ke Excel.');
                }}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 min-h-[38px] rounded-lg bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
              >
                <FileSpreadsheet size={14} className="text-emerald-700" /> Export Excel
              </button>
              <button
                type="button"
                onClick={() => {
                  const label = selectedActivity !== 'Semua'
                    ? selectedActivity
                    : selectedJenjang === 'semua'
                      ? 'Semua Jenjang'
                      : activeCurriculum.subtitle;
                  exportAttendanceSummaryPdf(approvedParticipants, label, memberLookupMap);
                  showToast?.('success', 'Rekap Presensi berhasil diekspor ke PDF.');
                }}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 min-h-[38px] rounded-lg bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
              >
                <FileText size={14} className="text-rose-600" /> Export PDF
              </button>
            </div>
          </div>
        </div>

        {/* Jenjang Selector Tabs */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          <button
            type="button"
            onClick={() => {
              setSelectedJenjang('semua');
              setSelectedActivity('Semua');
              setDetailAppId(null);
            }}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              selectedJenjang === 'semua'
                ? 'bg-emerald-700 text-white'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            Semua Jenjang
          </button>
          {jenjangList.map((j: any) => {
            const normId = normalizeTrainingKey(j.id || j.code || j.name) || j.id;
            const active = selectedJenjang === normId;
            return (
              <button
                key={j.id}
                type="button"
                onClick={() => {
                  setSelectedJenjang(normId);
                  setSelectedActivity('Semua');
                  setDetailAppId(null);
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-emerald-700 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {j.name} ({j.code})
              </button>
            );
          })}
        </div>

        {/* Secondary Filters */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-2 border-t border-slate-100">
          <div className="relative">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari nama peserta, Nomor KTA HW Jateng, Kwarda..."
              className="w-full pl-8 pr-8 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Hapus pencarian"
                title="Hapus pencarian"
                className="absolute right-2 top-1/2 -translate-y-1/2 p-0.5 rounded-full text-slate-400 hover:text-slate-600 hover:bg-slate-200/70 transition-colors cursor-pointer"
              >
                <X size={13} />
              </button>
            )}
          </div>

          <select
            value={selectedActivity}
            onChange={(e) => setSelectedActivity(e.target.value)}
            className="px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-700 font-medium"
          >
            <option value="Semua">Semua Program Pelatihan</option>
            {activitiesForJenjang.map((a: any) => (
              <option key={a.id} value={a.namaKegiatan}>{a.namaKegiatan}</option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as any)}
            className="px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-700 font-medium"
          >
            <option value="Semua">Semua Status Kehadiran</option>
            <option value="memenuhi">Memenuhi Syarat ({activeCurriculum.minAttendancePercent}%+)</option>
            <option value="kurang">Di Bawah Syarat (&lt;{activeCurriculum.minAttendancePercent}%)</option>
          </select>
        </div>
      </div>

      {/* Daftar & Custom Nama Materi Presensi Peserta */}
      <div className="bg-white border border-slate-200 rounded-xl shadow-xs overflow-hidden">
        <div className="p-4 border-b border-slate-100 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0 mt-0.5">
              <BookOpen size={16} />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h4 className="text-sm font-bold text-slate-900">
                  Daftar Nama Materi Presensi Peserta
                </h4>
                <span className="px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200 text-[11px] font-bold tabular-nums">
                  {draftSessions.length} Materi
                </span>
                {isMateriDirty && (
                  <span className="px-2 py-0.5 rounded-md bg-amber-50 text-amber-800 border border-amber-200 text-[11px] font-semibold">
                    Belum Disimpan
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                Semua materi di bawah ini dipakai langsung untuk daftar presensi peserta. Anda dapat mengedit nama materi, menambahkan materi baru, atau mengurangi materi.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0 w-full lg:w-auto">
            <select
              value={effectiveMateriTargetKey}
              onChange={(e) => {
                setMateriTargetKey(e.target.value);
                setMateriSearchQuery('');
              }}
              className="w-full sm:w-auto sm:max-w-[260px] px-2.5 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-800 font-semibold"
              title="Pilih Program Pelatihan atau Jenjang untuk mengatur materi presensinya"
            >
              {materiTargetOptions.some((o) => o.group === 'program') && (
                <optgroup label="Program Pelatihan Aktif">
                  {materiTargetOptions
                    .filter((o) => o.group === 'program')
                    .map((o) => (
                      <option key={o.key} value={o.key}>{o.label}</option>
                    ))}
                </optgroup>
              )}
              <optgroup label="Default Per Jenjang">
                {materiTargetOptions
                  .filter((o) => o.group === 'jenjang')
                  .map((o) => (
                    <option key={o.key} value={o.key}>{o.label}</option>
                  ))}
              </optgroup>
            </select>

            <button
              type="button"
              onClick={handleResetDefaultMateri}
              disabled={isSavingMateri}
              title="Kembalikan ke daftar materi bawaan jenjang"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold cursor-pointer disabled:opacity-50"
            >
              <RotateCcw size={13} /> Reset Default
            </button>

            {onSaveSettings && (
              <button
                type="button"
                onClick={handleSaveDraftMateri}
                disabled={isSavingMateri || !isMateriDirty}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer disabled:cursor-not-allowed ${
                  isMateriDirty
                    ? 'bg-emerald-700 hover:bg-emerald-800 text-white shadow-xs'
                    : 'bg-slate-100 text-slate-400'
                }`}
              >
                {isSavingMateri ? <Loader2 size={13} className="animate-spin" /> : <Save size={13} />}
                {isSavingMateri ? 'Menyimpan...' : 'Simpan Materi'}
              </button>
            )}

            <button
              type="button"
              onClick={() => setShowMateriManager((prev) => !prev)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-semibold cursor-pointer"
            >
              {showMateriManager ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
              {showMateriManager ? 'Tutup' : 'Lihat Semua'}
            </button>
          </div>
        </div>

        {showMateriManager && (
          <div className="p-4 space-y-3 bg-slate-50/40">
            {/* Add New Materi + Search Materi */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-2">
              <div className="lg:col-span-5">
                <input
                  type="text"
                  value={newMateriTitle}
                  onChange={(e) => setNewMateriTitle(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddDraftSession();
                    }
                  }}
                  placeholder="Tambah nama materi presensi baru (contoh: Materi 37: Praktik Lapangan)..."
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
                />
              </div>
              <div className="lg:col-span-3">
                <input
                  type="text"
                  value={newMateriDesc}
                  onChange={(e) => setNewMateriDesc(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddDraftSession();
                    }
                  }}
                  placeholder="Keterangan singkat (opsional)..."
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
                />
              </div>
              <div className="lg:col-span-2">
                <button
                  type="button"
                  onClick={handleAddDraftSession}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold cursor-pointer"
                >
                  <Plus size={14} /> Tambah Materi
                </button>
              </div>
              <div className="lg:col-span-2 relative">
                <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                <input
                  type="text"
                  value={materiSearchQuery}
                  onChange={(e) => setMateriSearchQuery(e.target.value)}
                  placeholder="Cari materi..."
                  className="w-full pl-8 pr-7 py-2 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
                />
                {materiSearchQuery && (
                  <button
                    type="button"
                    onClick={() => setMateriSearchQuery('')}
                    aria-label="Hapus pencarian materi"
                    className="absolute right-2 top-1/2 -translate-y-1/2 p-0.5 rounded-full text-slate-400 hover:text-slate-600 cursor-pointer"
                  >
                    <X size={12} />
                  </button>
                )}
              </div>
            </div>

            {/* Full Editable List of All Materi Presensi */}
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="max-h-[380px] overflow-y-auto divide-y divide-slate-100">
                {filteredDraftMateri.length === 0 ? (
                  <div className="py-8 text-center text-xs text-slate-500">
                    Tidak ada materi yang cocok dengan pencarian "{materiSearchQuery}".
                  </div>
                ) : (
                  filteredDraftMateri.map(({ item, originalIndex }) => {
                    const hadirCount = sessionHadirCountMap.get(item.id) || 0;
                    return (
                      <div
                        key={`${item.id}-${originalIndex}`}
                        className="px-3 py-2.5 flex flex-col sm:flex-row sm:items-center gap-2 hover:bg-slate-50/70 transition-colors"
                      >
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="w-6 text-center text-[11px] font-bold text-slate-400 tabular-nums">
                            {originalIndex + 1}
                          </span>
                          <span className="px-2 py-0.5 rounded bg-slate-100 border border-slate-200 text-[10px] font-mono font-bold text-slate-700 whitespace-nowrap">
                            {item.id}
                          </span>
                        </div>

                        <div className="flex-1 min-w-0 grid grid-cols-1 md:grid-cols-12 gap-1.5">
                          <input
                            type="text"
                            value={item.title}
                            onChange={(e) => handleUpdateDraftSession(originalIndex, { title: e.target.value })}
                            placeholder={`Nama Materi ${originalIndex + 1}`}
                            className="md:col-span-8 w-full px-2.5 py-1.5 text-xs font-medium text-slate-900 bg-slate-50/60 hover:bg-white focus:bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
                          />
                          <input
                            type="text"
                            value={item.description || ''}
                            onChange={(e) => handleUpdateDraftSession(originalIndex, { description: e.target.value })}
                            placeholder="Keterangan materi (opsional)"
                            className="md:col-span-4 w-full px-2.5 py-1.5 text-[11px] text-slate-600 bg-slate-50/60 hover:bg-white focus:bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
                          />
                        </div>

                        <div className="flex items-center justify-end gap-1 shrink-0">
                          <span
                            title={`Jumlah peserta hadir pada ${item.id}`}
                            className="px-2 py-1 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200/70 text-[10px] font-bold tabular-nums whitespace-nowrap"
                          >
                            Hadir: {hadirCount}/{approvedParticipants.length}
                          </span>
                          <button
                            type="button"
                            disabled={originalIndex === 0}
                            onClick={() => handleMoveDraftSession(originalIndex, -1)}
                            title="Geser ke atas"
                            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-800 disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed"
                          >
                            <ArrowUp size={13} />
                          </button>
                          <button
                            type="button"
                            disabled={originalIndex === draftSessions.length - 1}
                            onClick={() => handleMoveDraftSession(originalIndex, 1)}
                            title="Geser ke bawah"
                            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-800 disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed"
                          >
                            <ArrowDown size={13} />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRemoveDraftSession(originalIndex)}
                            title={`Hapus ${item.id}`}
                            className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 cursor-pointer"
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            {isMateriDirty && (
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-amber-50 border border-amber-200 text-xs">
                <span className="font-semibold text-amber-900">
                  Ada perubahan daftar materi presensi ({draftSessions.length} materi) yang belum disimpan ke sistem &amp; portal peserta.
                </span>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={isSavingMateri}
                    onClick={() => {
                      setDraftSessions(
                        resolvedMateriCurriculum.sessions.map((s, idx) => ({
                          id: s.id || `Sesi ${idx + 1}`,
                          code: s.code || `S${idx + 1}`,
                          title: s.title || `Materi ${idx + 1}`,
                          description: s.description || '',
                          materiUrl: s.materiUrl || '',
                          durationMinutes: Number(s.durationMinutes) || 60,
                          required: s.required !== false
                        }))
                      );
                      setIsMateriDirty(false);
                    }}
                    className="px-3 py-1.5 rounded-lg bg-white border border-amber-300 text-amber-900 font-semibold hover:bg-amber-100 cursor-pointer"
                  >
                    Batalkan
                  </button>
                  {onSaveSettings && (
                    <button
                      type="button"
                      disabled={isSavingMateri}
                      onClick={handleSaveDraftMateri}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-semibold cursor-pointer disabled:opacity-60"
                    >
                      {isSavingMateri ? <Loader2 size={13} className="animate-spin" /> : <Save size={13} />}
                      {isSavingMateri ? 'Menyimpan...' : `Simpan ${draftSessions.length} Materi`}
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white border border-slate-200 rounded-xl p-3.5 shadow-xs">
          <div className="text-[11px] font-medium text-slate-500">
            Peserta Aktif ({selectedJenjang === 'semua' ? 'Semua' : activeCurriculum.id})
          </div>
          <div className="text-xl font-bold text-slate-900 mt-1 tabular-nums">{summaryKpi.total}</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-3.5 shadow-xs">
          <div className="text-[11px] font-medium text-slate-500">Rata-rata Kehadiran</div>
          <div className="text-xl font-bold text-emerald-700 mt-1 tabular-nums">{summaryKpi.avgPct}%</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-3.5 shadow-xs">
          <div className="text-[11px] font-medium text-slate-500">Memenuhi Syarat ({activeCurriculum.minAttendancePercent}%+)</div>
          <div className="text-xl font-bold text-slate-900 mt-1 tabular-nums">{summaryKpi.meetingReq}</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-3.5 shadow-xs">
          <div className="text-[11px] font-medium text-slate-500">Perlu Perhatian</div>
          <div className="text-xl font-bold text-amber-700 mt-1 tabular-nums">{summaryKpi.needAttention}</div>
        </div>
      </div>

      {/* Attendance List (Mobile Cards + Desktop Table) */}
      <div className="bg-white border border-slate-200 rounded-xl shadow-xs overflow-hidden">
        {/* Mobile Card View */}
        <div className="lg:hidden divide-y divide-slate-100">
          {approvedParticipants.length === 0 ? (
            <div className="py-10 px-4 text-center text-xs text-slate-500">
              Belum ada peserta terverifikasi pada jenjang {activeCurriculum.subtitle}.
            </div>
          ) : (
            approvedParticipants.map(({ app, stats, meetsMin }, idx) => {
              const idn = getUnifiedParticipantIdentity(app, memberLookupMap);
              return (
                <div key={app.id} className="p-4 space-y-3 hover:bg-slate-50/50 transition-colors">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold text-slate-500 tabular-nums">
                      #{idx + 1}
                    </span>
                    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold whitespace-nowrap ${
                      meetsMin
                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        : 'bg-amber-50 text-amber-800 border border-amber-200'
                    }`}>
                      {meetsMin ? <CheckCircle2 size={12} /> : <AlertCircle size={12} />}
                      {meetsMin ? 'Memenuhi Syarat' : 'Belum Memenuhi'}
                    </span>
                  </div>

                  <div className="flex items-start gap-3">
                    <div className="w-10 h-10 rounded-full bg-slate-100 border border-slate-200 overflow-hidden shrink-0 flex items-center justify-center font-bold text-slate-600 text-xs">
                      {idn.photo ? <img src={idn.photo} alt="" className="w-full h-full object-cover" /> : idn.nama.charAt(0).toUpperCase()}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-bold text-slate-900 break-words leading-snug">
                        {idn.nama}
                      </div>
                      <div className="text-[11px] text-slate-500 tabular-nums mt-0.5 break-words">
                        KTA HW Jateng: {idn.noKta} · {idn.genderShort}
                      </div>
                    </div>
                  </div>

                  <div className="rounded-lg bg-slate-50/80 border border-slate-100 px-3 py-2 text-xs space-y-0.5">
                    <div className="font-semibold text-slate-800 break-words leading-snug">
                      {idn.programPelatihan}
                    </div>
                    <div className="text-[11px] text-slate-500 break-words">
                      {idn.asalDaerah}{idn.qabilah !== '-' ? ` · ${idn.qabilah}` : ''}
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs gap-2">
                      <span className="font-semibold text-slate-800 tabular-nums">
                        {stats.hadirCount} / {stats.totalSessions} Sesi Hadir
                      </span>
                      <span className="text-[11px] text-slate-500 tabular-nums">
                        Izin: {stats.izinCount} · Absen: {stats.absenCount}
                      </span>
                    </div>
                    <div className="flex items-center gap-2.5">
                      <div className="flex-1 h-2 bg-slate-100 rounded-full overflow-hidden">
                        <div
                          className={`h-full rounded-full ${meetsMin ? 'bg-emerald-600' : 'bg-amber-500'}`}
                          style={{ width: `${Math.min(100, stats.percentage)}%` }}
                        />
                      </div>
                      <span className="text-xs font-bold text-slate-900 tabular-nums w-10 text-right">
                        {stats.percentage}%
                      </span>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => setDetailAppId(app.id)}
                    className="w-full min-h-[40px] inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold cursor-pointer"
                  >
                    <Eye size={14} /> Detail Per Materi
                  </button>
                </div>
              );
            })
          )}
        </div>

        {/* Desktop Table View */}
        <div className="hidden lg:block overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-600 uppercase tracking-wider">
                <th className="py-3 px-3 w-10 text-center">No</th>
                <th className="py-3 px-4">Peserta</th>
                <th className="py-3 px-4">Kegiatan &amp; Kwarda</th>
                <th className="py-3 px-4">Hadir / Sesi</th>
                <th className="py-3 px-4">Izin / Absen</th>
                <th className="py-3 px-4">Persentase</th>
                <th className="py-3 px-4">Status Syarat</th>
                <th className="py-3 px-4 text-right">Rincian</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {approvedParticipants.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-slate-500">
                    Belum ada peserta terverifikasi pada jenjang {activeCurriculum.subtitle}.
                  </td>
                </tr>
              ) : (
                approvedParticipants.map(({ app, stats, meetsMin }, idx) => {
                  const idn = getUnifiedParticipantIdentity(app, memberLookupMap);
                  return (
                    <tr key={app.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3 px-3 text-center font-semibold text-slate-500 tabular-nums">
                        {idx + 1}
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2.5">
                          <div className="w-8 h-8 rounded-full bg-slate-100 border border-slate-200 overflow-hidden shrink-0 flex items-center justify-center font-bold text-slate-600 text-xs">
                            {idn.photo ? <img src={idn.photo} alt="" className="w-full h-full object-cover" /> : idn.nama.charAt(0).toUpperCase()}
                          </div>
                          <div>
                            <div className="font-semibold text-slate-900">{idn.nama}</div>
                            <div className="text-[11px] text-slate-500 tabular-nums">
                              KTA HW Jateng: {idn.noKta} · {idn.genderShort}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-medium text-slate-800 max-w-[200px] truncate" title={idn.programPelatihan}>
                          {idn.programPelatihan}
                        </div>
                        <div className="text-[11px] text-slate-500 truncate max-w-[200px]">
                          {idn.asalDaerah}{idn.qabilah !== '-' ? ` · ${idn.qabilah}` : ''}
                        </div>
                      </td>
                      <td className="py-3 px-4 font-semibold text-slate-900 tabular-nums">
                        {stats.hadirCount} / {stats.totalSessions} Sesi
                      </td>
                      <td className="py-3 px-4 text-slate-600 tabular-nums">
                        Izin: {stats.izinCount} · Absen: {stats.absenCount}
                      </td>
                      <td className="py-3 px-4 min-w-[140px]">
                        <div className="flex items-center gap-2">
                          <div className="flex-1 h-2 bg-slate-100 rounded-full overflow-hidden">
                            <div
                              className={`h-full rounded-full ${meetsMin ? 'bg-emerald-600' : 'bg-amber-500'}`}
                              style={{ width: `${Math.min(100, stats.percentage)}%` }}
                            />
                          </div>
                          <span className="font-bold text-slate-900 tabular-nums w-10 text-right">{stats.percentage}%</span>
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold whitespace-nowrap ${
                          meetsMin
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : 'bg-amber-50 text-amber-800 border border-amber-200'
                        }`}>
                          {meetsMin ? <CheckCircle2 size={12} /> : <AlertCircle size={12} />}
                          {meetsMin ? 'Memenuhi Syarat' : 'Belum Memenuhi'}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => setDetailAppId(app.id)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          <Eye size={13} /> Detail Per Materi
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal Detail Per Materi */}
      {detailRow && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4">
          <div className="bg-white rounded-2xl max-w-3xl w-full max-h-[90vh] flex flex-col border border-slate-200 shadow-xl overflow-hidden text-left">
            <div className="px-4 sm:px-5 py-3.5 sm:py-4 border-b border-slate-100 flex items-start sm:items-center justify-between gap-2">
              <div className="flex items-start sm:items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
                  <CalendarCheck2 size={18} />
                </div>
                <div className="min-w-0">
                  <h4 className="text-sm font-bold text-slate-900 break-words">
                    Presensi Per Materi — {getUnifiedParticipantIdentity(detailRow.app, memberLookupMap).nama}
                  </h4>
                  <p className="text-xs text-slate-500 tabular-nums break-words mt-0.5">
                    KTA HW Jateng: {getUnifiedParticipantIdentity(detailRow.app, memberLookupMap).noKta} · Kurikulum {detailRow.curriculum.subtitle} · Hadir {detailRow.stats.hadirCount}/{detailRow.stats.totalSessions} Sesi ({detailRow.stats.percentage}%)
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDetailAppId(null)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 shrink-0 cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
              {detailRow.stats.sessionStatuses.map((s, idx) => {
                const key = `${detailRow.app.id}:${s.sessionId}`;
                const isBusy = updatingSessionKey === key;
                const entryObj = typeof s.entry === 'object' && s.entry !== null ? s.entry : null;
                const dateLabel = entryObj?.date
                  ? `${entryObj.date}${entryObj.time ? ` · ${entryObj.time}` : ''}`
                  : entryObj?.timestamp
                    ? new Date(entryObj.timestamp).toLocaleString('id-ID', { dateStyle: 'short', timeStyle: 'short' })
                    : '';

                return (
                  <div key={s.sessionId} className="px-4 sm:px-5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3 hover:bg-slate-50/70">
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-semibold text-slate-900 break-words">
                        <span className="font-mono text-slate-400 mr-1.5">#{idx + 1}</span>
                        {s.title}
                      </div>
                      {dateLabel && (
                        <div className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                          Tercatat: {dateLabel}
                        </div>
                      )}
                    </div>

                    <div className="grid grid-cols-3 sm:flex items-center gap-1.5 w-full sm:w-auto shrink-0">
                      {(['hadir', 'izin', 'absen'] as const).map((statusVal) => {
                        const active = s.status === statusVal;
                        return (
                          <button
                            key={statusVal}
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleToggleSessionStatus(detailRow.app, s.sessionId, active ? null : statusVal)}
                            className={`px-2.5 py-1.5 min-h-[36px] sm:min-h-0 sm:py-1 rounded-md text-[11px] font-semibold capitalize text-center transition-colors whitespace-nowrap cursor-pointer ${
                              active
                                ? statusVal === 'hadir'
                                  ? 'bg-emerald-700 text-white'
                                  : statusVal === 'izin'
                                    ? 'bg-amber-600 text-white'
                                    : 'bg-rose-600 text-white'
                                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                            }`}
                          >
                            {statusVal}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="px-4 sm:px-5 py-3 bg-slate-50 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="grid grid-cols-2 sm:flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    exportParticipantAttendanceDetailExcel(detailRow, memberLookupMap);
                    showToast?.('success', `Detail presensi ${detailRow.app.nama || detailRow.app.namaLengkap} diekspor ke Excel.`);
                  }}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2 min-h-[38px] rounded-lg bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 text-xs font-semibold whitespace-nowrap cursor-pointer"
                >
                  <FileSpreadsheet size={14} className="text-emerald-700" /> Export Excel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    exportParticipantAttendanceDetailPdf(detailRow, memberLookupMap);
                    showToast?.('success', `Detail presensi ${detailRow.app.nama || detailRow.app.namaLengkap} diekspor ke PDF.`);
                  }}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2 min-h-[38px] rounded-lg bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 text-xs font-semibold whitespace-nowrap cursor-pointer"
                >
                  <FileText size={14} className="text-rose-600" /> Export PDF
                </button>
              </div>
              <button
                type="button"
                onClick={() => setDetailAppId(null)}
                className="w-full sm:w-auto px-4 py-2 min-h-[38px] rounded-lg bg-white border border-slate-200 text-slate-700 text-xs font-semibold cursor-pointer"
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
