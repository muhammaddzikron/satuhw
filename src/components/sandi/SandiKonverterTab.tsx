import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeftRight,
  BookOpen,
  Check,
  Copy,
  Delete,
  Download,
  LayoutGrid,
  Play,
  RotateCcw,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { cn, copyToClipboard } from '../../lib/utils';
import { convertSandi } from '../../utils/sandi/algorithms';
import { SANDI_BY_ID, SANDI_CATALOG } from '../../utils/sandi/encyclopedia';
import {
  ALPHABET,
  CAHAYA_MAP,
  GAMBAR_MAP,
  ISYARAT_TUBUH_SIGNS,
  JEJAK_SIGNS,
  KOORDINAT_GRIDS,
  KOTAK1_MAP,
  KOTAK2_MAP,
  KOTAK3_MAP,
  NOMOR_PATTERNS,
  PELUIT_MAP,
  PIGPEN_MAP,
  RUMPUT_MAP,
  SANDI_CATEGORIES,
  SIMBOL_MAP,
} from '../../utils/sandi/mappings';
import {
  BacaPattern,
  CerminMode,
  ConversionDirection,
  KoordinatSize,
  MatematikaOp,
  NomorPattern,
  SandiCategory,
  SandiId,
  SandiOptions,
} from '../../utils/sandi/types';
import {
  BoxGlyphSvg,
  GambarIconSvg,
  IsyaratTubuhSvg,
  JejakSignSvg,
  RumputGlyphSvg,
  SandiIcon,
  SandiVisualOutput,
} from './SandiVisualRenderers';

interface SandiKonverterTabProps {
  selectedId: SandiId;
  onSelectId: (id: SandiId) => void;
  inputText: string;
  onInputTextChange: (text: string) => void;
  options: SandiOptions;
  onOptionsChange: (next: SandiOptions) => void;
  onOpenReference: (id: SandiId) => void;
  onOpenEncyclopedia: (id: SandiId) => void;
}

