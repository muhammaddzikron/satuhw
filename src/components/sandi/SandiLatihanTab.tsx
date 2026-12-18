import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Award,
  CheckCircle2,
  Clock,
  Play,
  RotateCcw,
  Trash2,
  XCircle,
} from 'lucide-react';
import { cn } from '../../lib/utils';
import { useAuthStore } from '../../store/useAuthStore';
import { convertSandi } from '../../utils/sandi/algorithms';
import { SANDI_BY_ID } from '../../utils/sandi/encyclopedia';
import { QuizHistoryEntry, SandiId } from '../../utils/sandi/types';
import { SandiVisualOutput } from './SandiVisualRenderers';

type Difficulty = 'mudah' | 'sedang' | 'sulit';
type QuizMode = 'campuran' | 'tebak_arti' | 'alfabet_ke_sandi' | 'sandi_ke_alfabet';
type AnswerFormat = 'pilihan_ganda' | 'isian';

interface QuizQuestion {
  id: string;
  sandiId: SandiId;
  promptLabel: string;
  questionType: 'tebak_arti' | 'alfabet_ke_sandi' | 'sandi_ke_alfabet';
  plainWord: string;
  encodedText: string;
  correctAnswer: string;
  options: string[];
  showVisualCipher: boolean;
  explanation: string;
}

const WORD_POOLS: Record<Difficulty, string[]> = {
  mudah: ['HW', 'PANDU', 'SIAP', 'MAJU', 'REGU', 'ALAM', 'KEMAH', 'BAIK', 'JAYA', 'SATU'],
  sedang: ['HIZBUL', 'WATHAN', 'QABILAH', 'KOMPAS', 'TENDA', 'JATENG', 'MELATI', 'KADER', 'SAHABAT'],
  sulit: ['FASTABIQUL', 'PENGHELA', 'PENGENAL', 'ATHFAL', 'SEMANGAT', 'KHIDMAT', 'AMANAH', 'DISIPLIN'],
};

const CIPHER_POOLS: Record<Difficulty, SandiId[]> = {
  mudah: ['az', 'terbalik', 'angka', 'caesar', 'simbol'],
  sedang: ['geser', 'nomor', 'kotak1', 'kotak2', 'pigpen', 'rumput', 'koordinat', 'kimia', 'matematika'],
  sulit: ['kotak3', 'gambar', 'baca', 'peluit', 'cahaya', 'caesar', 'kimia', 'koordinat'],
};

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function generateQuizQuestions(
  difficulty: Difficulty,
  mode: QuizMode,
  count = 6
): QuizQuestion[] {
  const words = shuffle(WORD_POOLS[difficulty]);
  const ciphers = CIPHER_POOLS[difficulty];
  const questions: QuizQuestion[] = [];

  for (let i = 0; i < count; i++) {
    const sandiId = ciphers[Math.floor(Math.random() * ciphers.length)];
    const meta = SANDI_BY_ID[sandiId];
    const plainWord = words[i % words.length];
    const encoded = convertSandi(sandiId, plainWord, 'encode').output;

    const qType: QuizQuestion['questionType'] =
      mode === 'campuran'
        ? (['tebak_arti', 'alfabet_ke_sandi', 'sandi_ke_alfabet'] as const)[i % 3]
        : mode;

    const candidateWords = shuffle(WORD_POOLS[difficulty].filter((w) => w !== plainWord));

    if (qType === 'alfabet_ke_sandi') {
      const seenCodes = new Set<string>([encoded]);
      const optionCodes: string[] = [encoded];
      for (const d of candidateWords) {
        if (optionCodes.length >= 4) break;
        const dCode = convertSandi(sandiId, d, 'encode').output;
        if (!seenCodes.has(dCode)) {
          seenCodes.add(dCode);
          optionCodes.push(dCode);
        }
      }
      questions.push({
        id: `q-${Date.now()}-${i}`,
        sandiId,
        questionType: qType,
        promptLabel: `Ubah kata alfabet berikut ke ${meta.name}:`,
        plainWord,
        encodedText: encoded,
        correctAnswer: encoded,
        options: shuffle(optionCodes),
        showVisualCipher: false,
        explanation: `${meta.name}: "${plainWord}" dikonversi menjadi "${encoded}". ${meta.howItWorks}`,
      });
    } else {
      const optionWords = shuffle([plainWord, ...candidateWords.slice(0, 3)]);
      questions.push({
        id: `q-${Date.now()}-${i}`,
        sandiId,
        questionType: qType,
        promptLabel:
          qType === 'tebak_arti'
            ? `Tebak arti pesan ${meta.name} berikut:`
            : `Terjemahkan kode ${meta.name} ini menjadi alfabet:`,
        plainWord,
        encodedText: encoded,
        correctAnswer: plainWord,
        options: optionWords,
        showVisualCipher: Boolean(meta.hasVisualOutput),
        explanation: `Kode "${encoded}" pada ${meta.name} berarti "${plainWord}". ${meta.decodeGuide}`,
      });
    }
  }
  return questions;
}

