import React, { useState, useEffect } from 'react';
import { RefreshCw, Copy, Check } from 'lucide-react';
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

export const MorseTranslator: React.FC<TranslatorProps> = ({ initialInput = '' }) => {
  const [input, setInput] = useState(initialInput);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (initialInput) {
      setInput(initialInput);
    }
  }, [initialInput]);

  const output = convertToMorse(input);

  const handleCopy = async () => {
    if (!output) return;
    await copyToClipboard(output);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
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
            Gunakan spasi untuk memisahkan karakter dan garis miring (/) untuk memisahkan kata.
            Titik (.) melambangkan bunyi pendek, Garis (-) melambangkan bunyi panjang.
          </p>
        </div>
      </div>

      <div className="lg:col-span-7 space-y-2">
        <span className="text-xs font-semibold text-slate-600 ml-1 block">Hasil Morse</span>
        <div className="relative">
          <div className="w-full bg-gradient-to-br from-slate-900 via-teal-950 to-sky-950 text-white rounded-2xl p-6 sm:p-8 shadow-lg min-h-[220px] font-mono text-base sm:text-lg break-all leading-relaxed tracking-widest relative overflow-hidden">
            {output || (
              <span className="opacity-50 italic font-sans text-sm tracking-normal">
                Hasil sandi Morse akan muncul di sini...
              </span>
            )}
          </div>
          {output && (
            <button
              type="button"
              onClick={handleCopy}
              aria-label="Salin hasil Morse"
              title="Salin Hasil"
              className="absolute right-4 bottom-4 min-w-[44px] min-h-[44px] flex items-center justify-center bg-white/15 hover:bg-white/25 rounded-xl text-white transition-all backdrop-blur-sm cursor-pointer"
            >
              {copied ? <Check size={18} className="text-emerald-400" /> : <Copy size={18} />}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

const SEMAFOR_COMPASS_ANGLES = [0, 45, 90, 135];

export const SemaforResultsGrid: React.FC<{ text: string }> = ({ text }) => {
  const chars: string[] = Array.from<string>(text).filter((ch) => ch !== '\r' && ch !== '\n');

  return (
    <div className="w-full bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 shadow-xs space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
        <span className="text-xs font-semibold text-slate-500">
          Menampilkan seluruh karakter secara langsung
        </span>
        <span className="text-xs font-bold text-teal-700 bg-teal-50 border border-teal-100 px-2.5 py-1 rounded-lg tabular-nums">
          {chars.length} Karakter
        </span>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3 sm:gap-4">
        {chars.map((rawChar, idx) => {
          const upper = rawChar.toUpperCase();
          const isSpace = rawChar === ' ';
          const hasMapping = Object.prototype.hasOwnProperty.call(SEMAFOR_ANGLES, upper);
          const angles = hasMapping ? SEMAFOR_ANGLES[upper] : [180, 180];
          const gradId = `semafor-flag-grad-${idx}`;

          return (
            <div
              key={`${idx}-${upper}`}
              className={`rounded-2xl border p-3 flex flex-col items-center justify-between gap-2.5 transition-colors ${
                isSpace
                  ? 'bg-slate-50/70 border-dashed border-slate-200'
                  : 'bg-slate-50/40 border-slate-200/80 hover:border-teal-300 hover:bg-teal-50/20'
              }`}
            >
              <div className="w-full flex items-center justify-between text-[10px] font-bold text-slate-400 tabular-nums">
                <span>#{idx + 1}</span>
                {isSpace ? (
                  <span className="text-slate-400 uppercase tracking-wider">Spasi</span>
                ) : !hasMapping ? (
                  <span className="text-amber-600">Simbol</span>
                ) : null}
              </div>

              <div className="w-28 h-28 sm:w-32 sm:h-32 shrink-0">
                <svg
                  viewBox="0 0 224 224"
                  className="w-full h-full overflow-visible"
                  role="img"
                  aria-label={isSpace ? 'Posisi istirahat spasi semafor' : `Semafor huruf ${upper}`}
                >
                  <defs>
                    <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
                      <stop offset="0%" stopColor="#ef4444" />
                      <stop offset="100%" stopColor="#facc15" />
                    </linearGradient>
                  </defs>

                  {/* Circular Background */}
                  <circle
                    cx="112"
                    cy="112"
                    r="109"
                    fill="#f8fafc"
                    stroke="#e2e8f0"
                    strokeWidth="2"
                  />

                  {/* Compass Guide Lines */}
                  {SEMAFOR_COMPASS_ANGLES.map((angle) => (
                    <line
                      key={angle}
                      x1="3"
                      y1="112"
                      x2="221"
                      y2="112"
                      stroke="#e2e8f0"
                      strokeOpacity="0.7"
                      strokeWidth="1.2"
                      transform={`rotate(${angle} 112 112)`}
                    />
                  ))}

                  {/* Person Body */}
                  <rect x="104" y="28" width="16" height="96" rx="8" fill="#cbd5e1" />

                  {/* Person Head */}
                  <circle
                    cx="112"
                    cy="60"
                    r="18"
                    fill="#94a3b8"
                    stroke="#ffffff"
                    strokeWidth="4"
                  />

                  {/* Left Arm & Flag */}
                  <g transform={`rotate(${angles[0]} 112 120)`}>
                    <rect x="108" y="24" width="8" height="96" rx="4" fill="#94a3b8" />
                    <rect
                      x="88"
                      y="24"
                      width="48"
                      height="48"
                      rx="4"
                      fill={`url(#${gradId})`}
                      stroke="#ffffff"
                      strokeWidth="2"
                    />
                  </g>

                  {/* Right Arm & Flag */}
                  <g transform={`rotate(${angles[1]} 112 120)`}>
                    <rect x="108" y="24" width="8" height="96" rx="4" fill="#94a3b8" />
                    <rect
                      x="88"
                      y="24"
                      width="48"
                      height="48"
                      rx="4"
                      fill={`url(#${gradId})`}
                      stroke="#ffffff"
                      strokeWidth="2"
                    />
                  </g>
                </svg>
              </div>

              <span className="text-2xl sm:text-3xl font-black text-teal-700 leading-none tracking-tight">
                {isSpace ? '␣' : upper}
              </span>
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
