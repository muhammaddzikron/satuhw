import React, { useMemo, useState } from 'react';
import { Check, Copy, Play } from 'lucide-react';
import { cn, copyToClipboard } from '../../lib/utils';
import { getReferenceRows } from '../../utils/sandi/algorithms';
import { SANDI_BY_ID, SANDI_CATALOG } from '../../utils/sandi/encyclopedia';
import {
  ISYARAT_TUBUH_SIGNS,
  JEJAK_SIGNS,
  KOORDINAT_GRIDS,
  KOTAK1_MAP,
  KOTAK2_MAP,
  KOTAK3_MAP,
  NOMOR_PATTERNS,
  PELUIT_COMMANDS,
  PIGPEN_MAP,
  RUMPUT_MAP,
} from '../../utils/sandi/mappings';
import { KoordinatSize, MatematikaOp, NomorPattern, SandiId, SandiOptions } from '../../utils/sandi/types';
import {
  BoxGlyphSvg,
  GambarIconSvg,
  IsyaratTubuhSvg,
  JejakSignSvg,
  RumputGlyphSvg,
  SandiIcon,
} from './SandiVisualRenderers';

interface SandiReferensiTabProps {
  selectedId: SandiId;
  onSelectId: (id: SandiId) => void;
  options: SandiOptions;
  onOptionsChange: (next: SandiOptions) => void;
  onTryConvert: (id: SandiId, sampleInput: string) => void;
}

