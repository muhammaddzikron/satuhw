import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Award,
  BarChart3,
  Calendar,
  CheckCircle2,
  Clock,
  Eye,
  FileSpreadsheet,
  FileText,
  Filter,
  GraduationCap,
  MessageSquare,
  RefreshCw,
  Search,
  Star,
  TrendingDown,
  TrendingUp,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import {
  ActiveTrainingTrainer,
  GRADE_LABEL_MAP,
  TRAINER_EVALUATION_INDICATORS,
  TRAINER_RATING_OPTIONS,
  TrainerAggregatedSummary,
  TrainerEvaluationRecord,
  computeIndicatorStats,
  computeSingleEvaluationAverage,
  getScorePredicate,
} from '../../types/trainerEvaluation';
import {
  computeParticipantEvaluationProgress,
  doesEvaluationMatchParticipant,
  doesEvaluationMatchTrainer,
  doesEvaluationMatchTraining,
  getActiveTrainersForActivity,
  resolveCanonicalParticipantId,
  resolveCanonicalTrainingId,
  slugifyEvaluationKey,
  trainerEvaluationService,
} from '../../services/trainerEvaluationService';
import {
  doesTrainingAppMatchActivity,
  getUnifiedParticipantIdentity,
  isLegacySoloOrPlainJayaMelati1Activity,
  isLegacySoloTrainingParticipant,
} from '../../utils/trainingUtils';
import {
  exportSingleTrainerDetailPdf,
  exportTrainerEvaluationsExcel,
  exportTrainerEvaluationsPdf,
} from '../../utils/trainerEvaluationExport';

interface AdminTrainerEvaluationPanelProps {
  trainingApps: any[];
  trainingActivities: any[];
  memberLookupMap: Map<string, any>;
  members?: any[];
  settings: any;
  showToast?: (type: 'success' | 'error' | 'info', msg: string) => void;
}

const formatDateTimeId = (iso?: string): string => {
  if (!iso) return '-';
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return iso;
  return new Date(ms).toLocaleString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
};

const isApprovedParticipant = (app: any): boolean => {
  if (!app || isLegacySoloTrainingParticipant(app)) return false;
  const st = String(app.status || '').toLowerCase().trim();
  return st === 'approved' || st === 'aktif' || st === 'terverifikasi' || st === 'disetujui';
};

