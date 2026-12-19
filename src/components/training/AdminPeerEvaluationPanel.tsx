import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  BarChart3,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Download,
  Edit3,
  Eye,
  FileSpreadsheet,
  FileText,
  History,
  RefreshCw,
  Save,
  Search,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react';
import {
  PEER_EVALUATION_GROUPS,
  PEER_RATING_OPTIONS,
  PeerEvaluationAnswers,
  PeerEvaluationRecord,
  PeerParticipantTarget,
  PeerRatingGrade,
  TOTAL_PEER_INDICATORS,
  computeEvaluatorProgress,
  computePeerAggregatedStats,
  computeSinglePeerEvaluationAverage,
  countAnsweredPeerIndicators,
  formatPeerAverage,
  formatPeerPercent,
  getPeerAnswer,
  getPeerCategoryBadgeClass,
  setPeerAnswer,
} from '../../types/peerEvaluation';
import {
  doesPeerEvaluationMatchTraining,
  isApprovedActivePeerApp,
  peerEvaluationService,
  resolvePeersForTrainingProgram,
} from '../../services/peerEvaluationService';
import {
  resolveCanonicalParticipantId,
  resolveCanonicalTrainingId,
  slugifyEvaluationKey,
} from '../../services/trainerEvaluationService';
import { doesTrainingAppMatchActivity, getUnifiedParticipantIdentity } from '../../utils/trainingUtils';
import { PeerEvaluationCharts } from './PeerEvaluationCharts';
import {
  PeerAdminExportParticipantRow,
  exportPeerEvaluationsExcel,
  exportPeerEvaluationsPdf,
  exportSingleParticipantPeerPdf,
} from '../../utils/peerEvaluationExport';

interface AdminPeerEvaluationPanelProps {
  trainingApps: any[];
  trainingActivities: any[];
  memberLookupMap?: Map<string, any>;
  actor?: { id?: string; name?: string; nama?: string; namaLengkap?: string; role?: string } | null;
  showToast?: (type: 'success' | 'error' | 'info', message: string) => void;
}

interface BuiltParticipantMonitoringRow {
  rowKey: string;
  trainingId: string;
  trainingName: string;
  participantId: string;
  nama: string;
  noKta: string;
  asalDaerah: string;
  qabilah: string;
  peersInProgram: PeerParticipantTarget[];
  givenEvaluations: PeerEvaluationRecord[];
  receivedEvaluations: PeerEvaluationRecord[];
  progress: ReturnType<typeof computeEvaluatorProgress>;
  receivedStats: ReturnType<typeof computePeerAggregatedStats>;
  pendingPeers: PeerParticipantTarget[];
}

const formatDateShort = (iso?: string): string => {
  if (!iso) return '-';
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return iso;
  return new Date(ms).toLocaleDateString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
};