export const SandiReferensiTab: React.FC<SandiReferensiTabProps> = ({
  selectedId,
  onSelectId,
  options,
  onOptionsChange,
  onTryConvert,
}) => {
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const meta = SANDI_BY_ID[selectedId];
  const rows = useMemo(() => getReferenceRows(selectedId, options), [selectedId, options]);

  const handleCopyCode = async (code: string, rowKey: string) => {
    const ok = await copyToClipboard(code);
    if (ok) {
      setCopiedCode(rowKey);
      setTimeout(() => setCopiedCode((c) => (c === rowKey ? null : c)), 1400);
    }
  };

  return (
    <div className="space-y-5">
      {/* Selector Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
        <div className="flex items-center gap-3 flex-1 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-800 flex items-center justify-center shrink-0">
            <SandiIcon id={selectedId} size={18} />
          </div>
          <div className="flex-1 min-w-0">
            <label htmlFor="ref-cipher-select" className="text-xs font-semibold text-slate-500 block">
              Pilih Tabel Referensi Sandi
            </label>
            <select
              id="ref-cipher-select"
              value={selectedId}
              onChange={(e) => onSelectId(e.target.value as SandiId)}
              className="mt-0.5 w-full sm:max-w-sm min-h-[40px] px-3 py-1.5 bg-white border border-slate-200 rounded-xl text-sm font-bold text-slate-900 cursor-pointer"
            >
              {SANDI_CATALOG.map((item, idx) => (
                <option key={item.id} value={item.id}>
                  {idx + 1}. {item.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <button
          type="button"
          onClick={() => onTryConvert(meta.id, meta.sampleInput)}
          className="inline-flex items-center gap-1.5 min-h-[42px] px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer self-start sm:self-auto"
        >
          <Play size={14} />
          <span>COBA KONVERSI</span>
        </button>
      </div>

      {/* Dynamic controls for Caesar, Geser, Matematika, Nomor, and Koordinat */}
      {selectedId === 'caesar' && (
        <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-50 p-3.5 rounded-2xl border border-slate-200">
          <span className="text-xs font-bold text-slate-700">
            Geseran Caesar: <span className="text-emerald-700 tabular-nums">+{options.caesarShift ?? 3}</span> (A → {String.fromCharCode(65 + ((options.caesarShift ?? 3) % 26))})
          </span>
          <div className="flex items-center gap-2.5">
            <input
              type="range"
              min={1}
              max={25}
              value={options.caesarShift ?? 3}
              onChange={(e) => onOptionsChange({ ...options, caesarShift: Number(e.target.value) })}
              aria-label="Atur pergeseran tabel Caesar"
              className="w-32 sm:w-44 accent-emerald-700 cursor-pointer"
            />
            <span className="w-8 text-center font-mono text-xs font-bold text-emerald-900">
              {options.caesarShift ?? 3}
            </span>
          </div>
        </div>
      )}

      {selectedId === 'geser' && (
        <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-50 p-3.5 rounded-2xl border border-slate-200">
          <span className="text-xs font-bold text-slate-700">
            Kunci Sandi Geser: <span className="text-emerald-700">A = {String.fromCharCode(65 + ((options.geserShift ?? 5) % 26))}</span>
          </span>
          <select
            aria-label="Pilih kunci tabel Sandi Geser"
            value={options.geserShift ?? 5}
            onChange={(e) => onOptionsChange({ ...options, geserShift: Number(e.target.value) })}
            className="min-h-[36px] px-3 py-1 bg-white border border-slate-200 rounded-xl text-xs font-semibold text-slate-800 cursor-pointer"
          >
            {Array.from({ length: 25 }, (_, i) => i + 1).map((s) => (
              <option key={s} value={s}>
                A = {String.fromCharCode(65 + s)} (Geser +{s})
              </option>
            ))}
          </select>
        </div>
      )}

      {selectedId === 'matematika' && (
        <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-50 p-3.5 rounded-2xl border border-slate-200">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'tambah', label: 'Tambah (+k)' },
                { id: 'kurang', label: 'Kurang (-k)' },
                { id: 'kali', label: 'Kali (×k)' },
                { id: 'persamaan', label: 'a·n + k' },
              ] as { id: MatematikaOp; label: string }[]
            ).map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => onOptionsChange({ ...options, matematikaOp: m.id })}
                className={cn(
                  'min-h-[34px] px-2.5 py-1 rounded-lg text-xs font-semibold cursor-pointer',
                  (options.matematikaOp || 'tambah') === m.id
                    ? 'bg-emerald-700 text-white'
                    : 'bg-white border border-slate-200 text-slate-700'
                )}
              >
                {m.label}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-2">
            {(options.matematikaOp || 'tambah') === 'persamaan' && (
              <label className="flex items-center gap-1 text-xs font-semibold text-slate-700">
                <span>a:</span>
                <input
                  type="number"
                  min={2}
                  max={9}
                  value={options.matematikaMul ?? 2}
                  onChange={(e) =>
                    onOptionsChange({ ...options, matematikaMul: Math.max(2, Math.min(9, Number(e.target.value) || 2)) })
                  }
                  className="w-12 px-2 py-1 text-xs font-mono font-bold text-center bg-white border border-slate-200 rounded-lg"
                />
              </label>
            )}
            <label className="flex items-center gap-1 text-xs font-semibold text-slate-700">
              <span>k:</span>
              <input
                type="number"
                min={1}
                max={50}
                value={options.matematikaKey ?? 5}
                onChange={(e) =>
                  onOptionsChange({ ...options, matematikaKey: Math.max(1, Math.min(50, Number(e.target.value) || 1)) })
                }
                className="w-14 px-2 py-1 text-xs font-mono font-bold text-center bg-white border border-slate-200 rounded-lg"
              />
            </label>
          </div>
        </div>
      )}

      {selectedId === 'nomor' && (
        <div className="flex flex-wrap items-center gap-2 bg-slate-50 p-3 rounded-2xl border border-slate-200">
          <span className="text-xs font-bold text-slate-700 mr-1">Pola Nomor:</span>
          {(Object.keys(NOMOR_PATTERNS) as NomorPattern[]).map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => onOptionsChange({ ...options, nomorPattern: k })}
              className={cn(
                'min-h-[34px] px-3 py-1 rounded-lg text-xs font-semibold cursor-pointer',
                (options.nomorPattern || 'telepon') === k
                  ? 'bg-emerald-700 text-white'
                  : 'bg-white border border-slate-200 text-slate-700'
              )}
            >
              {NOMOR_PATTERNS[k].label}
            </button>
          ))}
        </div>
      )}

      {selectedId === 'koordinat' && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2 bg-slate-50 p-3 rounded-2xl border border-slate-200">
            <span className="text-xs font-bold text-slate-700 mr-1">Ukuran Tabel:</span>
            {(Object.keys(KOORDINAT_GRIDS) as KoordinatSize[]).map((sz) => (
              <button
                key={sz}
                type="button"
                onClick={() => onOptionsChange({ ...options, koordinatSize: sz })}
                className={cn(
                  'min-h-[34px] px-3 py-1 rounded-lg text-xs font-semibold cursor-pointer',
                  (options.koordinatSize || '5x6') === sz
                    ? 'bg-emerald-700 text-white'
                    : 'bg-white border border-slate-200 text-slate-700'
                )}
              >
                {KOORDINAT_GRIDS[sz].label}
              </button>
            ))}
          </div>

          <div className="bg-white border border-slate-200 rounded-2xl p-4 overflow-x-auto">
            {(() => {
              const g = KOORDINAT_GRIDS[options.koordinatSize || '5x6'];
              return (
                <table className="text-xs border-collapse w-full max-w-md">
                  <thead>
                    <tr>
                      <th className="p-2 text-slate-400 font-mono">B\K</th>
                      {Array.from({ length: g.cols }, (_, ci) => (
                        <th key={ci} className="p-2 bg-teal-50 text-teal-900 font-mono font-bold border border-slate-200">
                          {ci + 1}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {g.cells.map((row, ri) => (
                      <tr key={ri}>
                        <th className="p-2 bg-teal-50 text-teal-900 font-mono font-bold border border-slate-200">
                          {ri + 1}
                        </th>
                        {row.map((cell, ci) => (
                          <td key={ci} className="p-2 text-center font-mono font-bold text-slate-800 border border-slate-200">
                            {cell}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              );
            })()}
          </div>
        </div>
      )}

      {/* Extra command reference for Peluit */}
      {selectedId === 'peluit' && (
        <div className="bg-emerald-50/60 border border-emerald-200/80 rounded-2xl p-4 space-y-2.5">
          <h4 className="font-display font-bold text-sm text-emerald-950">
            Komando Peluit Lapangan Non-Morse
          </h4>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {PELUIT_COMMANDS.map((cmd, idx) => (
              <div key={idx} className="bg-white border border-emerald-100 rounded-xl p-3 flex items-center justify-between gap-2">
                <span className="font-mono font-bold text-emerald-800 text-sm">{cmd.visual}</span>
                <span className="text-xs text-slate-700 text-right">{cmd.meaning}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Visual Grid for Jejak / Isyarat Tubuh */}
      {selectedId === 'jejak' || selectedId === 'isyarat_tubuh' ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {(selectedId === 'jejak' ? JEJAK_SIGNS : ISYARAT_TUBUH_SIGNS).map((sign) => (
            <div
              key={sign.id}
              className="bg-white border border-slate-200 rounded-2xl p-4 flex items-start gap-3.5"
            >
              <div className="w-14 h-14 rounded-xl bg-emerald-50 border border-emerald-100 flex items-center justify-center shrink-0">
                {selectedId === 'jejak' ? (
                  <JejakSignSvg id={sign.id} size={42} />
                ) : (
                  <IsyaratTubuhSvg id={sign.id} size={44} />
                )}
              </div>
              <div className="min-w-0 space-y-1">
                <div className="font-display font-bold text-sm text-slate-900">{sign.label}</div>
                <p className="text-xs text-slate-700 leading-snug">{sign.meaning}</p>
                <p className="text-[11px] text-slate-500 leading-snug">{sign.howTo}</p>
                <span className="inline-block font-mono text-[11px] text-teal-800 pt-0.5">{sign.code}</span>
              </div>
            </div>
          ))}
        </div>
      ) : (
        /* Standard Interactive Table: Huruf | Kode / Simbol | Keterangan */
        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs font-bold text-slate-700">
                  <th className="py-3 px-4 w-20">Huruf</th>
                  <th className="py-3 px-4">Kode / Simbol</th>
                  <th className="py-3 px-4">Keterangan</th>
                  <th className="py-3 px-4 w-16 text-right">Salin</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {rows.map((row) => (
                  <tr key={`${row.letter}-${row.code}`} className="hover:bg-emerald-50/35 transition-colors">
                    <td className="py-2.5 px-4 font-display font-bold text-slate-900">
                      {row.letter}
                    </td>
                    <td className="py-2.5 px-4">
                      <div className="flex items-center gap-2.5">
                        {(selectedId === 'kotak1' || selectedId === 'kotak2' || selectedId === 'kotak3' || selectedId === 'pigpen') && (
                          <BoxGlyphSvg
                            spec={
                              selectedId === 'kotak1'
                                ? KOTAK1_MAP[row.letter]
                                : selectedId === 'kotak2'
                                ? KOTAK2_MAP[row.letter]
                                : selectedId === 'kotak3'
                                ? KOTAK3_MAP[row.letter]
                                : PIGPEN_MAP[row.letter]
                            }
                            size={32}
                          />
                        )}
                        {selectedId === 'rumput' && RUMPUT_MAP[row.letter] && (
                          <RumputGlyphSvg pattern={RUMPUT_MAP[row.letter].pattern} height={30} />
                        )}
                        {selectedId === 'gambar' && <GambarIconSvg letter={row.letter} size={30} />}
                        {selectedId === 'cermin' ? (
                          <span className="inline-block font-display font-bold text-lg text-sky-800 scale-x-[-1]">
                            {row.code}
                          </span>
                        ) : (
                          <span className="font-mono font-semibold text-teal-900 text-sm">
                            {row.code}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="py-2.5 px-4 text-xs text-slate-600">
                      <span>{row.description}</span>
                      {row.extra && (
                        <span className="ml-2 text-amber-700 font-semibold">· {row.extra}</span>
                      )}
                    </td>
                    <td className="py-2.5 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => handleCopyCode(row.code, `${row.letter}-${row.code}`)}
                        aria-label={`Salin kode ${row.letter}`}
                        className="inline-flex items-center justify-center min-w-[36px] min-h-[36px] rounded-lg bg-slate-50 hover:bg-emerald-100 text-slate-600 hover:text-emerald-800 transition-colors cursor-pointer"
                      >
                        {copiedCode === `${row.letter}-${row.code}` ? <Check size={14} className="text-emerald-700" /> : <Copy size={14} />}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