export const SandiLatihanTab: React.FC = () => {
  const { user } = useAuthStore();
  // Scope local history strictly per user ID so there is never cross-member leakage
  const storageKey = `hw_sandi_quiz_history_${user?.id || 'guest'}`;

  const [difficulty, setDifficulty] = useState<Difficulty>('mudah');
  const [mode, setMode] = useState<QuizMode>('campuran');
  const [answerFormat, setAnswerFormat] = useState<AnswerFormat>('pilihan_ganda');
  const [timedChallenge, setTimedChallenge] = useState(false);

  const [started, setStarted] = useState(false);
  const [finished, setFinished] = useState(false);
  const [questions, setQuestions] = useState<QuizQuestion[]>([]);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [selectedAnswer, setSelectedAnswer] = useState('');
  const [typedAnswer, setTypedAnswer] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [score, setScore] = useState(0);
  const [timeLeft, setTimeLeft] = useState(90);
  const savedRunRef = useRef(false);

  const [history, setHistory] = useState<QuizHistoryEntry[]>(() => {
    try {
      const raw = localStorage.getItem(storageKey);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {}
    return [];
  });

  useEffect(() => {
    try {
      const raw = localStorage.getItem(storageKey);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          setHistory(parsed);
          return;
        }
      }
      setHistory([]);
    } catch {
      setHistory([]);
    }
  }, [storageKey]);

  const saveHistoryOnce = useCallback(
    (finalScore: number, total: number) => {
      if (savedRunRef.current || total <= 0) return;
      savedRunRef.current = true;
      const entry: QuizHistoryEntry = {
        id: `hist-${Date.now()}`,
        dateIso: new Date().toISOString(),
        difficulty,
        mode,
        timed: timedChallenge,
        score: finalScore,
        total,
        percentage: Math.round((finalScore / Math.max(1, total)) * 100),
      };
      setHistory((prev) => {
        const next = [entry, ...prev].slice(0, 12);
        try {
          localStorage.setItem(storageKey, JSON.stringify(next));
        } catch {}
        return next;
      });
    },
    [difficulty, mode, timedChallenge, storageKey]
  );

  // Stable 1-second countdown interval (never recreates per tick)
  useEffect(() => {
    if (!started || finished || !timedChallenge) return;
    const timer = window.setInterval(() => {
      setTimeLeft((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [started, finished, timedChallenge]);

  // Finish quiz cleanly when countdown hits 0
  useEffect(() => {
    if (started && !finished && timedChallenge && timeLeft === 0) {
      setFinished(true);
      saveHistoryOnce(score, questions.length);
    }
  }, [started, finished, timedChallenge, timeLeft, score, questions.length, saveHistoryOnce]);

  const startQuiz = () => {
    const generated = generateQuizQuestions(difficulty, mode, 6);
    savedRunRef.current = false;
    setQuestions(generated);
    setCurrentIdx(0);
    setScore(0);
    setSelectedAnswer('');
    setTypedAnswer('');
    setSubmitted(false);
    setFinished(false);
    setTimeLeft(difficulty === 'mudah' ? 90 : difficulty === 'sedang' ? 75 : 60);
    setStarted(true);
  };

  const currentQuestion = questions[currentIdx];

  const currentVisualResult = useMemo(() => {
    if (!currentQuestion) return null;
    return convertSandi(currentQuestion.sandiId, currentQuestion.plainWord, 'encode');
  }, [currentQuestion]);

  const normalizeCompare = (val: string) => val.trim().replace(/\s+/g, ' ').toUpperCase();

  const checkAnswerCorrect = (question: QuizQuestion, answer: string): boolean => {
    if (normalizeCompare(answer) === normalizeCompare(question.correctAnswer)) return true;
    if (question.questionType === 'alfabet_ke_sandi') {
      const decoded = convertSandi(question.sandiId, answer, 'decode');
      if (
        decoded.unsupportedChars.length === 0 &&
        normalizeCompare(decoded.output) === normalizeCompare(question.plainWord)
      ) {
        return true;
      }
    }
    return false;
  };

  const handleSubmitAnswer = (choice?: string) => {
    if (!currentQuestion || submitted) return;
    const chosen = choice ?? (answerFormat === 'pilihan_ganda' ? selectedAnswer : typedAnswer);
    if (!chosen.trim()) return;
    setSelectedAnswer(chosen);
    setSubmitted(true);
    if (checkAnswerCorrect(currentQuestion, chosen)) {
      setScore((prev) => prev + 1);
    }
  };

  const handleNext = () => {
    if (currentIdx + 1 >= questions.length) {
      setFinished(true);
      saveHistoryOnce(score, questions.length);
    } else {
      setCurrentIdx((prev) => prev + 1);
      setSelectedAnswer('');
      setTypedAnswer('');
      setSubmitted(false);
    }
  };

  const clearHistory = () => {
    setHistory([]);
    try {
      localStorage.removeItem(storageKey);
    } catch {}
  };

  if (!started) {
    return (
      <div className="space-y-6">
        <div className="bg-slate-50 border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-5">
          <div>
            <h3 className="font-display font-bold text-lg text-slate-900">
              Latihan &amp; Tantangan Sandi Kepanduan
            </h3>
            <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
              Seluruh soal dibangkitkan otomatis dari algoritma konverter utama sehingga kunci jawaban 100% konsisten.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {/* Tingkat Kesulitan */}
            <div className="space-y-2">
              <span className="text-xs font-bold text-slate-700 block">Tingkat Kesulitan</span>
              <div className="grid grid-cols-3 gap-1.5">
                {(['mudah', 'sedang', 'sulit'] as Difficulty[]).map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setDifficulty(d)}
                    className={cn(
                      'min-h-[40px] rounded-xl text-xs font-semibold capitalize transition-colors cursor-pointer',
                      difficulty === d
                        ? 'bg-emerald-700 text-white'
                        : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
                    )}
                  >
                    {d}
                  </button>
                ))}
              </div>
            </div>

            {/* Jenis Soal */}
            <div className="space-y-2">
              <label htmlFor="quiz-mode" className="text-xs font-bold text-slate-700 block">
                Jenis Latihan
              </label>
              <select
                id="quiz-mode"
                value={mode}
                onChange={(e) => setMode(e.target.value as QuizMode)}
                className="w-full min-h-[40px] px-3 py-1.5 bg-white border border-slate-200 rounded-xl text-xs font-semibold text-slate-800 cursor-pointer"
              >
                <option value="campuran">Soal Acak Campuran</option>
                <option value="tebak_arti">Tebak Arti Sandi</option>
                <option value="alfabet_ke_sandi">Ubah Alfabet ke Sandi</option>
                <option value="sandi_ke_alfabet">Ubah Sandi ke Alfabet</option>
              </select>
            </div>

            {/* Format Jawaban */}
            <div className="space-y-2">
              <span className="text-xs font-bold text-slate-700 block">Format Jawaban</span>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => setAnswerFormat('pilihan_ganda')}
                  className={cn(
                    'min-h-[40px] rounded-xl text-xs font-semibold transition-colors cursor-pointer',
                    answerFormat === 'pilihan_ganda'
                      ? 'bg-sky-700 text-white'
                      : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
                  )}
                >
                  Pilihan Ganda
                </button>
                <button
                  type="button"
                  onClick={() => setAnswerFormat('isian')}
                  className={cn(
                    'min-h-[40px] rounded-xl text-xs font-semibold transition-colors cursor-pointer',
                    answerFormat === 'isian'
                      ? 'bg-sky-700 text-white'
                      : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
                  )}
                >
                  Isian Singkat
                </button>
              </div>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-slate-200">
            <label className="inline-flex items-center gap-2.5 text-xs font-semibold text-slate-700 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={timedChallenge}
                onChange={(e) => setTimedChallenge(e.target.checked)}
                className="w-4 h-4 rounded accent-emerald-700 cursor-pointer"
              />
              <Clock size={15} className="text-amber-600" />
              <span>Aktifkan Tantangan Waktu ({difficulty === 'mudah' ? 90 : difficulty === 'sedang' ? 75 : 60} detik)</span>
            </label>

            <button
              type="button"
              onClick={startQuiz}
              className="inline-flex items-center justify-center gap-2 min-h-[46px] px-6 py-2.5 rounded-xl bg-gradient-to-r from-emerald-700 to-teal-700 hover:from-emerald-800 hover:to-teal-800 text-white text-xs font-bold tracking-wide shadow-sm cursor-pointer"
            >
              <Play size={15} />
              <span>MULAI LATIHAN (6 SOAL)</span>
            </button>
          </div>
        </div>

        {/* Riwayat Hasil Latihan */}
        {history.length > 0 && (
          <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="font-display font-bold text-sm text-slate-900">
                Riwayat Latihan Anda
              </h4>
              <button
                type="button"
                onClick={clearHistory}
                className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-rose-600 cursor-pointer"
              >
                <Trash2 size={13} />
                <span>Bersihkan</span>
              </button>
            </div>
            <div className="divide-y divide-slate-100">
              {history.slice(0, 6).map((h) => (
                <div key={h.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                  <div className="space-y-0.5">
                    <div className="font-semibold text-slate-800 capitalize">
                      Level {h.difficulty} · {h.mode.replace(/_/g, ' ')} {h.timed ? '· Tantangan Waktu' : ''}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {new Date(h.dateIso).toLocaleString('id-ID')}
                    </div>
                  </div>
                  <div className="text-right font-mono font-bold tabular-nums text-emerald-800">
                    {h.score}/{h.total} ({h.percentage}%)
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  }

  if (finished) {
    const pct = Math.round((score / Math.max(1, questions.length)) * 100);
    return (
      <div className="bg-white border border-slate-200 rounded-3xl p-6 sm:p-10 text-center space-y-5">
        <div className="w-16 h-16 mx-auto rounded-2xl bg-gradient-to-br from-emerald-700 to-teal-800 text-amber-300 flex items-center justify-center shadow-sm">
          <Award size={32} />
        </div>
        <div className="space-y-1">
          <p className="text-xs font-semibold text-emerald-700">Latihan Selesai</p>
          <h3 className="font-display font-bold text-2xl sm:text-3xl text-slate-900 tabular-nums">
            Skor Anda: {score} / {questions.length} ({pct}%)
          </h3>
          <p className="text-sm text-slate-600">
            {pct >= 80
              ? 'Luar biasa! Penguasaan sandi kepanduan Anda sangat mantap.'
              : pct >= 50
              ? 'Bagus! Terus berlatih menggunakan tabel referensi untuk hasil sempurna.'
              : 'Semangat terus! Pelajari aturan tiap sandi di tab Ensiklopedia lalu coba lagi.'}
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
          <button
            type="button"
            onClick={startQuiz}
            className="inline-flex items-center gap-1.5 min-h-[44px] px-5 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold cursor-pointer"
          >
            <RotateCcw size={14} />
            <span>Ulangi Soal Baru</span>
          </button>
          <button
            type="button"
            onClick={() => setStarted(false)}
            className="min-h-[44px] px-5 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold cursor-pointer"
          >
            Ubah Pengaturan
          </button>
        </div>
      </div>
    );
  }

  if (!currentQuestion) return null;
  const isCorrect = submitted && checkAnswerCorrect(currentQuestion, selectedAnswer);
  const progressPct = Math.round(((currentIdx + (submitted ? 1 : 0)) / Math.max(1, questions.length)) * 100);

  return (
    <div className="space-y-5">
      {/* Progress Bar */}
      <div className="space-y-2.5 pb-3 border-b border-slate-100">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-slate-600">
          <span className="tabular-nums">
            Soal {currentIdx + 1} dari {questions.length} · Skor: <strong className="text-emerald-800">{score}</strong>
          </span>
          <div className="flex items-center gap-3">
            {timedChallenge && (
              <span className={cn('inline-flex items-center gap-1 font-mono font-bold tabular-nums', timeLeft <= 15 ? 'text-rose-600' : 'text-amber-700')}>
                <Clock size={14} />
                <span>{timeLeft}d</span>
              </span>
            )}
            <button
              type="button"
              onClick={() => setStarted(false)}
              className="text-slate-500 hover:text-slate-800 cursor-pointer"
            >
              Keluar Latihan
            </button>
          </div>
        </div>
        <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
          <div
            className="h-full bg-gradient-to-r from-emerald-600 to-teal-600 transition-all duration-300"
            style={{ width: `${progressPct}%` }}
          />
        </div>
      </div>

      {/* Question Card */}
      <div className="bg-slate-50 border border-slate-200 rounded-2xl p-5 space-y-4">
        <p className="text-xs font-bold text-emerald-800">{currentQuestion.promptLabel}</p>

        {currentQuestion.questionType === 'alfabet_ke_sandi' ? (
          <div className="bg-white border border-slate-200 rounded-xl p-4 font-display font-bold text-2xl tracking-widest text-slate-900 text-center">
            {currentQuestion.plainWord}
          </div>
        ) : (
          <div className="space-y-3">
            {currentQuestion.showVisualCipher && currentVisualResult && (
              <div className="bg-white border border-slate-200 rounded-xl p-4 flex justify-center">
                <SandiVisualOutput
                  id={currentQuestion.sandiId}
                  inputText={currentQuestion.plainWord}
                  result={currentVisualResult}
                  compact
                />
              </div>
            )}
            <div className="bg-slate-900 text-emerald-100 rounded-xl p-4 font-mono text-lg tracking-wider text-center break-words">
              {currentQuestion.encodedText}
            </div>
          </div>
        )}

        {/* Options or Typed Input */}
        {answerFormat === 'pilihan_ganda' ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
            {currentQuestion.options.map((opt, idx) => {
              const chosen = selectedAnswer === opt;
              const right = normalizeCompare(opt) === normalizeCompare(currentQuestion.correctAnswer);
              return (
                <button
                  key={`${opt}-${idx}`}
                  type="button"
                  disabled={submitted}
                  onClick={() => handleSubmitAnswer(opt)}
                  className={cn(
                    'min-h-[48px] px-4 py-3 rounded-xl border text-left font-mono text-sm font-semibold transition-all cursor-pointer disabled:cursor-default break-words',
                    !submitted && 'bg-white border-slate-200 hover:border-emerald-500 hover:bg-emerald-50/50 text-slate-800',
                    submitted && right && 'bg-emerald-50 border-emerald-600 text-emerald-950',
                    submitted && chosen && !right && 'bg-rose-50 border-rose-500 text-rose-900',
                    submitted && !chosen && !right && 'bg-white border-slate-200 opacity-50 text-slate-500'
                  )}
                >
                  {opt}
                </button>
              );
            })}
          </div>
        ) : (
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={typedAnswer}
              disabled={submitted}
              onChange={(e) => setTypedAnswer(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleSubmitAnswer();
              }}
              placeholder="Ketik jawaban Anda di sini..."
              className="flex-1 min-h-[46px] px-4 py-2 bg-white border border-slate-200 rounded-xl text-sm font-mono text-slate-900 outline-none focus:border-emerald-500"
            />
            {!submitted && (
              <button
                type="button"
                onClick={() => handleSubmitAnswer()}
                className="min-h-[46px] px-5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold cursor-pointer"
              >
                Periksa Jawaban
              </button>
            )}
          </div>
        )}
      </div>

      {/* Feedback & Explanation */}
      {submitted && (
        <div
          className={cn(
            'rounded-2xl p-4 sm:p-5 border space-y-2',
            isCorrect
              ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
              : 'bg-rose-50 border-rose-200 text-rose-950'
          )}
        >
          <div className="flex items-center gap-2 font-display font-bold text-sm">
            {isCorrect ? <CheckCircle2 size={18} className="text-emerald-700" /> : <XCircle size={18} className="text-rose-600" />}
            <span>{isCorrect ? 'Jawaban Benar!' : `Belum Tepat · Jawaban benar: ${currentQuestion.correctAnswer}`}</span>
          </div>
          <p className="text-xs leading-relaxed opacity-90">{currentQuestion.explanation}</p>
          <div className="pt-2 flex justify-end">
            <button
              type="button"
              onClick={handleNext}
              className="min-h-[42px] px-5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer"
            >
              {currentIdx + 1 >= questions.length ? 'Lihat Skor Akhir' : 'Soal Berikutnya →'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
