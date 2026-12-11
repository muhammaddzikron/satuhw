import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  History,
  Loader2,
  Lock,
  Save,
  ShieldCheck,
  X,
} from 'lucide-react';
import { SktExamSession, SktQuestion, SktScoreItem, User } from '../../types';
import { sktService } from '../../services/sktService';
import {
  computeExamProgress,
  formatIndonesianDateTime,
  getActiveQuestionsForLevel,
  getSktFullLabel,
  getSktStatusMeta,
} from '../../utils/sktUtils';

interface SktExamModalProps {
  exam: SktExamSession;
  bankSoal: SktQuestion[];
  existingScores: SktScoreItem[];
  actor: User | null;
  readOnly?: boolean;
  isAdminOverride?: boolean;
  onClose: () => void;
  onSaved?: (updatedExam: SktExamSession) => void;
}

export const SktExamModal: React.FC<SktExamModalProps> = ({
  exam,
  bankSoal,
  existingScores,
  actor,
  readOnly = false,
  isAdminOverride = false,
  onClose,
  onSaved,
}) => {
  // Use immutable question snapshot if exam already started; otherwise load active questions for EXACT jenjang & tingkat
  const questions = useMemo(() => {
    if (Array.isArray(exam.questionSnapshot) && exam.questionSnapshot.length > 0) {
      return [...exam.questionSnapshot].sort((a, b) => a.nomorUrut - b.nomorUrut);
    }
    return getActiveQuestionsForLevel(bankSoal, exam.jenjang, exam.tingkat).map((q) => ({
      questionId: q.id,
      nomorUrut: q.nomorUrut,
      pertanyaan: q.pertanyaan,
    }));
  }, [exam.questionSnapshot, bankSoal, exam.jenjang, exam.tingkat]);

  const existingScoreMap = useMemo(() => {
    const map: Record<string, SktScoreItem> = {};
    existingScores
      .filter((s) => s.examId === exam.id)
      .forEach((s) => {
        map[s.questionId] = s;
      });
    return map;
  }, [existingScores, exam.id]);

  const [draftScores, setDraftScores] = useState<Record<string, 1 | 2 | 3 | 4 | 5>>(() => {
    const init: Record<string, 1 | 2 | 3 | 4 | 5> = {};
    (Object.values(existingScoreMap) as SktScoreItem[]).forEach((s) => {
      init[s.questionId] = s.nilai;
    });
    return init;
  });

  const [draftNotes, setDraftNotes] = useState<Record<string, string>>(() => {
    const init: Record<string, string> = {};
    (Object.values(existingScoreMap) as SktScoreItem[]).forEach((s) => {
      if (s.catatan) init[s.questionId] = s.catatan;
    });
    return init;
  });

  const [attemptNote, setAttemptNote] = useState('');
  const [showAttemptHistory, setShowAttemptHistory] = useState(false);
  const [expandedHistoryQ, setExpandedHistoryQ] = useState<Record<string, boolean>>({});
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const isLockedGraduated = exam.status === 'lulus' && !isAdminOverride;
  const effectiveReadOnly = readOnly || isLockedGraduated;

  const liveProgress = useMemo(() => {
    const scoreEntries = (Object.entries(draftScores) as [string, 1 | 2 | 3 | 4 | 5][]).map(([questionId, nilai]) => ({
      questionId,
      nilai,
    }));
    return computeExamProgress(questions.length, scoreEntries);
  }, [draftScores, questions.length]);

  const statusMeta = getSktStatusMeta(liveProgress.status);

  const handleSelectScore = (questionId: string, nilai: 1 | 2 | 3 | 4 | 5) => {
    if (effectiveReadOnly) return;
    const prev = existingScoreMap[questionId];
    // Rule: Questions already achieving Nilai 5 remain locked as Tuntas during re-exam (unless Admin)
    if (prev && prev.nilai === 5 && !isAdminOverride) return;
    setDraftScores((curr) => ({ ...curr, [questionId]: nilai }));
  };

  const handleSave = async () => {
    setErrorMsg('');
    const entries = (Object.entries(draftScores) as [string, 1 | 2 | 3 | 4 | 5][]).map(([questionId, nilai]) => ({
      questionId,
      nilai,
      catatan: draftNotes[questionId] || '',
    }));

    if (entries.length === 0) {
      setErrorMsg('Pilih minimal satu nilai (1–5) sebelum menyimpan penilaian.');
      return;
    }

    setSaving(true);
    try {
      const res = await sktService.saveAssessment(
        {
          examId: exam.id,
          scores: entries,
          attemptNote: attemptNote.trim() || undefined,
        },
        actor
      );
      if (!res.ok || !res.exam) {
        setErrorMsg(res.error || 'Gagal menyimpan penilaian ujian.');
        return;
      }
      onSaved?.(res.exam);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-2 sm:p-5 overflow-y-auto">
      <div className="bg-white rounded-3xl shadow-2xl w-full max-w-4xl max-h-[94vh] flex flex-col overflow-hidden border border-slate-200">
        {/* Header */}
        <div className="px-5 sm:px-6 py-4 bg-gradient-to-r from-emerald-900 via-teal-800 to-sky-900 text-white flex items-start justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 mb-1">
              <span className="px-2.5 py-0.5 rounded-full bg-white/15 border border-white/20 text-[10px] font-bold uppercase tracking-wider">
                {getSktFullLabel(exam.jenjang, exam.tingkat)}
              </span>
              {exam.attemptCount > 0 && (
                <span className="px-2.5 py-0.5 rounded-full bg-amber-400/20 border border-amber-300/30 text-amber-200 text-[10px] font-bold">
                  Ujian Ulang · Percobaan ke-{exam.attemptCount + (effectiveReadOnly ? 0 : 1)}
                </span>
              )}
            </div>
            <h3 className="font-display font-black text-base sm:text-lg truncate">
              {exam.namaLengkap}
            </h3>
            <p className="text-xs text-emerald-100/90 truncate">
              Qabilah {exam.qabilahName} · {exam.orgName}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white cursor-pointer shrink-0"
            aria-label="Tutup"
          >
            <X size={18} />
          </button>
        </div>

        {/* Sticky Live Score & Progress Summary Bar */}
        <div className="px-5 sm:px-6 py-3.5 bg-slate-50 border-b border-slate-200 shrink-0 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3 text-xs">
              <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border font-bold ${statusMeta.badgeClass}`}>
                <span className={`w-2 h-2 rounded-full ${statusMeta.dotClass}`} />
                {statusMeta.label}
              </span>
              <span className="font-bold text-slate-700">
                Soal Tuntas (Nilai 5): <span className="text-emerald-700">{liveProgress.tuntasCount}</span> / {questions.length}
              </span>
              <span className="font-bold text-slate-700">
                Score: <span className="text-teal-700">{liveProgress.scorePercent}%</span>
              </span>
            </div>

            {exam.attemptHistory && exam.attemptHistory.length > 0 && (
              <button
                type="button"
                onClick={() => setShowAttemptHistory((v) => !v)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-slate-200 hover:border-teal-300 text-xs font-bold text-slate-700 cursor-pointer"
              >
                <History size={14} className="text-teal-600" />
                <span>Riwayat Percobaan ({exam.attemptHistory.length})</span>
                {showAttemptHistory ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
              </button>
            )}
          </div>

          <div className="w-full h-2.5 bg-slate-200 rounded-full overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-300 ${
                liveProgress.progressPercent >= 100
                  ? 'bg-gradient-to-r from-emerald-500 to-teal-600'
                  : 'bg-gradient-to-r from-amber-500 to-orange-500'
              }`}
              style={{ width: `${liveProgress.progressPercent}%` }}
            />
          </div>

          {showAttemptHistory && exam.attemptHistory && exam.attemptHistory.length > 0 && (
            <div className="mt-2 bg-white rounded-2xl border border-slate-200 p-3 space-y-2 max-h-40 overflow-y-auto">
              <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                Riwayat Percobaan Ujian
              </p>
              {[...exam.attemptHistory].reverse().map((att) => (
                <div
                  key={att.attemptNo}
                  className="flex flex-wrap items-center justify-between gap-2 text-xs py-1.5 border-b border-slate-100 last:border-b-0"
                >
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 rounded-md bg-slate-100 font-bold text-slate-700">
                      #{att.attemptNo}
                    </span>
                    <span className="text-slate-600 inline-flex items-center gap-1">
                      <Clock size={12} /> {formatIndonesianDateTime(att.date)}
                    </span>
                    <span className="text-slate-500">· Pelatih: <strong className="text-slate-700">{att.pelatihName}</strong></span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-emerald-700">
                      {att.tuntasCount}/{att.totalQuestions} ({att.progressPercent}%)
                    </span>
                    {att.catatan && (
                      <span className="text-[11px] text-slate-500 italic">"{att.catatan}"</span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Questions List */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-3.5">
          {isLockedGraduated && (
            <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs flex items-center gap-2.5">
              <ShieldCheck size={18} className="text-emerald-600 shrink-0" />
              <span>
                Peserta ini telah dinyatakan <strong>LULUS (100%)</strong>. Penilaian dikunci otomatis dan tidak dapat diuji ulang kecuali dibuka kembali oleh Admin.
              </span>
            </div>
          )}

          {questions.length === 0 ? (
            <div className="py-12 text-center bg-amber-50 border border-amber-200 rounded-2xl p-6 space-y-2">
              <AlertCircle size={28} className="text-amber-600 mx-auto" />
              <p className="text-sm font-bold text-amber-950">
                Bank Soal SKT {getSktFullLabel(exam.jenjang, exam.tingkat)} Belum Tersedia
              </p>
              <p className="text-xs text-amber-800 max-w-md mx-auto">
                Silakan minta Admin menambahkan pertanyaan SKT untuk jenjang dan tingkatan ini di menu <strong>Dasbor Admin &gt; SKT HW &gt; Bank Soal</strong>.
              </p>
            </div>
          ) : (
            questions.map((q, idx) => {
              const prev = existingScoreMap[q.questionId];
              const isPreviouslyTuntasLocked = Boolean(prev && prev.nilai === 5 && !isAdminOverride);
              const currentNilai = draftScores[q.questionId];
              const isTuntas = currentNilai === 5;
              const pct = isTuntas ? 100 : 0;
              const historyCount = Array.isArray(prev?.history) ? prev.history.length : 0;

              return (
                <div
                  key={q.questionId}
                  className={`rounded-2xl border p-4 transition-all ${
                    isTuntas
                      ? 'bg-emerald-50/40 border-emerald-200'
                      : currentNilai
                      ? 'bg-orange-50/30 border-orange-200'
                      : 'bg-white border-slate-200'
                  }`}
                >
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                    <div className="flex items-start gap-3 flex-1">
                      <span className="w-7 h-7 rounded-xl bg-slate-900 text-white text-xs font-black flex items-center justify-center shrink-0 mt-0.5">
                        {idx + 1}
                      </span>
                      <div className="space-y-1.5 flex-1">
                        <p className="text-sm font-semibold text-slate-900 leading-relaxed">
                          {q.pertanyaan}
                        </p>
                        <div className="flex flex-wrap items-center gap-2 text-[11px]">
                          {currentNilai ? (
                            <span
                              className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full font-bold border ${
                                isTuntas
                                  ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                                  : 'bg-orange-100 text-orange-800 border-orange-300'
                              }`}
                            >
                              {isTuntas ? <CheckCircle2 size={12} /> : <AlertCircle size={12} />}
                              <span>
                                Nilai {currentNilai}/5 · {isTuntas ? 'Tuntas' : 'Belum Tuntas'} · Pencapaian {pct}%
                              </span>
                            </span>
                          ) : (
                            <span className="px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-500 font-semibold">
                              Belum dinilai
                            </span>
                          )}

                          {isPreviouslyTuntasLocked && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-700 text-white font-bold">
                              <Lock size={10} /> Tetap Tuntas
                            </span>
                          )}

                          {historyCount > 0 && (
                            <button
                              type="button"
                              onClick={() =>
                                setExpandedHistoryQ((m) => ({ ...m, [q.questionId]: !m[q.questionId] }))
                              }
                              className="text-teal-700 hover:underline font-semibold inline-flex items-center gap-1 cursor-pointer"
                            >
                              <History size={11} /> Riwayat ({historyCount})
                            </button>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* 5 Rating Buttons (1 - 5) */}
                    <div className="flex items-center gap-1.5 shrink-0 pl-10 sm:pl-0">
                      {([1, 2, 3, 4, 5] as const).map((val) => {
                        const selected = currentNilai === val;
                        const disabledBtn = effectiveReadOnly || isPreviouslyTuntasLocked;
                        return (
                          <button
                            key={val}
                            type="button"
                            disabled={disabledBtn}
                            onClick={() => handleSelectScore(q.questionId, val)}
                            title={val === 5 ? 'Nilai 5 — Tuntas (100%)' : `Nilai ${val} — Belum Tuntas`}
                            className={`w-9 h-9 rounded-xl text-xs font-black border transition-all cursor-pointer disabled:cursor-not-allowed ${
                              selected
                                ? val === 5
                                  ? 'bg-emerald-600 text-white border-emerald-600 shadow-sm scale-105'
                                  : 'bg-orange-500 text-white border-orange-500 shadow-sm scale-105'
                                : 'bg-white text-slate-700 border-slate-200 hover:border-emerald-400 hover:bg-emerald-50 disabled:opacity-50'
                            }`}
                          >
                            {val}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Optional note input for Pelatih */}
                  {!effectiveReadOnly && !isPreviouslyTuntasLocked && (
                    <div className="mt-2.5 pl-10">
                      <input
                        type="text"
                        value={draftNotes[q.questionId] || ''}
                        onChange={(e) =>
                          setDraftNotes((curr) => ({ ...curr, [q.questionId]: e.target.value }))
                        }
                        placeholder="Catatan penilaian soal ini (opsional)..."
                        className="w-full px-3 py-1.5 text-xs bg-white/90 border border-slate-200 rounded-xl focus:border-teal-500 focus:outline-none"
                      />
                    </div>
                  )}

                  {/* Per-question score history */}
                  {expandedHistoryQ[q.questionId] && prev?.history && prev.history.length > 0 && (
                    <div className="mt-2.5 ml-10 p-2.5 rounded-xl bg-white border border-slate-200 space-y-1 text-[11px]">
                      {prev.history.map((h, hIdx) => (
                        <div key={hIdx} className="flex flex-wrap items-center justify-between gap-2 text-slate-600">
                          <span>
                            Percobaan #{h.attemptNo}: <strong>Nilai {h.nilai}</strong> ({h.tuntas ? 'Tuntas 100%' : 'Belum Tuntas'})
                          </span>
                          <span className="text-slate-400">
                            {h.assessedByName} · {formatIndonesianDateTime(h.assessedAt)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })
          )}

          {!effectiveReadOnly && questions.length > 0 && (
            <div className="pt-2">
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Catatan Sesi Ujian (Opsional)
              </label>
              <input
                type="text"
                value={attemptNote}
                onChange={(e) => setAttemptNote(e.target.value)}
                placeholder="Contoh: Ujian praktik lapangan di halaman sekolah, perlu pengulangan tali-temali..."
                className="w-full px-3.5 py-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:border-emerald-500 focus:outline-none"
              />
            </div>
          )}

          {errorMsg && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold">
              {errorMsg}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 sm:px-6 py-4 bg-white border-t border-slate-200 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="text-xs text-slate-500">
            Ketentuan: <strong className="text-orange-600">Nilai 1–4 = Belum Tuntas</strong> ·{' '}
            <strong className="text-emerald-700">Nilai 5 = Tuntas (100%)</strong>
          </div>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold cursor-pointer"
            >
              Tutup
            </button>
            {!effectiveReadOnly && questions.length > 0 && (
              <button
                type="button"
                onClick={handleSave}
                disabled={saving}
                className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-700 hover:opacity-95 text-white text-xs font-bold inline-flex items-center gap-2 shadow-sm cursor-pointer disabled:opacity-50"
              >
                {saving ? <Loader2 size={15} className="animate-spin" /> : <Save size={15} />}
                <span>Simpan Hasil Penilaian</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