export const AdminTrainerEvaluationPanel: React.FC<AdminTrainerEvaluationPanelProps> = ({
  trainingApps,
  trainingActivities,
  memberLookupMap,
  members = [],
  settings,
  showToast,
}) => {
  const [evaluations, setEvaluations] = useState<TrainerEvaluationRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [filterTrainingId, setFilterTrainingId] = useState('Semua');
  const [filterTrainerId, setFilterTrainerId] = useState('Semua');
  const [filterStatus, setFilterStatus] = useState<'Semua' | 'selesai' | 'proses' | 'belum'>('Semua');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  // Views & Detail Modals
  const [viewMode, setViewMode] = useState<'pelatih' | 'peserta'>('pelatih');
  const [selectedTrainerKey, setSelectedTrainerKey] = useState<string | null>(null);
  const [detailEvaluation, setDetailEvaluation] = useState<TrainerEvaluationRecord | null>(null);

  useEffect(() => {
    const unsub = trainerEvaluationService.subscribeAllEvaluations((records) => {
      setEvaluations(records.filter((r) => r.trainerRole !== 'Asisten Pelatih'));
      setLoading(false);
    });
    return () => unsub();
  }, []);

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      const fresh = await trainerEvaluationService.getAllEvaluations();
      setEvaluations(fresh.filter((r) => r.trainerRole !== 'Asisten Pelatih'));
      showToast?.('success', 'Data Penilaian Pelatih berhasil disegarkan.');
    } catch {
      showToast?.('error', 'Gagal menyegarkan data Penilaian Pelatih.');
    } finally {
      setRefreshing(false);
    }
  };

  // Valid non-legacy training activities
  const validActivities = useMemo(
    () =>
      (Array.isArray(trainingActivities) ? trainingActivities : []).filter(
        (a) => a && !isLegacySoloOrPlainJayaMelati1Activity(a)
      ),
    [trainingActivities]
  );

  // Active approved participants
  const approvedApps = useMemo(
    () => (Array.isArray(trainingApps) ? trainingApps : []).filter(isApprovedParticipant),
    [trainingApps]
  );

  // Map every activity -> active trainers list
  const { activityTrainerMap, activityTrainerEntries } = useMemo(() => {
    type ActivityTrainerEntry = {
      activity: any;
      trainingId: string;
      trainingName: string;
      trainers: ActiveTrainingTrainer[];
    };
    const map = new Map<string, ActivityTrainerEntry>();
    const entries: ActivityTrainerEntry[] = [];
    validActivities.forEach((act) => {
      const trainingId = resolveCanonicalTrainingId(act);
      const trainingName = String(act.namaKegiatan || act.jenisPelatihan || 'Pelatihan HW').trim();
      const trainers = getActiveTrainersForActivity(act, settings, members);
      const entry: ActivityTrainerEntry = { activity: act, trainingId, trainingName, trainers };
      map.set(trainingId, entry);
      entries.push(entry);
    });
    return { activityTrainerMap: map, activityTrainerEntries: entries };
  }, [validActivities, settings, members]);

  // All unique trainer options for dropdown filter
  const allActiveTrainers = useMemo(() => {
    const list: ActiveTrainingTrainer[] = [];
    activityTrainerMap.forEach((entry) => {
      if (filterTrainingId !== 'Semua' && entry.trainingId !== filterTrainingId) return;
      entry.trainers.forEach((t) => list.push(t));
    });
    return list;
  }, [activityTrainerMap, filterTrainingId]);

  const uniqueTrainerFilterOptions = useMemo(() => {
    const map = new Map<string, string>();
    allActiveTrainers.forEach((t) => map.set(t.trainerId, t.trainerName));
    evaluations.forEach((ev) => {
      if (!map.has(ev.trainerId)) map.set(ev.trainerId, ev.trainerName);
    });
    return Array.from(map.entries()).map(([id, name]) => ({ id, name }));
  }, [allActiveTrainers, evaluations]);

  // Filter evaluations by date range, training, trainer, search
  const dateAndScopeFilteredEvaluations = useMemo(() => {
    const fromMs = dateFrom ? Date.parse(`${dateFrom}T00:00:00`) : null;
    const toMs = dateTo ? Date.parse(`${dateTo}T23:59:59.999`) : null;
    const q = searchQuery.toLowerCase().trim();

    return evaluations.filter((ev) => {
      if (ev.trainerRole === 'Asisten Pelatih') return false;
      if (filterTrainingId !== 'Semua') {
        const entry = activityTrainerMap.get(filterTrainingId);
        if (!doesEvaluationMatchTraining(ev, filterTrainingId, entry?.trainingName)) {
          return false;
        }
      }
      if (filterTrainerId !== 'Semua' && ev.trainerId !== filterTrainerId) {
        return false;
      }
      if (fromMs !== null || toMs !== null) {
        const createdMs = Date.parse(ev.createdAt);
        if (Number.isFinite(createdMs)) {
          if (fromMs !== null && createdMs < fromMs) return false;
          if (toMs !== null && createdMs > toMs) return false;
        }
      }
      if (q) {
        const hay = `${ev.participantName} ${ev.trainerName} ${ev.trainingName} ${ev.participantNoKta || ''} ${ev.suggestions || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [evaluations, filterTrainingId, filterTrainerId, dateFrom, dateTo, searchQuery, activityTrainerMap]);

  // Helper: get target approved participants for a training activity
  const getParticipantsForTraining = (trainingId: string) => {
    const entry = activityTrainerMap.get(trainingId);
    if (!entry) return [];
    return approvedApps.filter((app) =>
      doesTrainingAppMatchActivity(app, entry.activity, validActivities)
    );
  };

  // Build aggregated summary per (trainingId + trainerId)
  const trainerSummaries = useMemo<TrainerAggregatedSummary[]>(() => {
    const q = searchQuery.toLowerCase().trim();
    const summariesMap = new Map<string, TrainerAggregatedSummary>();

    const buildSummary = (
      trainer: ActiveTrainingTrainer,
      targetCount: number,
      matchedEvals: TrainerEvaluationRecord[]
    ): TrainerAggregatedSummary => {
      const stats = computeIndicatorStats(matchedEvals);
      const evaluatorCount = matchedEvals.length;
      const effectiveTarget = Math.max(targetCount, evaluatorCount);
      const notEvaluatedCount = Math.max(0, targetCount - evaluatorCount);
      const responseRatePct =
        effectiveTarget > 0 ? Math.min(100, Math.round((evaluatorCount / effectiveTarget) * 100)) : 0;

      return {
        trainerId: trainer.trainerId,
        trainerName: trainer.trainerName,
        trainerRole: trainer.role,
        trainingId: trainer.trainingId,
        trainingName: trainer.trainingName,
        evaluatorCount,
        targetParticipantCount: targetCount,
        notEvaluatedCount,
        responseRatePct,
        averageScore: stats.averageScore,
        achievementPct: stats.achievementPct,
        predicate: getScorePredicate(stats.averageScore),
        gradeTotals: stats.gradeTotals,
        gradePercentages: stats.gradePercentages,
        indicatorStats: stats.indicatorStats,
        highestIndicators: stats.highestIndicators,
        lowestIndicators: stats.lowestIndicators,
        evaluations: [...matchedEvals].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)),
      };
    };

    // 1. Seed from all active trainers in scoped activities
    activityTrainerMap.forEach((entry) => {
      if (filterTrainingId !== 'Semua' && entry.trainingId !== filterTrainingId) return;
      const targetParticipants = getParticipantsForTraining(entry.trainingId);
      entry.trainers.forEach((trainer) => {
        if (filterTrainerId !== 'Semua' && trainer.trainerId !== filterTrainerId) return;
        const matchedEvals = dateAndScopeFilteredEvaluations.filter(
          (ev) =>
            doesEvaluationMatchTraining(ev, entry.trainingId, entry.trainingName) &&
            doesEvaluationMatchTrainer(ev, trainer)
        );
        const key = `${entry.trainingId}::${trainer.trainerId}`;
        summariesMap.set(key, buildSummary(trainer, targetParticipants.length, matchedEvals));
      });
    });

    // 2. Preserve historical evaluations even if trainer was later unassigned
    dateAndScopeFilteredEvaluations.forEach((ev) => {
      const matchedEntry = activityTrainerEntries.find((e) =>
        doesEvaluationMatchTraining(ev, e.trainingId, e.trainingName)
      );
      const canonicalTid = matchedEntry?.trainingId || ev.trainingId;
      const key = `${canonicalTid}::${ev.trainerId}`;
      if (!summariesMap.has(key)) {
        const targetParticipants = matchedEntry ? getParticipantsForTraining(matchedEntry.trainingId) : [];
        const matchedEvals = dateAndScopeFilteredEvaluations.filter(
          (item) =>
            slugifyEvaluationKey(item.trainingId, 100) === slugifyEvaluationKey(ev.trainingId, 100) &&
            item.trainerId === ev.trainerId
        );
        summariesMap.set(
          key,
          buildSummary(
            {
              trainerId: ev.trainerId,
              trainerName: ev.trainerName,
              role: ev.trainerRole || 'Pelatih',
              trainingId: canonicalTid,
              trainingName: matchedEntry?.trainingName || ev.trainingName,
            },
            targetParticipants.length,
            matchedEvals
          )
        );
      }
    });

    return Array.from(summariesMap.values()).filter((s) => {
      if (filterStatus === 'selesai') {
        if (!(s.evaluatorCount > 0 && s.targetParticipantCount > 0 && s.evaluatorCount >= s.targetParticipantCount)) {
          return false;
        }
      } else if (filterStatus === 'proses') {
        if (!(s.evaluatorCount > 0 && (s.targetParticipantCount === 0 || s.evaluatorCount < s.targetParticipantCount))) {
          return false;
        }
      } else if (filterStatus === 'belum') {
        if (s.evaluatorCount > 0) return false;
      }

      if (q) {
        const matchesSelf =
          s.trainerName.toLowerCase().includes(q) ||
          s.trainingName.toLowerCase().includes(q) ||
          s.evaluations.some((ev) => ev.participantName.toLowerCase().includes(q));
        if (!matchesSelf) return false;
      }
      return true;
    });
  }, [
    activityTrainerMap,
    approvedApps,
    validActivities,
    filterTrainingId,
    filterTrainerId,
    filterStatus,
    searchQuery,
    dateAndScopeFilteredEvaluations,
  ]);

  // Build per-participant completion status list
  const participantCompletionRows = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    const scopedApps =
      filterTrainingId === 'Semua'
        ? approvedApps
        : getParticipantsForTraining(filterTrainingId);

    return scopedApps
      .map((app) => {
        const idn = getUnifiedParticipantIdentity(app, memberLookupMap);
        const matchedEntry =
          activityTrainerEntries.find((e) =>
            doesTrainingAppMatchActivity(app, e.activity, validActivities)
          ) || null;
        const activeTrainers = matchedEntry?.trainers || [];
        const pid = resolveCanonicalParticipantId(app);
        const pEvals = evaluations.filter(
          (ev) =>
            (!matchedEntry || doesEvaluationMatchTraining(ev, matchedEntry.trainingId, matchedEntry.trainingName)) &&
            doesEvaluationMatchParticipant(ev, pid, app)
        );
        const progress = computeParticipantEvaluationProgress(activeTrainers, pEvals);
        return {
          app,
          identity: idn,
          trainingId: matchedEntry?.trainingId || resolveCanonicalTrainingId(null, app),
          trainingName: matchedEntry?.trainingName || idn.programPelatihan,
          progress,
          evaluations: pEvals,
        };
      })
      .filter((row) => {
        if (filterStatus === 'selesai' && !row.progress.isComplete) return false;
        if (filterStatus === 'proses' && (row.progress.evaluatedCount === 0 || row.progress.isComplete)) return false;
        if (filterStatus === 'belum' && row.progress.evaluatedCount > 0) return false;
        if (q) {
          const hay = `${row.identity.nama} ${row.identity.noKta} ${row.identity.asalDaerah} ${row.trainingName}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      });
  }, [
    approvedApps,
    filterTrainingId,
    filterStatus,
    searchQuery,
    memberLookupMap,
    activityTrainerMap,
    validActivities,
    evaluations,
  ]);

  // Overall KPI Summary (Section F.1 — 6 KPI cards)
  const kpi = useMemo(() => {
    const scopedApps =
      filterTrainingId === 'Semua'
        ? approvedApps
        : getParticipantsForTraining(filterTrainingId);

    let completedParticipants = 0;
    let incompleteParticipants = 0;
    let totalExpectedEvaluations = 0;
    let totalCompletedExpected = 0;

    scopedApps.forEach((app) => {
      const matchedEntry = activityTrainerEntries.find((e) =>
        doesTrainingAppMatchActivity(app, e.activity, validActivities)
      );
      const trainers = matchedEntry?.trainers || [];
      const pid = resolveCanonicalParticipantId(app);
      const pEvals = evaluations.filter(
        (ev) =>
          (!matchedEntry || doesEvaluationMatchTraining(ev, matchedEntry.trainingId, matchedEntry.trainingName)) &&
          doesEvaluationMatchParticipant(ev, pid, app)
      );
      const prog = computeParticipantEvaluationProgress(trainers, pEvals);
      if (trainers.length > 0) {
        totalExpectedEvaluations += trainers.length;
        totalCompletedExpected += prog.evaluatedCount;
        if (prog.isComplete) completedParticipants += 1;
        else incompleteParticipants += 1;
      } else {
        incompleteParticipants += 1;
      }
    });

    const overallCompletionPct =
      totalExpectedEvaluations > 0
        ? Math.round((totalCompletedExpected / totalExpectedEvaluations) * 100)
        : 0;

    return {
      totalParticipants: scopedApps.length,
      totalActiveTrainers: allActiveTrainers.length,
      totalEvaluationsReceived: dateAndScopeFilteredEvaluations.length,
      completedParticipants,
      incompleteParticipants,
      overallCompletionPct,
    };
  }, [
    approvedApps,
    filterTrainingId,
    activityTrainerMap,
    validActivities,
    evaluations,
    allActiveTrainers.length,
    dateAndScopeFilteredEvaluations.length,
  ]);

  const selectedTrainerSummary = useMemo(() => {
    if (!selectedTrainerKey) return null;
    return (
      trainerSummaries.find((s) => `${s.trainingId}::${s.trainerId}` === selectedTrainerKey) || null
    );
  }, [trainerSummaries, selectedTrainerKey]);

  const activeFilterLabel =
    filterTrainingId === 'Semua'
      ? 'Semua Program'
      : activityTrainerMap.get(filterTrainingId)?.trainingName || filterTrainingId;

  const hasActiveFilters =
    searchQuery.trim() !== '' ||
    filterTrainingId !== 'Semua' ||
    filterTrainerId !== 'Semua' ||
    filterStatus !== 'Semua' ||
    dateFrom !== '' ||
    dateTo !== '';

  const resetFilters = () => {
    setSearchQuery('');
    setFilterTrainingId('Semua');
    setFilterTrainerId('Semua');
    setFilterStatus('Semua');
    setDateFrom('');
    setDateTo('');
  };

  /* ============================================================================
   * DETAIL VIEW: RINCIAN PENILAIAN PER PELATIH (SECTION F.3 & F.4)
   * ========================================================================== */
  if (selectedTrainerSummary) {
    const s = selectedTrainerSummary;
    return (
      <div className="space-y-4 text-left">
        {/* Top Action Bar */}
        <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSelectedTrainerKey(null)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold shrink-0 cursor-pointer"
            >
              <ArrowLeft size={14} /> Kembali ke Rekap
            </button>
            <div className="min-w-0">
              <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-700">
                Detail Penilaian Pelatih · {s.trainerRole}
              </div>
              <h3 className="text-base font-black text-slate-900 truncate">{s.trainerName}</h3>
              <p className="text-xs text-slate-500 truncate">{s.trainingName}</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                exportTrainerEvaluationsExcel([s], s.evaluations, s.trainerName);
                showToast?.('success', `Detail penilaian ${s.trainerName} diekspor ke Excel.`);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white border border-slate-200 hover:bg-emerald-50 text-emerald-700 text-xs font-semibold cursor-pointer"
            >
              <FileSpreadsheet size={14} /> Export Excel
            </button>
            <button
              type="button"
              onClick={() => {
                exportSingleTrainerDetailPdf(s);
                showToast?.('success', `Detail penilaian ${s.trainerName} diekspor ke PDF.`);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white border border-slate-200 hover:bg-rose-50 text-rose-600 text-xs font-semibold cursor-pointer"
            >
              <FileText size={14} /> Export PDF
            </button>
          </div>
        </div>

        {/* Identity & Summary KPI Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs">
            <div className="text-[11px] font-medium text-slate-500">Peserta Sudah Menilai</div>
            <div className="text-2xl font-black text-emerald-700 mt-1 tabular-nums">{s.evaluatorCount}</div>
            <div className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
              dari {s.targetParticipantCount} target ({s.responseRatePct}%)
            </div>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs">
            <div className="text-[11px] font-medium text-slate-500">Peserta Belum Menilai</div>
            <div className="text-2xl font-black text-amber-700 mt-1 tabular-nums">{s.notEvaluatedCount}</div>
            <div className="text-[11px] text-slate-500 mt-0.5">Peserta aktif belum mengisi</div>
          </div>
          <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4 shadow-xs">
            <div className="text-[11px] font-semibold text-emerald-800">Skor Rata-rata (1–4)</div>
            <div className="text-2xl font-black text-emerald-950 mt-1 tabular-nums">
              {s.evaluatorCount > 0 ? s.averageScore.toFixed(2) : '-'}
            </div>
            <div className="text-[11px] font-semibold text-emerald-700 mt-0.5">{s.predicate}</div>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs">
            <div className="text-[11px] font-medium text-slate-500">Persentase Capaian</div>
            <div className="text-2xl font-black text-teal-700 mt-1 tabular-nums">
              {s.evaluatorCount > 0 ? `${s.achievementPct}%` : '-'}
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">Bobot A=4, B=3, C=2, D=1</div>
          </div>
        </div>

        {/* Highlight Cards: Best vs Needs Improvement */}
        {s.evaluatorCount > 0 && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="bg-emerald-50/70 border border-emerald-200 rounded-2xl p-4 space-y-2">
              <div className="flex items-center gap-2 text-xs font-black text-emerald-900">
                <TrendingUp size={15} className="text-emerald-600" />
                <span>Aspek Penilaian Tertinggi</span>
              </div>
              <div className="space-y-1.5">
                {s.highestIndicators.map((ind) => (
                  <div key={ind.key} className="flex items-center justify-between gap-2 bg-white px-3 py-2 rounded-xl border border-emerald-100 text-xs">
                    <span className="font-semibold text-slate-800">{ind.num}. {ind.label}</span>
                    <span className="font-black text-emerald-700 tabular-nums shrink-0">
                      {ind.averageScore.toFixed(2)} ({ind.achievementPct}%)
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-amber-50/70 border border-amber-200 rounded-2xl p-4 space-y-2">
              <div className="flex items-center gap-2 text-xs font-black text-amber-900">
                <TrendingDown size={15} className="text-amber-600" />
                <span>Aspek yang Perlu Ditingkatkan</span>
              </div>
              <div className="space-y-1.5">
                {s.lowestIndicators.map((ind) => (
                  <div key={ind.key} className="flex items-center justify-between gap-2 bg-white px-3 py-2 rounded-xl border border-amber-100 text-xs">
                    <span className="font-semibold text-slate-800">{ind.num}. {ind.label}</span>
                    <span className="font-black text-amber-800 tabular-nums shrink-0">
                      {ind.averageScore.toFixed(2)} ({ind.achievementPct}%)
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Distribution Chart & 10-Indicator Breakdown */}
        <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2">
              <BarChart3 size={17} className="text-emerald-700" />
              <h4 className="text-sm font-black text-slate-900">
                Rekap &amp; Grafik Distribusi 10 Indikator Penilaian
              </h4>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold">
              {TRAINER_RATING_OPTIONS.map((opt) => (
                <span key={opt.grade} className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg border ${opt.badgeClass}`}>
                  <span className={`w-2 h-2 rounded-full ${opt.barClass}`} />
                  {opt.grade}: {s.gradeTotals[opt.grade]} ({s.gradePercentages[opt.grade]}%)
                </span>
              ))}
            </div>
          </div>

          {/* Visual Stacked Distribution Bars per Indicator */}
          <div className="space-y-3">
            {s.indicatorStats.map((ind) => {
              const total = ind.totalResponses || 1;
              const pctA = ind.totalResponses ? (ind.countA / total) * 100 : 0;
              const pctB = ind.totalResponses ? (ind.countB / total) * 100 : 0;
              const pctC = ind.totalResponses ? (ind.countC / total) * 100 : 0;
              const pctD = ind.totalResponses ? (ind.countD / total) * 100 : 0;
              return (
                <div key={ind.key} className="space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-bold text-slate-800">
                      {ind.num}. {ind.label}
                    </span>
                    <div className="flex items-center gap-3 text-[11px] tabular-nums">
                      <span className="text-emerald-700 font-bold">A:{ind.countA}</span>
                      <span className="text-teal-700 font-bold">B:{ind.countB}</span>
                      <span className="text-amber-700 font-bold">C:{ind.countC}</span>
                      <span className="text-rose-600 font-bold">D:{ind.countD}</span>
                      <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-900 font-black">
                        {ind.totalResponses > 0 ? `${ind.averageScore.toFixed(2)} (${ind.achievementPct}%)` : '-'}
                      </span>
                    </div>
                  </div>
                  <div className="w-full h-3 bg-slate-100 rounded-full overflow-hidden flex">
                    {ind.totalResponses > 0 && (
                      <>
                        {pctA > 0 && <div className="bg-emerald-600 h-full transition-all" style={{ width: `${pctA}%` }} title={`A: ${ind.countA}`} />}
                        {pctB > 0 && <div className="bg-teal-500 h-full transition-all" style={{ width: `${pctB}%` }} title={`B: ${ind.countB}`} />}
                        {pctC > 0 && <div className="bg-amber-500 h-full transition-all" style={{ width: `${pctC}%` }} title={`C: ${ind.countC}`} />}
                        {pctD > 0 && <div className="bg-rose-500 h-full transition-all" style={{ width: `${pctD}%` }} title={`D: ${ind.countD}`} />}
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Detail Penilai Table (Section F.4) */}
        <div className="bg-white border border-slate-200 rounded-2xl shadow-xs overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
            <div>
              <h4 className="text-sm font-black text-slate-900">
                Daftar Peserta Penilai ({s.evaluations.length})
              </h4>
              <p className="text-xs text-slate-500">
                Klik tombol Detail untuk membaca seluruh jawaban 10 indikator dan saran individu.
              </p>
            </div>
          </div>

          {s.evaluations.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">
              Belum ada peserta yang mengirimkan penilaian untuk pelatih ini.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-600 uppercase tracking-wider">
                    <th className="py-3 px-4 w-12 text-center">No</th>
                    <th className="py-3 px-4">Nama Peserta</th>
                    <th className="py-3 px-4">Penilaian</th>
                    <th className="py-3 px-4">Tanggal</th>
                    <th className="py-3 px-4 text-right">Detail</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {s.evaluations.map((ev, idx) => {
                    const avg = computeSingleEvaluationAverage(ev.answers);
                    return (
                      <tr key={ev.id} className="hover:bg-slate-50/70 transition-colors">
                        <td className="py-3 px-4 text-center font-semibold text-slate-500 tabular-nums">
                          {idx + 1}
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-bold text-slate-900">{ev.participantName}</div>
                          <div className="text-[11px] text-slate-500">
                            {ev.participantNoKta ? `KTA: ${ev.participantNoKta}` : ''}
                            {ev.participantAsalDaerah ? `${ev.participantNoKta ? ' · ' : ''}${ev.participantAsalDaerah}` : ''}
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 font-bold tabular-nums">
                            <Star size={12} className="text-amber-500" />
                            {avg.averageScore.toFixed(2)} / 4.00 ({avg.achievementPct}%)
                          </span>
                          {ev.suggestions?.trim() && (
                            <div className="text-[11px] text-slate-500 mt-1 line-clamp-1 max-w-xs">
                              Saran: &ldquo;{ev.suggestions}&rdquo;
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-4 text-slate-600 tabular-nums whitespace-nowrap">
                          {formatDateTimeId(ev.createdAt)}
                        </td>
                        <td className="py-3 px-4 text-right">
                          <button
                            type="button"
                            onClick={() => setDetailEvaluation(ev)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-emerald-50 hover:text-emerald-800 text-slate-700 text-xs font-bold cursor-pointer transition-colors"
                          >
                            <Eye size={13} /> Detail
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Individual Evaluation Detail Modal */}
        {detailEvaluation && (
          <EvaluationDetailModal
            evaluation={detailEvaluation}
            onClose={() => setDetailEvaluation(null)}
          />
        )}
      </div>
    );
  }

  /* ============================================================================
   * MAIN ADMIN RECAP VIEW (SECTION F.1, F.2, F.5, F.6)
   * ========================================================================== */
  return (
    <div className="space-y-4 text-left">
      {/* Header, Export & Filters */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <div className="inline-flex items-center gap-1.5 text-[10px] font-black uppercase tracking-wider text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded-md mb-1">
              <Star size={11} /> Penugasan Wajib 2 · Bagian 5
            </div>
            <h3 className="text-sm sm:text-base font-bold text-slate-900">
              5. Rekap Penilaian Pelatih
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Pantau seluruh hasil evaluasi kinerja pelatih dari peserta secara realtime lengkap dengan grafik 10 indikator, saran peserta, filter, dan ekspor Excel/PDF.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:flex sm:flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={refreshing}
              onClick={handleRefresh}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-3 py-2 min-h-[38px] rounded-lg bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 text-emerald-800 text-xs font-semibold whitespace-nowrap cursor-pointer disabled:opacity-60"
            >
              <RefreshCw size={14} className={refreshing ? 'animate-spin' : ''} />
              {refreshing ? 'Menyinkronkan...' : 'Refresh Live'}
            </button>
            <div className="grid grid-cols-2 sm:flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  exportTrainerEvaluationsExcel(
                    trainerSummaries,
                    dateAndScopeFilteredEvaluations,
                    activeFilterLabel
                  );
                  showToast?.('success', 'Rekap Penilaian Pelatih berhasil diekspor ke Excel.');
                }}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 min-h-[38px] rounded-lg bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-semibold whitespace-nowrap cursor-pointer"
              >
                <FileSpreadsheet size={14} className="text-emerald-700" /> Export Excel
              </button>
              <button
                type="button"
                onClick={() => {
                  exportTrainerEvaluationsPdf(
                    trainerSummaries,
                    dateAndScopeFilteredEvaluations,
                    activeFilterLabel
                  );
                  showToast?.('success', 'Rekap Penilaian Pelatih berhasil diekspor ke PDF.');
                }}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 min-h-[38px] rounded-lg bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-semibold whitespace-nowrap cursor-pointer"
              >
                <FileText size={14} className="text-rose-600" /> Export PDF
              </button>
            </div>
          </div>
        </div>

        {/* Filter Bar (Section F.5) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5 pt-3 border-t border-slate-100">
          <div className="relative lg:col-span-2">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari nama pelatih atau peserta..."
              className="w-full pl-8 pr-8 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 p-0.5 rounded-full text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X size={13} />
              </button>
            )}
          </div>

          <select
            value={filterTrainingId}
            onChange={(e) => {
              setFilterTrainingId(e.target.value);
              setFilterTrainerId('Semua');
            }}
            className="px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-700 font-medium"
          >
            <option value="Semua">Semua Pelatihan</option>
            {activityTrainerEntries.map((entry) => (
              <option key={entry.trainingId} value={entry.trainingId}>
                {entry.trainingName}
              </option>
            ))}
          </select>

          <select
            value={filterTrainerId}
            onChange={(e) => setFilterTrainerId(e.target.value)}
            className="px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-700 font-medium"
          >
            <option value="Semua">Semua Pelatih</option>
            {uniqueTrainerFilterOptions.map((opt) => (
              <option key={opt.id} value={opt.id}>
                {opt.name}
              </option>
            ))}
          </select>

          <select
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value as any)}
            className="px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-700 font-medium"
          >
            <option value="Semua">Semua Status</option>
            <option value="selesai">Selesai 100%</option>
            <option value="proses">Sedang Berjalan</option>
            <option value="belum">Belum Ada Penilaian</option>
          </select>

          <div className="flex items-center gap-1.5">
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              title="Dari Tanggal"
              aria-label="Dari Tanggal"
              className="w-1/2 px-2 py-2 text-[11px] bg-slate-50 border border-slate-200 rounded-lg text-slate-700"
            />
            <input
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              title="Sampai Tanggal"
              aria-label="Sampai Tanggal"
              className="w-1/2 px-2 py-2 text-[11px] bg-slate-50 border border-slate-200 rounded-lg text-slate-700"
            />
          </div>
        </div>

        {hasActiveFilters && (
          <div className="flex items-center justify-between text-[11px] text-slate-500 pt-1">
            <span className="inline-flex items-center gap-1">
              <Filter size={12} /> Filter aktif diterapkan
            </span>
            <button
              type="button"
              onClick={resetFilters}
              className="font-bold text-emerald-700 hover:underline cursor-pointer"
            >
              Reset Semua Filter
            </button>
          </div>
        )}
      </div>

      {/* 6 KPI Summary Cards (Section F.1) */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        <div className="bg-white border border-slate-200 rounded-xl p-3.5 shadow-xs">
          <div className="text-[11px] font-medium text-slate-500">Total Peserta</div>
          <div className="text-xl font-bold text-slate-900 mt-1 tabular-nums">{kpi.totalParticipants}</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-3.5 shadow-xs">
          <div className="text-[11px] font-medium text-slate-500">Pelatih Aktif</div>
          <div className="text-xl font-bold text-teal-700 mt-1 tabular-nums">{kpi.totalActiveTrainers}</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-3.5 shadow-xs">
          <div className="text-[11px] font-medium text-slate-500">Penilaian Masuk</div>
          <div className="text-xl font-bold text-indigo-700 mt-1 tabular-nums">{kpi.totalEvaluationsReceived}</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-3.5 shadow-xs">
          <div className="text-[11px] font-medium text-slate-500">Peserta Selesai</div>
          <div className="text-xl font-bold text-emerald-700 mt-1 tabular-nums">{kpi.completedParticipants}</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-3.5 shadow-xs">
          <div className="text-[11px] font-medium text-slate-500">Belum Selesai</div>
          <div className="text-xl font-bold text-amber-700 mt-1 tabular-nums">{kpi.incompleteParticipants}</div>
        </div>
        <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3.5 shadow-xs">
          <div className="text-[11px] font-semibold text-emerald-800">Penyelesaian Total</div>
          <div className="text-xl font-bold text-emerald-900 mt-1 tabular-nums">{kpi.overallCompletionPct}%</div>
        </div>
      </div>

      {/* View Switcher: Rekap Per Pelatih vs Status Penyelesaian Peserta */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setViewMode('pelatih')}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
            viewMode === 'pelatih'
              ? 'bg-emerald-700 text-white border-emerald-700 shadow-xs'
              : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
          }`}
        >
          <UserCheck size={14} /> Rekap Per Pelatih ({trainerSummaries.length})
        </button>
        <button
          type="button"
          onClick={() => setViewMode('peserta')}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
            viewMode === 'peserta'
              ? 'bg-emerald-700 text-white border-emerald-700 shadow-xs'
              : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
          }`}
        >
          <Users size={14} /> Status Penyelesaian Peserta ({participantCompletionRows.length})
        </button>
      </div>

      {/* TABLE 1: REKAP PENILAIAN PER PELATIH (SECTION F.2) */}
      {viewMode === 'pelatih' ? (
        <div className="bg-white border border-slate-200 rounded-xl shadow-xs overflow-hidden">
          {loading ? (
            <div className="py-10 text-center text-xs text-slate-500">
              Memuat data penilaian pelatih secara realtime...
            </div>
          ) : trainerSummaries.length === 0 ? (
            <div className="py-10 px-4 text-center text-xs text-slate-500">
              Belum ada pelatih aktif atau data penilaian yang sesuai filter saat ini.
            </div>
          ) : (
            <>
              {/* Mobile / Tablet Card View */}
              <div className="lg:hidden divide-y divide-slate-100">
                {trainerSummaries.map((s, idx) => {
                  const statusLabel =
                    s.evaluatorCount === 0
                      ? 'Belum Dinilai'
                      : s.targetParticipantCount > 0 && s.evaluatorCount >= s.targetParticipantCount
                        ? 'Lengkap'
                        : 'Berjalan';
                  return (
                    <div key={`${s.trainingId}::${s.trainerId}`} className="p-4 space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <span className="text-[11px] font-bold text-slate-400">#{idx + 1} · {s.trainerRole}</span>
                          <div className="text-sm font-bold text-slate-900 break-words">{s.trainerName}</div>
                          <div className="text-xs text-slate-500 break-words">{s.trainingName}</div>
                        </div>
                        <span
                          className={`px-2 py-0.5 rounded-md text-[10px] font-bold border shrink-0 ${
                            statusLabel === 'Lengkap'
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : statusLabel === 'Berjalan'
                                ? 'bg-amber-50 text-amber-800 border-amber-200'
                                : 'bg-slate-50 text-slate-500 border-slate-200'
                          }`}
                        >
                          {statusLabel}
                        </span>
                      </div>

                      <div className="grid grid-cols-2 gap-2 text-xs">
                        <div className="bg-slate-50 rounded-lg p-2.5 border border-slate-100">
                          <div className="text-[10px] text-slate-500">Jumlah Penilai</div>
                          <div className="font-bold text-slate-900 tabular-nums mt-0.5">
                            {s.evaluatorCount} / {s.targetParticipantCount} ({s.responseRatePct}%)
                          </div>
                        </div>
                        <div className="bg-emerald-50/70 rounded-lg p-2.5 border border-emerald-100">
                          <div className="text-[10px] text-emerald-700">Rata-rata Penilaian</div>
                          <div className="font-bold text-emerald-900 tabular-nums mt-0.5">
                            {s.evaluatorCount > 0 ? `${s.averageScore.toFixed(2)}/4 (${s.achievementPct}%)` : '-'}
                          </div>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => setSelectedTrainerKey(`${s.trainingId}::${s.trainerId}`)}
                        className="w-full py-2 px-3 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Eye size={14} /> Lihat Rincian &amp; Grafik
                      </button>
                    </div>
                  );
                })}
              </div>

              {/* Desktop Table View */}
              <div className="hidden lg:block overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-600 uppercase tracking-wider">
                      <th className="py-3 px-4 w-12 text-center">No</th>
                      <th className="py-3 px-4">Nama Pelatih</th>
                      <th className="py-3 px-4">Nama Pelatihan</th>
                      <th className="py-3 px-4 text-center">Jumlah Penilai</th>
                      <th className="py-3 px-4">Rata-rata Penilaian</th>
                      <th className="py-3 px-4 text-center">Status</th>
                      <th className="py-3 px-4 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs">
                    {trainerSummaries.map((s, idx) => {
                      const statusLabel =
                        s.evaluatorCount === 0
                          ? 'Belum Dinilai'
                          : s.targetParticipantCount > 0 && s.evaluatorCount >= s.targetParticipantCount
                            ? 'Lengkap'
                            : 'Berjalan';
                      return (
                        <tr
                          key={`${s.trainingId}::${s.trainerId}`}
                          className="hover:bg-slate-50/80 transition-colors"
                        >
                          <td className="py-3 px-4 text-center font-semibold text-slate-500 tabular-nums">
                            {idx + 1}
                          </td>
                          <td className="py-3 px-4">
                            <button
                              type="button"
                              onClick={() => setSelectedTrainerKey(`${s.trainingId}::${s.trainerId}`)}
                              className="text-left group cursor-pointer"
                            >
                              <div className="font-bold text-slate-900 group-hover:text-emerald-700 transition-colors">
                                {s.trainerName}
                              </div>
                              <div className="text-[11px] text-slate-500">{s.trainerRole}</div>
                            </button>
                          </td>
                          <td className="py-3 px-4 font-medium text-slate-700 max-w-[230px] truncate" title={s.trainingName}>
                            {s.trainingName}
                          </td>
                          <td className="py-3 px-4 text-center tabular-nums">
                            <span className="font-bold text-slate-900">{s.evaluatorCount}</span>
                            <span className="text-slate-400"> / {s.targetParticipantCount}</span>
                            <div className="text-[10px] text-slate-500">{s.responseRatePct}% peserta</div>
                          </td>
                          <td className="py-3 px-4">
                            {s.evaluatorCount > 0 ? (
                              <div className="space-y-1">
                                <div className="flex items-center gap-2 tabular-nums">
                                  <span className="font-black text-emerald-800">
                                    {s.averageScore.toFixed(2)} / 4.00
                                  </span>
                                  <span className="px-1.5 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-emerald-700 text-[10px] font-bold">
                                    {s.achievementPct}%
                                  </span>
                                </div>
                                <div className="text-[10px] text-slate-500">
                                  A:{s.gradeTotals.A} · B:{s.gradeTotals.B} · C:{s.gradeTotals.C} · D:{s.gradeTotals.D}
                                </div>
                              </div>
                            ) : (
                              <span className="text-slate-400 italic">Belum ada skor</span>
                            )}
                          </td>
                          <td className="py-3 px-4 text-center">
                            <span
                              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold border ${
                                statusLabel === 'Lengkap'
                                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                  : statusLabel === 'Berjalan'
                                    ? 'bg-amber-50 text-amber-800 border-amber-200'
                                    : 'bg-slate-50 text-slate-500 border-slate-200'
                              }`}
                            >
                              {statusLabel === 'Lengkap' ? <CheckCircle2 size={12} /> : <Clock size={12} />}
                              {statusLabel}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-right">
                            <button
                              type="button"
                              onClick={() => setSelectedTrainerKey(`${s.trainingId}::${s.trainerId}`)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-800 text-xs font-bold whitespace-nowrap cursor-pointer"
                            >
                              <Eye size={13} /> Rincian
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      ) : (
        /* TABLE 2: STATUS PENYELESAIAN PESERTA */
        <div className="bg-white border border-slate-200 rounded-xl shadow-xs overflow-hidden">
          {participantCompletionRows.length === 0 ? (
            <div className="py-10 px-4 text-center text-xs text-slate-500">
              Tidak ada data peserta yang sesuai filter saat ini.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-600 uppercase tracking-wider">
                    <th className="py-3 px-4 w-12 text-center">No</th>
                    <th className="py-3 px-4">Nama Peserta</th>
                    <th className="py-3 px-4">Program Pelatihan</th>
                    <th className="py-3 px-4 text-center">Pelatih Dinilai</th>
                    <th className="py-3 px-4">Progres</th>
                    <th className="py-3 px-4 text-center">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {participantCompletionRows.map((row, idx) => (
                    <tr key={row.app.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4 text-center font-semibold text-slate-500 tabular-nums">
                        {idx + 1}
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-bold text-slate-900">{row.identity.nama}</div>
                        <div className="text-[11px] text-slate-500">
                          KTA: {row.identity.noKta} · {row.identity.asalDaerah}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-slate-700 font-medium">{row.trainingName}</td>
                      <td className="py-3 px-4 text-center font-bold tabular-nums text-slate-900">
                        {row.progress.evaluatedCount} / {row.progress.totalTrainers}
                      </td>
                      <td className="py-3 px-4 min-w-[150px]">
                        <div className="flex items-center gap-2">
                          <div className="flex-1 h-2 bg-slate-100 rounded-full overflow-hidden">
                            <div
                              className={`h-full rounded-full ${
                                row.progress.isComplete
                                  ? 'bg-emerald-600'
                                  : row.progress.percentage > 0
                                    ? 'bg-amber-500'
                                    : 'bg-slate-300'
                              }`}
                              style={{ width: `${row.progress.percentage}%` }}
                            />
                          </div>
                          <span className="font-bold tabular-nums w-9 text-right">
                            {row.progress.percentage}%
                          </span>
                        </div>
                      </td>
                      <td className="py-3 px-4 text-center">
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg text-[11px] font-bold border ${
                            row.progress.isComplete
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : row.progress.evaluatedCount > 0
                                ? 'bg-amber-50 text-amber-800 border-amber-200'
                                : 'bg-slate-50 text-slate-500 border-slate-200'
                          }`}
                        >
                          {row.progress.totalTrainers === 0
                            ? 'Belum Ada Pelatih'
                            : row.progress.isComplete
                              ? '100% – Selesai'
                              : row.progress.evaluatedCount > 0
                                ? 'Proses'
                                : 'Belum Mulai'}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

/* ============================================================================
 * INDIVIDUAL EVALUATION DETAIL MODAL (SECTION F.4)
 * ========================================================================== */
const EvaluationDetailModal: React.FC<{
  evaluation: TrainerEvaluationRecord;
  onClose: () => void;
}> = ({ evaluation, onClose }) => {
  const avg = computeSingleEvaluationAverage(evaluation.answers);

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4">
      <div className="bg-white rounded-2xl max-w-2xl w-full max-h-[90vh] flex flex-col border border-slate-200 shadow-xl overflow-hidden text-left">
        <div className="px-5 py-4 border-b border-slate-100 flex items-start justify-between gap-3 bg-emerald-50/60">
          <div className="min-w-0">
            <div className="text-[10px] font-black uppercase tracking-wider text-emerald-700">
              Detail Penilaian Individual
            </div>
            <h4 className="text-sm sm:text-base font-black text-slate-900 mt-0.5">
              {evaluation.participantName} → {evaluation.trainerName}
            </h4>
            <p className="text-xs text-slate-600 mt-0.5">
              {evaluation.trainingName} · Diisi: {formatDateTimeId(evaluation.createdAt)}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-500 hover:bg-white cursor-pointer"
          >
            <X size={16} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {/* Identity Summary */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
              <div className="text-[10px] font-bold uppercase text-slate-500 flex items-center gap-1">
                <Users size={11} /> Peserta Penilai
              </div>
              <div className="font-bold text-slate-900 mt-0.5">{evaluation.participantName}</div>
              {evaluation.participantNoKta && (
                <div className="text-[11px] text-slate-500">KTA: {evaluation.participantNoKta}</div>
              )}
            </div>
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
              <div className="text-[10px] font-bold uppercase text-slate-500 flex items-center gap-1">
                <GraduationCap size={11} /> Pelatih Dinilai
              </div>
              <div className="font-bold text-slate-900 mt-0.5">{evaluation.trainerName}</div>
              <div className="text-[11px] text-slate-500">{evaluation.trainerRole || 'Pelatih'}</div>
            </div>
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200">
              <div className="text-[10px] font-bold uppercase text-emerald-700 flex items-center gap-1">
                <Award size={11} /> Skor Rata-rata
              </div>
              <div className="font-black text-emerald-950 text-base tabular-nums mt-0.5">
                {avg.averageScore.toFixed(2)} / 4.00 ({avg.achievementPct}%)
              </div>
              <div className="text-[11px] font-semibold text-emerald-700">{avg.gradeLabel}</div>
            </div>
          </div>

          {/* All 10 Indicator Answers */}
          <div className="space-y-2">
            <h5 className="text-xs font-black uppercase tracking-wider text-slate-600">
              Jawaban 10 Indikator Penilaian
            </h5>
            <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
              {TRAINER_EVALUATION_INDICATORS.map((ind) => {
                const grade = evaluation.answers[ind.key];
                const opt = TRAINER_RATING_OPTIONS.find((o) => o.grade === grade);
                return (
                  <div key={ind.key} className="px-3.5 py-2.5 flex items-center justify-between gap-3 bg-white text-xs">
                    <span className="font-semibold text-slate-800">
                      {ind.num}. {ind.label}
                    </span>
                    <span
                      className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold shrink-0 ${
                        opt?.badgeClass || 'bg-slate-50 text-slate-700 border-slate-200'
                      }`}
                    >
                      {grade} — {GRADE_LABEL_MAP[grade]}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Suggestions */}
          <div className="space-y-1.5">
            <h5 className="text-xs font-black uppercase tracking-wider text-slate-600 flex items-center gap-1.5">
              <MessageSquare size={13} className="text-emerald-700" /> Saran untuk Pelatih
            </h5>
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-800 whitespace-pre-wrap leading-relaxed">
              {evaluation.suggestions?.trim() || (
                <span className="italic text-slate-400">Peserta tidak menambahkan saran tertulis.</span>
              )}
            </div>
          </div>

          <div className="text-[11px] text-slate-500 flex items-center gap-1.5">
            <Calendar size={12} /> Waktu pengisian: {formatDateTimeId(evaluation.createdAt)}
          </div>
        </div>

        <div className="px-5 py-3 bg-slate-50 border-t border-slate-100 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 text-xs font-bold cursor-pointer"
          >
            Tutup
          </button>
        </div>
      </div>
    </div>
  );
};
