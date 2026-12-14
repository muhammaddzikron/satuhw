import React, { useState, useEffect, useMemo } from 'react';
import {
  X, CheckCircle2, Clock, ChevronLeft, ChevronRight,
  Send, HelpCircle, FileCheck, Award, BookOpen, AlertCircle
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import {
  TestQuestion,
  TestScheduleSettings,
  DEFAULT_50_QUESTIONS,
  normalizeTestQuestions,
  normalizeAnswerKey,
  prepareParticipantTestSession,
  evaluateParticipantTest
} from '../../data/trainingQuestions';
import { ParticipantSafeQuestion } from '../../types';

interface ParticipantTestModalProps {
  isOpen: boolean;
  onClose: () => void;
  testType: 'pre_test' | 'post_test';
  testSettings: TestScheduleSettings;
  questions?: TestQuestion[];
  participantData: {
    id: string;
    nama: string;
    email?: string;
    tingkatan?: string;
    asalDaerah?: string;
  };
  existingSubmission?: any;
  onSubmitTest: (submission: {
    testType: 'pre_test' | 'post_test';
    score: number;
    correctCount: number;
    totalQuestions: number;
    earnedWeight?: number;
    totalWeight?: number;
    passed?: boolean;
    answers: Record<number, string>;
    questionIds?: number[];
    selectedTexts?: Record<number, string>;
    submittedAt: string;
    attemptNumber?: number;
  }) => Promise<void>;
}

export const ParticipantTestModal: React.FC<ParticipantTestModalProps> = ({
  isOpen,
  onClose,
  testType,
  testSettings,
  questions = DEFAULT_50_QUESTIONS,
  participantData,
  existingSubmission,
  onSubmitTest
}) => {
  const activeRawPool = useMemo<TestQuestion[]>(() => {
    return normalizeTestQuestions(questions);
  }, [questions]);

  const [safeQuestions, setSafeQuestions] = useState<ParticipantSafeQuestion[]>([]);
  const [sessionTokenMap, setSessionTokenMap] = useState<Record<number, Record<string, 'a' | 'b' | 'c' | 'd'>>>({});
  const [currentIdx, setCurrentIdx] = useState<number>(0);
  const [answers, setAnswers] = useState<Record<number, string>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const [testCompletedResult, setTestCompletedResult] = useState<any>(null);

  const durationMinutes = testSettings?.durationMinutes ?? 60;
  const [timeLeft, setTimeLeft] = useState<number>(durationMinutes * 60);

  const sessionInitKeyRef = React.useRef<string | null>(null);
  const sessionRawPoolRef = React.useRef<TestQuestion[]>(activeRawPool);
  const answersRef = React.useRef<Record<number, string>>({});
  const safeQuestionsRef = React.useRef<ParticipantSafeQuestion[]>([]);
  const sessionTokenMapRef = React.useRef<Record<number, Record<string, 'a' | 'b' | 'c' | 'd'>>>({});

  useEffect(() => {
    if (!isOpen) {
      sessionInitKeyRef.current = null;
      return;
    }

    const modeKey = existingSubmission ? 'review' : 'take';
    const nextSessionKey = `${testType}:${modeKey}:${participantData?.id || 'anon'}`;

    // Prevent parent re-renders (new testSettings / questions object references)
    // from wiping answers, timer, or completed results mid-session.
    if (sessionInitKeyRef.current === nextSessionKey) {
      return;
    }
    sessionInitKeyRef.current = nextSessionKey;
    sessionRawPoolRef.current = activeRawPool;
    setSubmitError('');

    if (existingSubmission) {
      let subObj: any = existingSubmission;
      try {
        if (typeof existingSubmission === 'string') {
          subObj = JSON.parse(existingSubmission);
        }
      } catch {
        subObj = {};
      }
      const rawSubmittedAnswers =
        subObj?.answers && typeof subObj.answers === 'object' ? subObj.answers : {};
      const normalizedSubmittedAnswers: Record<number, string> = {};
      Object.entries(rawSubmittedAnswers).forEach(([k, v]) => {
        const numKey = Number(k);
        const cleanVal = String(v ?? '').toLowerCase().trim();
        if (Number.isFinite(numKey) && cleanVal) {
          normalizedSubmittedAnswers[numKey] = cleanVal;
        }
      });

      const submittedIdList: number[] = Array.isArray(subObj?.questionIds)
        ? subObj.questionIds.map(Number).filter((n: number) => Number.isFinite(n))
        : [];
      const reviewPool =
        submittedIdList.length > 0
          ? submittedIdList
              .map((qid) => activeRawPool.find((q) => Number(q.id) === qid))
              .filter(Boolean) as TestQuestion[]
          : activeRawPool;

      setTestCompletedResult(subObj);
      setAnswers(normalizedSubmittedAnswers);
      answersRef.current = normalizedSubmittedAnswers;
      const { safeQuestions: readOnlyQs } = prepareParticipantTestSession(
        reviewPool.length > 0 ? reviewPool : activeRawPool,
        {
          ...testSettings,
          shuffleQuestions: false,
          shuffleOptions: false,
          questionCount: 0
        }
      );
      setSafeQuestions(readOnlyQs);
      safeQuestionsRef.current = readOnlyQs;
      setSessionTokenMap({});
      sessionTokenMapRef.current = {};
      setCurrentIdx(0);
    } else {
      const { safeQuestions: freshSafe, sessionTokenMap: tokenMap } = prepareParticipantTestSession(
        activeRawPool,
        testSettings
      );
      setSafeQuestions(freshSafe);
      safeQuestionsRef.current = freshSafe;
      setSessionTokenMap(tokenMap);
      sessionTokenMapRef.current = tokenMap;
      setAnswers({});
      answersRef.current = {};
      setTestCompletedResult(null);
      setCurrentIdx(0);
      setTimeLeft((durationMinutes || 60) * 60);
    }
  }, [isOpen, testType, participantData?.id, existingSubmission, durationMinutes, activeRawPool, testSettings]);

  const autoSubmitTriggeredRef = React.useRef(false);
  const handleAutoSubmitRef = React.useRef<() => void>(() => {});

  useEffect(() => {
    if (!isOpen) {
      autoSubmitTriggeredRef.current = false;
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen || testCompletedResult || existingSubmission || durationMinutes === 0) return;

    const timer = setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          clearInterval(timer);
          if (!autoSubmitTriggeredRef.current) {
            autoSubmitTriggeredRef.current = true;
            setTimeout(() => handleAutoSubmitRef.current(), 0);
          }
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [isOpen, testCompletedResult, existingSubmission, durationMinutes]);

  const handleSelectOption = (questionId: number, optionKey: string) => {
    if (testCompletedResult || existingSubmission) return;
    const cleanKey = optionKey.toLowerCase().trim();
    setAnswers((prev) => {
      const next = {
        ...prev,
        [questionId]: cleanKey
      };
      answersRef.current = next;
      return next;
    });
  };

  const answeredCount = safeQuestions.filter((q) => {
    const v = answers[q.id] ?? (answers as any)[String(q.id)];
    return Boolean(v && String(v).trim() !== '');
  }).length;
  const totalCount = safeQuestions.length;
  const currentQuestion = safeQuestions[currentIdx] || safeQuestions[0];

  const formatTimer = (seconds: number) => {
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  const handleFinalSubmit = async () => {
    if (isSubmitting || testCompletedResult) return;
    setIsSubmitting(true);
    setSubmitError('');
    try {
      // Grade against the exact question pool, presented questions, answers, and option map snapshotted for this session
      const gradingPool = sessionRawPoolRef.current.length > 0 ? sessionRawPoolRef.current : activeRawPool;
      const presentedSafe = safeQuestionsRef.current.length > 0 ? safeQuestionsRef.current : safeQuestions;
      const presentedAnswers = Object.keys(answersRef.current).length > 0 ? answersRef.current : answers;
      const activeTokenMap =
        Object.keys(sessionTokenMapRef.current).length > 0 ? sessionTokenMapRef.current : sessionTokenMap;

      const presentedIds = new Set(presentedSafe.map((q) => String(q.id)));
      const presentedPool = gradingPool.filter((q) => presentedIds.has(String(q.id)));
      const finalPool = presentedPool.length > 0 ? presentedPool : gradingPool;

      const kkm = testSettings?.passingScore || 70;
      const evaluation = evaluateParticipantTest(presentedAnswers, finalPool, kkm, activeTokenMap);
      const prevAttempts = Number(existingSubmission?.attemptNumber || 0);
      const submissionData = {
        testType,
        score: evaluation.score,
        correctCount: evaluation.correctCount,
        totalQuestions: evaluation.totalQuestions,
        earnedWeight: evaluation.earnedWeight,
        totalWeight: evaluation.totalWeight,
        passed: evaluation.passed,
        answers: evaluation.canonicalAnswers,
        questionIds: evaluation.questionIds,
        selectedTexts: evaluation.selectedTexts,
        submittedAt: new Date().toISOString(),
        attemptNumber: prevAttempts + 1
      };

      await onSubmitTest(submissionData);

      // Keep the exact safeQuestions & presented answers on screen after submit so the
      // A/B/C/D options the participant just clicked remain visually identical without jumping.
      setTestCompletedResult(submissionData);
      setCurrentIdx(0);
      setShowConfirmModal(false);
    } catch (err: any) {
      setSubmitError('Gagal mengirim jawaban: ' + (err?.message || 'Silakan coba lagi.'));
      setShowConfirmModal(false);
    } finally {
      setIsSubmitting(false);
    }
  };

  handleAutoSubmitRef.current = handleFinalSubmit;

  if (!isOpen || !currentQuestion) return null;

  const testTitle = testSettings?.title || (testType === 'pre_test' ? 'Pre Test Pelatihan' : 'Post Test Pelatihan');
  const headerTone = testType === 'pre_test' ? 'bg-teal-700' : 'bg-emerald-800';
  const isReviewMode = Boolean(testCompletedResult);

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/70 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4">
      <div className="bg-white rounded-2xl max-w-5xl w-full max-h-[92vh] flex flex-col shadow-2xl border border-slate-200 overflow-hidden text-left relative">
        {/* HEADER */}
        <div className={`p-4 sm:p-5 text-white ${headerTone} flex items-center justify-between gap-3`}>
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
              <BookOpen size={20} />
            </div>
            <div className="min-w-0">
              <h3 className="text-base sm:text-lg font-bold truncate">{testTitle}</h3>
              <p className="text-xs text-white/80 truncate">
                Peserta: <span className="font-semibold text-white">{participantData.nama}</span>
                {participantData.tingkatan ? ` · ${participantData.tingkatan}` : ''}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {!isReviewMode && durationMinutes > 0 && (
              <div className="bg-black/25 px-3 py-1.5 rounded-lg border border-white/20 flex items-center gap-2">
                <Clock size={15} className="text-amber-300" />
                <span className="font-mono text-sm font-bold text-amber-200 tabular-nums">
                  {formatTimer(timeLeft)}
                </span>
              </div>
            )}
            <button
              type="button"
              onClick={onClose}
              className="w-9 h-9 rounded-lg bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* STATUS BAR */}
        <div className="border-b border-slate-200 px-4 sm:px-6 py-2.5 flex items-center justify-between text-xs bg-slate-50 text-slate-700">
          <div className="flex items-center gap-2">
            {isReviewMode ? (
              <>
                <CheckCircle2 size={15} className="text-emerald-700 shrink-0" />
                <span>Ujian telah dikumpulkan. Anda sedang melihat ringkasan hasil pengerjaan Anda.</span>
              </>
            ) : (
              <>
                <HelpCircle size={15} className="text-amber-600 shrink-0" />
                <span>Pilih jawaban yang paling tepat sebelum waktu habis.</span>
              </>
            )}
          </div>
          <div className="font-semibold tabular-nums shrink-0">
            {isReviewMode ? 'Selesai' : `Terjawab: ${answeredCount} / ${totalCount}`}
          </div>
        </div>

        {submitError && (
          <div className="mx-5 mt-3 p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center gap-2">
            <AlertCircle size={15} /> {submitError}
          </div>
        )}

        {/* COMPLETED SCORE SUMMARY */}
        {testCompletedResult && (() => {
          const kkmTarget = testSettings?.passingScore || 70;
          const finalScoreVal = Number(testCompletedResult.score ?? 0);
          const isPassedVal = testCompletedResult.passed !== undefined ? Boolean(testCompletedResult.passed) : finalScoreVal >= kkmTarget;
          return (
            <div className="bg-emerald-50 border-b border-emerald-200 p-4 sm:px-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-xl bg-emerald-700 text-white flex items-center justify-center shrink-0">
                  <Award size={22} />
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-emerald-800">
                    <span>Hasil Penilaian Otomatis · KKM {kkmTarget}</span>
                    <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase ${
                      isPassedVal ? 'bg-emerald-700 text-white' : 'bg-amber-100 text-amber-800 border border-amber-300'
                    }`}>
                      {isPassedVal ? 'Lulus KKM' : 'Di Bawah KKM'}
                    </span>
                  </div>
                  <div className="text-xl font-bold text-slate-900 tabular-nums">
                    Nilai: {finalScoreVal} / 100
                  </div>
                  <div className="text-xs text-emerald-800 tabular-nums">
                    Benar {testCompletedResult.correctCount ?? 0} dari {testCompletedResult.totalQuestions ?? totalCount} butir soal · Skor otomatis tampil di Dasbor Peserta &amp; Admin
                  </div>
                </div>
              </div>
              <div className="text-xs text-slate-600 tabular-nums">
                Dikumpulkan:{' '}
                {testCompletedResult.submittedAt
                  ? new Date(testCompletedResult.submittedAt).toLocaleString('id-ID', {
                      dateStyle: 'medium',
                      timeStyle: 'short'
                    })
                  : 'Selesai'}
              </div>
            </div>
          );
        })()}

        {/* BODY */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-8 flex flex-col justify-between space-y-5">
            <div className="space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-2.5 text-xs">
                <span className="font-bold text-slate-800 tabular-nums">
                  Soal {currentIdx + 1} dari {totalCount}
                </span>
                <span className="text-slate-500 tabular-nums">
                  {currentQuestion.type === 'true_false' ? 'Benar / Salah' : 'Pilihan Ganda'} · Bobot {currentQuestion.weight}
                </span>
              </div>

              <div className="bg-slate-50 p-4 rounded-xl border border-slate-200">
                <p className="text-sm sm:text-base font-semibold text-slate-900 leading-relaxed whitespace-pre-line">
                  {currentQuestion.question}
                </p>
              </div>

              <div className="space-y-2">
                {currentQuestion.options.map((opt) => {
                  const rawSelected =
                    answers[currentQuestion.id] ?? (answers as any)[String(currentQuestion.id)] ?? '';
                  const isSelected =
                    normalizeAnswerKey(rawSelected, currentQuestion.type) === opt.key.toLowerCase();
                  return (
                    <button
                      key={opt.key}
                      type="button"
                      disabled={isReviewMode}
                      onClick={() => handleSelectOption(currentQuestion.id, opt.key)}
                      className={`w-full text-left p-3.5 rounded-xl border transition-colors flex items-start justify-between gap-3 ${
                        isReviewMode ? 'cursor-default' : 'cursor-pointer'
                      } ${
                        isSelected
                          ? 'border-emerald-600 bg-emerald-50 ring-1 ring-emerald-500'
                          : 'border-slate-200 bg-white hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-start gap-3 min-w-0">
                        <span
                          className={`w-7 h-7 rounded-lg flex items-center justify-center font-bold text-xs uppercase shrink-0 ${
                            isSelected ? 'bg-emerald-700 text-white' : 'bg-slate-100 text-slate-700'
                          }`}
                        >
                          {opt.key}
                        </span>
                        <span className="text-xs sm:text-sm font-medium text-slate-800 pt-1">{opt.label}</span>
                      </div>
                      {isReviewMode && isSelected && (
                        <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-emerald-700 text-white shrink-0 self-center">
                          Pilihan Anda
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex items-center justify-between border-t border-slate-100 pt-4">
              <button
                type="button"
                onClick={() => setCurrentIdx((p) => Math.max(0, p - 1))}
                disabled={currentIdx === 0}
                className="px-4 py-2 rounded-lg border border-slate-200 text-slate-700 font-semibold text-xs inline-flex items-center gap-1 disabled:opacity-40 cursor-pointer"
              >
                <ChevronLeft size={15} /> Sebelumnya
              </button>

              <span className="text-xs text-slate-500 tabular-nums">
                {currentIdx + 1} / {totalCount}
              </span>

              {currentIdx < totalCount - 1 ? (
                <button
                  type="button"
                  onClick={() => setCurrentIdx((p) => Math.min(totalCount - 1, p + 1))}
                  className="px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-semibold text-xs inline-flex items-center gap-1 cursor-pointer"
                >
                  Selanjutnya <ChevronRight size={15} />
                </button>
              ) : !isReviewMode ? (
                <button
                  type="button"
                  onClick={() => setShowConfirmModal(true)}
                  className="px-5 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-semibold text-xs inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Send size={14} /> Selesaikan Ujian
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onClose}
                  className="px-5 py-2 rounded-lg bg-slate-800 hover:bg-slate-900 text-white font-semibold text-xs inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <CheckCircle2 size={14} /> Tutup
                </button>
              )}
            </div>
          </div>

          {/* RIGHT NAVIGATION GRID */}
          <div className="lg:col-span-4 bg-slate-50 p-4 rounded-xl border border-slate-200 flex flex-col justify-between space-y-4">
            <div>
              <div className="flex items-center justify-between mb-3 text-xs">
                <h4 className="font-bold text-slate-900">Navigasi Nomor Soal</h4>
                <span className="text-slate-500 tabular-nums">{totalCount} Butir</span>
              </div>

              <div className="grid grid-cols-5 gap-1.5 max-h-[340px] overflow-y-auto pr-1">
                {safeQuestions.map((q, idx) => {
                  const ans = answers[q.id];
                  const isCurrent = currentIdx === idx;
                  return (
                    <button
                      key={q.id}
                      type="button"
                      onClick={() => setCurrentIdx(idx)}
                      className={`h-9 rounded-lg border text-xs font-bold flex flex-col items-center justify-center cursor-pointer ${
                        isCurrent
                          ? 'bg-teal-700 text-white border-teal-800'
                          : ans
                            ? 'bg-emerald-600 text-white border-emerald-700'
                            : 'bg-white text-slate-600 border-slate-200'
                      }`}
                    >
                      <span className="tabular-nums">{idx + 1}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {!isReviewMode && (
              <div className="pt-3 border-t border-slate-200 space-y-2.5">
                <div className="text-xs text-slate-600 flex justify-between tabular-nums">
                  <span>Progres:</span>
                  <span className="font-bold text-slate-900">
                    {totalCount > 0 ? Math.round((answeredCount / totalCount) * 100) : 0}%
                  </span>
                </div>
                <div className="w-full bg-slate-200 h-2 rounded-full overflow-hidden">
                  <div
                    className="bg-emerald-600 h-full transition-all"
                    style={{ width: `${totalCount > 0 ? (answeredCount / totalCount) * 100 : 0}%` }}
                  />
                </div>
                <button
                  type="button"
                  onClick={() => setShowConfirmModal(true)}
                  className="w-full py-2.5 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg font-semibold text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Send size={14} /> Kumpulkan Jawaban
                </button>
              </div>
            )}
          </div>
        </div>

        {/* CONFIRMATION MODAL */}
        <AnimatePresence>
          {showConfirmModal && (
            <div className="fixed inset-0 z-[60] bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
              <motion.div
                initial={{ scale: 0.96, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0.96, opacity: 0 }}
                className="bg-white rounded-2xl p-5 max-w-md w-full shadow-xl border border-slate-200 text-center space-y-4"
              >
                <div className="w-12 h-12 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center mx-auto">
                  <FileCheck size={24} />
                </div>
                <div>
                  <h4 className="text-sm font-bold text-slate-900">Kumpulkan Jawaban Sekarang?</h4>
                  <p className="text-xs text-slate-600 mt-1 tabular-nums">
                    Anda telah menjawab {answeredCount} dari {totalCount} butir soal.
                    {answeredCount < totalCount && (
                      <span className="block text-rose-600 font-semibold mt-1">
                        Masih ada {totalCount - answeredCount} soal yang belum terjawab.
                      </span>
                    )}
                  </p>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={isSubmitting}
                    onClick={() => setShowConfirmModal(false)}
                    className="flex-1 py-2 border border-slate-200 text-slate-700 rounded-lg font-semibold text-xs cursor-pointer"
                  >
                    Periksa Lagi
                  </button>
                  <button
                    type="button"
                    disabled={isSubmitting}
                    onClick={handleFinalSubmit}
                    className="flex-1 py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg font-semibold text-xs cursor-pointer"
                  >
                    {isSubmitting ? 'Mengirim...' : 'Ya, Kumpulkan'}
                  </button>
                </div>
              </motion.div>
            </div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
};
