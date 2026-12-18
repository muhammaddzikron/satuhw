import React, { useState, useEffect, useRef } from 'react';
import {
  RefreshCw,
  Copy,
  Check,
  Volume2,
  Square,
  BookOpen,
  Lightbulb,
  ChevronDown,
  ChevronUp
} from 'lucide-react';
import { copyToClipboard } from '../../lib/utils';

export const MORSE_CHARS: Record<string, string> = {
  A: '.-',
  B: '-...',
  C: '-.-.',
  D: '-..',
  E: '.',
  F: '..-.',
  G: '--.',
  H: '....',
  I: '..',
  J: '.---',
  K: '-.-',
  L: '.-..',
  M: '--',
  N: '-.',
  O: '---',
  P: '.--.',
  Q: '--.-',
  R: '.-.',
  S: '...',
  T: '-',
  U: '..-',
  V: '...-',
  W: '.--',
  X: '-..-',
  Y: '-.--',
  Z: '--..',
  '0': '-----',
  '1': '.----',
  '2': '..---',
  '3': '...--',
  '4': '....-',
  '5': '.....',
  '6': '-....',
  '7': '--...',
  '8': '---..',
  '9': '----.',
  ' ': '/',
};

export const SEMAFOR_ANGLES: Record<string, [number, number]> = {
  A: [180, 225],
  B: [180, 270],
  C: [180, 315],
  D: [180, 0],
  E: [45, 180],
  F: [90, 180],
  G: [135, 180],
  H: [225, 270],
  I: [225, 315],
  J: [0, 90],
  K: [0, 225],
  L: [45, 225],
  M: [90, 225],
  N: [135, 225],
  O: [315, 270],
  P: [0, 270],
  Q: [45, 270],
  R: [90, 270],
  S: [135, 270],
  T: [0, 315],
  U: [45, 315],
  V: [135, 0],
  W: [45, 90],
  X: [135, 315],
  Y: [90, 315],
  Z: [90, 135],
  ' ': [180, 180],
};

export function convertToMorse(text: string): string {
  return text
    .toUpperCase()
    .split('')
    .map((c) => MORSE_CHARS[c] || '')
    .filter(Boolean)
    .join(' ');
}

interface TranslatorProps {
  initialInput?: string;
}

export const MORSE_MNEMONICS: Record<string, string> = {
  A: 'A-no',
  B: 'Bo-na-par-te',
  C: 'Co-ca Co-la',
  D: 'Do-mi-nan',
  E: 'Eh',
  F: 'Fi-li-po-na',
  G: 'Go-lo-ngan',
  H: 'Hi-ma-la-ya',
  I: 'Is-lam',
  J: 'Ja-go Lo-ro',
  K: 'Ko-man-do',
  L: 'Li-mo-na-de',
  M: 'Mo-tor',
  N: 'No-tes',
  O: 'O-mo-ngo',
  P: 'Per-to-lo-ngan',
  Q: 'Qo-mo-ri-oh',
  R: 'Ra-so-ne',
  S: 'Sa-ha-ra',
  T: 'Ton',
  U: 'U-ne-sco',
  V: 'Va-ri-a-to',
  W: 'Wi-no-to',
  X: 'Xo-sa-ri-o',
  Y: 'Yo-ga Ko-to',
  Z: 'Zo-ro-as-ter'
};

export const MorseVisualSymbols: React.FC<{ code: string; size?: 'sm' | 'md' }> = ({
  code,
  size = 'md'
}) => {
  const dotCls = size === 'sm' ? 'w-2 h-2' : 'w-2.5 h-2.5';
  const dashCls = size === 'sm' ? 'w-5 h-2' : 'w-6 h-2.5';

  return (
    <span className="inline-flex items-center justify-center gap-1" aria-hidden="true">
      {Array.from<string>(code).map((sym, i) =>
        sym === '.' ? (
          <span
            key={i}
            className={`${dotCls} rounded-full bg-teal-600 inline-block shadow-2xs`}
          />
        ) : sym === '-' ? (
          <span
            key={i}
            className={`${dashCls} rounded-full bg-amber-500 inline-block shadow-2xs`}
          />
        ) : null
      )}
    </span>
  );
};

