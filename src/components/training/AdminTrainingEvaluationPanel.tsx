import React, { useEffect, useMemo, useState } from 'react';
import {
  Award,
  BarChart3,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Eye,
  FileSpreadsheet,
  FileText,
  MessageSquare,
  RefreshCw,
  RotateCcw,
  Search,
  TrendingDown,
  TrendingUp,
  Users,
  X,
} from 'lucide-react';
import {
  TOTAL_TRAINING_INDICATORS,
  TRAINING_EVALUATION_GROUPS,
  TRAINING_RATING_OPTIONS,
  TrainingEvaluationRecord,
  computeSingleParticipantTrainingAverage,
  computeTrainingEvaluationProgress,
  computeTrainingEvaluationStats,
  formatIndonesianPercent,
  getAnswerForIndicator,
} from '../../types/trainingEvaluation';
import {
  doesTrainingEvaluationMatchParticipant,
  doesTrainingEvaluationMatchTraining,
  resolveCanonicalParticipantId,
  resolveCanonicalTrainingId,
  trainingEvaluationService,
} from '../../services/trainingEvaluationService';
import {
  TrainingParticipantExportRow,
  exportSingleParticipantTrainingEvalPdf,
  exportTrainingEvaluationsExcel,
  exportTrainingEvaluationsPdf,
} from '../../utils/trainingEvaluationExport';
import {
  doesTrainingAppMatchActivity,
  getUnifiedParticipantIdentity,
  isLegacySoloOrPlainJayaMelati1Activity,
  isLegacySoloTrainingParticipant,
} from '../../utils/trainingUtils';

interface AdminTrainingEvaluationPanelProps {
  trainingApps: any[];
  trainingActivities: any[];
  memberLookupMap: Map<string, any>;
  showToast?: (type: 'success' | 'error' | 'info', msg: string) => void;
}

const isApprovedParticipant = (app: any): boolean => {
  if (!app || isLegacySoloTrainingParticipant(app)) return false;
  const st = String(app.status || '').toLowerCase().trim();
  return st === 'approved' || st === 'aktif' || st === 'terverifikasi' || st === 'disetujui';
};

const formatDateShortId = (iso?: string): string => {
  if (!iso) return '-';
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return iso;
  return new Date(ms).toLocaleDateString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
};

