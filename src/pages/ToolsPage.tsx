import React, { useState, useEffect } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { Zap, Share2, RefreshCw, Copy, Check, ArrowLeft, Languages, ArrowLeftRight } from 'lucide-react';
import { cn, copyToClipboard } from '../lib/utils';
import { GoogleGenAI } from "@google/genai";
import {
  MorseGuideSection,
  MorseResultsDisplay,
  SemaforResultsGrid
} from '../components/tools/PanduSignalTranslators';

let ai: GoogleGenAI | null = null;
const model = "gemini-3.5-flash";

const getAi = () => {
  if (!ai) {
    const key = typeof process !== 'undefined' && process.env ? process.env.GEMINI_API_KEY : (import.meta.env.VITE_GEMINI_API_KEY || '');
    if (!key || key === 'null') {
      console.warn('Gemini API Key is missing. Translation feature will be disabled.');
      return null;
    }
    ai = new GoogleGenAI({ apiKey: key });
  }
  return ai;
};

const MORSE_CODE: Record<string, string> = {
  'A': '.-', 'B': '-...', 'C': '-.-.', 'D': '-..', 'E': '.', 'F': '..-.',
  'G': '--.', 'H': '....', 'I': '..', 'J': '.---', 'K': '-.-', 'L': '.-..',
  'M': '--', 'N': '-.', 'O': '---', 'P': '.--.', 'Q': '--.-', 'R': '.-.',
  'S': '...', 'T': '-', 'U': '..-', 'V': '...-', 'W': '.--', 'X': '-..-',
  'Y': '-.--', 'Z': '--..', '1': '.----', '2': '..---', '3': '...--'
};

const SEMAFOR_ANGLES: Record<string, [number, number]> = {
  'A': [180, 225], 'B': [180, 270], 'C': [180, 315], 'D': [180, 0],
  'E': [45, 180], 'F': [90, 180], 'G': [135, 180],
  'H': [225, 270], 'I': [225, 315], 'J': [0, 90], 
  'K': [0, 225], 'L': [45, 225], 'M': [90, 225], 'N': [135, 225],
  'O': [315, 270], 'P': [0, 270], 'Q': [45, 270], 'R': [90, 270],
  'S': [135, 270], 'T': [0, 315], 'U': [45, 315], 'V': [135, 0],
  'W': [45, 90], 'X': [135, 315], 'Y': [90, 315], 'Z': [90, 135],
  ' ': [180, 180]
};

