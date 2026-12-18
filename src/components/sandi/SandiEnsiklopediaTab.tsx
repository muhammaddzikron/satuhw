import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ChevronRight,
  Lightbulb,
  Play,
  Search,
  X,
} from 'lucide-react';
import { cn } from '../../lib/utils';
import { convertSandi, getReferenceRows } from '../../utils/sandi/algorithms';
import { SANDI_BY_ID, SANDI_CATALOG } from '../../utils/sandi/encyclopedia';
import {
  ISYARAT_TUBUH_SIGNS,
  JEJAK_SIGNS,
  KOTAK1_MAP,
  KOTAK2_MAP,
  KOTAK3_MAP,
  PIGPEN_MAP,
  RUMPUT_MAP,
  SANDI_CATEGORIES,
} from '../../utils/sandi/mappings';
import { SandiCategory, SandiId, SandiOptions } from '../../utils/sandi/types';
import {
  BoxGlyphSvg,
  GambarIconSvg,
  IsyaratTubuhSvg,
  JejakSignSvg,
  RumputGlyphSvg,
  SandiIcon,
  SandiVisualOutput,
} from './SandiVisualRenderers';

interface SandiEnsiklopediaTabProps {
  detailId: SandiId | null;
  onSelectDetail: (id: SandiId | null) => void;
  options: SandiOptions;
  onTryConvert: (id: SandiId, sampleInput: string) => void;
  onOpenReference: (id: SandiId) => void;
}

