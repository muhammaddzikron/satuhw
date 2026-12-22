import React, { useEffect, useMemo, useState } from 'react';
import { Maximize2, Search, X, ZoomIn, ZoomOut, RotateCcw } from 'lucide-react';
import { KNOTS_CATALOG } from '../../../data/taliTemali/knotsCatalogData';
import { LASHINGS_CATALOG } from '../../../data/taliTemali/lashingsAndPioneeringData';
import { KNOT_REAL_PHOTOS, LASHING_REAL_PHOTOS } from '../../../data/taliTemali/realPhotos';
import { DifficultyLevel } from '../../../data/taliTemali/types';

type RealCatalogTab = 'semua' | 'simpul-dasar' | 'simpul-lanjutan' | 'ikatan';

interface RealTaliItem {
  id: string;
  category: Exclude<RealCatalogTab, 'semua'>;
  categoryLabel: string;
  name: string;
  internationalName: string;
  difficulty: DifficultyLevel;
  functionTitle: string;
  functionDetail: string;
  photo: string;
}

const CATALOG_TABS: Array<{ id: RealCatalogTab; label: string; count: number }> = [
  { id: 'semua', label: 'Semua Model', count: KNOTS_CATALOG.length + LASHINGS_CATALOG.length },
  {
    id: 'simpul-dasar',
    label: 'Simpul Dasar',
    count: KNOTS_CATALOG.filter((k) => k.category === 'simpul-dasar').length,
  },
  {
    id: 'simpul-lanjutan',
    label: 'Simpul Lanjutan',
    count: KNOTS_CATALOG.filter((k) => k.category === 'simpul-lanjutan').length,
  },
  { id: 'ikatan', label: 'Ikatan', count: LASHINGS_CATALOG.length },
];