export default function ToolsPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const type = searchParams.get('type') || 'morse';
  
  const [input, setInput] = useState('');
  const [output, setOutput] = useState('');
  const [copied, setCopied] = useState(false);
  const [loading, setLoading] = useState(false);

  // Translation State
  const [sourceLang, setSourceLang] = useState('Indonesian');
  const [targetLang, setTargetLang] = useState('English');

  const languages = [
    { name: 'Indonesian', code: 'id' },
    { name: 'English', code: 'en' },
    { name: 'Arabic', code: 'ar' },
    { name: 'Japanese', code: 'ja' },
    { name: 'Korean', code: 'ko' },
    { name: 'Mandarin', code: 'zh' },
    { name: 'French', code: 'fr' },
    { name: 'German', code: 'de' },
  ];

  // Morse Logic
  const convertToMorse = (text: string) => {
    const chars: Record<string, string> = {
        'A': '.-', 'B': '-...', 'C': '-.-.', 'D': '-..', 'E': '.', 'F': '..-.',
        'G': '--.', 'H': '....', 'I': '..', 'J': '.---', 'K': '-.-', 'L': '.-..',
        'M': '--', 'N': '-.', 'O': '---', 'P': '.--.', 'Q': '--.-', 'R': '.-.',
        'S': '...', 'T': '-', 'U': '..-', 'V': '...-', 'W': '.--', 'X': '-..-',
        'Y': '-.--', 'Z': '--..', '0': '-----', '1': '.----', '2': '..---',
        '3': '...--', '4': '....-', '5': '.....', '6': '-....', '7': '--...',
        '8': '---..', '9': '----.', ' ': '/'
    };
    return text.toUpperCase().split('').map(c => chars[c] || '').join(' ');
  };

  useEffect(() => {
    if (type === 'morse') {
      setOutput(convertToMorse(input));
    } else if (type === 'semafor') {
      setOutput(input.toUpperCase());
    }
  }, [input, type]);

  const handleTranslate = async () => {
    if (!input.trim()) return;
    const aiClient = getAi();
    if (!aiClient) {
      setOutput('Fitur terjemahan tidak tersedia karena konfigurasi AI belum diatur.');
      return;
    }

    setLoading(true);
    try {
      const response = await aiClient.models.generateContent({
        model: model,
        contents: `Translate the following text from ${sourceLang} to ${targetLang}. Only provide the translated text. Original text: "${input}"`
      });
      setOutput(response.text || '');
    } catch (error) {
      console.error('Translation error:', error);
      setOutput('Terjadi kesalahan saat menerjemahkan.');
    } finally {
      setLoading(false);
    }
  };

  const handleSwap = () => {
    setSourceLang(targetLang);
    setTargetLang(sourceLang);
    if (output) {
      setInput(output);
      setOutput('');
    }
  };

  const handleCopy = async () => {
    await copyToClipboard(output);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="space-y-6 pb-20">
      {/* Horizontal Header Banner */}
      <div className="bg-gradient-to-r from-emerald-700 via-teal-600 to-sky-600 text-white p-6 rounded-3xl shadow-lg shadow-teal-600/15">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <button 
              onClick={() => navigate('/')} 
              className="w-10 h-10 bg-white/15 hover:bg-white/25 border border-white/20 rounded-xl flex items-center justify-center text-white transition-colors shrink-0 cursor-pointer"
              aria-label="Kembali"
            >
              <ArrowLeft size={20} />
            </button>
            <div className="p-2.5 bg-white/15 rounded-2xl text-white shrink-0">
              {type === 'morse' && <Zap size={24} />}
              {type === 'semafor' && <Share2 size={24} />}
              {type === 'translate' && <Languages size={24} />}
            </div>
            <div>
              <h2 className="text-xl sm:text-2xl font-display font-bold text-white capitalize">
                {type === 'morse' ? 'Translate Morse' : type === 'semafor' ? 'Translate Semafora' : 'Translate Bahasa'}
              </h2>
              <p className="text-xs text-emerald-50/90">Perangkat kepanduan interaktif Hizbul Wathan</p>
            </div>
          </div>

          <div className="flex items-center gap-2 bg-white/15 p-1.5 rounded-2xl border border-white/20 self-start md:self-center">
            {[
              { id: 'morse', label: 'Morse' },
              { id: 'semafor', label: 'Semafor' },
              { id: 'translate', label: 'Bahasa' },
            ].map((mode) => (
              <button
                key={mode.id}
                type="button"
                onClick={() => navigate(`/tools?type=${mode.id}`)}
                className={cn(
                  'px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer',
                  type === mode.id
                    ? 'bg-white text-teal-800 shadow-sm'
                    : 'text-white/85 hover:bg-white/15'
                )}
              >
                {mode.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Horizontal 2-Column Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-5 space-y-4">
          {type === 'translate' && (
            <div className="flex items-center gap-2 bg-white p-2.5 rounded-2xl border border-slate-200 shadow-xs">
              <select 
                value={sourceLang || 'Indonesian'}
                onChange={(e) => setSourceLang(e.target.value)}
                className="flex-1 bg-transparent border-none text-xs font-bold text-teal-700 focus:ring-0 cursor-pointer px-2"
              >
                {languages.map(lang => (
                  <option key={lang.code} value={lang.name}>{lang.name}</option>
                ))}
              </select>
              <button 
                onClick={handleSwap}
                className="p-2 text-slate-400 hover:text-teal-700 transition-colors cursor-pointer"
                title="Tukar Bahasa"
              >
                <ArrowLeftRight size={14} />
              </button>
              <select 
                value={targetLang || 'Arabic'}
                onChange={(e) => setTargetLang(e.target.value)}
                className="flex-1 bg-transparent border-none text-xs font-bold text-teal-700 focus:ring-0 cursor-pointer text-right px-2"
              >
                {languages.map(lang => (
                  <option key={lang.code} value={lang.name}>{lang.name}</option>
                ))}
              </select>
            </div>
          )}

          <div className="space-y-2">
            <label className="text-xs font-bold text-slate-500 uppercase tracking-widest ml-1">Teks Input</label>
            <div className="relative">
              <textarea 
                value={input || ''}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Ketik sesuatu di sini..."
                rows={5}
                className="w-full bg-white border border-slate-200 rounded-3xl p-5 focus:ring-2 focus:ring-teal-500/20 focus:border-teal-500 outline-none shadow-xs text-sm"
              />
              <button 
                onClick={() => setInput('')}
                className="absolute right-4 bottom-4 p-2 text-slate-300 hover:text-slate-600 transition-colors cursor-pointer"
                title="Hapus"
              >
                <RefreshCw size={16} />
              </button>
            </div>
          </div>

          {type === 'translate' && (
            <button 
              onClick={handleTranslate}
              disabled={loading || !input.trim()}
              className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-emerald-600 via-teal-600 to-sky-600 text-white font-black text-xs uppercase tracking-wider shadow-md hover:opacity-95 active:scale-[0.99] transition-all flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
            >
              {loading ? 'MENERJEMAHKAN...' : 'TERJEMAHKAN'}
            </button>
          )}

          <div className="bg-gradient-to-br from-emerald-50 to-sky-50/70 p-5 rounded-3xl border border-teal-100">
            <h4 className="text-xs font-bold text-teal-900 uppercase tracking-wider mb-1.5">Panduan Cepat</h4>
            <p className="text-xs text-slate-600 leading-relaxed">
              {type === 'morse' 
                ? 'Gunakan spasi untuk memisahkan karakter dan garis miring (/) untuk memisahkan kata. Titik (.) melambangkan bunyi pendek, Garis (-) melambangkan bunyi panjang.' 
                : type === 'semafor'
                ? 'Semafor menggunakan posisi kedua lengan dengan bendera untuk menyampaikan karakter. Seluruh visualisasi posisi bendera untuk setiap karakter langsung tampil bersamaan di panel hasil.'
                : 'Ketik teks dalam bahasa sumber, pilih bahasa tujuan, lalu tekan tombol terjemahkan untuk melihat hasilnya.'}
            </p>
          </div>
        </div>

        <div className="lg:col-span-7 space-y-2">
          <label className="text-xs font-bold text-slate-500 uppercase tracking-widest ml-1">
            Hasil {type === 'morse' ? 'Morse' : type === 'semafor' ? 'Semafor' : 'Terjemahan'}
          </label>
          <div className="relative">
            {type === 'semafor' && input.length > 0 ? (
              <SemaforResultsGrid text={input} />
            ) : type === 'morse' ? (
              <MorseResultsDisplay text={input} />
            ) : (
              <div className="w-full bg-gradient-to-br from-slate-900 via-teal-950 to-sky-950 text-white rounded-3xl p-6 sm:p-8 shadow-xl min-h-[220px] font-mono break-all leading-relaxed tracking-widest relative overflow-hidden">
                {loading && (
                  <div className="absolute inset-0 bg-slate-900/60 flex items-center justify-center backdrop-blur-sm z-10">
                    <RefreshCw size={24} className="animate-spin text-teal-400" />
                  </div>
                )}
                {output || <span className="opacity-40 italic font-sans text-sm">Hasil akan muncul di sini...</span>}
              </div>
            )}
            {output && type === 'translate' && (
              <button 
                onClick={handleCopy}
                className="absolute right-4 bottom-4 p-3 bg-white/15 hover:bg-white/25 rounded-xl text-white transition-all backdrop-blur-sm cursor-pointer"
                title="Salin Hasil"
              >
                {copied ? <Check size={18} className="text-emerald-400" /> : <Copy size={18} />}
              </button>
            )}
          </div>
        </div>
      </div>

      {type === 'morse' && <MorseGuideSection />}
    </div>
  );
}