export const AdminPeerEvaluationPanel: React.FC<AdminPeerEvaluationPanelProps> = ({
  trainingApps,
  trainingActivities,
  memberLookupMap,
  actor,
  showToast,
}) => {
  const [allEvaluations, setAllEvaluations] = useState<PeerEvaluationRecord[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [viewMode, setViewMode] = useState<'table' | 'analytics'>('table');
  const [selectedProgramId, setSelectedProgramId] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'completed' | 'in_progress' | 'not_started'>('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Participant detail modal
  const [detailRowKey, setDetailRowKey] = useState<string | null>(null);
  const [detailTab, setDetailTab] = useState<'summary' | 'given' | 'received'>('summary');

  // Admin audited correction modal
  const [editingRecord, setEditingRecord] = useState<PeerEvaluationRecord | null>(null);
  const [editingAnswers, setEditingAnswers] = useState<PeerEvaluationAnswers | null>(null);
  const [correctionReason, setCorrectionReason] = useState('');
  const [correctionSaving, setCorrectionSaving] = useState(false);
  const [correctionError, setCorrectionError] = useState<string | null>(null);

  useEffect(() => {
    const unsub = peerEvaluationService.subscribeAllEvaluations((records) => {
      setAllEvaluations(records);
    });
    return () => unsub();
  }, []);

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      const fresh = await peerEvaluationService.getAllEvaluations();
      setAllEvaluations(fresh);
      showToast?.('success', 'Data penilaian antar peserta berhasil diperbarui.');
    } catch {
      showToast?.('error', 'Gagal memperbarui data penilaian peserta.');
    } finally {
      setRefreshing(false);
    }
  };

  // Build program options from activities + approved apps
  const programOptions = useMemo(() => {
    const map = new Map<string, { id: string; name: string; activity?: any }>();
    for (const act of trainingActivities || []) {
      const cid = resolveCanonicalTrainingId(act, undefined);
      const name = String(act.namaKegiatan || act.title || cid).trim();
      if (cid && !map.has(cid)) {
        map.set(cid, { id: cid, name, activity: act });
      }
    }
    for (const app of trainingApps || []) {
      if (!isApprovedActivePeerApp(app)) continue;
      const matchedAct = (trainingActivities || []).find((a) =>
        doesTrainingAppMatchActivity(app, a)
      );
      const cid = resolveCanonicalTrainingId(matchedAct, app);
      const name = String(
        matchedAct?.namaKegiatan || app.pelatihanAkanDiikuti || app.jenisPelatihan || cid
      ).trim();
      if (cid && !map.has(cid)) {
        map.set(cid, { id: cid, name, activity: matchedAct });
      }
    }
    return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name, 'id-ID'));
  }, [trainingActivities, trainingApps]);

  // Build per-participant monitoring rows across all programs
  const allParticipantRows = useMemo<BuiltParticipantMonitoringRow[]>(() => {
    const rows: BuiltParticipantMonitoringRow[] = [];
    const seen = new Set<string>();

    for (const prog of programOptions) {
      // Find all approved participants in this program
      const allProgramPeers = resolvePeersForTrainingProgram({
        allTrainingApps: trainingApps || [],
        activity: prog.activity,
        trainingId: prog.id,
        trainingName: prog.name,
        memberLookupMap,
      });

      const progEvals = allEvaluations.filter((ev) =>
        doesPeerEvaluationMatchTraining(ev, prog.id, prog.name)
      );

      for (const participant of allProgramPeers) {
        const rowKey = `${prog.id}__${participant.participantId}`;
        if (seen.has(rowKey)) continue;
        seen.add(rowKey);

        const pidSlug = slugifyEvaluationKey(participant.participantId, 100);
        const peersToEvaluate = allProgramPeers.filter(
          (p) =>
            p.participantId !== participant.participantId &&
            slugifyEvaluationKey(p.participantId, 100) !== pidSlug
        );

        const givenEvaluations = progEvals.filter(
          (ev) =>
            ev.evaluatorId === participant.participantId ||
            slugifyEvaluationKey(ev.evaluatorId, 100) === pidSlug
        );

        const receivedEvaluations = progEvals.filter(
          (ev) =>
            ev.completionStatus === 'completed' &&
            countAnsweredPeerIndicators(ev.answers) >= TOTAL_PEER_INDICATORS &&
            ev.evaluatorId !== ev.evaluatedParticipantId &&
            (ev.evaluatedParticipantId === participant.participantId ||
              slugifyEvaluationKey(ev.evaluatedParticipantId, 100) === pidSlug)
        );

        const progress = computeEvaluatorProgress(peersToEvaluate, givenEvaluations);
        const receivedStats = computePeerAggregatedStats(
          receivedEvaluations,
          peersToEvaluate.length
        );

        const completedPeerIds = new Set(
          givenEvaluations
            .filter(
              (ev) =>
                ev.completionStatus === 'completed' &&
                countAnsweredPeerIndicators(ev.answers) >= TOTAL_PEER_INDICATORS
            )
            .map((ev) => slugifyEvaluationKey(ev.evaluatedParticipantId, 100))
        );
        const pendingPeers = peersToEvaluate.filter(
          (p) => !completedPeerIds.has(slugifyEvaluationKey(p.participantId, 100))
        );

        rows.push({
          rowKey,
          trainingId: prog.id,
          trainingName: prog.name,
          participantId: participant.participantId,
          nama: participant.name,
          noKta: participant.noKta || '-',
          asalDaerah: participant.asalDaerah || '-',
          qabilah: participant.qabilah || '-',
          peersInProgram: peersToEvaluate,
          givenEvaluations,
          receivedEvaluations,
          progress,
          receivedStats,
          pendingPeers,
        });
      }
    }

    // Fallback: include any approved app that didn't match a program option
    for (const app of trainingApps || []) {
      if (!isApprovedActivePeerApp(app)) continue;
      const cid = resolveCanonicalTrainingId(undefined, app);
      const pid = resolveCanonicalParticipantId(app);
      if (!cid || !pid) continue;
      const rowKey = `${cid}__${pid}`;
      if (seen.has(rowKey)) continue;
      seen.add(rowKey);
      const iden = getUnifiedParticipantIdentity(app, memberLookupMap);
      const trainingName = String(app.pelatihanAkanDiikuti || app.jenisPelatihan || cid).trim();
      rows.push({
        rowKey,
        trainingId: cid,
        trainingName,
        participantId: pid,
        nama: iden.nama || app.nama || 'Peserta',
        noKta: iden.noKta || '-',
        asalDaerah: iden.asalDaerah || '-',
        qabilah: iden.qabilah || '-',
        peersInProgram: [],
        givenEvaluations: [],
        receivedEvaluations: [],
        progress: computeEvaluatorProgress([], []),
        receivedStats: computePeerAggregatedStats([], 0),
        pendingPeers: [],
      });
    }

    return rows.sort(
      (a, b) =>
        a.trainingName.localeCompare(b.trainingName, 'id-ID') ||
        a.nama.localeCompare(b.nama, 'id-ID')
    );
  }, [programOptions, trainingApps, allEvaluations, memberLookupMap]);

  // Program-scoped rows (for KPIs and overall analytics)
  const programScopedRows = useMemo(() => {
    if (selectedProgramId === 'all') return allParticipantRows;
    return allParticipantRows.filter((r) => r.trainingId === selectedProgramId);
  }, [allParticipantRows, selectedProgramId]);

  const programScopedEvaluations = useMemo(() => {
    if (selectedProgramId === 'all') return allEvaluations;
    const prog = programOptions.find((p) => p.id === selectedProgramId);
    return allEvaluations.filter((ev) =>
      doesPeerEvaluationMatchTraining(ev, selectedProgramId, prog?.name)
    );
  }, [allEvaluations, selectedProgramId, programOptions]);

  // Table filtered rows (search + status)
  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return programScopedRows.filter((row) => {
      if (statusFilter !== 'all' && row.progress.status !== statusFilter) return false;
      if (!q) return true;
      return (
        row.nama.toLowerCase().includes(q) ||
        row.noKta.toLowerCase().includes(q) ||
        row.asalDaerah.toLowerCase().includes(q) ||
        row.trainingName.toLowerCase().includes(q)
      );
    });
  }, [programScopedRows, statusFilter, searchQuery]);

  // 7 KPI Metrics
  const kpis = useMemo(() => {
    const activeProgramsCount = new Set(programScopedRows.map((r) => r.trainingId)).size;
    const totalParticipants = programScopedRows.length;
    const totalExpected = programScopedRows.reduce((s, r) => s + r.progress.requiredPeersCount, 0);
    const totalSubmitted = programScopedRows.reduce(
      (s, r) => s + r.progress.evaluatedPeersCount,
      0
    );
    const completedParticipants = programScopedRows.filter((r) => r.progress.isComplete).length;
    const incompleteParticipants = Math.max(0, totalParticipants - completedParticipants);
    const overallCompletionPct =
      totalExpected > 0
        ? Math.round((totalSubmitted / totalExpected) * 10000) / 100
        : totalParticipants > 0
          ? 100
          : 0;

    return {
      activeProgramsCount,
      totalParticipants,
      totalExpected,
      totalSubmitted,
      completedParticipants,
      incompleteParticipants,
      overallCompletionPct,
    };
  }, [programScopedRows]);

  // Overall Aggregated Stats across selected scope
  const overallStats = useMemo(
    () => computePeerAggregatedStats(programScopedEvaluations, kpis.totalExpected),
    [programScopedEvaluations, kpis.totalExpected]
  );

  const selectedScopeLabel = useMemo(() => {
    if (selectedProgramId === 'all') return 'Semua Program Pelatihan';
    return programOptions.find((p) => p.id === selectedProgramId)?.name || selectedProgramId;
  }, [selectedProgramId, programOptions]);

  const toExportRows = (rows: BuiltParticipantMonitoringRow[]): PeerAdminExportParticipantRow[] =>
    rows.map((r) => ({
      participantId: r.participantId,
      nama: r.nama,
      noKta: r.noKta,
      asalDaerah: r.asalDaerah,
      programPelatihan: r.trainingName,
      requiredPeersCount: r.progress.requiredPeersCount,
      evaluatedPeersCount: r.progress.evaluatedPeersCount,
      remainingPeersCount: r.progress.remainingPeersCount,
      progressPct: r.progress.percentage,
      progressStatusLabel: r.progress.statusLabel,
      receivedCount: r.receivedStats.respondentCount,
      receivedAverage: r.receivedStats.overallAverageScore,
      receivedAchievementPct: r.receivedStats.overallAchievementPct,
      receivedCategory: r.receivedStats.overallCategory,
    }));

  const handleExportExcel = () => {
    exportPeerEvaluationsExcel(
      toExportRows(filteredRows),
      overallStats,
      programScopedEvaluations,
      selectedScopeLabel
    );
    showToast?.('success', 'File Excel Rekap Penilaian Peserta berhasil diunduh.');
  };

  const handleExportPdf = () => {
    exportPeerEvaluationsPdf(toExportRows(filteredRows), overallStats, selectedScopeLabel);
    showToast?.('success', 'File PDF Laporan Penilaian Peserta berhasil diunduh.');
  };

  const detailRow = useMemo(
    () => allParticipantRows.find((r) => r.rowKey === detailRowKey) || null,
    [allParticipantRows, detailRowKey]
  );

  const handleOpenAdminEdit = (record: PeerEvaluationRecord) => {
    setEditingRecord(record);
    setEditingAnswers({
      attitude: { ...(record.answers.attitude || {}) },
      learningMastery: { ...(record.answers.learningMastery || {}) },
      leadership: { ...(record.answers.leadership || {}) },
      relationships: { ...(record.answers.relationships || {}) },
      achievements: { ...(record.answers.achievements || {}) },
    });
    setCorrectionReason('');
    setCorrectionError(null);
  };

  const handleSaveAdminCorrection = async () => {
    if (!editingRecord || !editingAnswers) return;
    if (correctionReason.trim().length < 5) {
      setCorrectionError('Alasan koreksi wajib diisi minimal 5 karakter untuk pencatatan audit log.');
      return;
    }
    setCorrectionSaving(true);
    setCorrectionError(null);
    try {
      await peerEvaluationService.adminCorrectEvaluation({
        existingRecord: editingRecord,
        answers: editingAnswers,
        reason: correctionReason.trim(),
        actorId: actor?.id || 'admin',
        actorName: actor?.namaLengkap || actor?.nama || actor?.name || 'Admin Diklat',
        actorRole: actor?.role || 'admin',
      });
      setEditingRecord(null);
      setEditingAnswers(null);
      setCorrectionReason('');
      showToast?.('success', 'Koreksi penilaian peserta tersimpan bersama catatan audit log.');
    } catch (err: any) {
      setCorrectionError(err?.message || 'Gagal menyimpan koreksi penilaian.');
    } finally {
      setCorrectionSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header Banner */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 shadow-xs">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wider px-2.5 py-0.5 rounded-lg bg-emerald-50 text-emerald-800 border border-emerald-200">
              <ShieldCheck className="w-3.5 h-3.5" />
              7. Penilaian Peserta · Monitoring Admin
            </div>
            <h2 className="text-xl font-black text-slate-900 tracking-tight">
              Monitoring & Rekap Penilaian Antar Peserta (Peer Assessment)
            </h2>
            <p className="text-xs text-slate-600 max-w-3xl leading-relaxed">
              Pantau penyelesaian penilaian antar peserta per program pelatihan, tinjau progres
              setiap peserta, lihat rekap 5 kelompok & 23 indikator, dan unduh laporan resmi
              berformat Excel maupun PDF.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleRefresh}
              disabled={refreshing}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
              Refresh Live
            </button>
            <button
              type="button"
              onClick={handleExportExcel}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold shadow-xs transition"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              Export Excel
            </button>
            <button
              type="button"
              onClick={handleExportPdf}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold shadow-xs transition"
            >
              <FileText className="w-3.5 h-3.5" />
              Export PDF
            </button>
          </div>
        </div>
      </div>

      {/* 7 KPI Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-7 gap-3">
        <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs">
          <div className="text-[11px] font-bold text-slate-500">Total Program</div>
          <div className="text-2xl font-black text-slate-900 tabular-nums mt-1">
            {kpis.activeProgramsCount}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs">
          <div className="text-[11px] font-bold text-slate-500">Total Peserta</div>
          <div className="text-2xl font-black text-slate-900 tabular-nums mt-1">
            {kpis.totalParticipants}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs">
          <div className="text-[11px] font-bold text-slate-500">Seharusnya Masuk</div>
          <div className="text-2xl font-black text-slate-900 tabular-nums mt-1">
            {kpis.totalExpected}
          </div>
        </div>
        <div className="bg-emerald-50/70 border border-emerald-200 rounded-2xl p-4 shadow-xs">
          <div className="text-[11px] font-bold text-emerald-800">Sudah Masuk</div>
          <div className="text-2xl font-black text-emerald-900 tabular-nums mt-1">
            {kpis.totalSubmitted}
          </div>
        </div>
        <div className="bg-teal-50/70 border border-teal-200 rounded-2xl p-4 shadow-xs">
          <div className="text-[11px] font-bold text-teal-800">Selesai Menilai</div>
          <div className="text-2xl font-black text-teal-900 tabular-nums mt-1">
            {kpis.completedParticipants}
          </div>
        </div>
        <div className="bg-amber-50/70 border border-amber-200 rounded-2xl p-4 shadow-xs">
          <div className="text-[11px] font-bold text-amber-800">Belum Selesai</div>
          <div className="text-2xl font-black text-amber-900 tabular-nums mt-1">
            {kpis.incompleteParticipants}
          </div>
        </div>
        <div className="bg-slate-900 text-white rounded-2xl p-4 shadow-xs col-span-2 sm:col-span-1">
          <div className="text-[11px] font-bold text-emerald-300">Penyelesaian</div>
          <div className="text-2xl font-black tabular-nums mt-1">
            {formatPeerPercent(kpis.overallCompletionPct)}
          </div>
        </div>
      </div>

      {/* Filters & View Mode Bar */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={selectedProgramId}
            onChange={(e) => setSelectedProgramId(e.target.value)}
            aria-label="Filter Program Pelatihan"
            className="px-3 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-800 bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500 max-w-xs"
          >
            <option value="all">Semua Program Pelatihan ({programOptions.length})</option>
            {programOptions.map((prog) => (
              <option key={prog.id} value={prog.id}>
                {prog.name}
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as any)}
            aria-label="Filter Status Penyelesaian"
            className="px-3 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-800 bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
          >
            <option value="all">Semua Status</option>
            <option value="completed">Selesai</option>
            <option value="in_progress">Sedang Dikerjakan</option>
            <option value="not_started">Belum Dimulai</option>
          </select>

          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari nama peserta / KTA..."
              className="pl-8 pr-3 py-2 rounded-xl border border-slate-200 text-xs font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500 w-56"
            />
          </div>
        </div>

        <div className="flex bg-slate-100 p-1 rounded-xl self-start lg:self-center">
          <button
            type="button"
            onClick={() => setViewMode('table')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition ${
              viewMode === 'table'
                ? 'bg-emerald-700 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            Rekap Peserta ({filteredRows.length})
          </button>
          <button
            type="button"
            onClick={() => setViewMode('analytics')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition ${
              viewMode === 'analytics'
                ? 'bg-emerald-700 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <BarChart3 className="w-3.5 h-3.5" />
            Analisis & Grafik
          </button>
        </div>
      </div>

      {/* VIEW 1: REKAP PESERTA TABLE */}
      {viewMode === 'table' && (
        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold">
                  <th className="py-3 px-3 text-center w-10">No</th>
                  <th className="py-3 px-3">Nama Peserta</th>
                  <th className="py-3 px-3">Program Pelatihan</th>
                  <th className="py-3 px-3 text-center">Menilai</th>
                  <th className="py-3 px-3 text-center">Dinilai Oleh</th>
                  <th className="py-3 px-3 w-40">Progres</th>
                  <th className="py-3 px-3 text-center">Rata-rata Diterima</th>
                  <th className="py-3 px-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredRows.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-10 text-center text-slate-500">
                      Belum ada peserta yang sesuai dengan filter yang dipilih.
                    </td>
                  </tr>
                ) : (
                  filteredRows.map((row, idx) => (
                    <tr key={row.rowKey} className="hover:bg-slate-50/80 transition">
                      <td className="py-3 px-3 text-center font-bold text-slate-500 tabular-nums">
                        {idx + 1}
                      </td>
                      <td className="py-3 px-3">
                        <div className="font-bold text-slate-900">{row.nama}</div>
                        <div className="text-[11px] text-slate-500">
                          {row.asalDaerah !== '-' ? row.asalDaerah : ''}
                          {row.noKta !== '-' ? ` · KTA ${row.noKta}` : ''}
                        </div>
                      </td>
                      <td className="py-3 px-3 font-medium text-slate-700 max-w-[220px]">
                        <div className="line-clamp-2">{row.trainingName}</div>
                      </td>
                      <td className="py-3 px-3 text-center font-bold text-slate-800 tabular-nums">
                        {row.progress.evaluatedPeersCount} / {row.progress.requiredPeersCount}
                      </td>
                      <td className="py-3 px-3 text-center font-bold text-emerald-800 tabular-nums">
                        {row.receivedStats.respondentCount} penilai
                      </td>
                      <td className="py-3 px-3">
                        <div className="flex items-center justify-between text-[11px] font-bold mb-1 tabular-nums">
                          <span
                            className={
                              row.progress.isComplete
                                ? 'text-emerald-700'
                                : row.progress.status === 'in_progress'
                                  ? 'text-amber-700'
                                  : 'text-slate-500'
                            }
                          >
                            {row.progress.statusLabel}
                          </span>
                          <span className="text-slate-700">
                            {formatPeerPercent(row.progress.percentage)}
                          </span>
                        </div>
                        <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
                          <div
                            className={`h-full rounded-full ${
                              row.progress.isComplete
                                ? 'bg-emerald-600'
                                : row.progress.status === 'in_progress'
                                  ? 'bg-amber-500'
                                  : 'bg-slate-300'
                            }`}
                            style={{ width: `${Math.min(100, row.progress.percentage)}%` }}
                          />
                        </div>
                      </td>
                      <td className="py-3 px-3 text-center tabular-nums">
                        {row.receivedStats.respondentCount > 0 ? (
                          <div className="inline-flex flex-col items-center">
                            <span className="font-black text-slate-900">
                              {formatPeerAverage(row.receivedStats.overallAverageScore)}
                            </span>
                            <span
                              className={`text-[10px] font-bold px-2 py-0.5 rounded-md border mt-0.5 ${getPeerCategoryBadgeClass(
                                row.receivedStats.overallAverageScore
                              )}`}
                            >
                              {row.receivedStats.overallCategory}
                            </span>
                          </div>
                        ) : (
                          <span className="text-slate-400">Belum ada</span>
                        )}
                      </td>
                      <td className="py-3 px-3 text-right">
                        <button
                          type="button"
                          onClick={() => {
                            setDetailRowKey(row.rowKey);
                            setDetailTab('summary');
                          }}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-800 font-bold text-xs transition"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          Detail
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* VIEW 2: ANALISIS & GRAFIK KESELURUHAN */}
      {viewMode === 'analytics' && (
        <div className="space-y-5">
          <PeerEvaluationCharts stats={overallStats} />

          {/* 5-Group Table */}
          <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
            <div className="px-5 py-4 border-b border-slate-200">
              <h4 className="text-sm font-black text-slate-900">
                Rekap 5 Kelompok Penilaian ({selectedScopeLabel})
              </h4>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold">
                    <th className="py-3 px-4 w-16">Kode</th>
                    <th className="py-3 px-4">Kelompok Penilaian</th>
                    <th className="py-3 px-3 text-center">A</th>
                    <th className="py-3 px-3 text-center">B</th>
                    <th className="py-3 px-3 text-center">C</th>
                    <th className="py-3 px-3 text-center">D</th>
                    <th className="py-3 px-4 text-right">Rata-rata</th>
                    <th className="py-3 px-4 text-right">Capaian</th>
                    <th className="py-3 px-4 text-center">Kategori</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {overallStats.groupStats.map((gs) => (
                    <tr key={gs.group.key} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4 font-black text-emerald-800">{gs.group.code}</td>
                      <td className="py-3 px-4 font-bold text-slate-900">{gs.group.label}</td>
                      <td className="py-3 px-3 text-center font-bold text-emerald-700 tabular-nums">
                        {gs.countA}
                      </td>
                      <td className="py-3 px-3 text-center font-bold text-teal-700 tabular-nums">
                        {gs.countB}
                      </td>
                      <td className="py-3 px-3 text-center font-bold text-amber-700 tabular-nums">
                        {gs.countC}
                      </td>
                      <td className="py-3 px-3 text-center font-bold text-rose-700 tabular-nums">
                        {gs.countD}
                      </td>
                      <td className="py-3 px-4 text-right font-black text-slate-900 tabular-nums">
                        {formatPeerAverage(gs.averageScore)}
                      </td>
                      <td className="py-3 px-4 text-right font-bold text-slate-700 tabular-nums">
                        {gs.totalResponses > 0 ? `${gs.achievementPct}%` : '-'}
                      </td>
                      <td className="py-3 px-4 text-center">
                        <span
                          className={`text-[11px] font-bold px-2.5 py-0.5 rounded-lg border ${getPeerCategoryBadgeClass(
                            gs.averageScore
                          )}`}
                        >
                          {gs.category}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ====================================================================
       * PARTICIPANT DETAIL MODAL (ADMIN)
       * ================================================================== */}
      {detailRow && (
        <div className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5">
          <div className="bg-slate-50 border border-slate-200 rounded-2xl w-full max-w-5xl max-h-[90vh] flex flex-col shadow-2xl overflow-hidden">
            {/* Modal Header */}
            <div className="bg-emerald-900 text-white px-5 sm:px-6 py-4 flex items-start justify-between gap-3 shrink-0">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-200">
                  Detail Monitoring Penilaian Peserta
                </p>
                <h3 className="text-lg font-black mt-0.5">{detailRow.nama}</h3>
                <p className="text-xs text-emerald-100 mt-0.5">
                  {detailRow.trainingName}
                  {detailRow.asalDaerah !== '-' ? ` · ${detailRow.asalDaerah}` : ''}
                  {detailRow.noKta !== '-' ? ` · KTA ${detailRow.noKta}` : ''}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() =>
                    exportSingleParticipantPeerPdf(
                      toExportRows([detailRow])[0],
                      detailRow.receivedStats,
                      detailRow.receivedEvaluations,
                      detailRow.givenEvaluations,
                      detailRow.pendingPeers
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-bold transition"
                >
                  <Download className="w-3.5 h-3.5" />
                  PDF Individu
                </button>
                <button
                  type="button"
                  onClick={() => setDetailRowKey(null)}
                  className="p-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white transition"
                  aria-label="Tutup detail peserta"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Modal Sub-tabs */}
            <div className="bg-white border-b border-slate-200 px-5 py-2.5 flex flex-wrap gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setDetailTab('summary')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                  detailTab === 'summary'
                    ? 'bg-emerald-700 text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                Rekap & Grafik Diterima ({detailRow.receivedStats.respondentCount})
              </button>
              <button
                type="button"
                onClick={() => setDetailTab('given')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                  detailTab === 'given'
                    ? 'bg-emerald-700 text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                Progres Menilai Rekan ({detailRow.progress.evaluatedPeersCount}/
                {detailRow.progress.requiredPeersCount})
              </button>
              <button
                type="button"
                onClick={() => setDetailTab('received')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                  detailTab === 'received'
                    ? 'bg-emerald-700 text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                Daftar Penilai & Koreksi Admin ({detailRow.receivedEvaluations.length})
              </button>
            </div>

            {/* Modal Scrollable Body */}
            <div className="p-5 overflow-y-auto space-y-5 flex-1">
              {detailTab === 'summary' && (
                <>
                  {detailRow.receivedStats.respondentCount === 0 ? (
                    <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center text-xs text-slate-500">
                      Belum ada penilaian yang diterima oleh {detailRow.nama}.
                    </div>
                  ) : (
                    <>
                      <PeerEvaluationCharts stats={detailRow.receivedStats} compact />
                      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
                        <div className="px-4 py-3 border-b border-slate-200 text-xs font-black text-slate-900">
                          Tabel 23 Indikator Diterima ({detailRow.nama})
                        </div>
                        <div className="overflow-x-auto">
                          <table className="w-full text-left border-collapse text-xs">
                            <thead>
                              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold">
                                <th className="py-2.5 px-3 text-center w-10">No</th>
                                <th className="py-2.5 px-3">Indikator</th>
                                <th className="py-2.5 px-2 text-center">A</th>
                                <th className="py-2.5 px-2 text-center">B</th>
                                <th className="py-2.5 px-2 text-center">C</th>
                                <th className="py-2.5 px-2 text-center">D</th>
                                <th className="py-2.5 px-3 text-right">Rata-rata</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                              {detailRow.receivedStats.indicatorStats.map((st) => (
                                <tr key={`${st.indicator.groupKey}-${st.indicator.key}`}>
                                  <td className="py-2 px-3 text-center font-bold text-emerald-800 tabular-nums">
                                    {st.indicator.globalNum}
                                  </td>
                                  <td className="py-2 px-3 text-slate-800">
                                    <span className="text-[10px] font-bold text-slate-400 mr-1.5">
                                      [{st.indicator.groupCode}.{st.indicator.sectionNum}]
                                    </span>
                                    {st.indicator.label}
                                  </td>
                                  <td className="py-2 px-2 text-center font-bold text-emerald-700 tabular-nums">
                                    {st.countA}
                                  </td>
                                  <td className="py-2 px-2 text-center font-bold text-teal-700 tabular-nums">
                                    {st.countB}
                                  </td>
                                  <td className="py-2 px-2 text-center font-bold text-amber-700 tabular-nums">
                                    {st.countC}
                                  </td>
                                  <td className="py-2 px-2 text-center font-bold text-rose-700 tabular-nums">
                                    {st.countD}
                                  </td>
                                  <td className="py-2 px-3 text-right font-black text-slate-900 tabular-nums">
                                    {formatPeerAverage(st.averageScore)}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    </>
                  )}
                </>
              )}

              {detailTab === 'given' && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {/* Already Evaluated */}
                  <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
                    <div className="px-4 py-3 bg-emerald-50 border-b border-emerald-200 flex items-center justify-between">
                      <span className="text-xs font-black text-emerald-900">
                        Rekan yang Sudah Dinilai
                      </span>
                      <span className="text-xs font-black text-emerald-700 tabular-nums">
                        {detailRow.progress.evaluatedPeersCount}
                      </span>
                    </div>
                    <div className="divide-y divide-slate-100 max-h-96 overflow-y-auto">
                      {detailRow.givenEvaluations.filter((e) => e.completionStatus === 'completed')
                        .length === 0 ? (
                        <div className="p-6 text-center text-xs text-slate-500">
                          Belum ada rekan yang selesai dinilai.
                        </div>
                      ) : (
                        detailRow.givenEvaluations
                          .filter((e) => e.completionStatus === 'completed')
                          .map((ev) => {
                            const avg = computeSinglePeerEvaluationAverage(ev.answers);
                            return (
                              <div
                                key={ev.id}
                                className="px-4 py-3 flex items-center justify-between gap-2 text-xs"
                              >
                                <div>
                                  <div className="font-bold text-slate-900">
                                    {ev.evaluatedParticipantName}
                                  </div>
                                  <div className="text-[11px] text-slate-500">
                                    Selesai: {formatDateShort(ev.completedAt || ev.updatedAt)}
                                  </div>
                                </div>
                                <div className="flex items-center gap-2 shrink-0">
                                  <span className="font-black text-emerald-800 tabular-nums">
                                    {formatPeerAverage(avg.averageScore)}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => handleOpenAdminEdit(ev)}
                                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-bold transition"
                                  >
                                    <Edit3 className="w-3 h-3" />
                                    Koreksi
                                  </button>
                                </div>
                              </div>
                            );
                          })
                      )}
                    </div>
                  </div>

                  {/* Pending Peers */}
                  <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
                    <div className="px-4 py-3 bg-amber-50 border-b border-amber-200 flex items-center justify-between">
                      <span className="text-xs font-black text-amber-900">
                        Rekan yang Belum Dinilai
                      </span>
                      <span className="text-xs font-black text-amber-700 tabular-nums">
                        {detailRow.pendingPeers.length}
                      </span>
                    </div>
                    <div className="divide-y divide-slate-100 max-h-96 overflow-y-auto">
                      {detailRow.pendingPeers.length === 0 ? (
                        <div className="p-6 text-center text-xs text-emerald-700 font-bold flex flex-col items-center gap-1.5">
                          <CheckCircle2 className="w-6 h-6" />
                          Seluruh rekan peserta sudah selesai dinilai.
                        </div>
                      ) : (
                        detailRow.pendingPeers.map((peer) => {
                          const draft = detailRow.givenEvaluations.find(
                            (e) => e.evaluatedParticipantId === peer.participantId
                          );
                          const draftCount = draft ? countAnsweredPeerIndicators(draft.answers) : 0;
                          return (
                            <div
                              key={peer.participantId}
                              className="px-4 py-3 flex items-center justify-between gap-2 text-xs"
                            >
                              <div>
                                <div className="font-bold text-slate-900">{peer.name}</div>
                                <div className="text-[11px] text-slate-500">
                                  {peer.asalDaerah || peer.noKta || 'Peserta Program'}
                                </div>
                              </div>
                              {draftCount > 0 ? (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-amber-100 text-amber-800 text-[11px] font-bold tabular-nums">
                                  <Clock className="w-3 h-3" />
                                  Draft {draftCount}/23
                                </span>
                              ) : (
                                <span className="px-2 py-0.5 rounded-lg bg-slate-100 text-slate-600 text-[11px] font-bold">
                                  Belum Dinilai
                                </span>
                              )}
                            </div>
                          );
                        })
                      )}
                    </div>
                  </div>
                </div>
              )}

              {detailTab === 'received' && (
                <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
                  <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                    <div>
                      <div className="text-xs font-black text-slate-900">
                        Daftar Rekan yang Menilai {detailRow.nama} (Khusus Admin)
                      </div>
                      <div className="text-[11px] text-slate-500">
                        Identitas penilai hanya terlihat oleh Admin untuk kebutuhan monitoring &
                        audit.
                      </div>
                    </div>
                  </div>
                  {detailRow.receivedEvaluations.length === 0 ? (
                    <div className="p-8 text-center text-xs text-slate-500">
                      Belum ada penilaian yang masuk untuk peserta ini.
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-100">
                      {detailRow.receivedEvaluations.map((ev, idx) => {
                        const avg = computeSinglePeerEvaluationAverage(ev.answers);
                        const hasCorrections = (ev.auditLog || []).some(
                          (a) => a.action === 'admin_corrected'
                        );
                        return (
                          <div
                            key={ev.id}
                            className="px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                          >
                            <div className="space-y-0.5">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="text-xs font-black text-slate-900">
                                  {idx + 1}. {ev.evaluatorName}
                                </span>
                                {hasCorrections && (
                                  <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-md bg-amber-100 text-amber-800 border border-amber-200">
                                    <History className="w-3 h-3" />
                                    Terkoreksi Admin
                                  </span>
                                )}
                              </div>
                              <div className="text-[11px] text-slate-500">
                                Dikirim: {formatDateShort(ev.completedAt || ev.updatedAt)}
                              </div>
                            </div>
                            <div className="flex items-center gap-2.5 shrink-0">
                              <div className="text-right tabular-nums">
                                <div className="text-xs font-black text-slate-900">
                                  {formatPeerAverage(avg.averageScore)} / 4,00
                                </div>
                                <div className="text-[10px] font-bold text-emerald-700">
                                  {avg.achievementPct}% · {avg.category}
                                </div>
                              </div>
                              <button
                                type="button"
                                onClick={() => handleOpenAdminEdit(ev)}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                                Lihat / Koreksi
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ====================================================================
       * ADMIN AUDITED CORRECTION MODAL
       * ================================================================== */}
      {editingRecord && editingAnswers && (
        <div className="fixed inset-0 z-[60] bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5">
          <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-4xl max-h-[90vh] flex flex-col shadow-2xl overflow-hidden">
            <div className="bg-slate-900 text-white px-5 py-4 flex items-start justify-between gap-3 shrink-0">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-amber-300">
                  Koreksi Penilaian Khusus Admin (Tercatat Audit Log)
                </p>
                <h4 className="text-base font-black mt-0.5">
                  Penilai: {editingRecord.evaluatorName} → Dinilai:{' '}
                  {editingRecord.evaluatedParticipantName}
                </h4>
                <p className="text-[11px] text-slate-300 mt-0.5">{editingRecord.trainingName}</p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setEditingRecord(null);
                  setEditingAnswers(null);
                }}
                className="p-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4 flex-1">
              {correctionError && (
                <div className="rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-xs font-bold text-rose-800 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  {correctionError}
                </div>
              )}

              {/* 5 Groups Editable */}
              {PEER_EVALUATION_GROUPS.map((group) => (
                <div
                  key={group.key}
                  className="border border-slate-200 rounded-xl overflow-hidden"
                >
                  <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 text-xs font-black text-slate-900">
                    {group.fullTitle}
                  </div>
                  <div className="divide-y divide-slate-100">
                    {group.indicators.map((ind) => {
                      const val = getPeerAnswer(editingAnswers, ind);
                      return (
                        <div
                          key={ind.key}
                          className="px-4 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                        >
                          <div className="text-xs text-slate-800 font-medium">
                            <span className="font-black text-emerald-800 mr-1.5">
                              {ind.sectionNum}.
                            </span>
                            {ind.label}
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            {PEER_RATING_OPTIONS.map((opt) => (
                              <button
                                key={opt.grade}
                                type="button"
                                onClick={() =>
                                  setEditingAnswers((prev) =>
                                    prev
                                      ? setPeerAnswer(prev, ind, opt.grade as PeerRatingGrade)
                                      : prev
                                  )
                                }
                                className={`w-8 h-8 rounded-lg text-xs font-black border transition ${
                                  val === opt.grade
                                    ? opt.activeClass
                                    : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                                }`}
                                title={`${opt.grade} - ${opt.label}`}
                              >
                                {opt.grade}
                              </button>
                            ))}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}

              {/* Mandatory Audit Reason */}
              <div className="bg-amber-50/70 border border-amber-200 rounded-xl p-4 space-y-2">
                <label className="block text-xs font-black text-amber-950">
                  Alasan Koreksi Admin (Wajib untuk Audit Log)
                </label>
                <textarea
                  rows={2}
                  value={correctionReason}
                  onChange={(e) => setCorrectionReason(e.target.value)}
                  placeholder="Contoh: Koreksi atas permohonan resmi peserta karena kesalahan klik indikator..."
                  className="w-full rounded-xl border border-amber-300 bg-white px-3 py-2 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
              </div>

              {/* Existing Audit Log */}
              {(editingRecord.auditLog || []).length > 0 && (
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-2">
                  <div className="flex items-center gap-1.5 text-xs font-black text-slate-800">
                    <History className="w-3.5 h-3.5 text-slate-600" />
                    Riwayat Audit Log ({editingRecord.auditLog!.length})
                  </div>
                  <div className="space-y-1.5">
                    {editingRecord.auditLog!.map((entry, idx) => (
                      <div
                        key={idx}
                        className="text-[11px] text-slate-600 flex flex-wrap items-center justify-between gap-1 border-b border-slate-200/70 last:border-b-0 pb-1 last:pb-0"
                      >
                        <div>
                          <span className="font-bold text-slate-900">{entry.action}</span> oleh{' '}
                          <span className="font-semibold">{entry.actorName}</span> ({entry.actorRole}
                          ){entry.reason ? ` — "${entry.reason}"` : ''}
                        </div>
                        <span className="text-[10px] text-slate-400">
                          {formatDateShort(entry.timestamp)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2 shrink-0">
              <button
                type="button"
                disabled={correctionSaving}
                onClick={() => {
                  setEditingRecord(null);
                  setEditingAnswers(null);
                }}
                className="px-4 py-2 rounded-xl bg-white border border-slate-200 text-slate-700 text-xs font-bold hover:bg-slate-100 transition"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={correctionSaving}
                onClick={handleSaveAdminCorrection}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white text-xs font-black transition"
              >
                <Save className="w-3.5 h-3.5" />
                {correctionSaving ? 'Menyimpan...' : 'Simpan Koreksi & Catat Audit'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
