import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Award,
  Calendar,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Eye,
  GraduationCap,
  Loader2,
  MessageSquare,
  Save,
  ShieldCheck,
  Sparkles,
  Star,
  User as UserIcon,
  Users,
  X,
} from 'lucide-react';
import {
  ActiveTrainingTrainer,
  GRADE_LABEL_MAP,
  ParticipantEvaluationProgress,
  TRAINER_EVALUATION_INDICATORS,
  TRAINER_RATING_OPTIONS,
  TrainerEvaluationAnswers,
  TrainerEvaluationRecord,
  TrainerIndicatorKey,
  TrainerRatingGrade,
  computeSingleEvaluationAverage,
} from '../../types/trainerEvaluation';
import {
  doesEvaluationMatchTrainer,
  doesEvaluationMatchTraining,
  trainerEvaluationService,
} from '../../services/trainerEvaluationService';

interface ParticipantTrainerEvaluationPanelProps {
  trainingId: string;
  trainingName: string;
  participantId: string;
  participantName: string;
  participantEmail?: string;
  participantNoKta?: string;
  participantAsalDaerah?: string;
  activeTrainers: ActiveTrainingTrainer[];
  evaluations: TrainerEvaluationRecord[];
  progress: ParticipantEvaluationProgress;
  isPreviewMode?: boolean;
  onEvaluationSaved?: (record: TrainerEvaluationRecord) => void;
}

const formatTodayId = (date = new Date()) =>
  date.toLocaleDateString('id-ID', {
    weekday: 'long',
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  });