export const SandiEnsiklopediaTab: React.FC<SandiEnsiklopediaTabProps> = ({
  detailId,
  onSelectDetail,
  options,
  onTryConvert,
  onOpenReference,
}) => {
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<SandiCategory | 'all'>('all');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return SANDI_CATALOG.filter((item) => {
      if (category !== 'all' && item.category !== category) return false;
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.shortDesc.toLowerCase().includes(q) ||
        item.definition.toLowerCase().includes(q)
      );
    });
  }, [search, category]);

  if (detailId && SANDI_BY_ID[detailId]) {
    const meta = SANDI_BY_ID[detailId];
    const catObj = SANDI_CATEGORIES.find((c) => c.id === meta.category);
    const liveSample = convertSandi(meta.id, meta.sampleInput, 'encode', options);
    const refRows = getReferenceRows(meta.id, options).slice(0, 12);

    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-100">
          <button
            type="button"
            onClick={() => onSelectDetail(null)}
            className="inline-flex items-center gap-2 min-h-[40px] px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold transition-colors cursor-pointer"
          >
            <ArrowLeft size={15} />
            <span>Kembali ke Daftar Ensiklopedia</span>
          </button>

          <button
            type="button"
            onClick={() => onTryConvert(meta.id, meta.sampleInput)}
            className="inline-flex items-center gap-2 min-h-[42px] px-4 py-2 rounded-xl bg-gradient-to-r from-emerald-700 to-teal-700 hover:from-emerald-800 hover:to-teal-800 text-white text-xs font-bold tracking-wide shadow-xs transition-all cursor-pointer"
          >
            <Play size={14} />
            <span>COBA KONVERSI</span>
          </button>
        </div>

        {/* 1. Nama Sandi */}
        <div className="flex items-start gap-4">
          <div className="w-13 h-13 rounded-2xl bg-gradient-to-br from-emerald-800 to-teal-900 text-amber-200 flex items-center justify-center shrink-0 shadow-sm">
            <SandiIcon id={meta.id} size={24} />
          </div>
          <div className="space-y-1">
            <p className="text-xs font-medium text-slate-500">{catObj?.label}</p>
            <h3 className="font-display font-bold text-xl sm:text-2xl text-slate-900">
              {meta.name}
            </h3>
            <p className="text-sm text-slate-600">{meta.shortDesc}</p>
          </div>
        </div>

        {/* 2. Definisi, 3. Sejarah, 4. Tujuan, 5. Cara Kerja */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="bg-slate-50/80 border border-slate-200/80 rounded-2xl p-5 space-y-1.5">
            <h4 className="font-display font-bold text-sm text-slate-900">Definisi</h4>
            <p className="text-sm text-slate-600 leading-relaxed">{meta.definition}</p>
          </div>
          <div className="bg-slate-50/80 border border-slate-200/80 rounded-2xl p-5 space-y-1.5">
            <h4 className="font-display font-bold text-sm text-slate-900">Sejarah &amp; Latar Belakang</h4>
            <p className="text-sm text-slate-600 leading-relaxed">{meta.history}</p>
          </div>
          <div className="bg-slate-50/80 border border-slate-200/80 rounded-2xl p-5 space-y-1.5">
            <h4 className="font-display font-bold text-sm text-slate-900">Tujuan Penggunaan</h4>
            <p className="text-sm text-slate-600 leading-relaxed">{meta.purpose}</p>
          </div>
          <div className="bg-slate-50/80 border border-slate-200/80 rounded-2xl p-5 space-y-1.5">
            <h4 className="font-display font-bold text-sm text-slate-900">Cara Kerja</h4>
            <p className="text-sm text-slate-600 leading-relaxed">{meta.howItWorks}</p>
          </div>
        </div>

        {/* 6. Aturan Penulisan */}
        <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-2.5">
          <h4 className="font-display font-bold text-sm text-slate-900">Aturan Penulisan</h4>
          <ul className="list-disc pl-5 space-y-1.5 text-sm text-slate-600">
            {meta.writingRules.map((rule, idx) => (
              <li key={idx} className="leading-relaxed">{rule}</li>
            ))}
          </ul>
        </div>

        {/* 7. Cuplikan Tabel Alfabet / Simbol */}
        <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="font-display font-bold text-sm text-slate-900">
              Tabel Ringkas Alfabet / Simbol
            </h4>
            <button
              type="button"
              onClick={() => onOpenReference(meta.id)}
              className="text-xs font-semibold text-emerald-700 hover:text-emerald-900 cursor-pointer"
            >
              Lihat Tabel Lengkap →
            </button>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-2">
            {refRows.map((row) => {
              const jejakSign = meta.id === 'jejak' ? JEJAK_SIGNS.find((s) => s.code === row.code) : undefined;
              const tubuhSign = meta.id === 'isyarat_tubuh' ? ISYARAT_TUBUH_SIGNS.find((s) => s.code === row.code) : undefined;
              return (
                <div
                  key={`${row.letter}-${row.code}`}
                  className="p-2.5 rounded-xl bg-slate-50 border border-slate-200/80 flex flex-col items-center text-center gap-1"
                >
                  <span className="text-xs font-bold text-emerald-900 leading-tight">{row.letter}</span>
                  {(meta.id === 'kotak1' || meta.id === 'kotak2' || meta.id === 'kotak3' || meta.id === 'pigpen') && (
                    <BoxGlyphSvg
                      spec={
                        meta.id === 'kotak1'
                          ? KOTAK1_MAP[row.letter]
                          : meta.id === 'kotak2'
                          ? KOTAK2_MAP[row.letter]
                          : meta.id === 'kotak3'
                          ? KOTAK3_MAP[row.letter]
                          : PIGPEN_MAP[row.letter]
                      }
                      size={28}
                    />
                  )}
                  {meta.id === 'rumput' && RUMPUT_MAP[row.letter] && (
                    <RumputGlyphSvg pattern={RUMPUT_MAP[row.letter].pattern} height={24} />
                  )}
                  {meta.id === 'gambar' && <GambarIconSvg letter={row.letter} size={26} />}
                  {jejakSign && <JejakSignSvg id={jejakSign.id} size={30} />}
                  {tubuhSign && <IsyaratTubuhSvg id={tubuhSign.id} size={32} />}
                  <span className="font-mono text-[11px] text-slate-700 break-all">{row.code}</span>
                </div>
              );
            })}
          </div>
        </div>

        {/* 8 & 9. Contoh Pesan & Contoh Hasil Konversi */}
        <div className="bg-emerald-50/60 border border-emerald-200/80 rounded-2xl p-5 space-y-4">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
            <div className="lg:col-span-4 space-y-1">
              <h4 className="font-display font-bold text-sm text-emerald-950">Contoh Pesan</h4>
              <div className="bg-white border border-emerald-200 rounded-xl px-4 py-3 font-mono text-sm font-bold text-slate-900">
                {meta.sampleInput}
              </div>
            </div>
            <div className="lg:col-span-8 space-y-2">
              <h4 className="font-display font-bold text-sm text-emerald-950">Contoh Hasil Konversi</h4>
              {meta.hasVisualOutput ? (
                <div className="space-y-2">
                  <SandiVisualOutput
                    id={meta.id}
                    inputText={meta.sampleInput}
                    result={liveSample}
                    options={options}
                    compact
                  />
                  <div className="bg-white border border-emerald-200 rounded-xl px-3.5 py-2 font-mono text-xs text-slate-700 break-words">
                    {liveSample.output}
                  </div>
                </div>
              ) : (
                <div className="bg-slate-900 text-emerald-100 rounded-xl px-4 py-3 font-mono text-sm break-words">
                  {liveSample.output}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* 10. Cara Menerjemahkan & 11. Tips dan Trik */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-1.5">
            <h4 className="font-display font-bold text-sm text-slate-900">Cara Menerjemahkan</h4>
            <p className="text-sm text-slate-600 leading-relaxed">{meta.decodeGuide}</p>
          </div>
          <div className="bg-sky-50/60 border border-sky-200/80 rounded-2xl p-5 space-y-2">
            <div className="flex items-center gap-1.5 text-sky-900 font-display font-bold text-sm">
              <Lightbulb size={16} />
              <h4>Tips &amp; Trik</h4>
            </div>
            <ul className="list-disc pl-5 space-y-1 text-sm text-slate-700">
              {meta.tips.map((tip, i) => (
                <li key={i} className="leading-relaxed">{tip}</li>
              ))}
            </ul>
          </div>
        </div>

        {/* 12. Tombol COBA KONVERSI */}
        <div className="flex justify-end pt-2">
          <button
            type="button"
            onClick={() => onTryConvert(meta.id, meta.sampleInput)}
            className="inline-flex items-center gap-2 min-h-[46px] px-6 py-2.5 rounded-xl bg-gradient-to-r from-emerald-700 to-sky-700 hover:opacity-95 text-white text-xs font-bold tracking-wide shadow-sm transition-all cursor-pointer"
          >
            <Play size={15} />
            <span>COBA KONVERSI {meta.name.toUpperCase()}</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Search & Category Filter */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex items-center bg-slate-50 border border-slate-200 rounded-2xl w-full sm:max-w-md focus-within:bg-white focus-within:border-emerald-500">
          <Search size={16} className="ml-3.5 text-slate-400 shrink-0" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari ensiklopedia 22 sandi kepanduan..."
            aria-label="Cari ensiklopedia sandi"
            className="w-full min-h-[44px] bg-transparent px-3 py-2 text-sm text-slate-800 outline-none"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch('')}
              aria-label="Hapus pencarian ensiklopedia"
              className="p-2 mr-1 text-slate-400 hover:text-slate-700 cursor-pointer"
            >
              <X size={15} />
            </button>
          )}
        </div>
        <span className="text-xs text-slate-500 tabular-nums">
          Menampilkan {filtered.length} dari 22 ensiklopedia sandi
        </span>
      </div>

      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
        <button
          type="button"
          onClick={() => setCategory('all')}
          className={cn(
            'min-h-[38px] px-3.5 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer',
            category === 'all' ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
          )}
        >
          Semua Kategori
        </button>
        {SANDI_CATEGORIES.map((cat) => (
          <button
            key={cat.id}
            type="button"
            onClick={() => setCategory(cat.id)}
            className={cn(
              'min-h-[38px] px-3.5 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer',
              category === cat.id ? 'bg-emerald-700 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            )}
          >
            {cat.shortLabel}
          </button>
        ))}
      </div>

      {/* Encyclopedia Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
        {filtered.map((item) => {
          const catObj = SANDI_CATEGORIES.find((c) => c.id === item.category);
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectDetail(item.id)}
              className="group text-left bg-white border border-slate-200 hover:border-emerald-400 hover:shadow-md rounded-2xl p-4 transition-all flex flex-col justify-between gap-3 cursor-pointer"
            >
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-800 group-hover:bg-emerald-700 group-hover:text-white flex items-center justify-center shrink-0 transition-colors">
                  <SandiIcon id={item.id} size={18} />
                </div>
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="font-display font-bold text-sm text-slate-900 truncate">
                      {item.name}
                    </h4>
                    <ChevronRight size={15} className="text-slate-400 group-hover:text-emerald-700 shrink-0" />
                  </div>
                  <p className="text-xs text-slate-600 line-clamp-2 leading-relaxed">{item.shortDesc}</p>
                </div>
              </div>
              <div className="flex items-center justify-between text-[11px] text-slate-500 pt-2 border-t border-slate-100">
                <span>{catObj?.shortLabel}</span>
                <span className="font-semibold text-emerald-700">Baca Detail</span>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
};