export const MorseResultsDisplay: React.FC<{ text: string }> = ({ text }) => {
  const [copied, setCopied] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const stopTimeoutRef = useRef<number | null>(null);

  const output = convertToMorse(text);

  const words = text
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => {
      const items = Array.from<string>(word.toUpperCase())
        .map((ch) => ({
          char: ch,
          code: MORSE_CHARS[ch] || ''
        }))
        .filter((item) => Boolean(item.code));
      return { raw: word.toUpperCase(), items };
    })
    .filter((w) => w.items.length > 0);

  const totalChars = words.reduce((acc, w) => acc + w.items.length, 0);

  const stopAudio = () => {
    if (stopTimeoutRef.current !== null) {
      window.clearTimeout(stopTimeoutRef.current);
      stopTimeoutRef.current = null;
    }
    if (audioCtxRef.current) {
      try {
        audioCtxRef.current.close();
      } catch {
        // Ignore AudioContext close issues
      }
      audioCtxRef.current = null;
    }
    setIsPlaying(false);
  };

  useEffect(() => {
    stopAudio();
    return () => stopAudio();
  }, [text]);

  const handlePlayMorse = () => {
    if (isPlaying) {
      stopAudio();
      return;
    }
    if (!output || typeof window === 'undefined') return;
    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioCtx) return;

    stopAudio();
    const ctx = new AudioCtx();
    audioCtxRef.current = ctx;

    const unit = 0.095; // 1 ketukan ~95ms
    let t = ctx.currentTime + 0.04;
    const tokens = output.split(' ');

    tokens.forEach((token) => {
      if (token === '/') {
        t += unit * 4;
        return;
      }
      for (const sym of token) {
        const dur = sym === '-' ? unit * 3 : unit;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(680, t);
        gain.gain.setValueAtTime(0.001, t);
        gain.gain.exponentialRampToValueAtTime(0.22, t + 0.01);
        gain.gain.setValueAtTime(0.22, t + Math.max(0.015, dur - 0.01));
        gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(t);
        osc.stop(t + dur + 0.01);
        t += dur + unit;
      }
      t += unit * 2;
    });

    setIsPlaying(true);
    const totalMs = Math.max(300, Math.ceil((t - ctx.currentTime) * 1000) + 120);
    stopTimeoutRef.current = window.setTimeout(() => {
      stopAudio();
    }, totalMs);
  };

  const handleCopy = async () => {
    if (!output) return;
    await copyToClipboard(output);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  if (!output || words.length === 0) {
    return (
      <div className="w-full bg-white border border-dashed border-slate-300 rounded-2xl p-8 min-h-[220px] flex flex-col items-center justify-center text-center gap-2">
        <div className="flex items-center gap-2 mb-1">
          <span className="w-2.5 h-2.5 rounded-full bg-teal-500/50" />
          <span className="w-7 h-2.5 rounded-full bg-amber-400/60" />
          <span className="w-2.5 h-2.5 rounded-full bg-teal-500/50" />
        </div>
        <p className="text-sm font-semibold text-slate-500">
          Hasil sandi Morse akan tampil jelas per huruf di sini
        </p>
        <p className="text-xs text-slate-400">
          Ketik huruf A–Z atau angka 0–9 pada kolom input untuk memulai konversi.
        </p>
      </div>
    );
  }

  return (
    <div className="w-full bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 shadow-xs space-y-4">
      {/* Header Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-bold text-teal-800 bg-teal-50 border border-teal-100 px-2.5 py-1 rounded-lg tabular-nums">
            {words.length} Kata · {totalChars} Karakter
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={handlePlayMorse}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
              isPlaying
                ? 'bg-rose-50 text-rose-700 border border-rose-200 hover:bg-rose-100'
                : 'bg-teal-50 text-teal-800 border border-teal-200/80 hover:bg-teal-100'
            }`}
          >
            {isPlaying ? <Square size={12} className="fill-current" /> : <Volume2 size={14} />}
            <span>{isPlaying ? 'Hentikan' : 'Putar Bunyi'}</span>
          </button>

          <button
            type="button"
            onClick={handleCopy}
            className="px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            {copied ? <Check size={13} className="text-emerald-400" /> : <Copy size={13} />}
            <span>{copied ? 'Tersalin' : 'Salin Kode'}</span>
          </button>
        </div>
      </div>

      {/* Legend Bar */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] font-semibold text-slate-600 bg-slate-50 border border-slate-200/70 rounded-xl px-3.5 py-2">
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-teal-600 inline-block" />
          <span>Titik ( . ) = Bunyi Pendek (1 ketukan)</span>
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-6 h-2.5 rounded-full bg-amber-500 inline-block" />
          <span>Garis ( - ) = Bunyi Panjang (3 ketukan)</span>
        </span>
        <span className="inline-flex items-center gap-1.5 text-slate-500">
          <span className="font-mono font-black text-slate-700">/</span>
          <span>= Pemisah Kata</span>
        </span>
      </div>

      {/* Visual Per-Word Breakdown Cards */}
      <div className="space-y-3.5">
        {words.map((wordObj, wIdx) => (
          <div
            key={`${wIdx}-${wordObj.raw}`}
            className="rounded-2xl border border-slate-200/80 bg-slate-50/50 p-3 sm:p-3.5 space-y-2.5"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-teal-700">
                Kata {wIdx + 1}
              </span>
              <span className="text-xs font-black tracking-wide text-slate-700">
                {wordObj.raw}
              </span>
            </div>

            <div className="flex flex-wrap gap-2">
              {wordObj.items.map((item, cIdx) => (
                <div
                  key={`${wIdx}-${cIdx}-${item.char}`}
                  className="min-w-[78px] sm:min-w-[88px] flex-1 sm:flex-none bg-white border border-slate-200/90 hover:border-teal-300 rounded-xl px-2.5 py-2.5 flex flex-col items-center justify-between gap-2 shadow-2xs transition-colors"
                >
                  <span className="text-lg font-black text-slate-900 leading-none">
                    {item.char}
                  </span>
                  <div className="min-h-[14px] flex items-center justify-center">
                    <MorseVisualSymbols code={item.code} size="md" />
                  </div>
                  <span className="text-xs font-mono font-bold text-slate-500 tracking-widest leading-none">
                    {item.code}
                  </span>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>

      {/* Copy-Ready Plain Morse Strip */}
      <div className="rounded-xl bg-slate-900 text-white p-3.5 sm:p-4 space-y-1.5">
        <div className="flex items-center justify-between text-[11px] text-slate-400 font-semibold">
          <span>Format Teks Morse Lengkap</span>
          <span className="font-mono text-emerald-300">Siap Salin</span>
        </div>
        <p className="font-mono text-sm sm:text-base font-bold tracking-[0.2em] leading-relaxed text-emerald-50 break-words">
          {output}
        </p>
      </div>
    </div>
  );
};

export const MorseGuideSection: React.FC = () => {
  const [showTable, setShowTable] = useState(false);

  const letters = Object.keys(MORSE_MNEMONICS);
  const digits = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'];

  return (
    <div className="bg-white border border-slate-200/90 rounded-2xl p-4 sm:p-6 shadow-xs space-y-5">
      {/* Tentang Sandi Morse */}
      <div className="flex items-start gap-3">
        <div className="w-9 h-9 rounded-xl bg-amber-50 border border-amber-200/80 text-amber-700 flex items-center justify-center shrink-0 mt-0.5">
          <BookOpen size={18} />
        </div>
        <div className="space-y-1">
          <h4 className="font-display font-bold text-sm sm:text-base text-slate-900">
            Mengenal Singkat Sandi Morse
          </h4>
          <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
            <strong>Sandi Morse</strong> diciptakan oleh Samuel F. B. Morse pada tahun 1837 untuk
            menyampaikan pesan menggunakan kombinasi dua sinyal: <strong>titik ( . )</strong>{' '}
            sebagai sinyal pendek (1 ketukan) dan <strong>garis ( - )</strong> sebagai sinyal
            panjang (3 ketukan). Dalam Gerakan Kepanduan Hizbul Wathan, sandi Morse biasa
            dikirimkan melalui <strong>peluit, senter/cahaya, bendera, asap, maupun ketukan</strong>{' '}
            untuk komunikasi lapangan.
          </p>
        </div>
      </div>

      {/* Cara Mudah Menghafal Morse */}
      <div className="space-y-3 pt-4 border-t border-slate-100">
        <div className="flex items-center gap-2">
          <Lightbulb size={16} className="text-teal-600 shrink-0" />
          <h4 className="font-display font-bold text-sm sm:text-base text-slate-900">
            4 Cara Mudah Menghafal Sandi Morse
          </h4>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div className="rounded-xl bg-teal-50/60 border border-teal-100 p-3.5 space-y-1.5">
            <p className="text-xs font-bold text-teal-900">
              1. Kelompok Pola Sejenis (Titik Saja &amp; Garis Saja)
            </p>
            <p className="text-xs text-slate-600 leading-relaxed">
              Hafalkan huruf dengan satu jenis simbol terlebih dahulu:
            </p>
            <div className="flex flex-wrap gap-1.5 pt-0.5 text-[11px] font-mono font-bold">
              <span className="px-2 py-0.5 rounded-md bg-white border border-teal-200 text-teal-800">
                E . | I .. | S ... | H ....
              </span>
              <span className="px-2 py-0.5 rounded-md bg-white border border-amber-200 text-amber-800">
                T - | M -- | O ---
              </span>
            </div>
          </div>

          <div className="rounded-xl bg-amber-50/60 border border-amber-100 p-3.5 space-y-1.5">
            <p className="text-xs font-bold text-amber-900">
              2. Metode Kata Kunci Vokal (O = Garis, Lainnya = Titik)
            </p>
            <p className="text-xs text-slate-600 leading-relaxed">
              Suku kata bervokal <strong>O</strong> dibaca <strong>garis (-)</strong>, sedangkan
              vokal <strong>A, I, U, E</strong> dibaca <strong>titik (.)</strong>. Contoh:{' '}
              <strong>A</strong> = <em>A-no</em> (<span className="font-mono font-bold">.-</span>),{' '}
              <strong>C</strong> = <em>Co-ca Co-la</em> (
              <span className="font-mono font-bold">-.-.</span>), <strong>M</strong> ={' '}
              <em>Mo-tor</em> (<span className="font-mono font-bold">--</span>).
            </p>
          </div>

          <div className="rounded-xl bg-sky-50/60 border border-sky-100 p-3.5 space-y-1.5">
            <p className="text-xs font-bold text-sky-900">
              3. Pasangan Berkebalikan (Pola Cermin)
            </p>
            <p className="text-xs text-slate-600 leading-relaxed">
              Banyak huruf memiliki kode yang saling berlawanan sehingga cukup hafal separuhnya:
            </p>
            <p className="text-[11px] font-mono font-bold text-sky-900">
              A(.-) ↔ N(-.) · U(..-) ↔ D(-..) · V(...-) ↔ B(-...) · W(.--) ↔ G(--.) · F(..-.) ↔ L(.-..)
            </p>
          </div>

          <div className="rounded-xl bg-emerald-50/60 border border-emerald-100 p-3.5 space-y-1.5">
            <p className="text-xs font-bold text-emerald-900">
              4. Pola Angka 0–9 (Selalu 5 Sinyal)
            </p>
            <p className="text-xs text-slate-600 leading-relaxed">
              Angka <strong>1–5</strong> diawali titik sebanyak angkanya (
              <span className="font-mono font-bold">1=.----</span> sampai{' '}
              <span className="font-mono font-bold">5=.....</span>). Angka <strong>6–0</strong>{' '}
              diawali garis lalu dilanjutkan titik (
              <span className="font-mono font-bold">6=-....</span> sampai{' '}
              <span className="font-mono font-bold">0=-----</span>).
            </p>
          </div>
        </div>
      </div>

      {/* Toggleable Kamus Hafalan A-Z & 0-9 */}
      <div className="pt-2 border-t border-slate-100">
        <button
          type="button"
          onClick={() => setShowTable((prev) => !prev)}
          className="w-full flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200/80 text-xs font-bold text-slate-800 transition-colors cursor-pointer"
        >
          <span>Lihat Kamus Cepat &amp; Kata Kunci Hafalan Morse (A–Z &amp; 0–9)</span>
          {showTable ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
        </button>

        {showTable && (
          <div className="mt-3 space-y-3">
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-2">
              {letters.map((ch) => (
                <div
                  key={ch}
                  className="rounded-xl border border-slate-200/80 bg-white px-2.5 py-2 flex flex-col items-center gap-1 text-center"
                >
                  <span className="text-sm font-black text-slate-900">{ch}</span>
                  <MorseVisualSymbols code={MORSE_CHARS[ch]} size="sm" />
                  <span className="text-[11px] font-mono font-bold text-slate-500">
                    {MORSE_CHARS[ch]}
                  </span>
                  <span className="text-[10px] text-teal-700 font-medium">
                    {MORSE_MNEMONICS[ch]}
                  </span>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
              {digits.map((d) => (
                <div
                  key={d}
                  className="rounded-xl border border-slate-200/80 bg-slate-50/70 px-2.5 py-2 flex flex-col items-center gap-1 text-center"
                >
                  <span className="text-sm font-black text-slate-900">{d}</span>
                  <MorseVisualSymbols code={MORSE_CHARS[d]} size="sm" />
                  <span className="text-[11px] font-mono font-bold text-slate-500">
                    {MORSE_CHARS[d]}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export const MorseTranslator: React.FC<TranslatorProps> = ({ initialInput = '' }) => {
  const [input, setInput] = useState(initialInput);

  useEffect(() => {
    if (initialInput) {
      setInput(initialInput);
    }
  }, [initialInput]);

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-5 space-y-4">
          <div className="space-y-2">
            <label
              htmlFor="morse-text-input"
              className="text-xs font-semibold text-slate-600 ml-1 block"
            >
              Teks Input
            </label>
            <div className="relative">
              <textarea
                id="morse-text-input"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Ketik teks untuk diterjemahkan ke sandi Morse..."
                rows={5}
                className="w-full bg-white border border-slate-200 rounded-2xl p-4 pr-12 focus:ring-2 focus:ring-teal-500/20 focus:border-teal-500 outline-none shadow-xs text-sm text-slate-900 placeholder:text-slate-400"
              />
              <button
                type="button"
                onClick={() => setInput('')}
                aria-label="Hapus teks input Morse"
                title="Hapus"
                className="absolute right-3 bottom-3 min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
              >
                <RefreshCw size={16} />
              </button>
            </div>
          </div>

          <div className="bg-gradient-to-br from-emerald-50 to-sky-50/70 p-5 rounded-2xl border border-teal-100">
            <h4 className="text-xs font-bold text-teal-900 mb-1.5">Panduan Cepat</h4>
            <p className="text-xs text-slate-600 leading-relaxed">
              Setiap huruf langsung ditampilkan lengkap dengan visual titik (●) dan garis (▬),
              beserta tombol <strong>Putar Bunyi</strong> untuk mendengar irama ketukan Morse secara
              langsung.
            </p>
          </div>
        </div>

        <div className="lg:col-span-7 space-y-2">
          <span className="text-xs font-semibold text-slate-600 ml-1 block">Hasil Morse</span>
          <MorseResultsDisplay text={input} />
        </div>
      </div>

      {/* Deskripsi Singkat Tentang Morse & Cara Menghafalnya */}
      <MorseGuideSection />
    </div>
  );
};

const SEMAFOR_COMPASS_DEGREES = [0, 45, 90, 135, 180, 225, 270, 315];

function assignSemaphoreArms(angleA: number, angleB: number): {
  leftAngle: number;
  rightAngle: number;
  leftCrosses: boolean;
  rightCrosses: boolean;
} {
  const isLeftSide = (deg: number) => deg === 225 || deg === 270 || deg === 315;
  const isRightSide = (deg: number) => deg === 45 || deg === 90 || deg === 135;

  // Both on viewer-left (e.g. H: 270/225, I: 315/225, O: 315/270)
  if (isLeftSide(angleA) && isLeftSide(angleB)) {
    const high = Math.max(angleA, angleB);
    const low = Math.min(angleA, angleB);
    return { leftAngle: high, rightAngle: low, leftCrosses: false, rightCrosses: true };
  }

  // Both on viewer-right (e.g. W: 45/90, Z: 90/135)
  if (isRightSide(angleA) && isRightSide(angleB)) {
    const high = Math.min(angleA, angleB);
    const low = Math.max(angleA, angleB);
    return { leftAngle: high, rightAngle: low, leftCrosses: true, rightCrosses: false };
  }

  // One on viewer-left, other vertical or viewer-right
  if (isLeftSide(angleA) && !isLeftSide(angleB)) {
    return { leftAngle: angleA, rightAngle: angleB, leftCrosses: false, rightCrosses: false };
  }
  if (isLeftSide(angleB) && !isLeftSide(angleA)) {
    return { leftAngle: angleB, rightAngle: angleA, leftCrosses: false, rightCrosses: false };
  }

  // One on viewer-right, other vertical
  if (isRightSide(angleA) && !isRightSide(angleB)) {
    return { leftAngle: angleB, rightAngle: angleA, leftCrosses: false, rightCrosses: false };
  }
  if (isRightSide(angleB) && !isRightSide(angleA)) {
    return { leftAngle: angleA, rightAngle: angleB, leftCrosses: false, rightCrosses: false };
  }

  // Both vertical (D: 0/180 or Space: 180/180)
  if (angleA === 0 && angleB === 180) {
    return { leftAngle: 180, rightAngle: 0, leftCrosses: false, rightCrosses: false };
  }
  if (angleA === 180 && angleB === 0) {
    return { leftAngle: 180, rightAngle: 0, leftCrosses: false, rightCrosses: false };
  }

  return { leftAngle: angleA, rightAngle: angleB, leftCrosses: false, rightCrosses: false };
}

function getFlagSideSign(angle: number, armSide: 'left' | 'right'): -1 | 1 {
  if (angle === 225 || angle === 270 || angle === 315) return -1;
  if (angle === 45 || angle === 90 || angle === 135) return 1;
  if (angle === 0) return armSide === 'left' ? -1 : 1;
  // For 180 deg, +x rotates to viewer-left (-x), -x rotates to viewer-right (+x)
  return armSide === 'left' ? 1 : -1;
}

const SemaphoreArm: React.FC<{
  pivotX: number;
  pivotY: number;
  angle: number;
  armSide: 'left' | 'right';
  isCrossing: boolean;
}> = ({ pivotX, pivotY, angle, armSide, isCrossing }) => {
  const flagSide = getFlagSideSign(angle, armSide);
  const armLen = isCrossing ? 42 : 38;
  const handY = pivotY - armLen;
  const stickBaseY = handY + 5;
  const stickTipY = handY - 38;
  const flagAttachY = handY - 9;
  const flagSize = 27;
  const flagOuterX = pivotX + flagSide * flagSize;

  return (
    <g transform={`rotate(${angle} ${pivotX} ${pivotY})`}>
      {/* Khaki-olive long sleeve */}
      <path
        d={`M ${pivotX - 5.2} ${pivotY + 2} L ${pivotX - 4.2} ${handY + 4} Q ${pivotX} ${handY + 1} ${pivotX + 4.2} ${handY + 4} L ${pivotX + 5.2} ${pivotY + 2} Z`}
        fill="#85834B"
        stroke="#27291A"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      {/* Sleeve cuff */}
      <rect
        x={pivotX - 4.4}
        y={handY + 1.5}
        width="8.8"
        height="3.2"
        rx="1.2"
        fill="#75733F"
        stroke="#27291A"
        strokeWidth="1.2"
      />

      {/* Wooden Flag Stick */}
      <line
        x1={pivotX}
        y1={stickBaseY}
        x2={pivotX}
        y2={stickTipY}
        stroke="#6B4F2B"
        strokeWidth="4.2"
        strokeLinecap="round"
      />
      <line
        x1={pivotX}
        y1={stickBaseY}
        x2={pivotX}
        y2={stickTipY}
        stroke="#E9CFA3"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      {/* Green stick tip cap */}
      <circle cx={pivotX} cy={stickTipY} r="2.2" fill="#008E46" stroke="#1B241E" strokeWidth="1" />

      {/* Hizbul Wathan Diagonal Green & Yellow Semaphore Flag (diagonal from ribbon knot to opposite corner) */}
      {/* Green triangle along the entire wooden stick */}
      <polygon
        points={`${pivotX},${flagAttachY} ${pivotX},${stickTipY + 1.5} ${flagOuterX},${stickTipY + 1.5}`}
        fill="#00994D"
      />
      {/* Bright Yellow triangle on the outer hanging edge */}
      <polygon
        points={`${pivotX},${flagAttachY} ${flagOuterX},${stickTipY + 1.5} ${flagOuterX},${flagAttachY}`}
        fill="#FFE100"
      />
      {/* Crisp flag border & subtle diagonal seam */}
      <polygon
        points={`${pivotX},${flagAttachY} ${pivotX},${stickTipY + 1.5} ${flagOuterX},${stickTipY + 1.5} ${flagOuterX},${flagAttachY}`}
        fill="none"
        stroke="#1C241E"
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
      {/* Small green tie ribbon at flag base */}
      <path
        d={`M ${pivotX - 2.5} ${flagAttachY + 1.5} Q ${pivotX} ${flagAttachY - 1.5} ${pivotX + 2.5} ${flagAttachY + 1.5} L ${pivotX + 1.5} ${flagAttachY + 4} L ${pivotX} ${flagAttachY + 2} L ${pivotX - 1.5} ${flagAttachY + 4} Z`}
        fill="#15803D"
        stroke="#143520"
        strokeWidth="0.9"
        strokeLinejoin="round"
      />

      {/* Scout Hand gripping stick */}
      <circle
        cx={pivotX}
        cy={handY}
        r="4.2"
        fill="#F8D2B5"
        stroke="#27291A"
        strokeWidth="1.3"
      />
    </g>
  );
};

const PanduHwSemaforFigure: React.FC<{
  angles: [number, number];
  ariaLabel: string;
  isSpace: boolean;
}> = ({ angles, ariaLabel, isSpace }) => {
  const { leftAngle, rightAngle, leftCrosses, rightCrosses } = assignSemaphoreArms(
    angles[0],
    angles[1]
  );

  // Subtle natural separation for rest/space position (180, 180) so both flags are visible
  const renderLeftAngle = isSpace ? 186 : leftAngle;
  const renderRightAngle = isSpace ? 174 : rightAngle;

  // Pivot coordinates at left & right shoulders (slightly shifted inward when arm crosses chest)
  const leftPivotX = leftCrosses ? 115 : 107;
  const rightPivotX = rightCrosses ? 125 : 133;
  const shoulderPivotY = 113;

  return (
    <svg
      viewBox="0 0 240 240"
      className="w-full h-full overflow-visible select-none"
      role="img"
      aria-label={ariaLabel}
    >
      {/* Compass Outer Dashed Ring & Degree Ticks */}
      <circle
        cx="120"
        cy="120"
        r="92"
        fill="#ffffff"
        stroke="#cbd5e1"
        strokeWidth="1.2"
        strokeDasharray="3.5 3.5"
      />

      {SEMAFOR_COMPASS_DEGREES.map((deg) => {
        const rad = ((deg - 90) * Math.PI) / 180;
        const innerR = 88;
        const outerR = 95;
        const labelR = 107;
        const x1 = 120 + innerR * Math.cos(rad);
        const y1 = 120 + innerR * Math.sin(rad);
        const x2 = 120 + outerR * Math.cos(rad);
        const y2 = 120 + outerR * Math.sin(rad);
        const lx = 120 + labelR * Math.cos(rad);
        const ly = 120 + labelR * Math.sin(rad);

        return (
          <g key={deg}>
            <line
              x1={x1}
              y1={y1}
              x2={x2}
              y2={y2}
              stroke="#94a3b8"
              strokeWidth="1.2"
              strokeLinecap="round"
            />
            <text
              x={lx}
              y={ly}
              textAnchor="middle"
              dominantBaseline="central"
              fontSize="8.5"
              fontWeight="700"
              fill="#64748b"
              fontFamily="system-ui, -apple-system, sans-serif"
            >
              {deg}°
            </text>
          </g>
        );
      })}

      {/* Subtle floor shadow beneath shoes */}
      <ellipse cx="120" cy="189" rx="22" ry="4" fill="#e2e8f0" />

      {/* Non-crossing arm(s) behind hijab front cape if needed, or clean shoulder layer */}
      {!leftCrosses && (
        <SemaphoreArm
          pivotX={leftPivotX}
          pivotY={shoulderPivotY}
          angle={renderLeftAngle}
          armSide="left"
          isCrossing={false}
        />
      )}
      {!rightCrosses && (
        <SemaphoreArm
          pivotX={rightPivotX}
          pivotY={shoulderPivotY}
          angle={renderRightAngle}
          armSide="right"
          isCrossing={false}
        />
      )}

      {/* === PANDU PUTRI HIZBUL WATHAN CHARACTER (ATTACHMENT 3) === */}
      {/* Black/Dark Charcoal Shoes */}
      <path
        d="M 105 182 L 118 182 L 118 187.5 Q 118 190 112 190 L 106 190 Q 103 190 103.5 186.5 Z"
        fill="#272C36"
        stroke="#111827"
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
      <path
        d="M 122 182 L 135 182 L 136.5 186.5 Q 137 190 134 190 L 128 190 Q 122 190 122 187.5 Z"
        fill="#272C36"
        stroke="#111827"
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
      <line x1="106" y1="186" x2="115" y2="186" stroke="#475569" strokeWidth="1" strokeLinecap="round" />
      <line x1="125" y1="186" x2="134" y2="186" stroke="#475569" strokeWidth="1" strokeLinecap="round" />

      {/* Dark Navy Cargo Trousers */}
      <path
        d="M 107 143 L 133 143 L 134 183 L 122 183 L 120 156 L 118 183 L 106 183 Z"
        fill="#1E294B"
        stroke="#111827"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      {/* Left & Right Side Cargo Pockets */}
      <path
        d="M 106.5 147 L 103.5 148.5 L 103.5 159.5 L 106.5 160.5 Z"
        fill="#182240"
        stroke="#111827"
        strokeWidth="1.3"
        strokeLinejoin="round"
      />
      <path
        d="M 133.5 147 L 136.5 148.5 L 136.5 159.5 L 133.5 160.5 Z"
        fill="#182240"
        stroke="#111827"
        strokeWidth="1.3"
        strokeLinejoin="round"
      />
      {/* Center leg crease */}
      <line x1="120" y1="144" x2="120" y2="156" stroke="#111827" strokeWidth="1.2" />

      {/* Khaki-Olive HW Tunic / Uniform Body */}
      <path
        d="M 106 111 L 134 111 L 136.5 144 Q 120 146.5 103.5 144 Z"
        fill="#85834B"
        stroke="#27291A"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      {/* Center button line */}
      <line x1="120" y1="126" x2="120" y2="145" stroke="#4A4929" strokeWidth="1.1" />
      <circle cx="120" cy="139" r="1.1" fill="#4A4929" />

      {/* Two Front Tunic Flap Pockets */}
      <g>
        <rect
          x="106.5"
          y="129"
          width="10.5"
          height="10.5"
          rx="2"
          fill="#7C7A45"
          stroke="#27291A"
          strokeWidth="1.2"
        />
        <path
          d="M 106.5 131.5 L 111.75 133.8 L 117 131.5"
          fill="none"
          stroke="#27291A"
          strokeWidth="1.1"
        />
        <circle cx="111.75" cy="132" r="0.85" fill="#27291A" />

        <rect
          x="123"
          y="129"
          width="10.5"
          height="10.5"
          rx="2"
          fill="#7C7A45"
          stroke="#27291A"
          strokeWidth="1.2"
        />
        <path
          d="M 123 131.5 L 128.25 133.8 L 133.5 131.5"
          fill="none"
          stroke="#27291A"
          strokeWidth="1.1"
        />
        <circle cx="128.25" cy="132" r="0.85" fill="#27291A" />
      </g>

      {/* Khaki-Olive Hijab Shoulder Cape (Pointed Front Drape) */}
      <path
        d="M 107 104 Q 100 107 98 115 L 114 130 L 120 134 L 126 130 L 142 115 Q 140 107 133 104 Z"
        fill="#8E8C52"
        stroke="#27291A"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      {/* Hijab Head Hood */}
      <path
        d="M 106.5 92 C 106.5 76, 133.5 76, 133.5 92 C 133.5 101, 130 106, 120 106 C 110 106, 106.5 101, 106.5 92 Z"
        fill="#85834B"
        stroke="#27291A"
        strokeWidth="1.5"
      />
      {/* Inner Hijab Shadow */}
      <ellipse cx="120" cy="93.5" rx="10.8" ry="11.2" fill="#6F6D3C" stroke="#27291A" strokeWidth="1.2" />

      {/* Smiling Scout Face */}
      <ellipse cx="120" cy="94" rx="9.2" ry="9.8" fill="#FBD8BC" stroke="#3F2E21" strokeWidth="1.1" />
      {/* Eyebrows */}
      <path d="M 114 90.2 Q 116 89 118 90" fill="none" stroke="#1E1B18" strokeWidth="1.1" strokeLinecap="round" />
      <path d="M 122 90 Q 124 89 126 90.2" fill="none" stroke="#1E1B18" strokeWidth="1.1" strokeLinecap="round" />
      {/* Eyes */}
      <circle cx="116.2" cy="92.8" r="1.25" fill="#18181B" />
      <circle cx="123.8" cy="92.8" r="1.25" fill="#18181B" />
      {/* Subtle rosy cheeks */}
      <ellipse cx="114.3" cy="95.4" rx="1.6" ry="0.9" fill="#F9A8A8" fillOpacity="0.5" />
      <ellipse cx="125.7" cy="95.4" rx="1.6" ry="0.9" fill="#F9A8A8" fillOpacity="0.5" />
      {/* Gentle smile */}
      <path d="M 117.2 97.6 Q 120 99.8 122.8 97.6" fill="none" stroke="#8C4A3B" strokeWidth="1.2" strokeLinecap="round" />

      {/* Green-and-White Striped HW Kacu / Hasduk Neckerchief */}
      {/* Collar Wrap */}
      <path
        d="M 109.5 104.5 Q 120 111.5 130.5 104.5 L 128 108.5 Q 120 113 112 108.5 Z"
        fill="#008E46"
        stroke="#18291E"
        strokeWidth="1.1"
        strokeLinejoin="round"
      />
      <path
        d="M 112 106.2 Q 120 110.8 128 106.2"
        fill="none"
        stroke="#FFFFFF"
        strokeWidth="1.4"
        strokeDasharray="2.5 2.5"
      />
      {/* Left & Right Striped Tails */}
      <path
        d="M 118.2 110 L 114.2 135 L 116.8 139 L 119.5 134.5 L 120 110 Z"
        fill="#008E46"
        stroke="#18291E"
        strokeWidth="1.1"
        strokeLinejoin="round"
      />
      <path
        d="M 120 110 L 120.5 134.5 L 123.2 139 L 125.8 135 L 121.8 110 Z"
        fill="#008E46"
        stroke="#18291E"
        strokeWidth="1.1"
        strokeLinejoin="round"
      />
      {/* White diagonal stripes on Kacu tails */}
      <line x1="117.2" y1="115" x2="119.3" y2="117.5" stroke="#FFFFFF" strokeWidth="1.7" />
      <line x1="116.3" y1="121.5" x2="119.2" y2="124.5" stroke="#FFFFFF" strokeWidth="1.7" />
      <line x1="115.4" y1="128.5" x2="119.1" y2="131.5" stroke="#FFFFFF" strokeWidth="1.7" />
      <line x1="120.7" y1="117.5" x2="122.8" y2="115" stroke="#FFFFFF" strokeWidth="1.7" />
      <line x1="120.8" y1="124.5" x2="123.7" y2="121.5" stroke="#FFFFFF" strokeWidth="1.7" />
      <line x1="120.9" y1="131.5" x2="124.6" y2="128.5" stroke="#FFFFFF" strokeWidth="1.7" />

      {/* Golden Ring Kacu + Cute Pink-Purple Flower Pin */}
      <rect
        x="117.3"
        y="107.2"
        width="5.4"
        height="3.4"
        rx="1.5"
        fill="#FACC15"
        stroke="#854D0E"
        strokeWidth="1"
      />
      <g transform="translate(124.8, 109.2)">
        <circle cx="0" cy="-1.6" r="1.2" fill="#E879F9" />
        <circle cx="1.5" cy="-0.3" r="1.2" fill="#E879F9" />
        <circle cx="0.9" cy="1.4" r="1.2" fill="#E879F9" />
        <circle cx="-0.9" cy="1.4" r="1.2" fill="#E879F9" />
        <circle cx="-1.5" cy="-0.3" r="1.2" fill="#E879F9" />
        <circle cx="0" cy="0" r="0.9" fill="#FDE047" />
      </g>

      {/* Crossing arm(s) rendered neatly in front of torso */}
      {leftCrosses && (
        <SemaphoreArm
          pivotX={leftPivotX}
          pivotY={shoulderPivotY}
          angle={renderLeftAngle}
          armSide="left"
          isCrossing={true}
        />
      )}
      {rightCrosses && (
        <SemaphoreArm
          pivotX={rightPivotX}
          pivotY={shoulderPivotY}
          angle={renderRightAngle}
          armSide="right"
          isCrossing={true}
        />
      )}
    </svg>
  );
};

export const SemaforResultsGrid: React.FC<{ text: string }> = ({ text }) => {
  const chars: string[] = Array.from<string>(text).filter((ch) => ch !== '\r' && ch !== '\n');

  return (
    <div className="w-full bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 shadow-xs space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
        <span className="text-xs font-semibold text-slate-500">
          Menampilkan seluruh karakter secara langsung
        </span>
        <span className="text-xs font-bold text-teal-700 bg-teal-50 border border-teal-100 px-2.5 py-1 rounded-lg tabular-nums">
          {chars.length} Karakter
        </span>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-3 gap-3 sm:gap-4">
        {chars.map((rawChar, idx) => {
          const upper = rawChar.toUpperCase();
          const isSpace = rawChar === ' ';
          const hasMapping = Object.prototype.hasOwnProperty.call(SEMAFOR_ANGLES, upper);
          const angles: [number, number] = hasMapping ? SEMAFOR_ANGLES[upper] : [180, 180];
          const { leftAngle, rightAngle } = assignSemaphoreArms(angles[0], angles[1]);

          return (
            <div
              key={`${idx}-${upper}`}
              className={`rounded-2xl border overflow-hidden flex flex-col justify-between transition-colors ${
                isSpace
                  ? 'bg-slate-50/70 border-dashed border-slate-200'
                  : 'bg-white border-slate-200/90 hover:border-emerald-300 shadow-2xs'
              }`}
            >
              <div className="px-3 pt-2.5 flex items-center justify-between text-[10px] font-bold text-slate-400 tabular-nums">
                <span>#{idx + 1}</span>
                {isSpace ? (
                  <span className="text-slate-400 uppercase tracking-wider">Spasi</span>
                ) : !hasMapping ? (
                  <span className="text-amber-600">Simbol</span>
                ) : null}
              </div>

              <div className="px-2 py-1 flex items-center justify-center">
                <div className="w-36 h-36 sm:w-40 sm:h-40 shrink-0">
                  <PanduHwSemaforFigure
                    angles={angles}
                    isSpace={isSpace}
                    ariaLabel={
                      isSpace
                        ? 'Posisi istirahat spasi semafor Pandu HW'
                        : `Semafor Pandu HW huruf ${upper}`
                    }
                  />
                </div>
              </div>

              <div className="border-t border-slate-100 text-[11px] divide-y divide-slate-100">
                <div className="px-3 py-1 flex items-center justify-between text-slate-500">
                  <span>Tangan Kiri</span>
                  <span className="font-bold text-slate-800 tabular-nums">{leftAngle}°</span>
                </div>
                <div className="px-3 py-1 flex items-center justify-between text-slate-500">
                  <span>Tangan Kanan</span>
                  <span className="font-bold text-slate-800 tabular-nums">{rightAngle}°</span>
                </div>
                <div className="bg-slate-50/90 py-1.5 text-center">
                  <span className="text-xl sm:text-2xl font-black text-teal-800 leading-none tracking-tight">
                    {isSpace ? '␣' : upper}
                  </span>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export const SemaforTranslator: React.FC<TranslatorProps> = ({ initialInput = '' }) => {
  const [input, setInput] = useState(initialInput);

  useEffect(() => {
    if (initialInput) {
      setInput(initialInput);
    }
  }, [initialInput]);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      <div className="lg:col-span-5 space-y-4">
        <div className="space-y-2">
          <label
            htmlFor="semafor-text-input"
            className="text-xs font-semibold text-slate-600 ml-1 block"
          >
            Teks Input
          </label>
          <div className="relative">
            <textarea
              id="semafor-text-input"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ketik teks untuk melihat posisi bendera Semafor..."
              rows={5}
              className="w-full bg-white border border-slate-200 rounded-2xl p-4 pr-12 focus:ring-2 focus:ring-teal-500/20 focus:border-teal-500 outline-none shadow-xs text-sm text-slate-900 placeholder:text-slate-400"
            />
            <button
              type="button"
              onClick={() => setInput('')}
              aria-label="Hapus teks input Semafor"
              title="Hapus"
              className="absolute right-3 bottom-3 min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
            >
              <RefreshCw size={16} />
            </button>
          </div>
        </div>

        <div className="bg-gradient-to-br from-emerald-50 to-sky-50/70 p-5 rounded-2xl border border-teal-100">
          <h4 className="text-xs font-bold text-teal-900 mb-1.5">Panduan Cepat</h4>
          <p className="text-xs text-slate-600 leading-relaxed">
            Semafor menggunakan posisi kedua lengan dengan bendera untuk menyampaikan karakter.
            Seluruh visualisasi posisi bendera untuk setiap karakter langsung tampil bersamaan di panel hasil.
          </p>
        </div>
      </div>

      <div className="lg:col-span-7 space-y-2">
        <span className="text-xs font-semibold text-slate-600 ml-1 block">Hasil Semafor</span>
        {input.length > 0 ? (
          <SemaforResultsGrid text={input} />
        ) : (
          <div className="w-full bg-gradient-to-br from-slate-900 via-teal-950 to-sky-950 text-white rounded-2xl p-6 sm:p-8 shadow-lg min-h-[220px] flex items-center justify-center">
            <span className="opacity-55 italic text-sm text-center">
              Ketik teks di panel kiri untuk melihat visualisasi bendera Semafor...
            </span>
          </div>
        )}
      </div>
    </div>
  );
};