const formatIsoDateId = (iso?: string) => {
  if (!iso) return '-';
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return iso;
  return new Date(ms).toLocaleString('id-ID', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
};

export const ParticipantTrainerEvaluationPanel: React.FC<ParticipantTrainerEvaluationPanelProps> = ({
  trainingId,
  trainingName,
  participantId,
  participantName,
  participantEmail,
  participantNoKta,
  participantAsalDaerah,
  activeTrainers,
  evaluations,
  progress,
  isPreviewMode = false,
  onEvaluationSaved,
}) => {
  const [selectedTrainerId, setSelectedTrainerId] = useState<string | null>(null);
  const [draftAnswers, setDraftAnswers] = useState<Partial<TrainerEvaluationAnswers>>({});
  const [draftSuggestions, setDraftSuggestions] = useState('');
  const [missingKeys, setMissingKeys] = useState<TrainerIndicatorKey[]>([]);
  const [confirmSaveOpen, setConfirmSaveOpen] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error' | 'info'; text: string } | null>(null);
  const [showCompletionAck, setShowCompletionAck] = useState(false);

  const showNotice = (type: 'success' | 'error' | 'info', text: string) => {
    setFeedback({ type, text });
    setTimeout(() => {
      setFeedback((prev) => (prev?.text === text ? null : prev));
    }, 6500);
  };

  const getEvaluationForTrainer = (trainer: ActiveTrainingTrainer): TrainerEvaluationRecord | undefined =>
    evaluations.find(
      (ev) =>
        doesEvaluationMatchTraining(ev, trainingId, trainingName) &&
        doesEvaluationMatchTrainer(ev, trainer)
    );

  const selectedTrainer = useMemo(
    () => activeTrainers.find((t) => t.trainerId === selectedTrainerId) || null,
    [activeTrainers, selectedTrainerId]
  );

  const selectedExistingEvaluation = useMemo(
    () => (selectedTrainer ? getEvaluationForTrainer(selectedTrainer) : undefined),
    [selectedTrainer, evaluations, trainingId, trainingName]
  );

  const nextUnevaluatedTrainer = useMemo(() => {
    const excludeId = selectedTrainerId;
    return (
      activeTrainers.find(
        (t) =>
          t.trainerId !== excludeId &&
          !progress.evaluatedTrainerIds.has(t.trainerId)
      ) ||
      activeTrainers.find((t) => !progress.evaluatedTrainerIds.has(t.trainerId)) ||
      null
    );
  }, [activeTrainers, progress.evaluatedTrainerIds, selectedTrainerId]);

  const openTrainerForm = (trainer: ActiveTrainingTrainer) => {
    setSelectedTrainerId(trainer.trainerId);
    setDraftAnswers({});
    setDraftSuggestions('');
    setMissingKeys([]);
    setConfirmSaveOpen(false);
    setFeedback(null);
  };

  const handleStartNextEvaluation = () => {
    const firstPending = activeTrainers.find((t) => !progress.evaluatedTrainerIds.has(t.trainerId));
    if (firstPending) {
      openTrainerForm(firstPending);
    } else if (activeTrainers.length > 0) {
      setShowCompletionAck(true);
    }
  };

  const handleBackToList = () => {
    setSelectedTrainerId(null);
    setDraftAnswers({});
    setDraftSuggestions('');
    setMissingKeys([]);
    setConfirmSaveOpen(false);
  };

  const handleSelectGrade = (key: TrainerIndicatorKey, grade: TrainerRatingGrade) => {
    setDraftAnswers((prev) => ({ ...prev, [key]: grade }));
    setMissingKeys((prev) => prev.filter((k) => k !== key));
  };

  const answeredCount = useMemo(
    () => TRAINER_EVALUATION_INDICATORS.filter((ind) => Boolean(draftAnswers[ind.key])).length,
    [draftAnswers]
  );

  const handleRequestSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTrainer) return;
    if (isPreviewMode) {
      showNotice('info', 'Mode pratinjau Super Admin bersifat hanya-baca dan tidak dapat mengirim penilaian atas nama peserta.');
      return;
    }
    if (selectedExistingEvaluation) {
      showNotice('info', `Penilaian untuk ${selectedTrainer.trainerName} sudah tersimpan.`);
      return;
    }

    const missing = TRAINER_EVALUATION_INDICATORS
      .filter((ind) => !draftAnswers[ind.key])
      .map((ind) => ind.key);

    if (missing.length > 0) {
      setMissingKeys(missing);
      showNotice(
        'error',
        `Masih ada ${missing.length} indikator penilaian yang belum dipilih. Harap lengkapi seluruh 10 indikator sebelum menyimpan.`
      );
      return;
    }

    setConfirmSaveOpen(true);
  };

  const handleConfirmSave = async () => {
    if (!selectedTrainer || isSaving) return;
    setIsSaving(true);
    setConfirmSaveOpen(false);
    try {
      const saved = await trainerEvaluationService.submitEvaluation({
        trainingId,
        trainingName,
        participantId,
        participantName,
        participantEmail,
        participantNoKta,
        participantAsalDaerah,
        trainer: selectedTrainer,
        allowedActiveTrainers: activeTrainers,
        answers: draftAnswers,
        suggestions: draftSuggestions,
      });

      onEvaluationSaved?.(saved);

      // Compute next pending trainer immediately (accounting for the trainer we just saved)
      const nextEvaluatedIds = new Set(progress.evaluatedTrainerIds);
      nextEvaluatedIds.add(selectedTrainer.trainerId);
      const remainingNext = activeTrainers.find((t) => !nextEvaluatedIds.has(t.trainerId));

      if (remainingNext) {
        setDraftAnswers({});
        setDraftSuggestions('');
        setMissingKeys([]);
        setSelectedTrainerId(remainingNext.trainerId);
        showNotice(
          'success',
          `Penilaian untuk ${selectedTrainer.trainerName} berhasil disimpan! Dilanjutkan ke pelatih berikutnya: ${remainingNext.trainerName}.`
        );
      } else {
        setSelectedTrainerId(null);
        setDraftAnswers({});
        setDraftSuggestions('');
        setMissingKeys([]);
        setShowCompletionAck(true);
        showNotice(
          'success',
          'Alhamdulillah, seluruh penilaian pelatih telah berhasil diselesaikan. Terima kasih atas partisipasi Anda.'
        );
      }
    } catch (err: any) {
      showNotice('error', err?.message || 'Gagal menyimpan penilaian pelatih. Silakan coba lagi.');
    } finally {
      setIsSaving(false);
    }
  };

  const perTrainerWeightPct =
    progress.totalTrainers > 0 ? Math.round((1 / progress.totalTrainers) * 100) : 0;

  return (
    <div className="space-y-5 text-left">
      {/* MAIN HEADER & REALTIME PROGRESS CARD */}
      <div className="bg-gradient-to-br from-emerald-900 via-teal-800 to-emerald-950 rounded-3xl p-5 sm:p-6 text-white shadow-lg space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-11 h-11 rounded-2xl bg-white/15 border border-white/20 flex items-center justify-center shrink-0">
              <Star size={22} className="text-amber-300" />
            </div>
            <div>
              <span className="text-[10px] font-black uppercase tracking-widest text-emerald-200 bg-white/10 px-2.5 py-0.5 rounded-md">
                Tugas 5 · Evaluasi Kinerja Pelatih
              </span>
              <h3 className="text-base sm:text-lg font-black text-white uppercase tracking-wide mt-1">
                PENILAIAN PELATIH
              </h3>
              <p className="text-xs text-emerald-100/90 mt-1 leading-relaxed max-w-2xl">
                Berikan penilaian secara objektif terhadap seluruh pelatih yang telah memberikan materi dalam pelatihan ini. Penilaian Anda menjadi bahan evaluasi untuk meningkatkan kualitas pelatihan berikutnya.
              </p>
            </div>
          </div>

          <div className="bg-white/15 backdrop-blur-md px-4 py-2.5 rounded-2xl border border-white/20 text-center sm:text-right shrink-0">
            <span className="text-[10px] text-emerald-200 uppercase font-black tracking-wider block">
              Progres Penilaian
            </span>
            <span className="text-2xl font-black text-amber-300 font-display tabular-nums">
              {progress.percentage}%
            </span>
            <span className="text-[10px] font-bold text-emerald-100 block">
              {progress.totalTrainers === 0
                ? 'Belum Tersedia'
                : progress.isComplete
                  ? '100% – SELESAI'
                  : `${progress.evaluatedCount} / ${progress.totalTrainers} Pelatih`}
            </span>
          </div>
        </div>

        {/* Participant & Program Identity Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 pt-1">
          <div className="bg-white/10 border border-white/15 rounded-2xl px-3.5 py-2.5">
            <div className="text-[10px] uppercase font-bold text-emerald-200 tracking-wider">Nama Pelatihan</div>
            <div className="text-xs font-black text-white mt-0.5 truncate" title={trainingName}>
              {trainingName}
            </div>
          </div>
          <div className="bg-white/10 border border-white/15 rounded-2xl px-3.5 py-2.5">
            <div className="text-[10px] uppercase font-bold text-emerald-200 tracking-wider">Nama Peserta</div>
            <div className="text-xs font-black text-white mt-0.5 truncate" title={participantName}>
              {participantName}
            </div>
          </div>
          <div className="bg-white/10 border border-white/15 rounded-2xl px-3.5 py-2.5">
            <div className="text-[10px] uppercase font-bold text-emerald-200 tracking-wider">Sudah Dinilai</div>
            <div className="text-xs font-black text-amber-300 mt-0.5 tabular-nums">
              {progress.evaluatedCount} dari {progress.totalTrainers} Pelatih
            </div>
          </div>
          <div className="bg-white/10 border border-white/15 rounded-2xl px-3.5 py-2.5">
            <div className="text-[10px] uppercase font-bold text-emerald-200 tracking-wider">Belum Dinilai</div>
            <div className="text-xs font-black text-white mt-0.5 tabular-nums">
              {progress.remainingCount} Pelatih {perTrainerWeightPct > 0 ? `(≈${perTrainerWeightPct}%/pelatih)` : ''}
            </div>
          </div>
        </div>

        {/* Realtime Visual Progress Bar */}
        {progress.totalTrainers > 0 && (
          <div className="space-y-1.5 pt-1">
            <div className="flex items-center justify-between text-[11px] font-bold text-emerald-100 tabular-nums">
              <span>
                Total Pelatih: {progress.totalTrainers} · Sudah Dinilai: {progress.evaluatedCount} · Belum Dinilai: {progress.remainingCount}
              </span>
              <span className="text-amber-300 font-black">
                {progress.isComplete ? '100% – SELESAI' : `${progress.percentage}%`}
              </span>
            </div>
            <div className="w-full h-3 bg-black/25 rounded-full overflow-hidden border border-white/15">
              <div
                className={`h-full rounded-full transition-all duration-500 ${
                  progress.isComplete
                    ? 'bg-gradient-to-r from-amber-300 via-emerald-300 to-teal-300'
                    : 'bg-gradient-to-r from-emerald-400 to-amber-300'
                }`}
                style={{ width: `${Math.min(100, progress.percentage)}%` }}
              />
            </div>
          </div>
        )}
      </div>

      {/* Inline Feedback Notice */}
      {feedback && (
        <div
          className={`p-3.5 rounded-2xl border text-xs font-bold flex items-start gap-2.5 ${
            feedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : feedback.type === 'error'
                ? 'bg-rose-50 border-rose-200 text-rose-900'
                : 'bg-sky-50 border-sky-200 text-sky-900'
          }`}
        >
          {feedback.type === 'success' ? (
            <CheckCircle2 size={16} className="text-emerald-600 shrink-0 mt-0.5" />
          ) : (
            <AlertCircle size={16} className={feedback.type === 'error' ? 'text-rose-600 shrink-0 mt-0.5' : 'text-sky-600 shrink-0 mt-0.5'} />
          )}
          <span className="leading-relaxed">{feedback.text}</span>
        </div>
      )}

      {/* COMPLETION CELEBRATION BANNER (ONLY WHEN 100% OF ACTIVE TRAINERS ARE EVALUATED) */}
      {progress.isComplete && !selectedTrainer && (
        <div className="bg-emerald-50 border-2 border-emerald-300 rounded-3xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-xs">
          <div className="flex items-start gap-3.5">
            <div className="w-11 h-11 rounded-2xl bg-emerald-600 text-white flex items-center justify-center shrink-0 shadow-sm">
              <Award size={22} />
            </div>
            <div>
              <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-600 text-white text-[10px] font-black uppercase tracking-wider">
                <Check size={11} /> 100% – SELESAI
              </div>
              <h4 className="text-sm sm:text-base font-black text-emerald-950 mt-1">
                Alhamdulillah, seluruh penilaian pelatih telah berhasil diselesaikan. Terima kasih atas partisipasi Anda.
              </h4>
              <p className="text-xs text-emerald-800/90 mt-1">
                Seluruh {progress.totalTrainers} pelatih aktif pada pelatihan ini telah Anda nilai. Anda tetap dapat meninjau kembali hasil penilaian yang telah dikirim di bawah ini.
              </p>
            </div>
          </div>
          {showCompletionAck && (
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-emerald-200 text-emerald-800 text-xs font-bold shrink-0">
              <Sparkles size={14} className="text-amber-500" /> Terekam Realtime
            </span>
          )}
        </div>
      )}

      {/* EMPTY STATE WHEN NO ACTIVE TRAINERS ASSIGNED (RULE K.7) */}
      {activeTrainers.length === 0 ? (
        <div className="bg-white rounded-3xl border border-slate-200 p-8 text-center space-y-3 shadow-xs">
          <div className="w-14 h-14 rounded-2xl bg-slate-100 text-slate-500 flex items-center justify-center mx-auto">
            <Users size={26} />
          </div>
          <h4 className="text-base font-black text-slate-900">Penilaian Pelatih Belum Tersedia</h4>
          <p className="text-xs sm:text-sm text-slate-600 max-w-lg mx-auto leading-relaxed">
            Saat ini belum terdapat pelatih aktif yang ditugaskan pada program pelatihan <strong>{trainingName}</strong>. Formulir penilaian akan otomatis tersedia segera setelah Admin menugaskan pelatih aktif pada program pelatihan ini.
          </p>
        </div>
      ) : !selectedTrainer ? (
        /* =========================================================================
         * VIEW A: DAFTAR SELURUH PELATIH AKTIF
         * ======================================================================= */
        <div className="bg-white rounded-3xl border border-slate-200 shadow-xs p-5 sm:p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
            <div>
              <h4 className="text-sm sm:text-base font-black text-slate-900">
                Daftar Pelatih Aktif ({activeTrainers.length} Orang)
              </h4>
              <p className="text-xs text-slate-500 mt-0.5">
                Pilih satu per satu pelatih di bawah ini untuk mengisi formulir penilaian kinerja. Setiap pelatih wajib dinilai agar status mencapai 100% selesai.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {!progress.isComplete ? (
                <button
                  type="button"
                  onClick={handleStartNextEvaluation}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-black uppercase tracking-wider shadow-sm cursor-pointer transition-all"
                >
                  <ClipboardCheck size={15} />
                  <span>{progress.evaluatedCount > 0 ? 'Lanjutkan Penilaian' : 'Mulai Penilaian'}</span>
                  <ArrowRight size={14} />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setShowCompletionAck(true);
                    showNotice(
                      'success',
                      'Alhamdulillah, seluruh penilaian pelatih telah berhasil diselesaikan. Terima kasih atas partisipasi Anda.'
                    );
                  }}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black uppercase tracking-wider shadow-sm cursor-pointer transition-all"
                >
                  <CheckCircle2 size={15} />
                  <span>Selesaikan Penilaian</span>
                </button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {activeTrainers.map((trainer, index) => {
              const existingEval = getEvaluationForTrainer(trainer);
              const isDone = Boolean(existingEval);
              const avgInfo = existingEval ? computeSingleEvaluationAverage(existingEval.answers) : null;

              return (
                <div
                  key={trainer.trainerId}
                  className={`p-4 rounded-2xl border transition-all flex flex-col justify-between gap-4 ${
                    isDone
                      ? 'bg-emerald-50/50 border-emerald-200'
                      : 'bg-white border-slate-200 hover:border-emerald-300 hover:shadow-sm'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0">
                      <div
                        className={`w-11 h-11 rounded-2xl flex items-center justify-center font-black text-sm shrink-0 overflow-hidden border ${
                          isDone
                            ? 'bg-emerald-600 text-white border-emerald-600'
                            : 'bg-slate-100 text-slate-700 border-slate-200'
                        }`}
                      >
                        {trainer.photo ? (
                          <img src={trainer.photo} alt={trainer.trainerName} className="w-full h-full object-cover" />
                        ) : (
                          trainer.trainerName.charAt(0).toUpperCase()
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                          Pelatih {index + 1} · {trainer.role}
                        </div>
                        <h5 className="text-sm font-black text-slate-900 break-words leading-snug mt-0.5">
                          {trainer.trainerName}
                        </h5>
                        {isDone && existingEval && (
                          <div className="text-[11px] text-emerald-700 font-semibold mt-1">
                            Dinilai pada {formatIsoDateId(existingEval.createdAt)}
                            {avgInfo ? ` · Skor ${avgInfo.averageScore.toFixed(2)}/4` : ''}
                          </div>
                        )}
                      </div>
                    </div>

                    <span
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[10px] font-black uppercase tracking-wider shrink-0 border ${
                        isDone
                          ? 'bg-emerald-100 text-emerald-800 border-emerald-200'
                          : 'bg-amber-50 text-amber-800 border-amber-200'
                      }`}
                    >
                      {isDone ? <CheckCircle2 size={12} /> : <Clock size={12} />}
                      {isDone ? 'Sudah Dinilai' : 'Belum Dinilai'}
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-3 border-t border-slate-100">
                    <span className="text-[11px] text-slate-500 font-medium tabular-nums">
                      Bobot progres: {perTrainerWeightPct}%
                    </span>
                    {isDone ? (
                      <button
                        type="button"
                        onClick={() => openTrainerForm(trainer)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white hover:bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold cursor-pointer transition-colors"
                      >
                        <Eye size={14} />
                        <span>Lihat Penilaian</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => openTrainerForm(trainer)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold cursor-pointer shadow-xs transition-colors"
                      >
                        <span>Mulai Penilaian</span>
                        <ArrowRight size={14} />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        /* =========================================================================
         * VIEW B: FORMULIR PENILAIAN KINERJA PELATIH (ATAU LIHAT HASIL TERSIMPAN)
         * ======================================================================= */
        <form
          onSubmit={handleRequestSave}
          className="bg-white rounded-3xl border border-slate-200 shadow-xs p-5 sm:p-6 space-y-5"
        >
          {/* Top Navigation Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
            <button
              type="button"
              onClick={handleBackToList}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold cursor-pointer transition-colors"
            >
              <ArrowLeft size={14} />
              <span>Kembali ke Daftar Pelatih</span>
            </button>

            <span
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-black uppercase tracking-wider border ${
                selectedExistingEvaluation
                  ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                  : 'bg-sky-50 text-sky-800 border-sky-200'
              }`}
            >
              {selectedExistingEvaluation ? (
                <>
                  <CheckCircle2 size={13} /> SELESAI DINILAI
                </>
              ) : (
                <>
                  <Clock size={13} /> Sedang Dikerjakan
                </>
              )}
            </span>
          </div>

          {/* Form Title */}
          <div className="space-y-1">
            <h4 className="text-base sm:text-lg font-black text-slate-900 tracking-tight">
              FORMULIR PENILAIAN KINERJA PELATIH
            </h4>
            <p className="text-xs text-slate-500">
              {selectedExistingEvaluation
                ? 'Berikut adalah hasil penilaian kinerja pelatih yang telah Anda simpan secara permanen.'
                : 'Pilih satu nilai (A, B, C, atau D) pada seluruh 10 aspek penilaian di bawah ini.'}
            </p>
          </div>

          {/* Identity Info Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 bg-slate-50 p-4 rounded-2xl border border-slate-200">
            <div className="flex items-start gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                <GraduationCap size={15} />
              </div>
              <div className="min-w-0">
                <div className="text-[10px] font-bold uppercase text-slate-500">Nama Pelatihan</div>
                <div className="text-xs font-black text-slate-900 break-words">{trainingName}</div>
              </div>
            </div>
            <div className="flex items-start gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-amber-100 text-amber-800 flex items-center justify-center shrink-0">
                <Star size={15} />
              </div>
              <div className="min-w-0">
                <div className="text-[10px] font-bold uppercase text-slate-500">Nama Pelatih yang Dinilai</div>
                <div className="text-xs font-black text-slate-900 break-words">
                  {selectedTrainer.trainerName}
                </div>
                <div className="text-[10px] font-semibold text-amber-700">{selectedTrainer.role}</div>
              </div>
            </div>
            <div className="flex items-start gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-teal-100 text-teal-700 flex items-center justify-center shrink-0">
                <UserIcon size={15} />
              </div>
              <div className="min-w-0">
                <div className="text-[10px] font-bold uppercase text-slate-500">Nama Peserta Penilai</div>
                <div className="text-xs font-black text-slate-900 break-words">{participantName}</div>
              </div>
            </div>
            <div className="flex items-start gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-sky-100 text-sky-700 flex items-center justify-center shrink-0">
                <Calendar size={15} />
              </div>
              <div className="min-w-0">
                <div className="text-[10px] font-bold uppercase text-slate-500">Tanggal Penilaian</div>
                <div className="text-xs font-bold text-slate-900">
                  {selectedExistingEvaluation
                    ? formatIsoDateId(selectedExistingEvaluation.createdAt)
                    : formatTodayId()}
                </div>
              </div>
            </div>
          </div>

          {/* Rating Legend Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {TRAINER_RATING_OPTIONS.map((opt) => (
              <div
                key={opt.grade}
                className={`px-3 py-2 rounded-xl border text-xs flex items-center justify-between ${opt.badgeClass}`}
              >
                <span className="font-black text-sm">{opt.grade}</span>
                <span className="font-semibold">{opt.label}</span>
              </div>
            ))}
          </div>

          {/* 10 EVALUATION INDICATORS */}
          <div className="space-y-3">
            {TRAINER_EVALUATION_INDICATORS.map((ind) => {
              const currentGrade = selectedExistingEvaluation
                ? selectedExistingEvaluation.answers[ind.key]
                : draftAnswers[ind.key];
              const isMissing = !selectedExistingEvaluation && missingKeys.includes(ind.key);

              return (
                <div
                  key={ind.key}
                  className={`p-4 rounded-2xl border transition-all ${
                    isMissing
                      ? 'bg-rose-50/70 border-rose-300 ring-2 ring-rose-200'
                      : currentGrade
                        ? 'bg-emerald-50/30 border-emerald-200'
                        : 'bg-slate-50/60 border-slate-200'
                  }`}
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3">
                    <div className="flex items-start gap-2.5">
                      <span className="inline-flex items-center justify-center w-6 h-6 rounded-lg bg-emerald-700 text-white text-xs font-black shrink-0 tabular-nums">
                        {ind.num}
                      </span>
                      <div>
                        <span className="text-xs sm:text-sm font-bold text-slate-900">
                          {ind.label} {!selectedExistingEvaluation && <span className="text-rose-500">*</span>}
                        </span>
                        {isMissing && (
                          <div className="text-[11px] font-bold text-rose-600 mt-0.5">
                            Wajib memilih salah satu nilai (A / B / C / D)
                          </div>
                        )}
                      </div>
                    </div>
                    {currentGrade && (
                      <span className="text-[11px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded-lg self-start sm:self-auto shrink-0">
                        Dipilih: {currentGrade} ({GRADE_LABEL_MAP[currentGrade]})
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {TRAINER_RATING_OPTIONS.map((opt) => {
                      const isSelected = currentGrade === opt.grade;
                      return (
                        <button
                          key={opt.grade}
                          type="button"
                          disabled={Boolean(selectedExistingEvaluation) || isPreviewMode}
                          onClick={() => handleSelectGrade(ind.key, opt.grade)}
                          aria-pressed={isSelected}
                          className={`px-3 py-2.5 rounded-xl border text-left transition-all flex items-center gap-2.5 ${
                            selectedExistingEvaluation || isPreviewMode
                              ? isSelected
                                ? 'bg-emerald-700 text-white border-emerald-700 shadow-xs'
                                : 'bg-white/70 text-slate-400 border-slate-200 opacity-65 cursor-not-allowed'
                              : isSelected
                                ? 'bg-emerald-700 text-white border-emerald-700 shadow-sm ring-2 ring-emerald-500/25 cursor-pointer'
                                : 'bg-white hover:bg-emerald-50/70 text-slate-800 border-slate-200 hover:border-emerald-300 cursor-pointer'
                          }`}
                        >
                          <span
                            className={`w-7 h-7 rounded-lg flex items-center justify-center text-xs font-black shrink-0 ${
                              isSelected
                                ? 'bg-white text-emerald-800'
                                : 'bg-slate-100 text-slate-700'
                            }`}
                          >
                            {opt.grade}
                          </span>
                          <span className="text-xs font-bold leading-tight">{opt.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>

          {/* KOLOM SARAN UNTUK PELATIH */}
          <div className="space-y-2 pt-2">
            <label
              htmlFor="trainer-eval-suggestions"
              className="flex items-center gap-2 text-xs sm:text-sm font-black text-slate-900"
            >
              <MessageSquare size={15} className="text-emerald-700" />
              <span>Saran untuk Pelatih</span>
              <span className="text-[11px] font-medium text-slate-400">(Opsional)</span>
            </label>
            {selectedExistingEvaluation ? (
              <div className="w-full p-4 rounded-2xl bg-slate-50 border border-slate-200 text-xs sm:text-sm text-slate-800 whitespace-pre-wrap leading-relaxed min-h-[72px]">
                {selectedExistingEvaluation.suggestions?.trim() || (
                  <span className="italic text-slate-400">Tidak ada saran tertulis yang ditambahkan.</span>
                )}
              </div>
            ) : (
              <>
                <textarea
                  id="trainer-eval-suggestions"
                  rows={4}
                  maxLength={4000}
                  disabled={isPreviewMode}
                  value={draftSuggestions}
                  onChange={(e) => setDraftSuggestions(e.target.value)}
                  placeholder="Silakan tuliskan saran, masukan, kritik yang membangun, atau apresiasi untuk pelatih..."
                  className="w-full px-4 py-3 rounded-2xl bg-slate-50 border border-slate-200 focus:bg-white focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/15 outline-none text-xs sm:text-sm text-slate-800 leading-relaxed transition-all"
                />
                <div className="flex items-center justify-between text-[11px] text-slate-500">
                  <span className="flex items-center gap-1.5 font-medium text-emerald-800">
                    <ShieldCheck size={13} className="text-emerald-600 shrink-0" />
                    Berikan penilaian secara objektif, jujur, dan bertanggung jawab.
                  </span>
                  <span className="tabular-nums shrink-0">{draftSuggestions.length}/4000</span>
                </div>
              </>
            )}
          </div>

          {/* FORM ACTION BAR */}
          <div className="pt-4 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="text-xs text-slate-600 font-medium tabular-nums">
              {selectedExistingEvaluation ? (
                <span className="inline-flex items-center gap-1.5 text-emerald-700 font-bold">
                  <CheckCircle2 size={14} /> Penilaian tersimpan permanen (10/10 indikator)
                </span>
              ) : (
                <span>
                  Terisi: <strong className="text-slate-900">{answeredCount} / 10</strong> indikator wajib
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleBackToList}
                className="px-4 py-2.5 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 text-xs font-bold cursor-pointer transition-colors"
              >
                {selectedExistingEvaluation ? 'Kembali ke Daftar Pelatih' : 'Batal'}
              </button>

              {nextUnevaluatedTrainer && nextUnevaluatedTrainer.trainerId !== selectedTrainer.trainerId && (
                <button
                  type="button"
                  onClick={() => openTrainerForm(nextUnevaluatedTrainer)}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-teal-50 hover:bg-teal-100 border border-teal-200 text-teal-800 text-xs font-bold cursor-pointer transition-colors"
                >
                  <span>Pelatih Berikutnya</span>
                  <ArrowRight size={14} />
                </button>
              )}

              {!selectedExistingEvaluation && !isPreviewMode && (
                <button
                  type="submit"
                  disabled={isSaving}
                  className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-black uppercase tracking-wider shadow-sm cursor-pointer transition-all disabled:opacity-60"
                >
                  {isSaving ? <Loader2 size={15} className="animate-spin" /> : <Save size={15} />}
                  <span>{isSaving ? 'Menyimpan...' : 'Simpan Penilaian'}</span>
                </button>
              )}
            </div>
          </div>
        </form>
      )}

      {/* IN-APP CONFIRMATION MODAL BEFORE SAVING */}
      {confirmSaveOpen && selectedTrainer && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full border border-slate-200 shadow-xl overflow-hidden text-left">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between bg-emerald-50/60">
              <div className="flex items-center gap-2">
                <ShieldCheck size={18} className="text-emerald-700" />
                <h5 className="text-sm font-black text-slate-900">Konfirmasi Simpan Penilaian</h5>
              </div>
              <button
                type="button"
                onClick={() => setConfirmSaveOpen(false)}
                className="p-1 rounded-lg text-slate-500 hover:bg-white cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>
            <div className="p-5 space-y-3 text-xs text-slate-600 leading-relaxed">
              <p>
                Apakah Anda yakin ingin menyimpan penilaian untuk pelatih{' '}
                <strong className="text-slate-900">{selectedTrainer.trainerName}</strong> pada program{' '}
                <strong className="text-slate-900">{trainingName}</strong>?
              </p>
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
                <div className="flex justify-between">
                  <span>Indikator Terisi</span>
                  <strong className="text-emerald-700">10 / 10 Lengkap</strong>
                </div>
                <div className="flex justify-between">
                  <span>Saran untuk Pelatih</span>
                  <strong className="text-slate-800">
                    {draftSuggestions.trim() ? 'Terisi' : 'Kosong (Opsional)'}
                  </strong>
                </div>
              </div>
              <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-xl p-2.5 font-medium">
                Setelah disimpan, status pelatih akan menjadi <strong>SELESAI DINILAI</strong> dan penilaian tersimpan secara permanen (tidak dapat dikirim ganda).
              </p>
            </div>
            <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-100 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmSaveOpen(false)}
                className="px-4 py-2 rounded-xl bg-white border border-slate-200 text-slate-700 text-xs font-bold cursor-pointer hover:bg-slate-100"
              >
                Periksa Kembali
              </button>
              <button
                type="button"
                disabled={isSaving}
                onClick={handleConfirmSave}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-black uppercase tracking-wider cursor-pointer disabled:opacity-60"
              >
                {isSaving ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />}
                <span>Ya, Simpan Penilaian</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
