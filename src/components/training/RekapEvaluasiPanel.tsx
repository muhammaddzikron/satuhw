import React, { useState, useMemo } from 'react';
import {
  Search, FileSpreadsheet, FileText, Award, Eye, Edit3, CheckCircle2, RefreshCw, ShieldCheck, ShieldOff, X
} from 'lucide-react';
import {
  DEFAULT_JENJANG_CONFIGS,
  resolveJenjangKey,
  resolveProgramAndCurriculum
} from '../../data/trainingData';
import { getTestConfigForTarget } from '../../data/trainingQuestions';
import {
  computeConsolidatedEvaluation,
  EVALUATION_WEIGHTS,
  normalizeTrainingKey,
  isLegacySoloOrPlainJayaMelati1Activity,
  isLegacySoloTrainingParticipant,
  getUnifiedParticipantIdentity
} from '../../utils/trainingUtils';

interface RekapEvaluasiPanelProps {
  trainingApps: any[];
  memberLookupMap: Map<string, any>;
  settings: any;
  onOpenSubmissionViewer: (app: any) => void;
  onOpenGradingModal: (app: any) => void;
  onOpenPiagamModal: (app: any) => void;
  onTogglePiagamValidation?: (app: any, nextValidated: boolean, finalScore: number) => Promise<void>;
  onRefreshLive?: () => Promise<void>;
  onExportExcel: (rows: any[]) => void;
  onExportPdf: (rows: any[]) => void;
}