function downloadTextFile(filename: string, content: string) {
  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export const SandiKonverterTab: React.FC<SandiKonverterTabProps> = ({
  selectedId,
  onSelectId,
  inputText,
  onInputTextChange,
  options,
  onOptionsChange,
  onOpenReference,
  onOpenEncyclopedia,
}) => {
  const [direction, setDirection] = useState<ConversionDirection>('encode');
  const [showAllMode, setShowAllMode] = useState(false);
  const [cipherSearch, setCipherSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<SandiCategory | 'all'>('all');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [convertPulse, setConvertPulse] = useState(false);

  const selectedMeta = SANDI_BY_ID[selectedId];
  const isFieldBuilder = Boolean(selectedMeta.isVisualBuilder);

  const filteredCiphers = useMemo(() => {
    const q = cipherSearch.trim().toLowerCase();
    return SANDI_CATALOG.filter((item) => {
      if (categoryFilter !== 'all' && item.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.shortDesc.toLowerCase().includes(q)
      );
    });
  }, [cipherSearch, categoryFilter]);

  const result = useMemo(
    () => convertSandi(selectedId, inputText, direction, options),
    [selectedId, inputText, direction, options]
  );

  const alphabetCiphers = useMemo(
    () => SANDI_CATALOG.filter((c) => c.supportsAlphabet),
    []
  );
  const visualBuilderCiphers = useMemo(
    () => SANDI_CATALOG.filter((c) => c.isVisualBuilder),
    []
  );

  const allResults = useMemo(() => {
    if (!showAllMode || !inputText.trim()) return [];
    return alphabetCiphers.map((meta) => ({
      meta,
      res: convertSandi(meta.id, inputText, 'encode', options),
    }));
  }, [showAllMode, inputText, alphabetCiphers, options]);

  const handleCopy = async (text: string, tag: string) => {
    if (!text) return;
    const ok = await copyToClipboard(text);
    if (ok) {
      setCopiedId(tag);
      setTimeout(() => setCopiedId((curr) => (curr === tag ? null : curr)), 2000);
    }
  };

  const handleDownload = () => {
    if (!result.output) return;
    const header = [
      '=== SANDI KEPANDUAN HW (SATU HW) ===',
      `Jenis Sandi : ${selectedMeta.name}`,
      `Mode        : ${direction === 'encode' ? 'Alfabet ke Sandi' : 'Sandi ke Alfabet'}`,
      result.notes ? `Catatan     : ${result.notes}` : '',
      '------------------------------------',
      'INPUT:',
      inputText,
      '',
      'HASIL KONVERSI:',
      result.output,
    ]
      .filter(Boolean)
      .join('\n');
    downloadTextFile(`sandi-${selectedId}-${Date.now()}.txt`, header);
  };

  const handleSwapDirection = () => {
    const nextDir: ConversionDirection = direction === 'encode' ? 'decode' : 'encode';
    setDirection(nextDir);
    if (isFieldBuilder) {
      if (result.normalizedLetters.length > 0) {
        onInputTextChange(result.normalizedLetters.join(' → '));
      }
      return;
    }
    if (result.output) {
      onInputTextChange(result.output);
    }
  };

  const handleSelectCipher = (nextId: SandiId) => {
    const nextMeta = SANDI_BY_ID[nextId];
    const nextIsField = Boolean(nextMeta.isVisualBuilder);
    if (nextIsField !== isFieldBuilder) {
      setDirection('encode');
      const trimmed = inputText.trim();
      if (isFieldBuilder && /^(JJ|IT)-[A-Z_]+(\s*→\s*(JJ|IT)-[A-Z_]+)*$/i.test(trimmed)) {
        onInputTextChange('');
      }
    }
    onSelectId(nextId);
  };

  const handleTriggerConvert = () => {
    setConvertPulse(true);
    setTimeout(() => setConvertPulse(false), 320);
  };

  const handleAppendToken = (token: string, sep = ' ') => {
    if (selectedId === 'simbol') {
      onInputTextChange(inputText + (token === '/' ? ' ' : token));
      return;
    }
    const trimmed = inputText.trim();
    if (!trimmed) {
      onInputTextChange(token === '/' ? '' : token);
      return;
    }
    if (token === '/') {
      if (trimmed.endsWith('/')) return;
      onInputTextChange(`${trimmed} /`);
      return;
    }
    if (trimmed.endsWith('/')) {
      onInputTextChange(`${trimmed} ${token}`);
      return;
    }
    onInputTextChange(`${trimmed}${sep}${token}`);
  };

  const handleBackspaceToken = () => {
    if (!inputText) return;
    if (selectedId === 'simbol') {
      const chars = Array.from(inputText);
      chars.pop();
      onInputTextChange(chars.join(''));
      return;
    }
    const trimmed = inputText.trim();
    if (!trimmed) {
      onInputTextChange('');
      return;
    }
    if (selectedId === 'rumput' || selectedId === 'gambar') {
      const next = trimmed.replace(/(?:\s*\/\s*|[-\s]+)?[^-\s/]+$|(?:\s*\/\s*)$/, '').trim();
      onInputTextChange(next);
      return;
    }
    const parts = trimmed.split(/\s+/);
    parts.pop();
    onInputTextChange(parts.join(' '));
  };

  const handleAppendFieldSign = (code: string) => {
    const trimmed = inputText.trim();
    if (!trimmed) {
      onInputTextChange(code);
    } else {
      onInputTextChange(`${trimmed} → ${code}`);
    }
  };

  const handleRemoveFieldSign = (index: number) => {
    const nextCodes = result.normalizedLetters.filter((_, idx) => idx !== index);
    onInputTextChange(nextCodes.join(' → '));
  };

  const handleUndoFieldSign = () => {
    if (result.normalizedLetters.length === 0) return;
    const nextCodes = result.normalizedLetters.slice(0, -1);
    onInputTextChange(nextCodes.join(' → '));
  };

  const handleReverseFromAll = (id: SandiId, encodedOutput: string) => {
    onSelectId(id);
    setShowAllMode(false);
    setDirection('decode');
    onInputTextChange(encodedOutput);
  };

  // Dynamic settings renderer for configurable ciphers
  const renderCipherSettings = () => {
    if (selectedId === 'caesar') {
      const shift = options.caesarShift ?? 3;
      return (
        <div className="bg-slate-50 border border-slate-200/80 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <label htmlFor="caesar-shift" className="text-xs font-bold text-slate-800 block">
              Jumlah Pergeseran Caesar: <span className="text-emerald-700 tabular-nums">+{shift}</span> (A → {String.fromCharCode(65 + (shift % 26))})
            </label>
            <p className="text-[11px] text-slate-500">Atur pergeseran antara 1 sampai 25 (default 3).</p>
          </div>
          <div className="flex items-center gap-3">
            <input
              id="caesar-shift"
              type="range"
              min={1}
              max={25}
              value={shift}
              onChange={(e) => onOptionsChange({ ...options, caesarShift: Number(e.target.value) })}
              className="w-36 sm:w-44 accent-emerald-700 cursor-pointer"
            />
            <input
              type="number"
              min={1}
              max={25}
              value={shift}
              onChange={(e) => {
                const v = Math.max(1, Math.min(25, Number(e.target.value) || 1));
                onOptionsChange({ ...options, caesarShift: v });
              }}
              className="w-16 px-2.5 py-1.5 text-xs font-mono font-bold text-center bg-white border border-slate-200 rounded-xl"
            />
          </div>
        </div>
      );
    }

    if (selectedId === 'geser') {
      const shift = options.geserShift ?? 5;
      const keyLetter = String.fromCharCode(65 + (shift % 26));
      return (
        <div className="bg-slate-50 border border-slate-200/80 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <span className="text-xs font-bold text-slate-800 block">
              Kunci Geseran: <span className="text-emerald-700">A = {keyLetter}</span> (Geser +{shift})
            </span>
            <p className="text-[11px] text-slate-500">Pilih huruf kunci pengganti A atau atur angka geseran.</p>
          </div>
          <div className="flex items-center gap-2">
            <select
              aria-label="Pilih huruf kunci Sandi Geser"
              value={shift}
              onChange={(e) => onOptionsChange({ ...options, geserShift: Number(e.target.value) })}
              className="min-h-[40px] px-3 py-1.5 bg-white border border-slate-200 rounded-xl text-xs font-semibold text-slate-800 cursor-pointer"
            >
              {Array.from({ length: 25 }, (_, i) => i + 1).map((s) => (
                <option key={s} value={s}>
                  A = {String.fromCharCode(65 + s)} (Geser +{s})
                </option>
              ))}
            </select>
          </div>
        </div>
      );
    }

    if (selectedId === 'nomor') {
      const pat = options.nomorPattern || 'telepon';
      return (
        <div className="bg-slate-50 border border-slate-200/80 rounded-2xl p-4 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-bold text-slate-800">Pola Penomoran</span>
            <div className="flex flex-wrap gap-1.5">
              {(Object.keys(NOMOR_PATTERNS) as NomorPattern[]).map((k) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => onOptionsChange({ ...options, nomorPattern: k })}
                  className={cn(
                    'min-h-[36px] px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap',
                    pat === k ? 'bg-emerald-700 text-white' : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
                  )}
                >
                  {NOMOR_PATTERNS[k].label}
                </button>
              ))}
            </div>
          </div>
          <p className="text-[11px] text-slate-500">{NOMOR_PATTERNS[pat].description}</p>
        </div>
      );
    }

    if (selectedId === 'cermin') {
      const mode = options.cerminMode || 'visual';
      return (
        <div className="bg-slate-50 border border-slate-200/80 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <span className="text-xs font-bold text-slate-800 block">Metode Sandi Cermin</span>
            <p className="text-[11px] text-slate-500">Pilih tampilan optik terpantul horizontal atau balik urutan baris teks.</p>
          </div>
          <div className="flex items-center gap-1.5">
            {(
              [
                { id: 'visual', label: 'Visual Cermin Optik' },
                { id: 'balik_baris', label: 'Balik Urutan Baris' },
              ] as { id: CerminMode; label: string }[]
            ).map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => onOptionsChange({ ...options, cerminMode: m.id })}
                className={cn(
                  'min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap',
                  mode === m.id ? 'bg-sky-700 text-white' : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
                )}
              >
                {m.label}
              </button>
            ))}
          </div>
        </div>
      );
    }

    if (selectedId === 'baca') {
      const pat = options.bacaPattern || 'zigzag';
      const cols = options.bacaCols || 4;
      return (
        <div className="bg-slate-50 border border-slate-200/80 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1.5">
            <span className="text-xs font-bold text-slate-800 block">Pola Pembacaan</span>
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  { id: 'zigzag', label: 'Zig-Zag' },
                  { id: 'vertikal', label: 'Vertikal' },
                  { id: 'horizontal', label: 'Horizontal' },
                  { id: 'spiral', label: 'Spiral' },
                ] as { id: BacaPattern; label: string }[]
              ).map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => onOptionsChange({ ...options, bacaPattern: p.id })}
                  className={cn(
                    'min-h-[36px] px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap',
                    pat === p.id ? 'bg-emerald-700 text-white' : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
                  )}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <label htmlFor="baca-cols" className="text-xs font-semibold text-slate-700 whitespace-nowrap">
              {pat === 'zigzag' ? 'Jumlah Baris:' : 'Jumlah Kolom:'}
            </label>
            <select
              id="baca-cols"
              value={cols}
              onChange={(e) => onOptionsChange({ ...options, bacaCols: Number(e.target.value) })}
              className="min-h-[38px] px-3 py-1.5 bg-white border border-slate-200 rounded-xl text-xs font-bold text-slate-800 cursor-pointer"
            >
              {[3, 4, 5, 6].map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
        </div>
      );
    }

    if (selectedId === 'koordinat') {
      const size = options.koordinatSize || '5x6';
      return (
        <div className="bg-slate-50 border border-slate-200/80 rounded-2xl p-4 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-bold text-slate-800">Ukuran Tabel Koordinat</span>
            <div className="flex flex-wrap gap-1.5">
              {(Object.keys(KOORDINAT_GRIDS) as KoordinatSize[]).map((sz) => (
                <button
                  key={sz}
                  type="button"
                  onClick={() => onOptionsChange({ ...options, koordinatSize: sz })}
                  className={cn(
                    'min-h-[36px] px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap',
                    size === sz ? 'bg-emerald-700 text-white' : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
                  )}
                >
                  {KOORDINAT_GRIDS[sz].label}
                </button>
              ))}
            </div>
          </div>
          <p className="text-[11px] text-slate-500">{KOORDINAT_GRIDS[size].note}</p>
        </div>
      );
    }

    if (selectedId === 'matematika') {
      const op = options.matematikaOp || 'tambah';
      const key = options.matematikaKey ?? 5;
      const mul = options.matematikaMul ?? 2;
      return (
        <div className="bg-slate-50 border border-slate-200/80 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                { id: 'tambah', label: 'Tambah (+k)' },
                { id: 'kurang', label: 'Kurang (-k)' },
                { id: 'kali', label: 'Kali (×k)' },
                { id: 'persamaan', label: 'Persamaan (a·n+k)' },
              ] as { id: MatematikaOp; label: string }[]
            ).map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => onOptionsChange({ ...options, matematikaOp: m.id })}
                className={cn(
                  'min-h-[36px] px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap',
                  op === m.id ? 'bg-emerald-700 text-white' : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
                )}
              >
                {m.label}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {op === 'persamaan' && (
              <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                <span>a:</span>
                <input
                  type="number"
                  min={2}
                  max={9}
                  value={mul}
                  onChange={(e) =>
                    onOptionsChange({ ...options, matematikaMul: Math.max(2, Math.min(9, Number(e.target.value) || 2)) })
                  }
                  className="w-14 px-2 py-1.5 text-xs font-mono font-bold text-center bg-white border border-slate-200 rounded-xl"
                />
              </label>
            )}
            <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
              <span>Kunci (k):</span>
              <input
                type="number"
                min={1}
                max={50}
                value={key}
                onChange={(e) =>
                  onOptionsChange({ ...options, matematikaKey: Math.max(1, Math.min(50, Number(e.target.value) || 1)) })
                }
                className="w-16 px-2 py-1.5 text-xs font-mono font-bold text-center bg-white border border-slate-200 rounded-xl"
              />
            </label>
          </div>
        </div>
      );
    }

    return null;
  };

  // Interactive visual symbol keypad for decoding visual ciphers
  const renderDecodeKeypad = () => {
    if (direction !== 'decode' || !selectedMeta.hasInteractiveKeypad) return null;
    return (
      <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-bold text-slate-800">
            Papan Simbol Cepat ({selectedMeta.name}) — Klik simbol untuk memasukkan kode
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => handleAppendToken('/', ' ')}
              className="min-h-[34px] px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
            >
              {selectedId === 'simbol' ? '+ Spasi' : '+ Spasi Kata (/)'}
            </button>
            <button
              type="button"
              onClick={handleBackspaceToken}
              disabled={!inputText}
              className="min-h-[34px] px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-rose-50 hover:text-rose-700 disabled:opacity-40 inline-flex items-center gap-1 cursor-pointer"
            >
              <Delete size={13} />
              <span>Hapus 1</span>
            </button>
          </div>
        </div>
        <div className="grid grid-cols-6 sm:grid-cols-9 md:grid-cols-13 gap-1.5">
          {ALPHABET.map((letter) => {
            let token = letter;
            let sep = ' ';
            if (selectedId === 'kotak1') token = KOTAK1_MAP[letter].code;
            else if (selectedId === 'kotak2') token = KOTAK2_MAP[letter].code;
            else if (selectedId === 'kotak3') token = KOTAK3_MAP[letter].code;
            else if (selectedId === 'pigpen') token = PIGPEN_MAP[letter].code;
            else if (selectedId === 'simbol') {
              token = SIMBOL_MAP[letter].symbol;
              sep = '';
            } else if (selectedId === 'rumput') {
              token = RUMPUT_MAP[letter].pattern;
              sep = '-';
            } else if (selectedId === 'gambar') {
              token = GAMBAR_MAP[letter].token;
              sep = '-';
            } else if (selectedId === 'peluit') token = PELUIT_MAP[letter].visualCode;
            else if (selectedId === 'cahaya') token = CAHAYA_MAP[letter].visualCode;

            return (
              <button
                key={letter}
                type="button"
                onClick={() => handleAppendToken(token, sep)}
                title={`Masukkan simbol huruf ${letter}`}
                className="min-h-[44px] p-1.5 rounded-xl bg-white border border-slate-200 hover:border-emerald-500 hover:bg-emerald-50 flex flex-col items-center justify-center transition-colors cursor-pointer"
              >
                {(selectedId === 'kotak1' || selectedId === 'kotak2' || selectedId === 'kotak3' || selectedId === 'pigpen') && (
                  <BoxGlyphSvg
                    spec={
                      selectedId === 'kotak1'
                        ? KOTAK1_MAP[letter]
                        : selectedId === 'kotak2'
                        ? KOTAK2_MAP[letter]
                        : selectedId === 'kotak3'
                        ? KOTAK3_MAP[letter]
                        : PIGPEN_MAP[letter]
                    }
                    size={26}
                  />
                )}
                {selectedId === 'simbol' && <span className="text-base text-slate-900">{SIMBOL_MAP[letter].symbol}</span>}
                {selectedId === 'rumput' && <RumputGlyphSvg pattern={RUMPUT_MAP[letter].pattern} height={24} />}
                {selectedId === 'gambar' && <GambarIconSvg letter={letter} size={24} />}
                {selectedId === 'peluit' && (
                  <span className="text-[10px] font-mono text-emerald-800 leading-none">{PELUIT_MAP[letter].textCode}</span>
                )}
                {selectedId === 'cahaya' && (
                  <span className="text-xs leading-none">{CAHAYA_MAP[letter].visualCode}</span>
                )}
              </button>
            );
          })}
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-6">
      {/* Top Toolbar: Mode Single vs Tampilkan Semua Sandi */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
        <div className="inline-flex items-center p-1 bg-slate-100 rounded-xl self-start">
          <button
            type="button"
            onClick={() => setShowAllMode(false)}
            className={cn(
              'min-h-[40px] px-3.5 py-2 rounded-lg text-xs font-semibold transition-all whitespace-nowrap cursor-pointer',
              !showAllMode ? 'bg-white text-emerald-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            )}
          >
            Konverter Satu Sandi
          </button>
          <button
            type="button"
            onClick={() => {
              setShowAllMode(true);
              setDirection('encode');
            }}
            className={cn(
              'min-h-[40px] px-3.5 py-2 rounded-lg text-xs font-semibold transition-all inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer',
              showAllMode ? 'bg-emerald-700 text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'
            )}
          >
            <LayoutGrid size={14} />
            <span>Tampilkan Semua Sandi</span>
          </button>
        </div>

        {!showAllMode && (
          <div className="inline-flex items-center p-1 bg-slate-100 rounded-xl self-start sm:self-auto">
            <button
              type="button"
              onClick={() => setDirection('encode')}
              className={cn(
                'min-h-[40px] px-3.5 py-2 rounded-lg text-xs font-semibold transition-all whitespace-nowrap cursor-pointer',
                direction === 'encode' ? 'bg-emerald-700 text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'
              )}
            >
              Alfabet ke Sandi
            </button>
            <button
              type="button"
              onClick={() => setDirection('decode')}
              className={cn(
                'min-h-[40px] px-3.5 py-2 rounded-lg text-xs font-semibold transition-all whitespace-nowrap cursor-pointer',
                direction === 'decode' ? 'bg-sky-700 text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'
              )}
            >
              Sandi ke Alfabet
            </button>
          </div>
        )}
      </div>

      {/* Selector Jenis Sandi (Only in single mode) */}
      {!showAllMode && (
        <div className="space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <span className="text-xs font-bold text-slate-700">
              Pilih Jenis Sandi ({filteredCiphers.length} dari 22 jenis)
            </span>
            <div className="relative flex items-center bg-slate-50 border border-slate-200 rounded-xl w-full sm:w-72 focus-within:border-emerald-500 focus-within:bg-white">
              <Search size={15} className="ml-3 text-slate-400 shrink-0" />
              <input
                type="text"
                value={cipherSearch}
                onChange={(e) => setCipherSearch(e.target.value)}
                placeholder="Cari jenis sandi..."
                aria-label="Cari jenis sandi"
                className="w-full min-h-[38px] bg-transparent px-2.5 py-1.5 text-xs text-slate-800 outline-none"
              />
              {cipherSearch && (
                <button
                  type="button"
                  onClick={() => setCipherSearch('')}
                  aria-label="Hapus filter sandi"
                  className="p-1.5 mr-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  <X size={14} />
                </button>
              )}
            </div>
          </div>

          {/* Category filter pills/tabs */}
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
            <button
              type="button"
              onClick={() => setCategoryFilter('all')}
              className={cn(
                'min-h-[36px] px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer',
                categoryFilter === 'all' ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              )}
            >
              Semua (22)
            </button>
            {SANDI_CATEGORIES.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setCategoryFilter(cat.id)}
                className={cn(
                  'min-h-[36px] px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer',
                  categoryFilter === cat.id ? 'bg-emerald-700 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                )}
              >
                {cat.shortLabel}
              </button>
            ))}
          </div>

          {/* Grid Pilihan Sandi */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2 max-h-60 overflow-y-auto pr-1">
            {filteredCiphers.map((item) => {
              const active = item.id === selectedId;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSelectCipher(item.id)}
                  className={cn(
                    'text-left p-3 rounded-xl border transition-all flex items-start gap-2.5 cursor-pointer touch-manipulation',
                    active
                      ? 'bg-emerald-50/80 border-emerald-600 ring-1 ring-emerald-500/30'
                      : 'bg-white border-slate-200 hover:border-emerald-300 hover:bg-slate-50/70'
                  )}
                >
                  <div
                    className={cn(
                      'w-8 h-8 rounded-lg flex items-center justify-center shrink-0',
                      active ? 'bg-emerald-700 text-white' : 'bg-slate-100 text-teal-800'
                    )}
                  >
                    <SandiIcon id={item.id} size={16} />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-slate-900 truncate">{item.name}</div>
                    <div className="text-[11px] text-slate-500 line-clamp-2 leading-snug mt-0.5">
                      {item.shortDesc}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Selected cipher settings */}
      {!showAllMode && renderCipherSettings()}

      {/* Main Input / Field Builder + Output Workspace */}
      {!showAllMode && isFieldBuilder ? (
        <div className="space-y-5">
          <div className="bg-emerald-50/70 border border-emerald-200/80 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h4 className="text-sm font-display font-bold text-emerald-950">
                Penyusun Pesan Visual — {selectedMeta.name}
              </h4>
              <p className="text-xs text-slate-600 mt-0.5">
                {selectedMeta.howItWorks} Klik tanda di bawah untuk menyusun rangkaian instruksi lapangan.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onInputTextChange(selectedMeta.sampleInput)}
              className="min-h-[38px] px-3 py-1.5 rounded-xl bg-white border border-emerald-300 text-emerald-900 text-xs font-semibold hover:bg-emerald-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Isi Contoh Rangkaian
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-2.5">
            {(selectedId === 'jejak' ? JEJAK_SIGNS : ISYARAT_TUBUH_SIGNS).map((sign) => (
              <button
                key={sign.id}
                type="button"
                onClick={() => handleAppendFieldSign(sign.code)}
                className="p-3 rounded-2xl bg-white border border-slate-200 hover:border-emerald-500 hover:bg-emerald-50/50 transition-all flex flex-col items-center text-center gap-1.5 cursor-pointer"
              >
                {selectedId === 'jejak' ? (
                  <JejakSignSvg id={sign.id} size={38} />
                ) : (
                  <IsyaratTubuhSvg id={sign.id} size={40} />
                )}
                <span className="text-xs font-bold text-slate-900 leading-tight">{sign.label}</span>
                <span className="text-[10px] text-slate-500 line-clamp-2 leading-snug">{sign.meaning}</span>
              </button>
            ))}
          </div>

          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label htmlFor="field-builder-input" className="text-xs font-bold text-slate-700">
                Rangkaian Kode Tanda ({result.normalizedLetters.length} tanda)
              </label>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={handleUndoFieldSign}
                  disabled={result.normalizedLetters.length === 0}
                  className="min-h-[38px] px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-amber-50 hover:text-amber-800 disabled:opacity-40 text-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Delete size={14} />
                  <span>HAPUS TERAKHIR</span>
                </button>
                <button
                  type="button"
                  onClick={() => onInputTextChange('')}
                  className="min-h-[38px] px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-rose-50 hover:text-rose-700 text-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Trash2 size={14} />
                  <span>HAPUS SEMUA</span>
                </button>
                <button
                  type="button"
                  onClick={handleSwapDirection}
                  className="min-h-[38px] px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-sky-50 hover:text-sky-700 text-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <ArrowLeftRight size={14} />
                  <span>{direction === 'encode' ? 'TERJEMAHKAN ARTI' : 'TAMPILKAN KODE'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleCopy(result.output, 'field-main')}
                  disabled={!result.output}
                  className="min-h-[38px] px-3 py-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-40 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  {copiedId === 'field-main' ? <Check size={14} /> : <Copy size={14} />}
                  <span>SALIN HASIL</span>
                </button>
                <button
                  type="button"
                  onClick={handleDownload}
                  disabled={!result.output}
                  className="min-h-[38px] px-3 py-1.5 rounded-xl bg-sky-700 hover:bg-sky-800 disabled:opacity-40 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Download size={14} />
                  <span>UNDUH HASIL</span>
                </button>
                <button
                  type="button"
                  onClick={() => onOpenReference(selectedId)}
                  className="min-h-[38px] px-3 py-1.5 rounded-xl bg-white border border-slate-200 hover:border-emerald-400 text-slate-800 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <BookOpen size={14} />
                  <span>LIHAT REFERENSI</span>
                </button>
              </div>
            </div>

            <textarea
              id="field-builder-input"
              rows={2}
              value={inputText}
              onChange={(e) => onInputTextChange(e.target.value)}
              placeholder="Klik tanda di atas atau ketik nama tanda dipisahkan koma (misal: Jalan Terus, Belok Kanan, Berkumpul)..."
              className="w-full bg-white border border-slate-200 rounded-2xl p-4 text-sm text-slate-900 focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 outline-none"
            />

            {result.unsupportedChars.length > 0 && (
              <div className="flex items-start gap-2 bg-amber-50 border border-amber-200 text-amber-900 rounded-xl px-3.5 py-2.5 text-xs">
                <AlertTriangle size={15} className="shrink-0 mt-0.5 text-amber-600" />
                <span>
                  Tanda belum dikenali pada katalog {selectedMeta.name}:{' '}
                  <strong className="font-mono">{result.unsupportedChars.join(', ')}</strong>
                </span>
              </div>
            )}

            {result.normalizedLetters.length > 0 && (
              <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 space-y-3">
                <SandiVisualOutput
                  id={selectedId}
                  inputText={inputText}
                  result={result}
                  options={options}
                  onRemoveFieldSign={handleRemoveFieldSign}
                />
                <div className="bg-white border border-slate-200 rounded-xl p-3 text-xs font-mono text-slate-700 whitespace-pre-wrap break-words">
                  {result.output}
                </div>
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="space-y-5">
          {/* Input Text Area */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label htmlFor="sandi-main-input" className="text-xs font-bold text-slate-700">
                {showAllMode
                  ? 'Masukkan Pesan Alfabet (Konversi ke Semua Sandi)'
                  : direction === 'encode'
                  ? `Pesan Alfabet (${selectedMeta.name})`
                  : `Kode Sandi (${selectedMeta.name}) untuk Diterjemahkan`}
              </label>
              <button
                type="button"
                onClick={() => {
                  setDirection('encode');
                  onInputTextChange(selectedMeta.sampleInput);
                }}
                className="text-xs font-semibold text-emerald-700 hover:text-emerald-900 cursor-pointer"
              >
                Gunakan Contoh Pesan
              </button>
            </div>
            <textarea
              id="sandi-main-input"
              rows={4}
              value={inputText}
              onChange={(e) => onInputTextChange(e.target.value)}
              placeholder="Tuliskan pesan yang ingin disandikan..."
              className="w-full bg-white border border-slate-200 rounded-2xl p-4 text-sm sm:text-base text-slate-900 placeholder:text-slate-400 focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 outline-none shadow-xs"
            />
          </div>

          {/* Interactive decode keypad if applicable */}
          {!showAllMode && renderDecodeKeypad()}

          {/* Action Buttons */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleTriggerConvert}
              className="min-h-[44px] px-4 py-2.5 rounded-xl bg-gradient-to-r from-emerald-700 to-teal-700 hover:from-emerald-800 hover:to-teal-800 text-white text-xs font-bold tracking-wide inline-flex items-center gap-1.5 shadow-xs transition-all cursor-pointer whitespace-nowrap"
            >
              <Play size={14} />
              <span>KONVERSI</span>
            </button>
            <button
              type="button"
              onClick={() => onInputTextChange('')}
              className="min-h-[44px] px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-rose-50 hover:text-rose-700 text-slate-700 text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Trash2 size={14} />
              <span>HAPUS</span>
            </button>
            {!showAllMode && (
              <>
                <button
                  type="button"
                  onClick={handleSwapDirection}
                  className="min-h-[44px] px-4 py-2.5 rounded-xl bg-sky-50 hover:bg-sky-100 text-sky-900 border border-sky-200 text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <ArrowLeftRight size={14} />
                  <span>TUKAR ARAH</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleCopy(result.output, 'main')}
                  disabled={!result.output}
                  className="min-h-[44px] px-4 py-2.5 rounded-xl bg-white hover:bg-emerald-50 border border-slate-200 hover:border-emerald-300 disabled:opacity-40 text-slate-800 text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                >
                  {copiedId === 'main' ? <Check size={14} className="text-emerald-700" /> : <Copy size={14} />}
                  <span>{copiedId === 'main' ? 'TERSALIN' : 'SALIN HASIL'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleDownload}
                  disabled={!result.output}
                  className="min-h-[44px] px-4 py-2.5 rounded-xl bg-white hover:bg-sky-50 border border-slate-200 hover:border-sky-300 disabled:opacity-40 text-slate-800 text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Download size={14} />
                  <span>UNDUH HASIL</span>
                </button>
                <button
                  type="button"
                  onClick={() => onOpenReference(selectedId)}
                  className="min-h-[44px] px-4 py-2.5 rounded-xl bg-white hover:bg-slate-100 border border-slate-200 text-slate-700 text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <BookOpen size={14} />
                  <span>LIHAT REFERENSI</span>
                </button>
              </>
            )}
          </div>

          {/* OUTPUT AREA: Single Mode vs Show All Mode */}
          {!showAllMode ? (
            <div
              className={cn(
                'space-y-3 rounded-2xl transition-all',
                convertPulse && 'ring-2 ring-emerald-500/40'
              )}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold text-slate-700">
                  Hasil Konversi · {selectedMeta.name} ({direction === 'encode' ? 'Sandi' : 'Alfabet'})
                </span>
                <button
                  type="button"
                  onClick={() => onOpenEncyclopedia(selectedId)}
                  className="text-xs font-semibold text-sky-700 hover:text-sky-900 cursor-pointer"
                >
                  Pelajari Aturan {selectedMeta.name} →
                </button>
              </div>

              {result.unsupportedChars.length > 0 && (
                <div className="flex items-start gap-2 bg-amber-50 border border-amber-200 text-amber-900 rounded-xl px-3.5 py-2.5 text-xs">
                  <AlertTriangle size={15} className="shrink-0 mt-0.5 text-amber-600" />
                  <span>
                    Karakter tidak didukung langsung oleh {selectedMeta.name}:{' '}
                    <strong className="font-mono">{result.unsupportedChars.join(', ')}</strong>
                  </span>
                </div>
              )}

              {inputText.trim() ? (
                <div className="space-y-3">
                  {direction === 'encode' && selectedMeta.hasVisualOutput ? (
                    <>
                      <SandiVisualOutput
                        id={selectedId}
                        inputText={inputText}
                        result={result}
                        options={options}
                      />
                      {/* Also display copyable text representation when visual is shown */}
                      {selectedId !== 'baca' &&
                        selectedId !== 'koordinat' &&
                        !(selectedId === 'cermin' && options.cerminMode === 'balik_baris') && (
                          <div className="bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 flex items-center justify-between gap-3">
                            <div className="min-w-0">
                              <span className="text-[11px] font-semibold text-slate-500 block">
                                Kode Teks (dapat disalin &amp; diterjemahkan balik)
                              </span>
                              <p className="font-mono text-xs text-slate-800 whitespace-pre-wrap break-words mt-0.5">
                                {result.output}
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleCopy(result.output, 'sub-code')}
                              aria-label="Salin kode teks"
                              className="min-w-[38px] min-h-[38px] rounded-lg bg-white border border-slate-200 hover:border-emerald-400 flex items-center justify-center text-slate-700 shrink-0 cursor-pointer"
                            >
                              {copiedId === 'sub-code' ? <Check size={15} className="text-emerald-700" /> : <Copy size={15} />}
                            </button>
                          </div>
                        )}
                    </>
                  ) : (
                    <div className="bg-gradient-to-br from-slate-900 via-teal-950 to-sky-950 text-white rounded-2xl p-5 sm:p-6 shadow-md min-h-[120px] font-mono text-base sm:text-lg whitespace-pre-wrap break-words leading-relaxed tracking-wider">
                      {result.output || (
                        <span className="opacity-50 italic font-sans text-sm tracking-normal">
                          Tidak ada hasil yang dapat diterjemahkan. Periksa format kode atau ganti arah konversi.
                        </span>
                      )}
                    </div>
                  )}

                  {result.notes && (
                    <p className="text-xs text-slate-600 bg-slate-50 border border-slate-200/80 rounded-xl px-4 py-2.5">
                      {result.notes}
                    </p>
                  )}
                </div>
              ) : (
                <div className="bg-slate-50 border border-dashed border-slate-300 rounded-2xl p-8 text-center">
                  <p className="text-sm text-slate-500">
                    Masukkan pesan di atas lalu hasil konversi <strong>{selectedMeta.name}</strong> akan tampil otomatis di sini.
                  </p>
                </div>
              )}
            </div>
          ) : (
            /* TAMPILKAN SEMUA SANDI VIEW */
            <div className="space-y-6">
              {!inputText.trim() ? (
                <div className="bg-slate-50 border border-dashed border-slate-300 rounded-2xl p-8 text-center space-y-3">
                  <Sparkles size={24} className="mx-auto text-emerald-700" />
                  <p className="text-sm font-semibold text-slate-800">
                    Ketik pesan di kolom atas untuk melihat hasil dari seluruh 20 sandi berbasis alfabet sekaligus.
                  </p>
                  <button
                    type="button"
                    onClick={() => onInputTextChange('PANDU HW')}
                    className="min-h-[40px] px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold cursor-pointer"
                  >
                    Coba dengan &ldquo;PANDU HW&rdquo;
                  </button>
                </div>
              ) : (
                <>
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <h4 className="font-display font-bold text-sm sm:text-base text-slate-900">
                        Hasil Konversi Semua Sandi Alfabet ({allResults.length} Sandi)
                      </h4>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                      {allResults.map(({ meta, res }) => (
                        <div
                          key={meta.id}
                          className="bg-white border border-slate-200 rounded-2xl p-4 flex flex-col justify-between gap-3 hover:border-emerald-300 transition-colors"
                        >
                          <div className="space-y-2.5">
                            <div className="flex items-start justify-between gap-2">
                              <div className="flex items-center gap-2.5 min-w-0">
                                <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-800 flex items-center justify-center shrink-0">
                                  <SandiIcon id={meta.id} size={17} />
                                </div>
                                <div className="min-w-0">
                                  <h5 className="font-display font-bold text-sm text-slate-900 truncate">
                                    {meta.name}
                                  </h5>
                                  <p className="text-[11px] text-slate-500 line-clamp-1">{meta.shortDesc}</p>
                                </div>
                              </div>
                            </div>

                            {meta.hasVisualOutput ? (
                              <div className="space-y-2">
                                <SandiVisualOutput
                                  id={meta.id}
                                  inputText={inputText}
                                  result={res}
                                  options={options}
                                  compact
                                />
                                <div className="font-mono text-[11px] text-slate-600 bg-slate-50 rounded-lg px-2.5 py-1.5 whitespace-pre-wrap break-all">
                                  {res.output}
                                </div>
                              </div>
                            ) : (
                              <div className="bg-slate-900 text-emerald-100 rounded-xl px-3.5 py-3 font-mono text-xs sm:text-sm whitespace-pre-wrap break-words leading-relaxed">
                                {res.output}
                              </div>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-100">
                            <button
                              type="button"
                              onClick={() => handleCopy(res.output, `all-${meta.id}`)}
                              className="min-h-[36px] px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-emerald-50 hover:text-emerald-800 text-slate-700 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                            >
                              {copiedId === `all-${meta.id}` ? <Check size={13} /> : <Copy size={13} />}
                              <span>{copiedId === `all-${meta.id}` ? 'Disalin' : 'Salin'}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => onOpenEncyclopedia(meta.id)}
                              className="min-h-[36px] px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-sky-50 hover:text-sky-800 text-slate-700 text-xs font-semibold cursor-pointer"
                            >
                              Detail
                            </button>
                            <button
                              type="button"
                              onClick={() => handleReverseFromAll(meta.id, res.output)}
                              className="min-h-[36px] px-2.5 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer ml-auto"
                            >
                              <RotateCcw size={12} />
                              <span>Terjemahkan Balik</span>
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Separate Visual Builder Section for Sandi Jejak & Sandi Isyarat Tubuh */}
                  <div className="space-y-3 pt-2 border-t border-slate-200">
                    <div>
                      <h4 className="font-display font-bold text-sm sm:text-base text-slate-900">
                        Generator Visual Lapangan (Non-Alfabet)
                      </h4>
                      <p className="text-xs text-slate-500">
                        Sandi berikut menggunakan sistem tanda visual lapangan, bukan pemetaan huruf A–Z.
                      </p>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {visualBuilderCiphers.map((item) => (
                        <div
                          key={item.id}
                          className="bg-emerald-50/50 border border-emerald-200/80 rounded-2xl p-4 flex items-center justify-between gap-3"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="w-10 h-10 rounded-xl bg-emerald-800 text-amber-200 flex items-center justify-center shrink-0">
                              <SandiIcon id={item.id} size={18} />
                            </div>
                            <div className="min-w-0">
                              <h5 className="font-display font-bold text-sm text-slate-900">{item.name}</h5>
                              <p className="text-xs text-slate-600 line-clamp-2">{item.shortDesc}</p>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              setShowAllMode(false);
                              onSelectId(item.id);
                              onInputTextChange(item.sampleInput);
                            }}
                            className="min-h-[38px] px-3.5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                          >
                            Buka Generator
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                </>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
