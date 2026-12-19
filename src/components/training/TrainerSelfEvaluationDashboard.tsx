import React, { useEffect, useMemo, useState } from 'react';
import {
  Award,
  BarChart3,
  Calendar,
  GraduationCap,
  Info,
  MessageSquare,
  RefreshCw,
  ShieldCheck,
  Star,
  TrendingDown,
  TrendingUp,
  User as UserIcon,
  Users,
} from 'lucide-react';
import { User } from '../../types';
import {
  TRAINER_RATING_OPTIONS,
  TrainerEvaluationRecord,
  computeIndicatorStats,
  getScorePredicate,
} from '../../types/trainerEvaluation';
import {
  doesEvaluationMatchTraining,
  filterEvaluationsForTrainerUser,
  resolveCanonicalTrainingId,
  trainerEvaluationService,
} from '../../services/trainerEvaluationService';
import {
  AssignedTrainingEntry,
  doesTrainingAppMatchActivity,
  isLegacySoloTrainingParticipant,
} from '../../utils/trainingUtils';

interface TrainerSelfEvaluationDashboardProps {
  user: User | null;
  assignedTrainingEntries: AssignedTrainingEntry[];
  scopedTrainingApps: any[];
  allTrainingActivities: any[];
}

const formatDateId = (iso?: string): string => {
  if (!iso) return '-';
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return iso;
  return new Date(ms).toLocaleDateString('id-ID', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  });
};

