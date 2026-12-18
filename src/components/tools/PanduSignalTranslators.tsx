import React, { useState, useEffect } from 'react';
import { motion } from 'motion/react';
import { RefreshCw, Copy, Check, ChevronLeft, ChevronRight } from 'lucide-react';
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

export const SemaforTranslator: React.FC<TranslatorProps> = ({ initialInput = '' }) => {
  const [input, setInput] = useState(initialInput);
  const [activeIndex, setActiveIndex] = useState(0);

  useEffect(() => {
    if (initialInput) {
      setInput(initialInput);
      setActiveIndex(0);
    }
  }, [initialInput]);

  useEffect(() => {
    setActiveIndex(0);
  }, [input]);

  const safeIndex = input.length > 0 ? Math.min(activeIndex, input.length - 1) : 0;
  const activeChar = input[safeIndex]?.toUpperCase() || '';
  const angles = SEMAFOR_ANGLES[activeChar] ?? [180, 180];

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
            Gunakan navigasi di panel kanan untuk melihat visualisasi setiap karakter.
          </p>
        </div>
      </div>

      <div className="lg:col-span-7 space-y-2">
        <span className="text-xs font-semibold text-slate-600 ml-1 block">Hasil Semafor</span>
        {input.length > 0 ? (
          <div className="w-full bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 shadow-xs flex flex-col items-center gap-6">
            {/* Semafor Visualizer */}
            <div className="relative w-56 h-56 bg-slate-50/80 rounded-full flex items-center justify-center border border-slate-200">
              {/* Compass Guide */}
              {[0, 45, 90, 135, 180, 225, 270, 315].map((angle) => (
                <div
                  key={angle}
                  className="absolute w-full h-px bg-slate-200/60"
                  style={{ transform: `rotate(${angle}deg)` }}
                />
              ))}

              <div className="relative w-full h-full flex items-center justify-center">
                {/* Person Body */}
                <div className="w-4 h-24 bg-slate-300 rounded-lg absolute bottom-[50%] mb-[-12px] z-10" />
                <div className="w-10 h-10 bg-slate-400 rounded-full absolute top-[18%] z-10 border-4 border-white shadow-sm" />

                {/* Left Arm */}
                <motion.div
                  className="absolute w-2 h-24 bg-slate-400 origin-bottom bottom-[50%] mb-[-8px] z-20 rounded-full"
                  initial={{ rotate: 180 }}
                  animate={{ rotate: angles[0] }}
                  transition={{ type: 'spring', stiffness: 80, damping: 15 }}
                >
                  <div className="absolute top-0 w-12 h-12 bg-gradient-to-br from-red-500 to-yellow-400 rounded-sm -left-5 border border-white shadow-sm" />
                </motion.div>

                {/* Right Arm */}
                <motion.div
                  className="absolute w-2 h-24 bg-slate-400 origin-bottom bottom-[50%] mb-[-8px] z-20 rounded-full"
                  initial={{ rotate: 180 }}
                  animate={{ rotate: angles[1] }}
                  transition={{ type: 'spring', stiffness: 80, damping: 15 }}
                >
                  <div className="absolute top-0 w-12 h-12 bg-gradient-to-br from-red-500 to-yellow-400 rounded-sm -left-5 border border-white shadow-sm" />
                </motion.div>
              </div>
            </div>

            <div className="flex flex-col items-center gap-4 w-full">
              <div className="flex items-center gap-6">
                <span className="text-6xl font-black text-teal-700 drop-shadow-sm">
                  {activeChar === ' ' ? '␣' : activeChar}
                </span>
              </div>

              <div className="flex items-center justify-between w-full max-w-xs bg-slate-50 p-2 rounded-2xl border border-slate-200">
                <button
                  type="button"
                  disabled={safeIndex === 0}
                  onClick={() => setActiveIndex(Math.max(0, safeIndex - 1))}
                  aria-label="Karakter sebelumnya"
                  className="min-w-[44px] min-h-[44px] flex items-center justify-center bg-white shadow-xs rounded-xl text-slate-600 disabled:opacity-30 hover:text-teal-700 transition-all cursor-pointer disabled:cursor-not-allowed"
                >
                  <ChevronLeft size={20} />
                </button>

                <div className="flex flex-col items-center">
                  <span className="text-[11px] font-semibold text-slate-500">Karakter</span>
                  <span className="text-sm font-bold text-slate-800 tabular-nums">
                    {safeIndex + 1} / {input.length}
                  </span>
                </div>

                <button
                  type="button"
                  disabled={safeIndex === input.length - 1}
                  onClick={() => setActiveIndex(Math.min(input.length - 1, safeIndex + 1))}
                  aria-label="Karakter berikutnya"
                  className="min-w-[44px] min-h-[44px] flex items-center justify-center bg-teal-600 shadow-xs rounded-xl text-white disabled:opacity-30 hover:bg-teal-700 transition-all cursor-pointer disabled:cursor-not-allowed"
                >
                  <ChevronRight size={20} />
                </button>
              </div>
            </div>
          </div>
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
