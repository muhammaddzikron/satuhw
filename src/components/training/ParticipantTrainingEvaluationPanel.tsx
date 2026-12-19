import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  Clock,
  Eye,
  Loader2,
  Lock,
  MapPin,
  MessageSquare,
  Save,
  Send,
  ShieldCheck,
  User as UserIcon,
} from 'lucide-react';
import {
  TOTAL_TRAINING_INDICATORS,
  TRAINING_EVALUATION_GROUPS,
  TRAINING_EVALUATION_SUBGROUPS,
  TRAINING_RATING_OPTIONS,
  TrainingEvaluationAnswers,
  TrainingEvaluationProgress,
  TrainingEvaluationRecord,
  TrainingRatingGrade,
  TrainingSubGroupKey,
  computeTrainingEvaluationProgress,
  createEmptyTrainingEvaluationAnswers,
  formatIndonesianPercent,
  getAnswerForIndicator,
  setAnswerForIndicator,
} from '../../types/trainingEvaluation';
import { trainingEvaluationService } from '../../services/trainingEvaluationService';

interface ParticipantTrainingEvaluationPanelProps {
  trainingId: string;
  trainingName: string;
  trainingDate?: string;
  trainingLocation?: string;
  participantId: string;
  participantName: string;
  participantEmail?: string;
  participantNoKta?: string;
  participantAsalDaerah?: string;
  evaluation: TrainingEvaluationRecord | null;
  isPreviewMode?: boolean;
  onEvaluationSaved?: (record: TrainingEvaluationRecord) => void;
}

type StepKey = TrainingSubGroupKey | 'saran';

const STEP_ORDER: StepKey[] = [
  ...TRAINING_EVALUATION_SUBGROUPS.map((s) => s.key),
  'saran',
];

const formatDateLongId = (raw?: string): string => {
  if (!raw) return '-';
  const ms = Date.parse(raw);
  if (!Number.isFinite(ms)) return raw;
  return new Date(ms).toLocaleDateString('id-ID', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  });
};

export const ParticipantTrainingEvaluationPanel: React.FC<
  ParticipantTrainingEvaluationPanelProps
