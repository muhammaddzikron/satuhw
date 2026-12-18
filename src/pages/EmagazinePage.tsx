import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, BookOpen, FileText, RefreshCw, Search, X } from 'lucide-react';
import type { EMagazine } from '../types';
import { emagazineService } from '../services/emagazineService';
import { formatMagazineDate } from '../utils/emagazineUtils';
import { FlipbookReaderModal } from '../components/emagazine/FlipbookReaderModal';

export default function EmagazinePage() {
  const [magazines, setMagazines] = useState<EMagazine[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeMagazine, setActiveMagazine] = useState<EMagazine | null>(null);

  useEffect(() => {
    let active = true;
    const cached = emagazineService.getCachedMagazines({ includeAll: false });
    if (cached.length > 0) {
      setMagazines(cached);
      setLoading(false);
    } else {
      setLoading(true);
    }

    void emagazineService
      .listMagazines({ includeAll: false })
      .then((items) => {
        if (!active) return;
        setMagazines(items);
        setLoading(false);
      })
      .catch(() => {
        if (active) setLoading(false);
      });

    const onLocalUpdate = () => {
      if (!active) return;
      setMagazines(emagazineService.getCachedMagazines({ includeAll: false }));
    };
    window.addEventListener('emagazines_updated', onLocalUpdate);

    return () => {
      active = false;
      window.removeEventListener('emagazines_updated', onLocalUpdate);
    };
  }, []);

  const filteredMagazines = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return magazines;
    return magazines.filter((m) => m.title.toLowerCase().includes(q));
  }, [magazines, searchQuery]);

  const handleRefresh = async () => {
    setLoading(true);
    try {
      const items = await emagazineService.listMagazines({ includeAll: false });
      setMagazines(items);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-4 sm:space-y-6">
      <div className="flex items-center justify-between gap-3">
        <Link
          to="/"
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-slate-200/80 bg-white hover:bg-emerald-50 hover:border-emerald-200 hover:text-emerald-800 text-xs sm:text-sm font-semibold text-slate-700 shadow-2xs transition-colors"
        >
          <ArrowLeft size={16} />
          <span>Kembali ke Beranda</span>
        </Link>
        {!loading && (
          <span className="text-xs font-medium text-slate-500 tabular-nums">
            {magazines.length} E-Majalah Tersedia
          </span>
        )}
      </div>

      <section className="rounded-3xl border border-slate-200/80 bg-white p-5 sm:p-7">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start sm:items-center gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-emerald-700 to-teal-900 text-amber-200 flex items-center justify-center shadow-sm shrink-0">
              <BookOpen size={24} />
            </div>
            <div>
              <h1 className="text-xl sm:text-2xl font-display font-extrabold text-slate-900 tracking-tight">
                E-Majalah Hizbul Wathan
              </h1>
              <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
                Perpustakaan digital majalah, buletin, buku, dan modul pelatihan dalam tampilan flipbook interaktif.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 w-full lg:w-auto">
            <div className="relative flex-1 lg:w-72">
              <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari judul E-Majalah..."
                className="w-full h-10 pl-10 pr-9 rounded-xl border border-slate-200 bg-slate-50/70 focus:bg-white text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-500/15 transition-colors"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Bersihkan pencarian"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-md text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  <X size={14} />
                </button>
              )}
            </div>
            <button
              type="button"
              onClick={handleRefresh}
              title="Muat ulang rak E-Majalah"
              className="h-10 w-10 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 flex items-center justify-center shrink-0 transition-colors cursor-pointer"
            >
              <RefreshCw size={16} className={loading ? 'animate-spin' : ''} />
            </button>
          </div>
        </div>
      </section>

      {loading ? (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4 sm:gap-5">
          {Array.from({ length: 10 }).map((_, idx) => (
            <div
              key={idx}
              className="rounded-2xl border border-slate-200/80 bg-white p-3 space-y-3 animate-pulse"
            >
              <div className="w-full aspect-[3/4] rounded-xl bg-slate-100" />
              <div className="h-4 w-4/5 rounded bg-slate-100" />
              <div className="h-3 w-1/2 rounded bg-slate-100" />
            </div>
          ))}
        </div>
      ) : filteredMagazines.length === 0 ? (
        <div className="rounded-3xl border border-slate-200/80 bg-white p-10 sm:p-14 text-center space-y-3">
          <div className="w-16 h-16 mx-auto rounded-2xl bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-400">
            <BookOpen size={30} />
          </div>
          <div className="space-y-1 max-w-md mx-auto">
            <h2 className="text-base sm:text-lg font-bold text-slate-900">
              {searchQuery ? 'E-Majalah Tidak Ditemukan' : 'Rak E-Majalah Masih Kosong'}
            </h2>
            <p className="text-xs sm:text-sm text-slate-500">
              {searchQuery
                ? `Tidak ada publikasi berjudul "${searchQuery}". Coba kata kunci lain.`
                : 'Belum ada E-Majalah yang dipublikasikan saat ini. Nantikan edisi terbaru dari Admin.'}
            </p>
          </div>
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold cursor-pointer"
            >
              Tampilkan Semua E-Majalah
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4 sm:gap-5">
          {filteredMagazines.map((mag) => (
            <article
              key={mag.id}
              className="group rounded-2xl border border-slate-200/80 bg-white p-2.5 sm:p-3 flex flex-col justify-between transition-all duration-200 hover:-translate-y-1 hover:shadow-lg hover:border-emerald-300/80"
            >
              <button
                type="button"
                onClick={() => setActiveMagazine(mag)}
                className="w-full text-left flex flex-col gap-3 cursor-pointer focus:outline-none"
              >
                <div className="relative w-full rounded-xl bg-slate-100/90 border border-slate-200/70 overflow-hidden flex items-center justify-center p-1.5">
                  <div
                    className="w-full overflow-hidden rounded-lg bg-white shadow-xs"
                    style={{ aspectRatio: String(mag.cover_aspect_ratio || 0.707) }}
                  >
                    {mag.cover_url ? (
                      <img
                        src={mag.cover_url}
                        alt={`Sampul ${mag.title}`}
                        loading="lazy"
                        className="w-full h-full object-contain bg-white transition-transform duration-300 group-hover:scale-[1.02]"
                      />
                    ) : (
                      <div className="w-full h-full flex flex-col items-center justify-center gap-2 text-slate-400 bg-slate-50">
                        <FileText size={28} />
                      </div>
                    )}
                  </div>
                </div>

                <div className="px-1 space-y-1">
                  <h2 className="text-xs sm:text-sm font-bold text-slate-900 line-clamp-2 leading-snug group-hover:text-emerald-800 transition-colors">
                    {mag.title}
                  </h2>
                  <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500 font-mono tabular-nums">
                    <span>{mag.total_pages} Halaman</span>
                    <span className="truncate">{formatMagazineDate(mag.published_at || mag.updated_at)}</span>
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setActiveMagazine(mag)}
                className="mt-3 w-full h-9 rounded-xl bg-emerald-50 group-hover:bg-emerald-700 border border-emerald-200/80 group-hover:border-emerald-700 text-emerald-800 group-hover:text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              >
                <BookOpen size={14} />
                <span>Baca Flipbook</span>
              </button>
            </article>
          ))}
        </div>
      )}

      {activeMagazine && (
        <FlipbookReaderModal
          magazine={activeMagazine}
          isPreview={false}
          onClose={() => setActiveMagazine(null)}
        />
      )}
    </div>
  );
}