export const AdminTrainingEvaluationPanel: React.FC<AdminTrainingEvaluationPanelProps> = ({
  trainingApps,
  trainingActivities,
  memberLookupMap,
  showToast,
}) => {
  const [evaluations, setEvaluations] = useState<TrainingEvaluationRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [filterTrainingId, setFilterTrainingId] = useState('Semua');
  const [filterStatus, setFilterStatus] = useState<'Semua' | 'completed' | 'in_progress' | 'not_started'>('Semua');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  // Active sub-tab & chart subgroup filter
  const [activeView, setActiveView] = useState<'grafik' | 'indikator' | 'peserta'>('grafik');
  const [chartGroupFilter, setChartGroupFilter] = useState<'all' | 'organizer' | 'courseImplementation'>('all');
  const [detailEval, setDetailEval] = useState<TrainingEvaluationRecord | null>(null);

  useEffect(() => {
    const unsub = trainingEvaluationService.subscribeAllEvaluations((records) => {
      setEvaluations(records);
      setLoading(false);
    });
    return () => unsub();
  }, []);

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      const fresh = await trainingEvaluationService.getAllEvaluations();
      setEvaluations(fresh);
      showToast?.('success', 'Data Penilaian Pelatihan berhasil disegarkan.');
    } catch {
      showToast?.('error', 'Gagal menyegarkan data Penilaian Pelatihan.');
    } finally {
      setRefreshing(false);
    }
  };

  const validActivities = useMemo(
    () =>
      (Array.isArray(trainingActivities) ? trainingActivities : []).filter(
        (a) => a && !isLegacySoloOrPlainJayaMelati1Activity(a)
      ),
    [trainingActivities]
  );

  const activityEntries = useMemo(
    () =>
      validActivities.map((act) => ({
        activity: act,
        trainingId: resolveCanonicalTrainingId(act),
        trainingName: String(act.namaKegiatan || act.jenisPelatihan || 'Pelatihan HW').trim(),
      })),
    [validActivities]
  );

  const approvedApps = useMemo(
    () => (Array.isArray(trainingApps) ? trainingApps : []).filter(isApprovedParticipant),
    [trainingApps]
  );

  // Date & training-scoped evaluations for statistics
  const filteredEvaluations = useMemo(() => {
    const fromMs = dateFrom ? Date.parse(`${dateFrom}T00:00:00`) : null;
    const toMs = dateTo ? Date.parse(`${dateTo}T23:59:59.999`) : null;
    const q = searchQuery.toLowerCase().trim();
    const selectedActEntry =
      filterTrainingId === 'Semua'
        ? null
        : activityEntries.find((e) => e.trainingId === filterTrainingId) || null;

    return evaluations.filter((ev) => {
      if (filterTrainingId !== 'Semua') {
        if (
          !doesTrainingEvaluationMatchTraining(
            ev,
            filterTrainingId,
            selectedActEntry?.trainingName
          )
        ) {
          return false;
        }
      }
      if (fromMs !== null || toMs !== null) {
        const evalMs = Date.parse(ev.completedAt || ev.evaluationDate || ev.updatedAt);
        if (Number.isFinite(evalMs)) {
          if (fromMs !== null && evalMs < fromMs) return false;
          if (toMs !== null && evalMs > toMs) return false;
        }
      }
      if (q) {
        const hay = `${ev.participantName} ${ev.trainingName} ${ev.participantNoKta || ''} ${ev.suggestions || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [evaluations, filterTrainingId, dateFrom, dateTo, searchQuery, activityEntries]);

  // Build participant completion table rows
  const allScopedParticipantRows = useMemo(() => {
    const selectedActEntry =
      filterTrainingId === 'Semua'
        ? null
        : activityEntries.find((e) => e.trainingId === filterTrainingId) || null;

    const scopedApps = selectedActEntry
      ? approvedApps.filter((app) =>
          doesTrainingAppMatchActivity(app, selectedActEntry.activity, validActivities)
        )
      : approvedApps;

    return scopedApps.map((app) => {
      const idn = getUnifiedParticipantIdentity(app, memberLookupMap);
      const matchedEntry =
        activityEntries.find((e) => doesTrainingAppMatchActivity(app, e.activity, validActivities)) ||
        null;
      const pid = resolveCanonicalParticipantId(app);
      const tid = matchedEntry?.trainingId || resolveCanonicalTrainingId(null, app);
      const tName = matchedEntry?.trainingName || idn.programPelatihan || 'Pelatihan HW';

      const matchedEval =
        evaluations.find(
          (ev) =>
            doesTrainingEvaluationMatchTraining(ev, tid, tName) &&
            doesTrainingEvaluationMatchParticipant(ev, pid, app)
        ) || null;

      const progress = matchedEval
        ? computeTrainingEvaluationProgress(matchedEval.answers, matchedEval.completionStatus)
        : computeTrainingEvaluationProgress(null, 'not_started');

      const avg = matchedEval
        ? computeSingleParticipantTrainingAverage(matchedEval.answers)
        : { averageScore: 0, achievementPct: 0, predicate: 'Belum Dinilai', answeredCount: 0 };

      return {
        id: String(app.id || pid),
        app,
        identity: idn,
        trainingId: tid,
        trainingName: tName,
        evaluation: matchedEval,
        progress,
        avg,
      };
    });
  }, [approvedApps, filterTrainingId, activityEntries, validActivities, memberLookupMap, evaluations]);

  const filteredParticipantRows = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    const fromMs = dateFrom ? Date.parse(`${dateFrom}T00:00:00`) : null;
    const toMs = dateTo ? Date.parse(`${dateTo}T23:59:59.999`) : null;

    return allScopedParticipantRows.filter((row) => {
      if (filterStatus !== 'Semua' && row.progress.status !== filterStatus) return false;
      if (fromMs !== null || toMs !== null) {
        if (!row.evaluation) return false;
        const ms = Date.parse(
          row.evaluation.completedAt || row.evaluation.evaluationDate || row.evaluation.updatedAt
        );
        if (Number.isFinite(ms)) {
          if (fromMs !== null && ms < fromMs) return false;
          if (toMs !== null && ms > toMs) return false;
        }
      }
      if (q) {
        const hay = `${row.identity.nama} ${row.identity.noKta} ${row.identity.asalDaerah} ${row.trainingName}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [allScopedParticipantRows, filterStatus, searchQuery, dateFrom, dateTo]);

  // Official statistics from actually completed evaluations (never counting unsubmitted as 0)
  const stats = useMemo(
    () => computeTrainingEvaluationStats(filteredEvaluations),
    [filteredEvaluations]
  );

  // 6 KPI Cards (Section H.1)
  const kpi = useMemo(() => {
    const totalParticipants = allScopedParticipantRows.length;
    const completedParticipants = allScopedParticipantRows.filter(
      (r) => r.progress.status === 'completed'
    ).length;
    const incompleteParticipants = Math.max(0, totalParticipants - completedParticipants);
    const completionPct =
      totalParticipants > 0 ? Math.round((completedParticipants / totalParticipants) * 100) : 0;

    return {
      totalParticipants,
      completedParticipants,
      incompleteParticipants,
      totalEvaluationsReceived: stats.totalCompletedEvaluations,
      completionPct,
      averageScore: stats.overallAverageScore,
      achievementPct: stats.overallAchievementPct,
    };
  }, [allScopedParticipantRows, stats]);

  const selectedProgramLabel = useMemo(() => {
    if (filterTrainingId === 'Semua') return 'Semua Pelatihan';
    return (
      activityEntries.find((e) => e.trainingId === filterTrainingId)?.trainingName ||
      'Pelatihan Terpilih'
    );
  }, [filterTrainingId, activityEntries]);

  const buildExportRows = (): TrainingParticipantExportRow[] =>
    filteredParticipantRows.map((r) => ({
      nama: r.identity.nama,
      noKta: r.identity.noKta || '-',
      asalDaerah: r.identity.asalDaerah || '-',
      programPelatihan: r.trainingName,
      answeredCount: r.progress.answeredCount,
      percentage: r.progress.percentage,
      status: r.progress.status,
      evaluationDate: r.evaluation?.completedAt || r.evaluation?.evaluationDate || '',
      averageScore: r.avg.averageScore,
      achievementPct: r.avg.achievementPct,
      evaluation: r.evaluation,
    }));

  const handleExportExcel = () => {
    try {
      exportTrainingEvaluationsExcel(
        buildExportRows(),
        filteredEvaluations,
        stats,
        selectedProgramLabel
      );
      showToast?.('success', 'Laporan Excel Penilaian Pelatihan berhasil diunduh.');
    } catch (err: any) {
      showToast?.('error', err?.message || 'Gagal mengekspor Excel.');
    }
  };

  const handleExportPdf = () => {
    try {
      exportTrainingEvaluationsPdf(
        buildExportRows(),
        filteredEvaluations,
        stats,
        selectedProgramLabel
      );
      showToast?.('success', 'Laporan PDF Penilaian Pelatihan berhasil diunduh.');
    } catch (err: any) {
      showToast?.('error', err?.message || 'Gagal mengekspor PDF.');
    }
  };

  const resetFilters = () => {
    setSearchQuery('');
    setFilterTrainingId('Semua');
    setFilterStatus('Semua');
    setDateFrom('');
    setDateTo('');
  };

  const completedWithSuggestions = useMemo(
    () =>
      filteredEvaluations
        .filter((ev) => ev.completionStatus === 'completed' && ev.suggestions?.trim())
        .sort(
          (a, b) =>
            Date.parse(b.completedAt || b.updatedAt) - Date.parse(a.completedAt || a.updatedAt)
        ),
    [filteredEvaluations]
  );

  const visibleChartIndicators = useMemo(() => {
    if (chartGroupFilter === 'all') return stats.indicatorStats;
    return stats.indicatorStats.filter((s) => s.indicator.mainGroupKey === chartGroupFilter);
  }, [stats.indicatorStats, chartGroupFilter]);

  return (
    <div className="space-y-4 text-left">
      {/* TOP HEADER & ACTION BAR */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 shadow-xs space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <span className="inline-flex items-center gap-1.5 text-[10px] font-black uppercase tracking-widest text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded-md">
              <ClipboardCheck size={12} /> PENUGASAN WAJIB 2 · BAGIAN 6
            </span>
            <h3 className="text-base sm:text-lg font-black text-slate-900 mt-1">
              6. Rekap Penilaian Pelatihan (38 Indikator)
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Pantau evaluasi penyelenggaraan panitia &amp; pelaksanaan kursus dari peserta secara realtime, lengkap dengan grafik kelompok, 38 indikator, saran peserta, dan ekspor Excel/PDF.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={refreshing}
              onClick={handleRefresh}
              className="px-3.5 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-800 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              <RefreshCw size={14} className={refreshing ? 'animate-spin' : ''} />
              <span>Refresh Live</span>
            </button>
            <button
              type="button"
              onClick={handleExportExcel}
              className="px-3.5 py-2 rounded-xl bg-white hover:bg-emerald-50 border border-slate-200 hover:border-emerald-300 text-slate-700 hover:text-emerald-800 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <FileSpreadsheet size={14} className="text-emerald-600" />
              <span>Export Excel</span>
            </button>
            <button
              type="button"
              onClick={handleExportPdf}
              className="px-3.5 py-2 rounded-xl bg-white hover:bg-rose-50 border border-slate-200 hover:border-rose-300 text-slate-700 hover:text-rose-800 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <FileText size={14} className="text-rose-600" />
              <span>Export PDF</span>
            </button>
          </div>
        </div>

        {/* FILTER BAR */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-2.5 pt-2 border-t border-slate-100">
          <div className="lg:col-span-4 relative">
            <Search size={14} className="text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari nama peserta, KTA, atau saran..."
              className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 focus:bg-white border border-slate-200 focus:border-emerald-500 rounded-xl outline-none text-slate-700"
            />
          </div>

          <select
            value={filterTrainingId}
            onChange={(e) => setFilterTrainingId(e.target.value)}
            className="lg:col-span-3 px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl text-slate-700 font-medium"
          >
            <option value="Semua">Semua Program Pelatihan</option>
            {activityEntries.map((entry) => (
              <option key={entry.trainingId} value={entry.trainingId}>
                {entry.trainingName}
              </option>
            ))}
          </select>

          <select
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value as any)}
            className="lg:col-span-2 px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl text-slate-700 font-medium"
          >
            <option value="Semua">Semua Status</option>
            <option value="completed">Selesai (100%)</option>
            <option value="in_progress">Sedang Dikerjakan</option>
            <option value="not_started">Belum Dimulai</option>
          </select>

          <div className="lg:col-span-3 flex items-center gap-1.5">
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              title="Dari Tanggal"
              className="w-full px-2.5 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl text-slate-700"
            />
            <input
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              title="Sampai Tanggal"
              className="w-full px-2.5 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl text-slate-700"
            />
            {(searchQuery || filterTrainingId !== 'Semua' || filterStatus !== 'Semua' || dateFrom || dateTo) && (
              <button
                type="button"
                onClick={resetFilters}
                title="Reset Filter"
                className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 cursor-pointer shrink-0"
              >
                <RotateCcw size={14} />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* 6 KPI SUMMARY CARDS (SECTION H.1) */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
        <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs">
          <div className="text-[11px] font-bold text-slate-500">Total Peserta</div>
          <div className="text-2xl font-black text-slate-900 mt-1 tabular-nums">{kpi.totalParticipants}</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs">
          <div className="text-[11px] font-bold text-slate-500">Peserta Sudah Menilai</div>
          <div className="text-2xl font-black text-emerald-700 mt-1 tabular-nums">{kpi.completedParticipants}</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs">
          <div className="text-[11px] font-bold text-slate-500">Peserta Belum Menilai</div>
          <div className="text-2xl font-black text-amber-600 mt-1 tabular-nums">{kpi.incompleteParticipants}</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs">
          <div className="text-[11px] font-bold text-slate-500">Total Penilaian Masuk</div>
          <div className="text-2xl font-black text-indigo-700 mt-1 tabular-nums">{kpi.totalEvaluationsReceived}</div>
        </div>
        <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-4 shadow-xs">
          <div className="text-[11px] font-bold text-emerald-800">Persentase Penyelesaian</div>
          <div className="text-2xl font-black text-emerald-900 mt-1 tabular-nums">{kpi.completionPct}%</div>
        </div>
        <div className="bg-gradient-to-br from-emerald-800 to-teal-900 text-white rounded-2xl p-4 shadow-xs">
          <div className="text-[11px] font-bold text-emerald-200">Rata-rata Penilaian</div>
          <div className="text-xl font-black text-amber-300 mt-1 tabular-nums">
            {kpi.averageScore > 0 ? `${kpi.averageScore.toFixed(2)} / 4` : '-'}
          </div>
          <div className="text-[10px] text-emerald-100 tabular-nums">
            {kpi.achievementPct > 0 ? `${kpi.achievementPct}% · ${stats.overallPredicate}` : 'Belum ada data'}
          </div>
        </div>
      </div>

      {/* VIEW SWITCHER */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setActiveView('grafik')}
          className={`px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 transition-all cursor-pointer ${
            activeView === 'grafik'
              ? 'bg-emerald-700 text-white shadow-xs'
              : 'bg-white border border-slate-200 text-slate-700 hover:bg-emerald-50'
          }`}
        >
          <BarChart3 size={14} />
          <span>Grafik &amp; Ringkasan Evaluasi</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveView('indikator')}
          className={`px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 transition-all cursor-pointer ${
            activeView === 'indikator'
              ? 'bg-emerald-700 text-white shadow-xs'
              : 'bg-white border border-slate-200 text-slate-700 hover:bg-emerald-50'
          }`}
        >
          <Award size={14} />
          <span>Rekap Kelompok &amp; 38 Indikator</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveView('peserta')}
          className={`px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 transition-all cursor-pointer ${
            activeView === 'peserta'
              ? 'bg-emerald-700 text-white shadow-xs'
              : 'bg-white border border-slate-200 text-slate-700 hover:bg-emerald-50'
          }`}
        >
          <Users size={14} />
          <span>Data Peserta ({filteredParticipantRows.length})</span>
        </button>
      </div>

      {loading ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-xs text-slate-500">
          Memuat data Penilaian Pelatihan secara realtime...
        </div>
      ) : (
        <>
          {/* VIEW 1: GRAFIK & RINGKASAN EVALUASI (SECTION H.4 & H.6) */}
          {activeView === 'grafik' && (
            <div className="space-y-4">
              {/* Row 1: Overall A/B/C/D Distribution + I vs II Comparison */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {/* Overall Grade Distribution */}
                <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <h4 className="text-sm font-black text-slate-900">
                        Distribusi Nilai A / B / C / D Keseluruhan
                      </h4>
                      <p className="text-[11px] text-slate-500">
                        Dari {stats.totalCompletedEvaluations} penilaian peserta yang telah selesai
                      </p>
                    </div>
                  </div>

                  {/* Stacked Horizontal Bar */}
                  <div className="w-full h-4 rounded-full overflow-hidden bg-slate-100 flex">
                    <div
                      className="bg-emerald-600 h-full transition-all"
                      style={{ width: `${stats.gradePercentages.A}%` }}
                      title={`A (Baik Sekali): ${stats.gradePercentages.A}%`}
                    />
                    <div
                      className="bg-teal-500 h-full transition-all"
                      style={{ width: `${stats.gradePercentages.B}%` }}
                      title={`B (Baik): ${stats.gradePercentages.B}%`}
                    />
                    <div
                      className="bg-amber-400 h-full transition-all"
                      style={{ width: `${stats.gradePercentages.C}%` }}
                      title={`C (Cukup): ${stats.gradePercentages.C}%`}
                    />
                    <div
                      className="bg-rose-500 h-full transition-all"
                      style={{ width: `${stats.gradePercentages.D}%` }}
                      title={`D (Kurang): ${stats.gradePercentages.D}%`}
                    />
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    {TRAINING_RATING_OPTIONS.map((opt) => (
                      <div
                        key={opt.grade}
                        className={`rounded-xl border p-3 text-center ${opt.badgeClass}`}
                      >
                        <div className="text-[10px] font-black uppercase">{opt.shortLabel}</div>
                        <div className="text-lg font-black tabular-nums mt-0.5">
                          {stats.gradeTotals[opt.grade]}
                        </div>
                        <div className="text-[11px] font-bold tabular-nums opacity-80">
                          {stats.gradePercentages[opt.grade]}%
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Comparison: I. Panitia Penyelenggara vs II. Pelaksanaan Kursus */}
                <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-4">
                  <div>
                    <h4 className="text-sm font-black text-slate-900">
                      Perbandingan Panitia Penyelenggara vs Pelaksanaan Kursus
                    </h4>
                    <p className="text-[11px] text-slate-500">
                      Bobot: A=4, B=3, C=2, D=1 · Capaian = (Rata-rata / 4) × 100%
                    </p>
                  </div>

                  <div className="space-y-4">
                    {stats.mainGroupStats.map((mg) => (
                      <div
                        key={mg.mainGroup.key}
                        className="rounded-2xl bg-slate-50 border border-slate-200/80 p-3.5 space-y-2"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-black text-slate-900">
                            {mg.mainGroup.code}. {mg.mainGroup.label}
                          </span>
                          <span className="text-xs font-black text-emerald-800 tabular-nums">
                            {mg.totalResponses > 0
                              ? `${mg.averageScore.toFixed(2)} / 4.00 (${mg.achievementPct}%)`
                              : 'Belum ada data'}
                          </span>
                        </div>
                        <div className="w-full h-3 rounded-full bg-slate-200 overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all ${
                              mg.mainGroup.key === 'organizer' ? 'bg-emerald-600' : 'bg-teal-600'
                            }`}
                            style={{ width: `${Math.min(100, mg.achievementPct)}%` }}
                          />
                        </div>
                        <div className="flex flex-wrap items-center justify-between text-[11px] text-slate-600 gap-2">
                          <span>
                            A: <strong>{mg.countA}</strong> · B: <strong>{mg.countB}</strong> · C:{' '}
                            <strong>{mg.countC}</strong> · D: <strong>{mg.countD}</strong>
                          </span>
                          <span className="font-bold text-emerald-700">{mg.predicate}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Row 2: 8 Subgroup Average Chart */}
              <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-4">
                <div>
                  <h4 className="text-sm font-black text-slate-900">
                    Grafik Rata-rata Penilaian Per Kelompok / Subbagian (8 Aspek)
                  </h4>
                  <p className="text-[11px] text-slate-500">
                    Sekretariat, Akomodasi, Konsumsi, Kesehatan, Kurikulum, Pelatih, Metode &amp; Alat, dan Suasana &amp; Hubungan
                  </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  {stats.subGroupStats.map((sg) => (
                    <div key={sg.subGroup.key} className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs gap-2">
                        <span className="font-bold text-slate-800 truncate">
                          {sg.subGroup.fullTitle}
                        </span>
                        <span className="font-black text-emerald-800 tabular-nums shrink-0">
                          {sg.totalResponses > 0
                            ? `${sg.averageScore.toFixed(2)} (${sg.achievementPct}%)`
                            : '-'}
                        </span>
                      </div>
                      <div className="w-full h-2.5 rounded-full bg-slate-100 overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all ${
                            sg.averageScore >= 3.5
                              ? 'bg-emerald-600'
                              : sg.averageScore >= 2.75
                                ? 'bg-teal-500'
                                : sg.averageScore >= 1.75
                                  ? 'bg-amber-400'
                                  : sg.averageScore > 0
                                    ? 'bg-rose-500'
                                    : 'bg-slate-200'
                          }`}
                          style={{ width: `${Math.min(100, sg.achievementPct)}%` }}
                        />
                      </div>
                      <div className="text-[10px] text-slate-500 tabular-nums">
                        A: {sg.countA} · B: {sg.countB} · C: {sg.countC} · D: {sg.countD}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Row 3: Best & Needs Improvement Highlights */}
              {stats.totalCompletedEvaluations > 0 && (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  <div className="bg-emerald-50/70 border border-emerald-200 rounded-2xl p-4 space-y-2.5">
                    <div className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-emerald-800">
                      <TrendingUp size={15} /> Indikator Dengan Penilaian Terbaik
                    </div>
                    <div className="space-y-2">
                      {stats.bestIndicators.map((st) => (
                        <div
                          key={st.indicator.key}
                          className="bg-white rounded-xl border border-emerald-200/70 px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs"
                        >
                          <div>
                            <div className="font-bold text-slate-900">
                              {st.indicator.globalNum}. {st.indicator.label}
                            </div>
                            <div className="text-[10px] text-slate-500">
                              {st.indicator.mainGroupCode}.{st.indicator.subGroupCode}{' '}
                              {st.indicator.subGroupLabel}
                            </div>
                          </div>
                          <span className="font-black text-emerald-700 tabular-nums shrink-0">
                            {st.averageScore.toFixed(2)} ({st.achievementPct}%)
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="bg-amber-50/70 border border-amber-200 rounded-2xl p-4 space-y-2.5">
                    <div className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-amber-800">
                      <TrendingDown size={15} /> Indikator Prioritas Perbaikan
                    </div>
                    <div className="space-y-2">
                      {stats.improvementIndicators.map((st) => (
                        <div
                          key={st.indicator.key}
                          className="bg-white rounded-xl border border-amber-200/70 px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs"
                        >
                          <div>
                            <div className="font-bold text-slate-900">
                              {st.indicator.globalNum}. {st.indicator.label}
                            </div>
                            <div className="text-[10px] text-slate-500">
                              {st.indicator.mainGroupCode}.{st.indicator.subGroupCode}{' '}
                              {st.indicator.subGroupLabel}
                            </div>
                          </div>
                          <span className="font-black text-amber-800 tabular-nums shrink-0">
                            {st.averageScore.toFixed(2)} ({st.achievementPct}%)
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* Row 4: Per-Indicator Horizontal Bar Chart */}
              <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h4 className="text-sm font-black text-slate-900">
                      Grafik Hasil Penilaian Per Indikator ({visibleChartIndicators.length} Indikator)
                    </h4>
                    <p className="text-[11px] text-slate-500">
                      Capaian persentase masing-masing indikator berdasarkan jawaban peserta yang masuk
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {(
                      [
                        { id: 'all', label: 'Semua (38)' },
                        { id: 'organizer', label: 'I. Panitia (19)' },
                        { id: 'courseImplementation', label: 'II. Kursus (19)' },
                      ] as const
                    ).map((btn) => (
                      <button
                        key={btn.id}
                        type="button"
                        onClick={() => setChartGroupFilter(btn.id)}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer transition-all ${
                          chartGroupFilter === btn.id
                            ? 'bg-emerald-700 text-white'
                            : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                        }`}
                      >
                        {btn.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-2.5">
                  {visibleChartIndicators.map((st) => (
                    <div key={st.indicator.key} className="space-y-1">
                      <div className="flex items-center justify-between text-[11px] gap-2">
                        <span className="font-semibold text-slate-700 truncate">
                          <span className="text-slate-400 mr-1 tabular-nums">
                            {st.indicator.globalNum}.
                          </span>
                          {st.indicator.label}
                        </span>
                        <span className="font-bold text-slate-900 tabular-nums shrink-0">
                          {st.totalResponses > 0
                            ? `${st.averageScore.toFixed(2)} (${st.achievementPct}%)`
                            : '-'}
                        </span>
                      </div>
                      <div className="w-full h-2 rounded-full bg-slate-100 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-emerald-600 transition-all"
                          style={{ width: `${Math.min(100, st.achievementPct)}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Row 5: Participant Suggestions Feed */}
              <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <MessageSquare size={16} className="text-emerald-700" />
                    <h4 className="text-sm font-black text-slate-900">
                      Saran Peserta untuk Penyelenggaraan Pelatihan ({completedWithSuggestions.length})
                    </h4>
                  </div>
                </div>

                {completedWithSuggestions.length === 0 ? (
                  <p className="text-xs text-slate-500 italic py-4 text-center">
                    Belum ada saran tertulis yang masuk dari peserta.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {completedWithSuggestions.map((ev) => (
                      <div
                        key={ev.id}
                        className="rounded-2xl bg-slate-50 border border-slate-200/80 p-3.5 space-y-1.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-black text-slate-900">
                            {ev.participantName}
                          </span>
                          <span className="text-[10px] font-semibold text-slate-500">
                            {formatDateShortId(ev.completedAt || ev.evaluationDate)}
                          </span>
                        </div>
                        <div className="text-[10px] font-bold text-emerald-700">
                          {ev.trainingName}
                        </div>
                        <p className="text-xs text-slate-700 whitespace-pre-line leading-relaxed pt-0.5">
                          {ev.suggestions}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* VIEW 2: REKAP KELOMPOK & 38 INDIKATOR (SECTION H.4 & H.5) */}
          {activeView === 'indikator' && (
            <div className="space-y-4">
              {/* Group Recap Table */}
              <div className="bg-white border border-slate-200 rounded-2xl shadow-xs overflow-hidden">
                <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50">
                  <h4 className="text-sm font-black text-slate-900">
                    Rekap Penilaian Berdasarkan Kelompok &amp; Subbagian
                  </h4>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-50/70 border-b border-slate-200 text-[11px] font-black uppercase text-slate-600">
                        <th className="py-2.5 px-4">Kelompok / Subbagian</th>
                        <th className="py-2.5 px-3 text-right">A</th>
                        <th className="py-2.5 px-3 text-right">B</th>
                        <th className="py-2.5 px-3 text-right">C</th>
                        <th className="py-2.5 px-3 text-right">D</th>
                        <th className="py-2.5 px-3 text-right">Rata-rata</th>
                        <th className="py-2.5 px-4 text-right">Capaian</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {stats.mainGroupStats.map((mg) => (
                        <React.Fragment key={mg.mainGroup.key}>
                          <tr className="bg-emerald-50/70 font-black text-emerald-950">
                            <td className="py-2.5 px-4">
                              {mg.mainGroup.code}. {mg.mainGroup.label}
                            </td>
                            <td className="py-2.5 px-3 text-right tabular-nums">{mg.countA}</td>
                            <td className="py-2.5 px-3 text-right tabular-nums">{mg.countB}</td>
                            <td className="py-2.5 px-3 text-right tabular-nums">{mg.countC}</td>
                            <td className="py-2.5 px-3 text-right tabular-nums">{mg.countD}</td>
                            <td className="py-2.5 px-3 text-right tabular-nums">
                              {mg.totalResponses > 0 ? mg.averageScore.toFixed(2) : '-'}
                            </td>
                            <td className="py-2.5 px-4 text-right tabular-nums">
                              {mg.totalResponses > 0 ? `${mg.achievementPct}%` : '-'}
                            </td>
                          </tr>
                          {stats.subGroupStats
                            .filter((sg) => sg.subGroup.mainGroupKey === mg.mainGroup.key)
                            .map((sg) => (
                              <tr key={sg.subGroup.key} className="hover:bg-slate-50">
                                <td className="py-2 px-4 pl-8 font-semibold text-slate-800">
                                  {sg.subGroup.code}. {sg.subGroup.label}
                                </td>
                                <td className="py-2 px-3 text-right tabular-nums text-emerald-700 font-bold">
                                  {sg.countA}
                                </td>
                                <td className="py-2 px-3 text-right tabular-nums text-teal-700 font-bold">
                                  {sg.countB}
                                </td>
                                <td className="py-2 px-3 text-right tabular-nums text-amber-700 font-bold">
                                  {sg.countC}
                                </td>
                                <td className="py-2 px-3 text-right tabular-nums text-rose-700 font-bold">
                                  {sg.countD}
                                </td>
                                <td className="py-2 px-3 text-right tabular-nums font-bold text-slate-900">
                                  {sg.totalResponses > 0 ? sg.averageScore.toFixed(2) : '-'}
                                </td>
                                <td className="py-2 px-4 text-right tabular-nums font-bold text-emerald-700">
                                  {sg.totalResponses > 0 ? `${sg.achievementPct}%` : '-'}
                                </td>
                              </tr>
                            ))}
                        </React.Fragment>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* All 38 Indicators Table (Section H.5) */}
              <div className="bg-white border border-slate-200 rounded-2xl shadow-xs overflow-hidden">
                <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
                  <h4 className="text-sm font-black text-slate-900">
                    Rekap Setiap Indikator (38 Indikator)
                  </h4>
                  <span className="text-[11px] font-bold text-slate-500">
                    A=4 · B=3 · C=2 · D=1
                  </span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-50/70 border-b border-slate-200 text-[11px] font-black uppercase text-slate-600">
                        <th className="py-2.5 px-3 text-center w-12">No</th>
                        <th className="py-2.5 px-4">Indikator</th>
                        <th className="py-2.5 px-3 text-right">A</th>
                        <th className="py-2.5 px-3 text-right">B</th>
                        <th className="py-2.5 px-3 text-right">C</th>
                        <th className="py-2.5 px-3 text-right">D</th>
                        <th className="py-2.5 px-3 text-right">Rata-rata</th>
                        <th className="py-2.5 px-4 text-right">Capaian</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {stats.indicatorStats.map((st) => (
                        <tr key={st.indicator.key} className="hover:bg-slate-50">
                          <td className="py-2.5 px-3 text-center font-bold text-slate-500 tabular-nums">
                            {st.indicator.globalNum}
                          </td>
                          <td className="py-2.5 px-4">
                            <div className="font-semibold text-slate-900">{st.indicator.label}</div>
                            <div className="text-[10px] text-slate-400">
                              {st.indicator.mainGroupCode}.{st.indicator.subGroupCode}{' '}
                              {st.indicator.subGroupLabel}
                            </div>
                          </td>
                          <td className="py-2.5 px-3 text-right tabular-nums font-bold text-emerald-700">
                            {st.countA}
                          </td>
                          <td className="py-2.5 px-3 text-right tabular-nums font-bold text-teal-700">
                            {st.countB}
                          </td>
                          <td className="py-2.5 px-3 text-right tabular-nums font-bold text-amber-700">
                            {st.countC}
                          </td>
                          <td className="py-2.5 px-3 text-right tabular-nums font-bold text-rose-700">
                            {st.countD}
                          </td>
                          <td className="py-2.5 px-3 text-right tabular-nums font-black text-slate-900">
                            {st.totalResponses > 0 ? st.averageScore.toFixed(2) : '-'}
                          </td>
                          <td className="py-2.5 px-4 text-right tabular-nums font-bold text-emerald-700">
                            {st.totalResponses > 0 ? `${st.achievementPct}%` : '-'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* VIEW 3: TABEL DATA PESERTA (SECTION H.2) */}
          {activeView === 'peserta' && (
            <div className="bg-white border border-slate-200 rounded-2xl shadow-xs overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-black uppercase text-slate-600">
                      <th className="py-3 px-4 w-12 text-center">No</th>
                      <th className="py-3 px-4">Nama Peserta</th>
                      <th className="py-3 px-4">Program Pelatihan</th>
                      <th className="py-3 px-4 text-center">Progres</th>
                      <th className="py-3 px-4 text-center">Status</th>
                      <th className="py-3 px-4 text-center">Tanggal Penilaian</th>
                      <th className="py-3 px-4 text-center">Detail</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredParticipantRows.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="py-10 text-center text-slate-400">
                          Tidak ada data peserta yang sesuai dengan filter.
                        </td>
                      </tr>
                    ) : (
                      filteredParticipantRows.map((row, idx) => (
                        <tr key={row.id} className="hover:bg-slate-50/80">
                          <td className="py-3 px-4 text-center font-bold text-slate-500 tabular-nums">
                            {idx + 1}
                          </td>
                          <td className="py-3 px-4">
                            <div className="font-bold text-slate-900">{row.identity.nama}</div>
                            <div className="text-[10px] text-slate-500">
                              {row.identity.noKta || 'Tanpa KTA'}
                              {row.identity.asalDaerah ? ` · ${row.identity.asalDaerah}` : ''}
                            </div>
                          </td>
                          <td className="py-3 px-4 font-medium text-slate-700">
                            {row.trainingName}
                          </td>
                          <td className="py-3 px-4 text-center">
                            <div className="inline-flex flex-col items-center gap-1 min-w-[90px]">
                              <span className="font-black text-slate-800 tabular-nums">
                                {row.progress.answeredCount}/{TOTAL_TRAINING_INDICATORS} (
                                {formatIndonesianPercent(row.progress.percentage)})
                              </span>
                              <div className="w-24 h-1.5 rounded-full bg-slate-100 overflow-hidden">
                                <div
                                  className={`h-full rounded-full ${
                                    row.progress.isComplete ? 'bg-emerald-600' : 'bg-amber-400'
                                  }`}
                                  style={{ width: `${Math.min(100, row.progress.percentage)}%` }}
                                />
                              </div>
                            </div>
                          </td>
                          <td className="py-3 px-4 text-center">
                            {row.progress.status === 'completed' ? (
                              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-emerald-100 text-emerald-800 font-bold text-[11px]">
                                <CheckCircle2 size={12} /> Selesai
                              </span>
                            ) : row.progress.status === 'in_progress' ? (
                              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-amber-100 text-amber-800 font-bold text-[11px]">
                                <Clock size={12} /> Sedang Dikerjakan
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-slate-100 text-slate-500 font-bold text-[11px]">
                                Belum Dimulai
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-4 text-center text-slate-600 tabular-nums">
                            {row.evaluation
                              ? formatDateShortId(
                                  row.evaluation.completedAt || row.evaluation.evaluationDate
                                )
                              : '-'}
                          </td>
                          <td className="py-3 px-4 text-center">
                            {row.evaluation ? (
                              <button
                                type="button"
                                onClick={() => setDetailEval(row.evaluation)}
                                className="px-3 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-800 font-bold text-[11px] inline-flex items-center gap-1 cursor-pointer"
                              >
                                <Eye size={13} /> Detail
                              </button>
                            ) : (
                              <span className="text-[11px] text-slate-400">-</span>
                            )}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}

      {/* INDIVIDUAL PARTICIPANT DETAIL MODAL (SECTION H.3) */}
      {detailEval && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5">
          <div className="bg-white rounded-3xl max-w-4xl w-full max-h-[90vh] flex flex-col shadow-2xl border border-slate-200 overflow-hidden">
            <div className="p-4 sm:p-5 bg-emerald-900 text-white flex items-start justify-between gap-3">
              <div>
                <span className="text-[10px] font-black uppercase tracking-widest text-emerald-200">
                  DETAIL PENILAIAN PELATIHAN PESERTA
                </span>
                <h4 className="text-base sm:text-lg font-black mt-0.5">
                  {detailEval.participantName}
                </h4>
                <p className="text-xs text-emerald-100">
                  {detailEval.trainingName} · Diisi pada{' '}
                  {formatDateShortId(detailEval.completedAt || detailEval.evaluationDate)}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => exportSingleParticipantTrainingEvalPdf(detailEval)}
                  className="px-3 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <FileText size={13} /> Export PDF
                </button>
                <button
                  type="button"
                  onClick={() => setDetailEval(null)}
                  className="p-2 rounded-xl bg-white/15 hover:bg-white/25 text-white cursor-pointer"
                >
                  <X size={16} />
                </button>
              </div>
            </div>

            <div className="p-4 sm:p-6 overflow-y-auto space-y-5">
              {(() => {
                const prog = computeTrainingEvaluationProgress(
                  detailEval.answers,
                  detailEval.completionStatus
                );
                const avg = computeSingleParticipantTrainingAverage(detailEval.answers);
                return (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
                      <div className="text-[10px] font-bold text-slate-500 uppercase">Status</div>
                      <div className="text-xs font-black text-emerald-800 mt-0.5">
                        {prog.isComplete ? 'Selesai (100%)' : `Draf (${prog.answeredCount}/38)`}
                      </div>
                    </div>
                    <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
                      <div className="text-[10px] font-bold text-slate-500 uppercase">Rata-rata</div>
                      <div className="text-xs font-black text-slate-900 mt-0.5 tabular-nums">
                        {avg.averageScore.toFixed(2)} / 4.00 ({avg.achievementPct}%)
                      </div>
                    </div>
                    <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
                      <div className="text-[10px] font-bold text-slate-500 uppercase">No. KTA</div>
                      <div className="text-xs font-bold text-slate-800 mt-0.5">
                        {detailEval.participantNoKta || '-'}
                      </div>
                    </div>
                    <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
                      <div className="text-[10px] font-bold text-slate-500 uppercase">Kwarda/Daerah</div>
                      <div className="text-xs font-bold text-slate-800 mt-0.5 truncate">
                        {detailEval.participantAsalDaerah || '-'}
                      </div>
                    </div>
                  </div>
                );
              })()}

              {TRAINING_EVALUATION_GROUPS.map((group) => (
                <div key={group.key} className="space-y-3">
                  <h5 className="text-xs font-black uppercase tracking-wider text-emerald-900 bg-emerald-50 border border-emerald-200 px-3 py-2 rounded-xl">
                    {group.code}. {group.label}
                  </h5>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {group.subGroups.map((sub) => (
                      <div
                        key={sub.key}
                        className="rounded-2xl border border-slate-200 overflow-hidden"
                      >
                        <div className="px-3 py-2 bg-slate-50 border-b border-slate-200 text-xs font-black text-slate-800">
                          {sub.code}. {sub.label}
                        </div>
                        <div className="divide-y divide-slate-100">
                          {sub.indicators.map((ind) => {
                            const grade = getAnswerForIndicator(detailEval.answers, ind);
                            const opt = TRAINING_RATING_OPTIONS.find((o) => o.grade === grade);
                            const remark = detailEval.remarks?.[ind.key];
                            return (
                              <div
                                key={ind.key}
                                className="px-3 py-2 flex items-start justify-between gap-2 text-xs"
                              >
                                <div>
                                  <div className="font-medium text-slate-800">
                                    <span className="text-slate-400 mr-1 tabular-nums">
                                      {ind.sectionNum}.
                                    </span>
                                    {ind.label}
                                  </div>
                                  {remark && (
                                    <div className="text-[11px] text-slate-500 italic">
                                      Ket: {remark}
                                    </div>
                                  )}
                                </div>
                                <span
                                  className={`px-2 py-0.5 rounded-md border font-black text-[10px] shrink-0 ${
                                    opt?.badgeClass ||
                                    'bg-slate-100 text-slate-400 border-slate-200'
                                  }`}
                                >
                                  {opt ? opt.shortLabel : '-'}
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ))}

              <div className="rounded-2xl bg-amber-50/70 border border-amber-200 p-4 space-y-1">
                <div className="text-xs font-black text-amber-900 flex items-center gap-1.5">
                  <MessageSquare size={14} /> Saran untuk Penyelenggaraan Pelatihan
                </div>
                <p className="text-xs text-slate-800 whitespace-pre-line leading-relaxed">
                  {detailEval.suggestions?.trim() || '(Tidak ada saran tertulis)'}
                </p>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