export const TrainerSelfEvaluationDashboard: React.FC<TrainerSelfEvaluationDashboardProps> = ({
  user,
  assignedTrainingEntries,
  scopedTrainingApps,
  allTrainingActivities,
}) => {
  const [allEvaluations, setAllEvaluations] = useState<TrainerEvaluationRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [selectedTrainingId, setSelectedTrainingId] = useState<string>('Semua');

  useEffect(() => {
    const unsub = trainerEvaluationService.subscribeAllEvaluations((records) => {
      setAllEvaluations(records);
      setLoading(false);
    });
    return () => unsub();
  }, []);

  const pelatihTrainingEntries = useMemo(
    () => assignedTrainingEntries.filter((entry) => Boolean(entry?.isPelatih)),
    [assignedTrainingEntries]
  );

  // STRICT ISOLATION: Only evaluations explicitly addressed to THIS logged-in Pelatih (Jaya Matahari 1)
  const ownEvaluations = useMemo(
    () => filterEvaluationsForTrainerUser(allEvaluations, user, pelatihTrainingEntries),
    [allEvaluations, user, pelatihTrainingEntries]
  );

  const trainingOptions = useMemo(
    () =>
      pelatihTrainingEntries.map((entry) => ({
        trainingId: resolveCanonicalTrainingId(entry.activity),
        trainingName: String(
          entry.activity?.namaKegiatan || entry.activity?.jenisPelatihan || 'Pelatihan HW'
        ).trim(),
        roleInTraining: entry.roleInTraining,
        activity: entry.activity,
      })),
    [pelatihTrainingEntries]
  );

  const filteredOwnEvaluations = useMemo(() => {
    if (selectedTrainingId === 'Semua') return ownEvaluations;
    const selectedOpt = trainingOptions.find((o) => o.trainingId === selectedTrainingId);
    return ownEvaluations.filter((ev) =>
      doesEvaluationMatchTraining(ev, selectedTrainingId, selectedOpt?.trainingName)
    );
  }, [ownEvaluations, selectedTrainingId, trainingOptions]);

  // Target approved participants across selected/assigned trainings
  const targetParticipantCount = useMemo(() => {
    const approved = (Array.isArray(scopedTrainingApps) ? scopedTrainingApps : []).filter((app) => {
      if (!app || isLegacySoloTrainingParticipant(app)) return false;
      const st = String(app.status || '').toLowerCase().trim();
      return st === 'approved' || st === 'aktif' || st === 'terverifikasi' || st === 'disetujui';
    });

    if (selectedTrainingId === 'Semua') {
      return approved.length;
    }
    const selectedOpt = trainingOptions.find((o) => o.trainingId === selectedTrainingId);
    if (!selectedOpt) return 0;
    return approved.filter((app) =>
      doesTrainingAppMatchActivity(app, selectedOpt.activity, allTrainingActivities)
    ).length;
  }, [scopedTrainingApps, selectedTrainingId, trainingOptions, allTrainingActivities]);

  const stats = useMemo(
    () => computeIndicatorStats(filteredOwnEvaluations),
    [filteredOwnEvaluations]
  );

  const evaluatorCount = filteredOwnEvaluations.length;
  const effectiveTarget = Math.max(targetParticipantCount, evaluatorCount);
  const participationPct =
    effectiveTarget > 0 ? Math.min(100, Math.round((evaluatorCount / effectiveTarget) * 100)) : 0;

  const suggestionsList = useMemo(
    () =>
      filteredOwnEvaluations
        .filter((ev) => String(ev.suggestions || '').trim().length > 0)
        .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)),
    [filteredOwnEvaluations]
  );

  const trainerDisplayName = user?.namaLengkap || user?.nama || (user as any)?.name || 'Pelatih HW';
  const activeProgramName =
    selectedTrainingId === 'Semua'
      ? trainingOptions.map((o) => o.trainingName).join(', ') || 'Program Pelatihan Ditugaskan'
      : trainingOptions.find((o) => o.trainingId === selectedTrainingId)?.trainingName || 'Pelatihan HW';

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      const fresh = await trainerEvaluationService.getAllEvaluations();
      setAllEvaluations(fresh);
    } finally {
      setRefreshing(false);
    }
  };

  if (pelatihTrainingEntries.length === 0) {
    return (
      <div className="bg-white rounded-3xl border border-slate-200 p-6 sm:p-8 text-center space-y-2 shadow-xs">
        <div className="w-12 h-12 rounded-2xl bg-amber-50 border border-amber-200 text-amber-600 flex items-center justify-center mx-auto">
          <Info size={22} />
        </div>
        <h3 className="text-base font-bold text-slate-900">
          Penilaian Pelatih Khusus Role Pelatih (Jaya Matahari 1)
        </h3>
        <p className="text-xs text-slate-500 max-w-md mx-auto leading-relaxed">
          Fitur Penilaian Pelatih hanya ditujukan bagi Pelatih Utama (role Jaya Matahari 1). Asisten Pelatih tidak termasuk dalam daftar penilaian kinerja pelatih.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-5 text-left">
      {/* 1. RINGKASAN DASHBOARD PELATIH (SECTION G.1) */}
      <div className="bg-gradient-to-br from-emerald-900 via-teal-800 to-emerald-950 rounded-3xl p-5 sm:p-6 text-white shadow-lg space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-12 h-12 rounded-2xl bg-white/15 border border-white/20 flex items-center justify-center shrink-0">
              <Star size={24} className="text-amber-300" />
            </div>
            <div>
              <span className="inline-flex items-center gap-1.5 text-[10px] font-black uppercase tracking-widest text-emerald-200 bg-white/10 px-2.5 py-0.5 rounded-md">
                <ShieldCheck size={11} /> Evaluasi Pribadi Pelatih · Hanya-Baca
              </span>
              <h3 className="text-base sm:text-lg font-black text-white mt-1">
                Hasil Penilaian Pelatih — {trainerDisplayName}
              </h3>
              <p className="text-xs text-emerald-100/90 mt-0.5 max-w-2xl leading-relaxed">
                Program Pelatihan: <strong className="text-white">{activeProgramName}</strong>
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {trainingOptions.length > 1 && (
              <select
                value={selectedTrainingId}
                onChange={(e) => setSelectedTrainingId(e.target.value)}
                className="px-3 py-2 rounded-xl bg-white/15 border border-white/25 text-white text-xs font-bold focus:outline-none cursor-pointer"
              >
                <option value="Semua" className="text-slate-900">Semua Pelatihan Saya ({trainingOptions.length})</option>
                {trainingOptions.map((opt) => (
                  <option key={opt.trainingId} value={opt.trainingId} className="text-slate-900">
                    {opt.trainingName}
                  </option>
                ))}
              </select>
            )}
            <button
              type="button"
              disabled={refreshing}
              onClick={handleRefresh}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/15 hover:bg-white/25 border border-white/20 text-white text-xs font-bold cursor-pointer disabled:opacity-60"
            >
              <RefreshCw size={14} className={refreshing ? 'animate-spin' : ''} />
              <span>Segarkan</span>
            </button>
          </div>
        </div>

        {/* Summary KPI Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
          <div className="bg-white/10 border border-white/15 rounded-2xl p-3.5">
            <div className="text-[10px] uppercase font-bold text-emerald-200 tracking-wider">Peserta Sudah Menilai</div>
            <div className="text-2xl font-black text-amber-300 mt-1 tabular-nums">{evaluatorCount}</div>
            <div className="text-[11px] text-emerald-100/80">Penilaian masuk untuk Anda</div>
          </div>
          <div className="bg-white/10 border border-white/15 rounded-2xl p-3.5">
            <div className="text-[10px] uppercase font-bold text-emerald-200 tracking-wider">Target Peserta</div>
            <div className="text-2xl font-black text-white mt-1 tabular-nums">{targetParticipantCount}</div>
            <div className="text-[11px] text-emerald-100/80">Peserta aktif pelatihan</div>
          </div>
          <div className="bg-white/10 border border-white/15 rounded-2xl p-3.5">
            <div className="text-[10px] uppercase font-bold text-emerald-200 tracking-wider">Partisipasi Penilai</div>
            <div className="text-2xl font-black text-white mt-1 tabular-nums">{participationPct}%</div>
            <div className="w-full h-1.5 bg-black/25 rounded-full overflow-hidden mt-1.5">
              <div className="h-full bg-amber-300 rounded-full transition-all" style={{ width: `${participationPct}%` }} />
            </div>
          </div>
          <div className="bg-white/15 border border-white/25 rounded-2xl p-3.5">
            <div className="text-[10px] uppercase font-bold text-emerald-200 tracking-wider">Skor Rata-rata Evaluasi</div>
            <div className="text-2xl font-black text-amber-300 mt-1 tabular-nums">
              {evaluatorCount > 0 ? `${stats.averageScore.toFixed(2)} / 4` : '-'}
            </div>
            <div className="text-[11px] font-semibold text-emerald-100">
              {evaluatorCount > 0 ? `${stats.achievementPct}% · ${getScorePredicate(stats.averageScore)}` : 'Menunggu penilaian'}
            </div>
          </div>
        </div>
      </div>

      {/* Informational Notice (Section G.3) */}
      <div className="p-3.5 rounded-2xl bg-sky-50 border border-sky-200 text-xs text-sky-900 flex items-start gap-2.5">
        <Info size={16} className="text-sky-600 shrink-0 mt-0.5" />
        <span className="leading-relaxed">
          Data di halaman ini khusus menampilkan hasil evaluasi yang ditujukan kepada <strong>{trainerDisplayName}</strong> secara langsung dari database (hanya-baca). Hasil statistik (bobot A=4, B=3, C=2, D=1) bersifat informatif untuk peningkatan kualitas pelatihan dan tidak memengaruhi nilai akademik atau kelulusan peserta.
        </span>
      </div>

      {loading ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-xs text-slate-500">
          Memuat hasil evaluasi pelatih secara realtime...
        </div>
      ) : evaluatorCount === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center space-y-2.5">
          <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center mx-auto">
            <Users size={24} />
          </div>
          <h4 className="text-sm font-black text-slate-900">Belum Ada Penilaian Masuk</h4>
          <p className="text-xs text-slate-500 max-w-md mx-auto leading-relaxed">
            Saat ini belum ada peserta yang mengirimkan penilaian untuk Anda pada program pelatihan terpilih. Rekap, grafik 10 indikator, dan saran peserta akan tampil otomatis secara realtime begitu penilaian masuk.
          </p>
        </div>
      ) : (
        <>
          {/* 3. GRAFIK EVALUASI & HIGHLIGHT ASPEK (SECTION G.3) */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Overall A/B/C/D Percentage Card */}
            <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-4">
              <div className="flex items-center gap-2">
                <Award size={17} className="text-emerald-700" />
                <h4 className="text-sm font-black text-slate-900">
                  Persentase Distribusi Nilai (A / B / C / D)
                </h4>
              </div>
              <div className="space-y-3">
                {TRAINER_RATING_OPTIONS.map((opt) => (
                  <div key={opt.grade} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-slate-800">
                        {opt.grade} — {opt.label} <span className="text-slate-400 font-normal">(Bobot {opt.weight})</span>
                      </span>
                      <span className="font-black text-slate-900 tabular-nums">
                        {stats.gradeTotals[opt.grade]} ({stats.gradePercentages[opt.grade]}%)
                      </span>
                    </div>
                    <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-500 ${opt.barClass}`}
                        style={{ width: `${stats.gradePercentages[opt.grade]}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Best & Needs Improvement Aspects */}
            <div className="space-y-3">
              <div className="bg-emerald-50/70 border border-emerald-200 rounded-2xl p-4 space-y-2">
                <div className="flex items-center gap-2 text-xs font-black text-emerald-900">
                  <TrendingUp size={15} className="text-emerald-600" />
                  <span>Aspek dengan Penilaian Tertinggi</span>
                </div>
                <div className="space-y-1.5">
                  {stats.highestIndicators.map((ind) => (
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
                  {stats.lowestIndicators.map((ind) => (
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
          </div>

          {/* 2. REKAP NILAI & GRAFIK 10 INDIKATOR (SECTION G.2 & G.3) */}
          <div className="bg-white border border-slate-200 rounded-2xl shadow-xs overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <BarChart3 size={17} className="text-emerald-700" />
                <div>
                  <h4 className="text-sm font-black text-slate-900">
                    Rekap Nilai &amp; Grafik Distribusi 10 Indikator
                  </h4>
                  <p className="text-xs text-slate-500">
                    Skor Rata-rata = Total Bobot Nilai / Jumlah Penilai · Capaian = (Skor Rata-rata / 4) × 100%
                  </p>
                </div>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-600 uppercase tracking-wider">
                    <th className="py-3 px-4">Aspek Penilaian</th>
                    <th className="py-3 px-3 text-right text-emerald-700">A</th>
                    <th className="py-3 px-3 text-right text-teal-700">B</th>
                    <th className="py-3 px-3 text-right text-amber-700">C</th>
                    <th className="py-3 px-3 text-right text-rose-600">D</th>
                    <th className="py-3 px-4 text-right">Skor</th>
                    <th className="py-3 px-4 min-w-[160px]">Distribusi &amp; Capaian</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {stats.indicatorStats.map((ind) => {
                    const t = ind.totalResponses || 1;
                    const pA = (ind.countA / t) * 100;
                    const pB = (ind.countB / t) * 100;
                    const pC = (ind.countC / t) * 100;
                    const pD = (ind.countD / t) * 100;
                    return (
                      <tr key={ind.key} className="hover:bg-slate-50/70">
                        <td className="py-3 px-4 font-semibold text-slate-900">
                          {ind.num}. {ind.label}
                        </td>
                        <td className="py-3 px-3 text-right font-bold text-emerald-700 tabular-nums">{ind.countA}</td>
                        <td className="py-3 px-3 text-right font-bold text-teal-700 tabular-nums">{ind.countB}</td>
                        <td className="py-3 px-3 text-right font-bold text-amber-700 tabular-nums">{ind.countC}</td>
                        <td className="py-3 px-3 text-right font-bold text-rose-600 tabular-nums">{ind.countD}</td>
                        <td className="py-3 px-4 text-right font-black text-slate-900 tabular-nums">
                          {ind.averageScore.toFixed(2)}
                        </td>
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-2">
                            <div className="flex-1 h-2.5 bg-slate-100 rounded-full overflow-hidden flex">
                              {pA > 0 && <div className="bg-emerald-600 h-full" style={{ width: `${pA}%` }} />}
                              {pB > 0 && <div className="bg-teal-500 h-full" style={{ width: `${pB}%` }} />}
                              {pC > 0 && <div className="bg-amber-500 h-full" style={{ width: `${pC}%` }} />}
                              {pD > 0 && <div className="bg-rose-500 h-full" style={{ width: `${pD}%` }} />}
                            </div>
                            <span className="font-bold text-emerald-800 tabular-nums w-10 text-right">
                              {ind.achievementPct}%
                            </span>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* 4. SARAN UNTUK PELATIH (SECTION G.4) */}
          <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-4">
            <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <MessageSquare size={17} className="text-emerald-700" />
                <div>
                  <h4 className="text-sm font-black text-slate-900">
                    Saran &amp; Masukan dari Peserta ({suggestionsList.length})
                  </h4>
                  <p className="text-xs text-slate-500">
                    Seluruh saran, apresiasi, dan masukan membangun yang ditujukan kepada Anda.
                  </p>
                </div>
              </div>
            </div>

            {suggestionsList.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500 bg-slate-50 rounded-xl border border-slate-100">
                Belum ada peserta yang menuliskan saran tambahan pada penilaian yang masuk.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {suggestionsList.map((ev) => (
                  <div
                    key={ev.id}
                    className="p-4 rounded-2xl bg-slate-50/80 border border-slate-200 space-y-2.5 flex flex-col justify-between"
                  >
                    <p className="text-xs sm:text-sm text-slate-800 whitespace-pre-wrap leading-relaxed">
                      &ldquo;{ev.suggestions}&rdquo;
                    </p>
                    <div className="pt-2.5 border-t border-slate-200/80 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
                      <span className="inline-flex items-center gap-1.5 font-bold text-slate-800">
                        <UserIcon size={12} className="text-emerald-700" />
                        {ev.participantName}
                      </span>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold">
                          <GraduationCap size={12} /> {ev.trainingName}
                        </span>
                        <span className="inline-flex items-center gap-1 tabular-nums">
                          <Calendar size={11} /> {formatDateId(ev.createdAt)}
                        </span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
};