> = ({
  trainingId,
  trainingName,
  trainingDate,
  trainingLocation,
  participantId,
  participantName,
  participantEmail,
  participantNoKta,
  participantAsalDaerah,
  evaluation,
  isPreviewMode = false,
  onEvaluationSaved,
}) => {
  const [answers, setAnswers] = useState<TrainingEvaluationAnswers>(() =>
    evaluation?.answers || createEmptyTrainingEvaluationAnswers()
  );
  const [remarks, setRemarks] = useState<Record<string, string>>(() => evaluation?.remarks || {});
  const [suggestions, setSuggestions] = useState<string>(() => evaluation?.suggestions || '');

  // UI view state: 'intro' (overview card before starting), 'form' (step-by-step editor), 'review' (read-only after completed)
  const [viewMode, setViewMode] = useState<'intro' | 'form' | 'review'>(() =>
    evaluation?.completionStatus === 'completed' ? 'review' : 'intro'
  );
  const [activeStep, setActiveStep] = useState<StepKey>('secretariat');
  const [hasLocalUnsavedChanges, setHasLocalUnsavedChanges] = useState(false);

  const [savingDraft, setSavingDraft] = useState(false);
  const [submittingFinal, setSubmittingFinal] = useState(false);
  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const [highlightMissing, setHighlightMissing] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error' | 'info';
    text: string;
  } | null>(null);

  // Sync incoming remote record when participant has no unsaved edits or record became completed
  useEffect(() => {
    if (!evaluation) return;
    if (evaluation.completionStatus === 'completed') {
      setAnswers(evaluation.answers);
      setRemarks(evaluation.remarks || {});
      setSuggestions(evaluation.suggestions || '');
      setHasLocalUnsavedChanges(false);
      setViewMode('review');
    } else if (!hasLocalUnsavedChanges) {
      setAnswers(evaluation.answers);
      setRemarks(evaluation.remarks || {});
      setSuggestions(evaluation.suggestions || '');
    }
  }, [evaluation?.id, evaluation?.updatedAt, evaluation?.completionStatus]);

  const isLockedCompleted = evaluation?.completionStatus === 'completed';

  const liveProgress: TrainingEvaluationProgress = useMemo(
    () =>
      computeTrainingEvaluationProgress(
        answers,
        isLockedCompleted ? 'completed' : evaluation?.completionStatus
      ),
    [answers, isLockedCompleted, evaluation?.completionStatus]
  );

  const todayDisplay = useMemo(
    () => formatDateLongId(evaluation?.completedAt || evaluation?.evaluationDate || new Date().toISOString()),
    [evaluation?.completedAt, evaluation?.evaluationDate]
  );

  const activeSubGroup = useMemo(
    () => TRAINING_EVALUATION_SUBGROUPS.find((s) => s.key === activeStep) || null,
    [activeStep]
  );

  const currentStepIndex = STEP_ORDER.indexOf(activeStep);

  const jumpToFirstIncompleteSection = () => {
    if (liveProgress.missingIndicators.length > 0) {
      setActiveStep(liveProgress.missingIndicators[0].subGroupKey);
    } else {
      setActiveStep('saran');
    }
    setViewMode('form');
  };

  const handleSelectGrade = (
    indicator: { mainGroupKey: 'organizer' | 'courseImplementation'; subGroupKey: TrainingSubGroupKey; key: string },
    grade: TrainingRatingGrade
  ) => {
    if (isLockedCompleted) return;
    setAnswers((prev) => setAnswerForIndicator(prev, indicator, grade));
    setHasLocalUnsavedChanges(true);
    setFeedback(null);
  };

  const handleRemarkChange = (indicatorKey: string, value: string) => {
    if (isLockedCompleted) return;
    setRemarks((prev) => ({ ...prev, [indicatorKey]: value.slice(0, 500) }));
    setHasLocalUnsavedChanges(true);
  };

  const handleSaveDraft = async () => {
    if (isPreviewMode) {
      setFeedback({
        type: 'info',
        text: 'Mode Pratinjau Super Admin: penyimpanan sementara dinonaktifkan agar tidak mengubah data peserta.',
      });
      return;
    }
    if (isLockedCompleted || savingDraft || submittingFinal) return;

    setSavingDraft(true);
    setFeedback(null);
    try {
      const saved = await trainingEvaluationService.saveDraft({
        trainingId,
        trainingName,
        trainingDate,
        trainingLocation,
        participantId,
        participantName,
        participantEmail,
        participantNoKta,
        participantAsalDaerah,
        answers,
        remarks,
        suggestions,
        existingRecord: evaluation,
      });
      setHasLocalUnsavedChanges(false);
      onEvaluationSaved?.(saved);
      setFeedback({
        type: 'success',
        text: `Progres sementara berhasil disimpan (${liveProgress.answeredCount}/${TOTAL_TRAINING_INDICATORS} indikator · ${formatIndonesianPercent(liveProgress.percentage)}). Anda dapat melanjutkannya kapan saja.`,
      });
    } catch (err: any) {
      setFeedback({
        type: 'error',
        text: err?.message || 'Gagal menyimpan draf sementara. Silakan coba lagi.',
      });
    } finally {
      setSavingDraft(false);
    }
  };

  const handleRequestFinalize = () => {
    if (isPreviewMode) {
      setFeedback({
        type: 'info',
        text: 'Mode Pratinjau Super Admin: pengiriman penilaian dinonaktifkan.',
      });
      return;
    }
    if (liveProgress.remainingCount > 0) {
      setHighlightMissing(true);
      const firstMissing = liveProgress.missingIndicators[0];
      setActiveStep(firstMissing.subGroupKey);
      setFeedback({
        type: 'error',
        text: `Masih ada ${liveProgress.remainingCount} indikator yang belum dijawab (dimulai dari No. ${firstMissing.globalNum}: "${firstMissing.label}"). Lengkapi seluruh 38 indikator terlebih dahulu.`,
      });
      return;
    }
    setHighlightMissing(false);
    setFeedback(null);
    setShowConfirmModal(true);
  };

  const handleConfirmFinalize = async () => {
    if (submittingFinal || isLockedCompleted) return;
    setSubmittingFinal(true);
    setFeedback(null);
    try {
      const saved = await trainingEvaluationService.submitFinal({
        trainingId,
        trainingName,
        trainingDate,
        trainingLocation,
        participantId,
        participantName,
        participantEmail,
        participantNoKta,
        participantAsalDaerah,
        answers,
        remarks,
        suggestions,
        existingRecord: evaluation,
      });
      setHasLocalUnsavedChanges(false);
      setShowConfirmModal(false);
      setViewMode('review');
      onEvaluationSaved?.(saved);
      setFeedback({
        type: 'success',
        text: 'Alhamdulillah, Penilaian Pelatihan berhasil diselesaikan. Terima kasih atas partisipasi Anda.',
      });
    } catch (err: any) {
      setShowConfirmModal(false);
      setFeedback({
        type: 'error',
        text: err?.message || 'Gagal menyelesaikan penilaian pelatihan.',
      });
    } finally {
      setSubmittingFinal(false);
    }
  };

  const statusBadge =
    liveProgress.status === 'completed'
      ? {
          label: 'SELESAI (100%)',
          cls: 'bg-emerald-100 text-emerald-800 border-emerald-200',
        }
      : liveProgress.status === 'in_progress'
        ? {
            label: 'SEDANG DIKERJAKAN',
            cls: 'bg-amber-100 text-amber-800 border-amber-200',
          }
        : {
            label: 'BELUM DIMULAI',
            cls: 'bg-slate-100 text-slate-600 border-slate-200',
          };

  return (
    <div className="space-y-5 text-left">
      {/* HEADER & PROGRESS OVERVIEW CARD */}
      <div className="bg-gradient-to-br from-emerald-900 via-teal-800 to-emerald-950 rounded-3xl p-5 sm:p-6 text-white shadow-lg space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-12 h-12 rounded-2xl bg-white/15 border border-white/20 flex items-center justify-center shrink-0">
              <ClipboardCheck size={24} className="text-amber-300" />
            </div>
            <div>
              <span className="inline-flex items-center gap-1.5 text-[10px] font-black uppercase tracking-widest text-emerald-200 bg-white/10 px-2.5 py-0.5 rounded-md">
                PENUGASAN WAJIB 2 · TUGAS KE-6
              </span>
              <h3 className="text-base sm:text-xl font-black text-white mt-1 leading-tight">
                PENILAIAN PENYELENGGARAAN PELATIHAN
              </h3>
              <p className="text-xs font-bold uppercase tracking-wider text-amber-300 mt-0.5">
                {trainingName}
              </p>
              <p className="text-xs text-emerald-100/90 mt-1 max-w-2xl leading-relaxed">
                Evaluasi penyelenggaraan dan pelaksanaan pelatihan secara menyeluruh (38 indikator) untuk meningkatkan mutu pelatihan Gerakan Kepanduan Hizbul Wathan.
              </p>
            </div>
          </div>

          <span
            className={`self-start inline-flex items-center gap-1.5 px-3 py-1 rounded-xl text-[11px] font-black border shrink-0 ${statusBadge.cls}`}
          >
            {liveProgress.status === 'completed' ? (
              <CheckCircle2 size={13} />
            ) : (
              <Clock size={13} />
            )}
            {statusBadge.label}
          </span>
        </div>

        {/* Auto-Populated Identity Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 pt-1">
          <div className="bg-white/10 border border-white/15 rounded-2xl p-3">
            <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-200 flex items-center gap-1">
              <UserIcon size={11} /> Nama Peserta
            </div>
            <div className="text-xs sm:text-sm font-black text-white mt-0.5 truncate">
              {participantName}
            </div>
          </div>
          <div className="bg-white/10 border border-white/15 rounded-2xl p-3">
            <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-200 flex items-center gap-1">
              <Calendar size={11} /> Tanggal Pelaksanaan
            </div>
            <div className="text-xs sm:text-sm font-bold text-white mt-0.5 truncate">
              {trainingDate || 'Sesuai jadwal pelatihan'}
            </div>
          </div>
          <div className="bg-white/10 border border-white/15 rounded-2xl p-3">
            <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-200 flex items-center gap-1">
              <MapPin size={11} /> Tempat Pelaksanaan
            </div>
            <div className="text-xs sm:text-sm font-bold text-white mt-0.5 truncate">
              {trainingLocation || 'Sesuai lokasi pelatihan'}
            </div>
          </div>
          <div className="bg-white/10 border border-white/15 rounded-2xl p-3">
            <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-200 flex items-center gap-1">
              <Clock size={11} /> Tanggal Pengisian
            </div>
            <div className="text-xs sm:text-sm font-bold text-amber-200 mt-0.5 truncate">
              {todayDisplay}
            </div>
          </div>
        </div>

        {/* Realtime Progress Bar */}
        <div className="bg-black/20 border border-white/15 rounded-2xl p-3.5 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex flex-wrap items-center gap-3">
              <span className="text-emerald-100">
                Total Indikator: <strong className="text-white tabular-nums">{TOTAL_TRAINING_INDICATORS}</strong>
              </span>
              <span className="text-emerald-200">
                Sudah Dijawab: <strong className="text-amber-300 tabular-nums">{liveProgress.answeredCount}</strong>
              </span>
              <span className="text-emerald-100/80">
                Belum Dijawab: <strong className="text-white tabular-nums">{liveProgress.remainingCount}</strong>
              </span>
            </div>
            <span className="font-black text-amber-300 tabular-nums text-sm">
              {formatIndonesianPercent(liveProgress.percentage)}
            </span>
          </div>
          <div className="w-full h-2.5 rounded-full bg-white/15 overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-300 ${
                liveProgress.isComplete ? 'bg-emerald-400' : 'bg-amber-300'
              }`}
              style={{ width: `${Math.min(100, liveProgress.percentage)}%` }}
            />
          </div>
        </div>
      </div>

      {/* COMPLETION CELEBRATION BANNER */}
      {isLockedCompleted && (
        <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-4 flex items-start gap-3">
          <CheckCircle2 size={20} className="text-emerald-700 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <p className="text-sm font-black text-emerald-900">
              Alhamdulillah, Penilaian Pelatihan berhasil diselesaikan. Terima kasih atas partisipasi Anda.
            </p>
            <p className="text-xs text-emerald-700">
              Formulir telah tersimpan dan dikunci pada {formatDateLongId(evaluation?.completedAt)}. Anda tetap dapat meninjau kembali jawaban Anda di bawah ini.
            </p>
          </div>
        </div>
      )}

      {/* FEEDBACK TOAST INLINE */}
      {feedback && (
        <div
          className={`rounded-2xl p-3.5 border text-xs font-semibold flex items-start gap-2.5 ${
            feedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : feedback.type === 'error'
                ? 'bg-rose-50 border-rose-200 text-rose-800'
                : 'bg-blue-50 border-blue-200 text-blue-800'
          }`}
        >
          {feedback.type === 'success' ? (
            <CheckCircle2 size={16} className="shrink-0 mt-0.5" />
          ) : (
            <AlertCircle size={16} className="shrink-0 mt-0.5" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* MODE 1: INTRO / OVERVIEW CARD (BEFORE OPENING FORM) */}
      {viewMode === 'intro' && !isLockedCompleted && (
        <div className="bg-white rounded-3xl border border-slate-200 shadow-xs p-5 sm:p-6 space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {TRAINING_EVALUATION_GROUPS.map((group) => {
              const gp = liveProgress.byMainGroup[group.key];
              return (
                <div
                  key={group.key}
                  className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 space-y-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="text-xs font-black uppercase tracking-wider text-emerald-900">
                      {group.code}. {group.label}
                    </h4>
                    <span className="text-[11px] font-bold px-2 py-0.5 rounded-lg bg-white border border-slate-200 text-slate-700 tabular-nums">
                      {gp.answered} / {gp.total}
                    </span>
                  </div>
                  <div className="space-y-1.5">
                    {group.subGroups.map((sub) => {
                      const sp = liveProgress.bySubGroup[sub.key];
                      return (
                        <button
                          key={sub.key}
                          type="button"
                          onClick={() => {
                            setActiveStep(sub.key);
                            setViewMode('form');
                          }}
                          className="w-full flex items-center justify-between px-3 py-2 rounded-xl bg-white hover:bg-emerald-50/70 border border-slate-200 hover:border-emerald-300 text-left transition-all cursor-pointer"
                        >
                          <span className="text-xs font-semibold text-slate-800">
                            {sub.code}. {sub.label}
                          </span>
                          <span
                            className={`text-[11px] font-bold tabular-nums px-2 py-0.5 rounded-md ${
                              sp.isComplete
                                ? 'bg-emerald-100 text-emerald-800'
                                : sp.answered > 0
                                  ? 'bg-amber-100 text-amber-800'
                                  : 'bg-slate-100 text-slate-500'
                            }`}
                          >
                            {sp.answered}/{sp.total} {sp.isComplete ? '✓' : ''}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="bg-emerald-50/70 border border-emerald-200 rounded-2xl p-3.5 text-xs text-emerald-900 flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-0.5">
              <div className="font-bold">Keterangan Skala Penilaian:</div>
              <div className="flex flex-wrap gap-2 text-[11px]">
                {TRAINING_RATING_OPTIONS.map((opt) => (
                  <span
                    key={opt.grade}
                    className={`px-2 py-0.5 rounded-md border font-bold ${opt.badgeClass}`}
                  >
                    {opt.shortLabel}
                  </span>
                ))}
              </div>
            </div>

            <button
              type="button"
              onClick={jumpToFirstIncompleteSection}
              className="px-5 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-black uppercase tracking-wider inline-flex items-center gap-2 shadow-sm cursor-pointer transition-all"
            >
              <ClipboardCheck size={16} />
              <span>
                {liveProgress.answeredCount > 0 ? 'Lanjutkan Penilaian' : 'Mulai Penilaian'}
              </span>
              <ChevronRight size={15} />
            </button>
          </div>
        </div>
      )}

      {/* MODE 2: INTERACTIVE SECTIONED FORM */}
      {viewMode === 'form' && !isLockedCompleted && (
        <div className="space-y-4">
          {/* SECTION NAVIGATION BAR (Grouped I & II + Saran) */}
          <div className="bg-white rounded-3xl border border-slate-200 shadow-xs p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] font-black uppercase tracking-wider text-slate-500">
                Navigasi Bagian Formulir (38 Indikator + Saran)
              </span>
              <button
                type="button"
                disabled={savingDraft || isPreviewMode}
                onClick={handleSaveDraft}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-emerald-50 border border-slate-200 hover:border-emerald-300 text-slate-700 hover:text-emerald-800 text-xs font-bold cursor-pointer transition-all disabled:opacity-50"
              >
                {savingDraft ? <Loader2 size={13} className="animate-spin" /> : <Save size={13} />}
                <span>{savingDraft ? 'Menyimpan...' : 'Simpan Sementara'}</span>
              </button>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
              {TRAINING_EVALUATION_GROUPS.map((group) => {
                const gp = liveProgress.byMainGroup[group.key];
                return (
                  <div
                    key={group.key}
                    className="rounded-2xl bg-slate-50 border border-slate-200/80 p-2.5 space-y-2"
                  >
                    <div className="flex items-center justify-between px-1">
                      <span className="text-[10px] font-black uppercase tracking-wider text-emerald-900">
                        {group.code}. {group.label}
                      </span>
                      <span className="text-[10px] font-bold text-slate-500 tabular-nums">
                        {gp.answered}/{gp.total}
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      {group.subGroups.map((sub) => {
                        const sp = liveProgress.bySubGroup[sub.key];
                        const isActive = activeStep === sub.key;
                        return (
                          <button
                            key={sub.key}
                            type="button"
                            onClick={() => setActiveStep(sub.key)}
                            className={`px-2.5 py-2 rounded-xl border text-left transition-all cursor-pointer flex items-center justify-between gap-1 ${
                              isActive
                                ? 'bg-emerald-700 text-white border-emerald-700 shadow-xs'
                                : sp.isComplete
                                  ? 'bg-emerald-50/70 text-emerald-900 border-emerald-200 hover:border-emerald-400'
                                  : 'bg-white text-slate-700 border-slate-200 hover:border-emerald-300'
                            }`}
                          >
                            <span className="text-[11px] font-bold truncate">
                              {sub.code}. {sub.label}
                            </span>
                            <span
                              className={`text-[10px] font-black tabular-nums shrink-0 px-1.5 py-0.5 rounded-md ${
                                isActive
                                  ? 'bg-white/20 text-white'
                                  : sp.isComplete
                                    ? 'bg-emerald-200/70 text-emerald-900'
                                    : 'bg-slate-100 text-slate-600'
                              }`}
                            >
                              {sp.answered}/{sp.total}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => setActiveStep('saran')}
              className={`w-full px-3.5 py-2.5 rounded-xl border text-xs font-bold flex items-center justify-between transition-all cursor-pointer ${
                activeStep === 'saran'
                  ? 'bg-emerald-700 text-white border-emerald-700 shadow-xs'
                  : 'bg-amber-50/60 hover:bg-amber-50 text-amber-900 border-amber-200'
              }`}
            >
              <span className="inline-flex items-center gap-2">
                <MessageSquare size={14} />
                <span>Bagian Akhir: Saran untuk Penyelenggaraan Pelatihan &amp; Konfirmasi Penyelesaian</span>
              </span>
              <span className="text-[11px] font-black tabular-nums">
                {liveProgress.answeredCount}/{TOTAL_TRAINING_INDICATORS}
              </span>
            </button>
          </div>

          {/* ACTIVE SUBGROUP FORM (Desktop Table + Mobile Cards) */}
          {activeSubGroup && (
            <div className="bg-white rounded-3xl border border-slate-200 shadow-xs overflow-hidden">
              <div className="p-4 sm:p-5 bg-emerald-50/60 border-b border-emerald-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <span className="text-[10px] font-black uppercase tracking-widest text-emerald-700">
                    {activeSubGroup.mainGroupCode}. {activeSubGroup.mainGroupLabel}
                  </span>
                  <h4 className="text-base font-black text-slate-900 mt-0.5">
                    {activeSubGroup.code}. {activeSubGroup.label}
                  </h4>
                </div>
                <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-bold">
                  {TRAINING_RATING_OPTIONS.map((opt) => (
                    <span key={opt.grade} className={`px-2 py-0.5 rounded-md border ${opt.badgeClass}`}>
                      {opt.shortLabel}
                    </span>
                  ))}
                </div>
              </div>

              {/* DESKTOP TABLE VIEW (md+) */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-black uppercase tracking-wider text-slate-600">
                      <th className="py-3 px-4 w-12 text-center">No</th>
                      <th className="py-3 px-4">Uraian Indikator</th>
                      {TRAINING_RATING_OPTIONS.map((opt) => (
                        <th key={opt.grade} className="py-3 px-2 w-16 text-center" title={opt.label}>
                          {opt.grade}
                        </th>
                      ))}
                      <th className="py-3 px-4 w-64">Keterangan (Opsional)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {activeSubGroup.indicators.map((ind) => {
                      const selected = getAnswerForIndicator(answers, ind);
                      const isMissingWarn = highlightMissing && !selected;
                      return (
                        <tr
                          key={ind.key}
                          className={`transition-colors ${
                            isMissingWarn
                              ? 'bg-rose-50/80'
                              : selected
                                ? 'bg-white hover:bg-emerald-50/20'
                                : 'bg-white hover:bg-slate-50/60'
                          }`}
                        >
                          <td className="py-3 px-4 text-center text-xs font-bold text-slate-500 tabular-nums">
                            {ind.sectionNum}
                          </td>
                          <td className="py-3 px-4">
                            <div className="text-sm font-semibold text-slate-900">{ind.label}</div>
                            {isMissingWarn && (
                              <span className="text-[11px] font-bold text-rose-600">
                                Wajib pilih salah satu nilai (A/B/C/D)
                              </span>
                            )}
                          </td>
                          {TRAINING_RATING_OPTIONS.map((opt) => {
                            const checked = selected === opt.grade;
                            return (
                              <td key={opt.grade} className="py-3 px-2 text-center">
                                <label className="inline-flex items-center justify-center cursor-pointer">
                                  <input
                                    type="radio"
                                    name={`ind_${ind.key}`}
                                    value={opt.grade}
                                    checked={checked}
                                    onChange={() => handleSelectGrade(ind, opt.grade)}
                                    className="sr-only"
                                  />
                                  <span
                                    className={`w-9 h-9 rounded-xl border-2 text-xs font-black inline-flex items-center justify-center transition-all ${
                                      checked
                                        ? opt.activeClass
                                        : 'bg-white text-slate-500 border-slate-200 hover:border-emerald-400 hover:text-emerald-700'
                                    }`}
                                    title={opt.shortLabel}
                                  >
                                    {opt.grade}
                                  </span>
                                </label>
                              </td>
                            );
                          })}
                          <td className="py-3 px-4">
                            <input
                              type="text"
                              value={remarks[ind.key] || ''}
                              onChange={(e) => handleRemarkChange(ind.key, e.target.value)}
                              maxLength={500}
                              placeholder="Catatan singkat (opsional)..."
                              className="w-full px-3 py-1.5 text-xs bg-slate-50 focus:bg-white border border-slate-200 focus:border-emerald-500 rounded-xl outline-none text-slate-700"
                            />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* MOBILE CARD VIEW (< md) */}
              <div className="md:hidden divide-y divide-slate-100 p-3 space-y-3">
                {activeSubGroup.indicators.map((ind) => {
                  const selected = getAnswerForIndicator(answers, ind);
                  const isMissingWarn = highlightMissing && !selected;
                  return (
                    <div
                      key={ind.key}
                      className={`rounded-2xl border p-3.5 space-y-3 ${
                        isMissingWarn
                          ? 'bg-rose-50/70 border-rose-300'
                          : selected
                            ? 'bg-emerald-50/20 border-emerald-200'
                            : 'bg-white border-slate-200'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="text-sm font-bold text-slate-900">
                          <span className="text-emerald-700 mr-1.5 tabular-nums">
                            {ind.sectionNum}.
                          </span>
                          {ind.label}
                        </div>
                        {selected && (
                          <span className="text-[10px] font-black px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-800 shrink-0">
                            Nilai {selected}
                          </span>
                        )}
                      </div>

                      {isMissingWarn && (
                        <p className="text-[11px] font-bold text-rose-600">
                          Wajib pilih salah satu penilaian di bawah ini.
                        </p>
                      )}

                      <div className="grid grid-cols-2 gap-2">
                        {TRAINING_RATING_OPTIONS.map((opt) => {
                          const checked = selected === opt.grade;
                          return (
                            <button
                              key={opt.grade}
                              type="button"
                              onClick={() => handleSelectGrade(ind, opt.grade)}
                              className={`px-3 py-2.5 rounded-xl border text-xs font-bold text-left transition-all cursor-pointer ${
                                checked
                                  ? opt.activeClass
                                  : 'bg-white text-slate-700 border-slate-200 hover:border-emerald-400'
                              }`}
                            >
                              {opt.shortLabel}
                            </button>
                          );
                        })}
                      </div>

                      <div>
                        <input
                          type="text"
                          value={remarks[ind.key] || ''}
                          onChange={(e) => handleRemarkChange(ind.key, e.target.value)}
                          maxLength={500}
                          placeholder="Keterangan (opsional)..."
                          className="w-full px-3 py-2 text-xs bg-slate-50 focus:bg-white border border-slate-200 focus:border-emerald-500 rounded-xl outline-none text-slate-700"
                        />
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* STEP FOOTER CONTROLS */}
              <div className="p-4 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  disabled={currentStepIndex <= 0}
                  onClick={() => {
                    if (currentStepIndex > 0) setActiveStep(STEP_ORDER[currentStepIndex - 1]);
                  }}
                  className="px-4 py-2 rounded-xl bg-white hover:bg-slate-100 border border-slate-200 text-slate-700 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
                >
                  <ChevronLeft size={15} />
                  <span>Bagian Sebelumnya</span>
                </button>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={savingDraft || isPreviewMode}
                    onClick={handleSaveDraft}
                    className="px-4 py-2 rounded-xl bg-white hover:bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    {savingDraft ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
                    <span>Simpan Sementara</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      if (currentStepIndex < STEP_ORDER.length - 1) {
                        setActiveStep(STEP_ORDER[currentStepIndex + 1]);
                      }
                    }}
                    className="px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-black inline-flex items-center gap-1.5 cursor-pointer shadow-xs"
                  >
                    <span>
                      {currentStepIndex === STEP_ORDER.length - 2
                        ? 'Lanjut ke Saran & Selesai'
                        : 'Bagian Berikutnya'}
                    </span>
                    <ChevronRight size={15} />
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* FINAL STEP: SARAN UNTUK PENYELENGGARAAN PELATIHAN & SUBMIT */}
          {activeStep === 'saran' && (
            <div className="bg-white rounded-3xl border border-slate-200 shadow-xs p-5 sm:p-6 space-y-5">
              <div className="space-y-1 border-b border-slate-100 pb-4">
                <span className="text-[10px] font-black uppercase tracking-widest text-emerald-700">
                  BAGIAN AKHIR · KONFIRMASI &amp; SARAN
                </span>
                <h4 className="text-base font-black text-slate-900">
                  SARAN UNTUK PENYELENGGARAAN PELATIHAN
                </h4>
                <p className="text-xs text-slate-500">
                  Berikan penilaian secara objektif, jujur, dan bertanggung jawab untuk peningkatan kualitas pelatihan Hizbul Wathan.
                </p>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Saran &amp; Masukan (Opsional)
                </label>
                <textarea
                  rows={5}
                  value={suggestions}
                  onChange={(e) => {
                    setSuggestions(e.target.value.slice(0, 4000));
                    setHasLocalUnsavedChanges(true);
                  }}
                  placeholder="Silakan tuliskan saran, masukan, kritik yang membangun, atau hal-hal yang perlu ditingkatkan dalam penyelenggaraan pelatihan berikutnya..."
                  className="w-full px-4 py-3 text-sm bg-slate-50 focus:bg-white border border-slate-200 focus:border-emerald-500 rounded-2xl outline-none text-slate-800 leading-relaxed resize-y"
                />
                <div className="flex items-center justify-between text-[11px] text-slate-400 mt-1">
                  <span>Mendukung teks panjang &amp; paragraf (boleh dikosongkan)</span>
                  <span className="tabular-nums">{suggestions.length} / 4000 karakter</span>
                </div>
              </div>

              {/* Readiness Checklist */}
              <div
                className={`rounded-2xl border p-4 space-y-2 ${
                  liveProgress.remainingCount === 0
                    ? 'bg-emerald-50 border-emerald-200'
                    : 'bg-amber-50 border-amber-200'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-black text-slate-900">
                    Kelengkapan 38 Indikator Penilaian
                  </span>
                  <span className="text-xs font-black tabular-nums text-emerald-800">
                    {liveProgress.answeredCount} / {TOTAL_TRAINING_INDICATORS} ({formatIndonesianPercent(liveProgress.percentage)})
                  </span>
                </div>
                {liveProgress.remainingCount > 0 ? (
                  <div className="space-y-2">
                    <p className="text-xs text-amber-800">
                      Masih ada <strong>{liveProgress.remainingCount} indikator</strong> yang belum dijawab. Seluruh 38 indikator wajib diisi sebelum penilaian dapat diselesaikan.
                    </p>
                    <button
                      type="button"
                      onClick={jumpToFirstIncompleteSection}
                      className="text-xs font-bold text-amber-900 underline cursor-pointer"
                    >
                      Buka bagian pertama yang belum lengkap (No. {liveProgress.missingIndicators[0]?.globalNum}: {liveProgress.missingIndicators[0]?.label}) →
                    </button>
                  </div>
                ) : (
                  <p className="text-xs text-emerald-800 font-medium">
                    Seluruh 38 indikator telah terisi lengkap. Anda siap menyelesaikan dan mengunci Penilaian Pelatihan.
                  </p>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setActiveStep(STEP_ORDER[STEP_ORDER.length - 2])}
                  className="px-4 py-2.5 rounded-xl bg-white hover:bg-slate-100 border border-slate-200 text-slate-700 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <ChevronLeft size={15} />
                  <span>Kembali ke Bagian II.D</span>
                </button>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={savingDraft || submittingFinal || isPreviewMode}
                    onClick={handleSaveDraft}
                    className="px-4 py-2.5 rounded-xl bg-white hover:bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    {savingDraft ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
                    <span>Simpan Sementara</span>
                  </button>

                  <button
                    type="button"
                    disabled={submittingFinal || isPreviewMode}
                    onClick={handleRequestFinalize}
                    className="px-5 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-black uppercase tracking-wider inline-flex items-center gap-2 shadow-sm cursor-pointer disabled:opacity-50"
                  >
                    {submittingFinal ? <Loader2 size={15} className="animate-spin" /> : <Send size={15} />}
                    <span>Simpan &amp; Selesaikan Penilaian</span>
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* MODE 3: READ-ONLY REVIEW AFTER COMPLETION */}
      {(viewMode === 'review' || isLockedCompleted) && evaluation && (
        <div className="bg-white rounded-3xl border border-slate-200 shadow-xs p-5 sm:p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
            <div className="flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center">
                <Lock size={18} />
              </div>
              <div>
                <h4 className="text-sm font-black text-slate-900">
                  Ringkasan Jawaban Penilaian Pelatihan Anda
                </h4>
                <p className="text-xs text-slate-500">
                  Tersimpan permanen pada {formatDateLongId(evaluation.completedAt || evaluation.evaluationDate)} · Hanya Anda dan Admin yang dapat melihat hasil ini.
                </p>
              </div>
            </div>
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold">
              <Eye size={14} /> Mode Tinjau (Terkunci)
            </span>
          </div>

          <div className="space-y-5">
            {TRAINING_EVALUATION_GROUPS.map((group) => (
              <div key={group.key} className="space-y-3">
                <h5 className="text-xs font-black uppercase tracking-widest text-emerald-800 bg-emerald-50 border border-emerald-100 px-3 py-2 rounded-xl">
                  {group.code}. {group.label}
                </h5>
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                  {group.subGroups.map((sub) => (
                    <div
                      key={sub.key}
                      className="rounded-2xl border border-slate-200 overflow-hidden"
                    >
                      <div className="px-3.5 py-2 bg-slate-50 border-b border-slate-200 text-xs font-black text-slate-800">
                        {sub.code}. {sub.label}
                      </div>
                      <div className="divide-y divide-slate-100">
                        {sub.indicators.map((ind) => {
                          const grade = getAnswerForIndicator(evaluation.answers, ind);
                          const opt = TRAINING_RATING_OPTIONS.find((o) => o.grade === grade);
                          const remark = evaluation.remarks?.[ind.key];
                          return (
                            <div
                              key={ind.key}
                              className="px-3.5 py-2.5 flex items-start justify-between gap-2 text-xs"
                            >
                              <div className="space-y-0.5">
                                <div className="font-semibold text-slate-800">
                                  <span className="text-slate-400 mr-1.5 tabular-nums">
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
                                className={`px-2 py-0.5 rounded-md border font-black text-[11px] shrink-0 ${
                                  opt?.badgeClass || 'bg-slate-100 text-slate-500 border-slate-200'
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
          </div>

          <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 space-y-1.5">
            <div className="text-xs font-black uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
              <MessageSquare size={14} className="text-emerald-700" />
              Saran untuk Penyelenggaraan Pelatihan
            </div>
            <p className="text-xs text-slate-700 whitespace-pre-line leading-relaxed">
              {evaluation.suggestions?.trim() || '(Tidak ada saran tertulis)'}
            </p>
          </div>
        </div>
      )}

      {/* CONFIRMATION MODAL BEFORE FINALIZING */}
      {showConfirmModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-11 h-11 rounded-2xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                <ShieldCheck size={22} />
              </div>
              <div>
                <h4 className="text-base font-black text-slate-900">
                  Konfirmasi Penyelesaian Penilaian
                </h4>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                  Seluruh <strong>38 indikator</strong> Penilaian Pelatihan untuk{' '}
                  <strong>{trainingName}</strong> sudah terisi lengkap. Setelah diselesaikan, penilaian akan disimpan dan dikunci secara permanen.
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                disabled={submittingFinal}
                onClick={() => setShowConfirmModal(false)}
                className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold cursor-pointer"
              >
                Periksa Kembali
              </button>
              <button
                type="button"
                disabled={submittingFinal}
                onClick={handleConfirmFinalize}
                className="px-5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-black inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                {submittingFinal ? (
                  <Loader2 size={14} className="animate-spin" />
                ) : (
                  <CheckCircle2 size={14} />
                )}
                <span>{submittingFinal ? 'Menyimpan...' : 'Ya, Selesaikan Penilaian'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