export const RekapEvaluasiPanel: React.FC<RekapEvaluasiPanelProps> = ({
  trainingApps,
  memberLookupMap,
  settings,
  onOpenSubmissionViewer,
  onOpenGradingModal,
  onOpenPiagamModal,
  onTogglePiagamValidation,
  onRefreshLive,
  onExportExcel,
  onExportPdf
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [filterJenjang, setFilterJenjang] = useState('Semua');
  const [filterActivity, setFilterActivity] = useState('Semua');
  const [filterStatus, setFilterStatus] = useState('Semua');
  const [isRefreshingLive, setIsRefreshingLive] = useState(false);
  const [togglingPiagamId, setTogglingPiagamId] = useState<string | null>(null);

  const jenjangList = useMemo(() => {
    return Array.isArray(settings?.trainingJenjangs) && settings.trainingJenjangs.length > 0
      ? settings.trainingJenjangs
      : DEFAULT_JENJANG_CONFIGS;
  }, [settings?.trainingJenjangs]);

  const activityOptions = useMemo(() => {
    const set = new Set<string>();
    (settings?.trainingActivities || []).forEach((a: any) => {
      if (a?.namaKegiatan && !isLegacySoloOrPlainJayaMelati1Activity(a)) set.add(a.namaKegiatan);
    });
    trainingApps.forEach((app) => {
      if (
        app.pelatihanAkanDiikuti &&
        !isLegacySoloTrainingParticipant(app) &&
        !isLegacySoloOrPlainJayaMelati1Activity(app.pelatihanAkanDiikuti)
      ) {
        set.add(app.pelatihanAkanDiikuti);
      }
    });
    return Array.from(set);
  }, [settings?.trainingActivities, trainingApps]);

  const evaluatedRows = useMemo(() => {
    const acts = (Array.isArray(settings?.trainingActivities) ? settings.trainingActivities : [])
      .filter((a: any) => a && !isLegacySoloOrPlainJayaMelati1Activity(a));
    const q = searchQuery.toLowerCase().trim();

    return trainingApps
      .filter((app) => {
        if (isLegacySoloTrainingParticipant(app)) return false;
        const st = String(app.status || '').toLowerCase();
        return st === 'approved' || st === 'aktif' || st === 'terverifikasi' || st === 'disetujui';
      })
      .map((app) => {
        const jenjangKey = resolveJenjangKey(
          app.jenisPelatihan || app.pelatihanAkanDiikuti || app.tingkatan || app.activityId,
          acts
        );
        const curriculum = resolveProgramAndCurriculum(
          settings,
          app.activityId || app.pelatihanAkanDiikuti || jenjangKey
        );
        const postCfg = getTestConfigForTarget(settings, app.activityId || jenjangKey, 'post_test');
        const kkm = postCfg?.passingScore || curriculum.defaultKkm || 70;
        const evalData = computeConsolidatedEvaluation(
          app,
          curriculum.sessions,
          curriculum.assignments.length,
          kkm,
          curriculum.minAttendancePercent
        );
        return {
          app,
          jenjangKey,
          curriculum,
          evalData
        };
      })
      .filter(({ app, jenjangKey, evalData }) => {
        if (filterJenjang !== 'Semua' && jenjangKey !== filterJenjang) return false;
        if (filterActivity !== 'Semua' && String(app.pelatihanAkanDiikuti || '') !== filterActivity) return false;
        if (filterStatus !== 'Semua' && evalData.displayStatus !== filterStatus) return false;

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
      });
  }, [trainingApps, settings, filterJenjang, filterActivity, filterStatus, searchQuery, memberLookupMap]);

  const kpi = useMemo(() => {
    const total = evaluatedRows.length;
    const lulus = evaluatedRows.filter((r) => r.evalData.displayStatus === 'Lulus').length;
    const piagamTerbit = evaluatedRows.filter((r) => r.evalData.isPiagamValidated).length;
    const avgFinal = total > 0
      ? Math.round(evaluatedRows.reduce((s, r) => s + r.evalData.finalScore, 0) / total)
      : 0;
    return { total, lulus, piagamTerbit, avgFinal };
  }, [evaluatedRows]);

  return (
    <div className="space-y-4 text-left">
      {/* Formula Banner (100% Synced with Peserta Portal) */}
      <div className="bg-emerald-50/70 border border-emerald-200 rounded-xl px-4 py-3 flex flex-col lg:flex-row lg:items-center justify-between gap-2 text-xs">
        <div className="text-emerald-900">
          <span className="font-bold">Bobot Evaluasi &amp; Piagam (Sinkron Admin &amp; Peserta = 100%):</span>{' '}
          Presensi <span className="font-bold">{EVALUATION_WEIGHTS.attendance}%</span> · Pre Test{' '}
          <span className="font-bold">{EVALUATION_WEIGHTS.preTest}%</span> · Post Test{' '}
          <span className="font-bold">{EVALUATION_WEIGHTS.postTest}%</span> · Penugasan Wajib 2 (Syiar, Refleksi 1 &amp; 2, RTL){' '}
          <span className="font-bold">{EVALUATION_WEIGHTS.pw2}%</span>
        </div>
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
            className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-3 py-2 sm:py-1.5 min-h-[36px] rounded-lg bg-white border border-emerald-300 hover:bg-emerald-100 text-emerald-800 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
          >
            <RefreshCw size={13} className={isRefreshingLive ? 'animate-spin' : ''} />
            {isRefreshingLive ? 'Menyinkronkan...' : 'Refresh Live'}
          </button>
        )}
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white border border-slate-200 rounded-xl p-3.5 shadow-xs">
          <div className="text-[11px] font-medium text-slate-500">Peserta Dievaluasi</div>
          <div className="text-xl font-bold text-slate-900 mt-1 tabular-nums">{kpi.total}</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-3.5 shadow-xs">
          <div className="text-[11px] font-medium text-slate-500">Lulus Pelatihan</div>
          <div className="text-xl font-bold text-emerald-700 mt-1 tabular-nums">{kpi.lulus}</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-3.5 shadow-xs">
          <div className="text-[11px] font-medium text-slate-500">Piagam Tervalidasi</div>
          <div className="text-xl font-bold text-amber-700 mt-1 tabular-nums">{kpi.piagamTerbit}</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-3.5 shadow-xs">
          <div className="text-[11px] font-medium text-slate-500">Rata-rata Nilai Akhir</div>
          <div className="text-xl font-bold text-slate-900 mt-1 tabular-nums">{kpi.avgFinal}%</div>
        </div>
      </div>

      {/* Filters & Exports */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="relative flex-1 min-w-0">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari nama peserta, Nomor KTA HW Jateng, atau Kwarda..."
              className="w-full pl-8 pr-8 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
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

          <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onExportExcel(evaluatedRows.map((r) => r.app))}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 min-h-[38px] rounded-lg bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
            >
              <FileSpreadsheet size={14} className="text-emerald-700" /> Export Excel
            </button>
            <button
              type="button"
              onClick={() => onExportPdf(evaluatedRows.map((r) => r.app))}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 min-h-[38px] rounded-lg bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
            >
              <FileText size={14} className="text-rose-600" /> Export PDF
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-2 border-t border-slate-100">
          <select
            value={filterJenjang}
            onChange={(e) => setFilterJenjang(e.target.value)}
            className="px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-700 font-medium"
          >
            <option value="Semua">Semua Jenjang</option>
            {jenjangList.map((j: any) => {
              const norm = normalizeTrainingKey(j.id || j.code || j.name) || j.id;
              return <option key={j.id} value={norm}>{j.name} ({j.code})</option>;
            })}
          </select>

          <select
            value={filterActivity}
            onChange={(e) => setFilterActivity(e.target.value)}
            className="px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-700 font-medium"
          >
            <option value="Semua">Semua Program Pelatihan</option>
            {activityOptions.map((act) => (
              <option key={act} value={act}>{act}</option>
            ))}
          </select>

          <select
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value)}
            className="px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-700 font-medium"
          >
            <option value="Semua">Semua Status Kelulusan</option>
            <option value="Lulus">Lulus</option>
            <option value="Lulus Bersyarat">Lulus Bersyarat</option>
            <option value="Tidak Lulus">Tidak Lulus</option>
            <option value="Proses Pelatihan">Proses Pelatihan</option>
          </select>
        </div>
      </div>

      {/* Combined Evaluation List (Mobile Cards + Desktop Table) */}
      <div className="bg-white border border-slate-200 rounded-xl shadow-xs overflow-hidden">
        {/* Mobile Card View */}
        <div className="lg:hidden divide-y divide-slate-100">
          {evaluatedRows.length === 0 ? (
            <div className="py-10 px-4 text-center text-xs text-slate-500">
              Belum ada data evaluasi peserta yang sesuai filter.
            </div>
          ) : (
            evaluatedRows.map(({ app, curriculum, evalData }, idx) => {
              const idn = getUnifiedParticipantIdentity(app, memberLookupMap);
              const st = evalData.displayStatus;
              const piagamUnlocked = evalData.isPiagamValidated;
              const isBusy = togglingPiagamId === String(app.id);

              return (
                <div key={app.id} className="p-4 space-y-3 hover:bg-slate-50/50 transition-colors">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] font-bold text-slate-500 tabular-nums">
                        #{idx + 1}
                      </span>
                      <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold whitespace-nowrap ${
                        st === 'Lulus'
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          : st === 'Lulus Bersyarat'
                            ? 'bg-amber-50 text-amber-800 border border-amber-200'
                            : st === 'Tidak Lulus'
                              ? 'bg-rose-50 text-rose-700 border border-rose-200'
                              : 'bg-slate-100 text-slate-600'
                      }`}>
                        {st === 'Lulus' && <CheckCircle2 size={11} />}
                        {st}
                      </span>
                    </div>
                    <span className={`text-[11px] font-semibold ${piagamUnlocked ? 'text-amber-700' : 'text-slate-400'}`}>
                      {piagamUnlocked ? 'Piagam: Terbit ✓' : 'Piagam: Belum Terbit'}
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
                      {idn.asalDaerah} · {curriculum.subtitle}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div className="rounded-lg border border-slate-100 bg-slate-50/60 p-2.5 flex items-center justify-between gap-1">
                      <div>
                        <div className="text-[10px] font-medium text-slate-500">
                          Presensi ({EVALUATION_WEIGHTS.attendance}%)
                        </div>
                        <div className="text-[10px] text-slate-400 tabular-nums">
                          {evalData.attendanceHadir}/{evalData.totalSessions} sesi
                        </div>
                      </div>
                      <span className="font-mono font-bold tabular-nums text-slate-900">
                        {evalData.attendancePct}%
                      </span>
                    </div>
                    <div className="rounded-lg border border-slate-100 bg-slate-50/60 p-2.5 flex items-center justify-between gap-1">
                      <div className="text-[10px] font-medium text-slate-500">
                        Pre Test ({EVALUATION_WEIGHTS.preTest}%)
                      </div>
                      <span className="font-mono font-bold tabular-nums text-slate-900">
                        {evalData.preScore !== null ? evalData.preScore : '-'}
                      </span>
                    </div>
                    <div className="rounded-lg border border-slate-100 bg-slate-50/60 p-2.5 flex items-center justify-between gap-1">
                      <div className="text-[10px] font-medium text-slate-500">
                        Post Test ({EVALUATION_WEIGHTS.postTest}%)
                      </div>
                      <span className="font-mono font-bold tabular-nums text-slate-900">
                        {evalData.postScore !== null ? evalData.postScore : '-'}
                      </span>
                    </div>
                    <div className="rounded-lg border border-slate-100 bg-slate-50/60 p-2.5 flex items-center justify-between gap-1">
                      <div>
                        <div className="text-[10px] font-medium text-slate-500">
                          PW2 ({EVALUATION_WEIGHTS.pw2}%)
                        </div>
                        <div className="text-[10px] text-slate-400 tabular-nums">
                          {evalData.pw2Scores.completedCount}/4 tugas
                        </div>
                      </div>
                      <span className="font-mono font-bold tabular-nums text-slate-900">
                        {evalData.taskPct}%
                      </span>
                    </div>
                  </div>

                  <div className="rounded-lg bg-emerald-50/60 border border-emerald-200/80 px-3 py-2 flex items-center justify-between">
                    <span className="text-xs font-semibold text-emerald-900">Nilai Akhir Evaluasi</span>
                    <span className="font-mono font-bold text-sm tabular-nums text-emerald-900">
                      {evalData.finalScore}%
                    </span>
                  </div>

                  <div className="space-y-2 pt-0.5">
                    {onTogglePiagamValidation && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={async () => {
                          setTogglingPiagamId(String(app.id));
                          try {
                            await onTogglePiagamValidation(app, !piagamUnlocked, evalData.finalScore);
                          } finally {
                            setTogglingPiagamId(null);
                          }
                        }}
                        className={`w-full min-h-[40px] inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer disabled:opacity-50 ${
                          piagamUnlocked
                            ? 'bg-rose-50 text-rose-700 hover:bg-rose-100 border border-rose-200'
                            : 'bg-emerald-700 text-white hover:bg-emerald-800'
                        }`}
                      >
                        {piagamUnlocked ? <ShieldOff size={14} /> : <ShieldCheck size={14} />}
                        {isBusy ? 'Memproses...' : piagamUnlocked ? 'Tarik Validasi Piagam' : 'Terbitkan Piagam'}
                      </button>
                    )}

                    <div className="grid grid-cols-3 gap-2">
                      <button
                        type="button"
                        onClick={() => onOpenSubmissionViewer(app)}
                        className="min-h-[38px] inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg bg-slate-100 hover:bg-teal-50 text-slate-700 hover:text-teal-700 text-xs font-semibold cursor-pointer"
                      >
                        <Eye size={13} /> Detail
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenGradingModal(app)}
                        className="min-h-[38px] inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg bg-slate-100 hover:bg-emerald-50 text-slate-700 hover:text-emerald-700 text-xs font-semibold cursor-pointer"
                      >
                        <Edit3 size={13} /> Nilai
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenPiagamModal(app)}
                        className={`min-h-[38px] inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer ${
                          piagamUnlocked
                            ? 'bg-amber-50 border-amber-200 text-amber-700 hover:bg-amber-100'
                            : 'bg-white border-slate-200 text-slate-600 hover:text-amber-700 hover:bg-amber-50'
                        }`}
                      >
                        <Award size={13} /> Piagam
                      </button>
                    </div>
                  </div>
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
                <th className="py-3 px-3">Program Pelatihan</th>
                <th className="py-3 px-2.5 text-center">Presensi ({EVALUATION_WEIGHTS.attendance}%)</th>
                <th className="py-3 px-2.5 text-center">Pre ({EVALUATION_WEIGHTS.preTest}%)</th>
                <th className="py-3 px-2.5 text-center">Post ({EVALUATION_WEIGHTS.postTest}%)</th>
                <th className="py-3 px-2.5 text-center">PW2 ({EVALUATION_WEIGHTS.pw2}%)</th>
                <th className="py-3 px-3 text-center">Nilai Akhir</th>
                <th className="py-3 px-3">Kelulusan &amp; Piagam</th>
                <th className="py-3 px-4 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {evaluatedRows.length === 0 ? (
                <tr>
                  <td colSpan={10} className="py-10 text-center text-slate-500">
                    Belum ada data evaluasi peserta yang sesuai filter.
                  </td>
                </tr>
              ) : (
                evaluatedRows.map(({ app, curriculum, evalData }, idx) => {
                  const idn = getUnifiedParticipantIdentity(app, memberLookupMap);
                  const st = evalData.displayStatus;
                  const piagamUnlocked = evalData.isPiagamValidated;
                  const isBusy = togglingPiagamId === String(app.id);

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
                      <td className="py-3 px-3">
                        <div className="font-medium text-slate-800 max-w-[170px] truncate" title={idn.programPelatihan}>
                          {idn.programPelatihan}
                        </div>
                        <div className="text-[11px] text-slate-500 truncate max-w-[170px]">
                          {idn.asalDaerah} · {curriculum.subtitle}
                        </div>
                      </td>
                      <td className="py-3 px-2.5 text-center font-mono tabular-nums">
                        <div className="font-semibold text-slate-800">{evalData.attendancePct}%</div>
                        <div className="text-[10px] font-sans text-slate-500">
                          {evalData.attendanceHadir}/{evalData.totalSessions}
                        </div>
                      </td>
                      <td className="py-3 px-2.5 text-center font-mono font-semibold tabular-nums text-slate-800">
                        {evalData.preScore !== null ? evalData.preScore : '-'}
                      </td>
                      <td className="py-3 px-2.5 text-center font-mono font-semibold tabular-nums text-slate-800">
                        {evalData.postScore !== null ? evalData.postScore : '-'}
                      </td>
                      <td className="py-3 px-2.5 text-center font-mono tabular-nums text-slate-700">
                        <div className="font-semibold text-slate-800">{evalData.taskPct}%</div>
                        <div
                          className="text-[10px] font-sans text-slate-500"
                          title={`Syiar: ${evalData.pw2Scores.syiar}% · Ref1: ${evalData.pw2Scores.refleksi1}% · Ref2: ${evalData.pw2Scores.refleksi2}% · RTL: ${evalData.pw2Scores.rtl}%`}
                        >
                          PW2: {evalData.pw2Scores.completedCount}/4
                        </div>
                      </td>
                      <td className="py-3 px-3 text-center">
                        <span className="inline-flex items-center justify-center px-2 py-0.5 rounded-md bg-slate-100 font-mono font-bold tabular-nums text-slate-900">
                          {evalData.finalScore}%
                        </span>
                      </td>
                      <td className="py-3 px-3">
                        <div className="flex flex-col gap-1 items-start">
                          <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold whitespace-nowrap ${
                            st === 'Lulus'
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : st === 'Lulus Bersyarat'
                                ? 'bg-amber-50 text-amber-800 border border-amber-200'
                                : st === 'Tidak Lulus'
                                  ? 'bg-rose-50 text-rose-700 border border-rose-200'
                                  : 'bg-slate-100 text-slate-600'
                          }`}>
                            {st === 'Lulus' && <CheckCircle2 size={11} />}
                            {st}
                          </span>
                          <span className={`text-[10px] font-semibold ${piagamUnlocked ? 'text-amber-700' : 'text-slate-400'}`}>
                            {piagamUnlocked ? 'Piagam: Terbit ✓' : 'Piagam: Belum Terbit'}
                          </span>
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center justify-end gap-1">
                          {onTogglePiagamValidation && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={async () => {
                                setTogglingPiagamId(String(app.id));
                                try {
                                  await onTogglePiagamValidation(app, !piagamUnlocked, evalData.finalScore);
                                } finally {
                                  setTogglingPiagamId(null);
                                }
                              }}
                              className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-semibold whitespace-nowrap cursor-pointer disabled:opacity-50 ${
                                piagamUnlocked
                                  ? 'bg-rose-50 text-rose-700 hover:bg-rose-100 border border-rose-200'
                                  : 'bg-emerald-700 text-white hover:bg-emerald-800'
                              }`}
                              title={piagamUnlocked ? 'Batalkan validasi Piagam peserta' : 'Validasi & Terbitkan Piagam peserta secara realtime'}
                            >
                              {piagamUnlocked ? <ShieldOff size={12} /> : <ShieldCheck size={12} />}
                              {isBusy ? '...' : piagamUnlocked ? 'Tarik Piagam' : 'Terbitkan'}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onOpenSubmissionViewer(app)}
                            className="p-1.5 rounded-lg text-slate-600 hover:text-teal-700 hover:bg-teal-50 cursor-pointer"
                            title="Lihat Detail Pengerjaan"
                          >
                            <Eye size={14} />
                          </button>
                          <button
                            type="button"
                            onClick={() => onOpenGradingModal(app)}
                            className="p-1.5 rounded-lg text-slate-600 hover:text-emerald-700 hover:bg-emerald-50 cursor-pointer"
                            title="Edit Nilai & Kelulusan"
                          >
                            <Edit3 size={14} />
                          </button>
                          <button
                            type="button"
                            onClick={() => onOpenPiagamModal(app)}
                            className={`p-1.5 rounded-lg cursor-pointer ${
                              piagamUnlocked
                                ? 'text-amber-600 hover:bg-amber-50'
                                : 'text-slate-400 hover:text-amber-600 hover:bg-amber-50'
                            }`}
                            title="Lihat & Cetak Piagam"
                          >
                            <Award size={14} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