export const TaliTemaliCurriculumModule: React.FC = () => {
  const [activeTab, setActiveTab] = useState<RealCatalogTab>('semua');
  const [search, setSearch] = useState('');
  const [difficultyFilter, setDifficultyFilter] = useState<'Semua' | DifficultyLevel>('Semua');
  const [lightboxItem, setLightboxItem] = useState<RealTaliItem | null>(null);
  const [zoomScale, setZoomScale] = useState<1 | 1.4 | 1.8>(1);

  const allItems = useMemo<RealTaliItem[]>(() => {
    const knotItems: RealTaliItem[] = KNOTS_CATALOG.map((k) => ({
      id: k.id,
      category: k.category,
      categoryLabel: k.category === 'simpul-dasar' ? 'Simpul Dasar' : 'Simpul Lanjutan',
      name: k.name,
      internationalName: k.internationalName,
      difficulty: k.difficulty,
      functionTitle: k.primaryFunction,
      functionDetail: k.definition,
      photo: KNOT_REAL_PHOTOS[k.id],
    }));

    const lashingItems: RealTaliItem[] = LASHINGS_CATALOG.map((l) => ({
      id: l.id,
      category: 'ikatan',
      categoryLabel: 'Ikatan',
      name: l.name,
      internationalName: l.internationalName,
      difficulty: l.difficulty,
      functionTitle: l.primaryFunction,
      functionDetail: l.examples.length > 0 ? `Contoh penerapan: ${l.examples.join(', ')}.` : l.primaryFunction,
      photo: LASHING_REAL_PHOTOS[l.id],
    }));

    return [...knotItems, ...lashingItems];
  }, []);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allItems.filter((item) => {
      if (activeTab !== 'semua' && item.category !== activeTab) return false;
      if (difficultyFilter !== 'Semua' && item.difficulty !== difficultyFilter) return false;
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.internationalName.toLowerCase().includes(q) ||
        item.functionTitle.toLowerCase().includes(q) ||
        item.functionDetail.toLowerCase().includes(q) ||
        item.categoryLabel.toLowerCase().includes(q)
      );
    });
  }, [allItems, activeTab, difficultyFilter, search]);

  useEffect(() => {
    if (!lightboxItem) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLightboxItem(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [lightboxItem]);

  const openLightbox = (item: RealTaliItem) => {
    setZoomScale(1);
    setLightboxItem(item);
  };

  return (
    <div className="space-y-5">
      {/* Header Ringkas */}
      <div className="space-y-1">
        <h3 className="text-lg sm:text-xl font-display font-bold text-slate-900">
          Katalog Model Tali Temali
        </h3>
        <p className="text-xs sm:text-sm text-slate-600">
          Menampilkan foto model tali temali asli beserta nama dan fungsinya agar mudah dikenali dan dipelajari. Klik foto untuk memperbesar detail.
        </p>
      </div>

      {/* Navigasi Kategori & Pencarian */}
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 pb-3">
          {CATALOG_TABS.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`min-h-[40px] px-3.5 py-2 rounded-xl border text-xs font-bold transition-colors cursor-pointer inline-flex items-center gap-2 ${
                  active
                    ? 'bg-emerald-700 text-white border-emerald-700 shadow-xs'
                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-emerald-50 hover:border-emerald-300'
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`font-mono text-[11px] tabular-nums ${
                    active ? 'text-emerald-100' : 'text-slate-400'
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="relative flex-1 max-w-md">
            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nama simpul, ikatan, atau fungsinya..."
              className="w-full min-h-[40px] pl-9 pr-3 py-2 rounded-xl border border-slate-200 bg-white text-xs sm:text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-emerald-500"
            />
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {(['Semua', 'Dasar', 'Menengah', 'Lanjutan'] as const).map((lvl) => (
              <button
                key={lvl}
                type="button"
                onClick={() => setDifficultyFilter(lvl)}
                className={`min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                  difficultyFilter === lvl
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                }`}
              >
                {lvl}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Grid Kartu Foto Real + Nama + Fungsi */}
      {filteredItems.length === 0 ? (
        <div className="bg-slate-50 border border-slate-200 rounded-2xl p-10 text-center space-y-2.5">
          <p className="text-sm font-bold text-slate-800">
            Tidak ada model tali temali yang cocok dengan pencarian Anda.
          </p>
          <button
            type="button"
            onClick={() => {
              setSearch('');
              setDifficultyFilter('Semua');
              setActiveTab('semua');
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold cursor-pointer"
          >
            Tampilkan Semua Model
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
          {filteredItems.map((item, idx) => (
            <article
              key={item.id}
              className="group bg-white border border-slate-200/90 hover:border-emerald-400 rounded-2xl overflow-hidden flex flex-col transition-all hover:shadow-sm"
            >
              {/* Foto / Diagram Model Tali Temali */}
              <div className="relative aspect-[4/3] w-full bg-white overflow-hidden border-b border-slate-100">
                <button
                  type="button"
                  onClick={() => openLightbox(item)}
                  className="flex items-center justify-center w-full h-full p-2 cursor-zoom-in focus:outline-none"
                  aria-label={`Perbesar gambar ${item.name}`}
                >
                  <img
                    src={item.photo}
                    alt={`Model tali temali ${item.name} (${item.internationalName})`}
                    loading="lazy"
                    className="max-w-full max-h-full w-auto h-auto object-contain transition-transform duration-300 group-hover:scale-[1.03]"
                  />
                </button>
                <button
                  type="button"
                  onClick={() => openLightbox(item)}
                  className="absolute bottom-2.5 right-2.5 w-8 h-8 inline-flex items-center justify-center rounded-xl bg-white/90 hover:bg-emerald-700 text-slate-700 hover:text-white border border-slate-200/90 shadow-xs transition-colors cursor-pointer"
                  title="Perbesar foto"
                  aria-label={`Perbesar foto ${item.name}`}
                >
                  <Maximize2 size={13} />
                </button>
              </div>

              {/* Nama & Fungsi */}
              <div className="p-4 flex flex-col flex-1 gap-2.5">
                <div className="space-y-0.5">
                  <div className="text-[11px] font-semibold text-slate-500 tabular-nums">
                    <span className="font-mono font-bold text-slate-400">
                      {String(idx + 1).padStart(2, '0')}
                    </span>
                    <span aria-hidden="true"> · </span>
                    <span className="text-emerald-700">{item.categoryLabel}</span>
                    <span aria-hidden="true"> · </span>
                    <span>{item.internationalName}</span>
                  </div>
                  <h4 className="text-base font-display font-bold text-slate-900 leading-snug">
                    {item.name}
                  </h4>
                </div>

                <div className="mt-auto pt-2.5 border-t border-slate-100 space-y-1">
                  <div className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
                    Fungsi
                  </div>
                  <p className="text-xs sm:text-[13px] font-semibold text-slate-800 leading-relaxed">
                    {item.functionTitle}
                  </p>
                  {item.functionDetail && item.functionDetail !== item.functionTitle && (
                    <p className="text-xs text-slate-600 leading-relaxed">
                      {item.functionDetail}
                    </p>
                  )}
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      {/* Lightbox Zoom Foto Real */}
      {lightboxItem && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Foto model tali temali: ${lightboxItem.name}`}
          className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6"
          onClick={() => setLightboxItem(null)}
        >
          <div
            className="bg-white rounded-3xl border border-slate-200 max-w-4xl w-full max-h-[92vh] flex flex-col overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 sm:px-6 py-3.5 border-b border-slate-200 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <h5 className="text-sm sm:text-base font-display font-bold text-slate-900 truncate">
                  {lightboxItem.name}
                </h5>
                <p className="text-xs text-slate-500 truncate">
                  {lightboxItem.categoryLabel} · {lightboxItem.internationalName}
                </p>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setZoomScale((z) => (z === 1.8 ? 1.4 : 1))}
                  disabled={zoomScale === 1}
                  className="min-h-[36px] min-w-[36px] p-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 disabled:opacity-40 text-slate-700 cursor-pointer disabled:cursor-not-allowed"
                  title="Perkecil"
                >
                  <ZoomOut size={15} />
                </button>
                <span className="text-xs font-mono font-bold text-slate-700 px-1 tabular-nums">
                  {Math.round(zoomScale * 100)}%
                </span>
                <button
                  type="button"
                  onClick={() => setZoomScale((z) => (z === 1 ? 1.4 : 1.8))}
                  disabled={zoomScale === 1.8}
                  className="min-h-[36px] min-w-[36px] p-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 disabled:opacity-40 text-slate-700 cursor-pointer disabled:cursor-not-allowed"
                  title="Perbesar"
                >
                  <ZoomIn size={15} />
                </button>
                <button
                  type="button"
                  onClick={() => setZoomScale(1)}
                  className="min-h-[36px] min-w-[36px] p-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 cursor-pointer"
                  title="Reset zoom"
                >
                  <RotateCcw size={14} />
                </button>
                <button
                  type="button"
                  onClick={() => setLightboxItem(null)}
                  className="min-h-[36px] min-w-[36px] p-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white cursor-pointer ml-1"
                  aria-label="Tutup pratinjau"
                >
                  <X size={16} />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-auto bg-white p-4 sm:p-6 flex">
              <img
                src={lightboxItem.photo}
                alt={`Model tali temali ${lightboxItem.name}`}
                className={
                  zoomScale === 1
                    ? 'm-auto max-w-full max-h-[64vh] w-auto h-auto object-contain rounded-xl transition-all duration-200'
                    : zoomScale === 1.4
                    ? 'm-auto w-[140%] max-w-none h-auto object-contain rounded-xl transition-all duration-200'
                    : 'm-auto w-[180%] max-w-none h-auto object-contain rounded-xl transition-all duration-200'
                }
              />
            </div>

            <div className="px-4 sm:px-6 py-3.5 border-t border-slate-200 bg-slate-50 space-y-1">
              <div className="text-[11px] font-bold uppercase tracking-wide text-emerald-700">
                Fungsi
              </div>
              <p className="text-xs sm:text-sm font-semibold text-slate-900 leading-relaxed">
                {lightboxItem.functionTitle}
              </p>
              {lightboxItem.functionDetail && lightboxItem.functionDetail !== lightboxItem.functionTitle && (
                <p className="text-xs text-slate-600 leading-relaxed">
                  {lightboxItem.functionDetail}
                </p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
