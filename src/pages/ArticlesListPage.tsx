import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Eye,
  Newspaper,
  Search,
  X
} from 'lucide-react';
import { Article } from '../types';
import { articleService } from '../services/articleService';
import {
  applyArticleSeoMeta,
  formatArticleDate,
  formatArticleViews,
  generateArticleExcerpt,
  resolveArticleImageUrl
} from '../utils/articleUtils';

const PAGE_SIZE = 9;

const ListThumbnail: React.FC<{ src?: string; alt: string }> = ({ src, alt }) => {
  const [failed, setFailed] = useState(false);
  const resolved = resolveArticleImageUrl(src);

  if (!resolved || failed) {
    return (
      <div className="w-full h-full bg-gradient-to-br from-emerald-900 via-teal-800 to-sky-900 flex flex-col items-center justify-center p-6 text-center">
        <Newspaper size={28} className="text-emerald-200/90 mb-2" />
        <span className="text-[11px] font-semibold uppercase tracking-[0.18em] text-teal-100/80">
          SATU HW News
        </span>
      </div>
    );
  }

  return (
    <img
      src={resolved}
      alt={alt}
      loading="lazy"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className="w-full h-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.03]"
    />
  );
};

export default function ArticlesListPage() {
  const [articles, setArticles] = useState<Article[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<'newest' | 'popular'>('newest');
  const [currentPage, setCurrentPage] = useState(1);

  useEffect(() => {
    document.title = 'Artikel & Berita Terkini | SATU HW';
    return () => {
      applyArticleSeoMeta(null);
    };
  }, []);

  useEffect(() => {
    let active = true;

    const loadArticles = async (forceRefresh = false) => {
      try {
        const list = await articleService.getPublishedArticles(forceRefresh);
        if (active) {
          setArticles(list.filter((a) => a.status === 'published'));
        }
      } catch {
        // Keep cached state
      } finally {
        if (active) setLoading(false);
      }
    };

    loadArticles(false);

    const handleUpdated = () => loadArticles(false);
    window.addEventListener('articles_updated', handleUpdated);
    return () => {
      active = false;
      window.removeEventListener('articles_updated', handleUpdated);
    };
  }, []);

  const filteredArticles = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = articles.filter((a) => {
      if (!q) return true;
      return (
        a.judul.toLowerCase().includes(q) ||
        a.cuplikan.toLowerCase().includes(q) ||
        a.created_by.toLowerCase().includes(q)
      );
    });

    if (sortBy === 'popular') {
      return [...list].sort((a, b) => (b.total_views || 0) - (a.total_views || 0));
    }

    return [...list].sort((a, b) => {
      const ta = new Date(a.tanggal_publikasi || a.tanggal_dibuat || 0).getTime() || 0;
      const tb = new Date(b.tanggal_publikasi || b.tanggal_dibuat || 0).getTime() || 0;
      return tb - ta;
    });
  }, [articles, searchQuery, sortBy]);

  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, sortBy]);

  const totalPages = Math.max(1, Math.ceil(filteredArticles.length / PAGE_SIZE));
  const pagedArticles = filteredArticles.slice(
    (currentPage - 1) * PAGE_SIZE,
    currentPage * PAGE_SIZE
  );

  return (
    <div className="space-y-8">
      {/* Masthead */}
      <header className="space-y-4 pb-6 border-b border-slate-200/80">
        <div className="flex items-center justify-between gap-4">
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-slate-600 hover:text-emerald-700 transition-colors"
          >
            <ArrowLeft size={15} />
            <span>Kembali ke Beranda</span>
          </Link>
          <span className="text-xs font-medium text-slate-500 tabular-nums">
            {articles.length} Artikel Terpublikasi
          </span>
        </div>

        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-5">
          <div className="space-y-1.5">
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-emerald-700">
              Portal Berita SATU HW
            </p>
            <h1 className="font-display font-bold text-2xl sm:text-3xl lg:text-4xl text-slate-900 tracking-tight">
              Artikel & Berita Terkini
            </h1>
            <p className="text-sm text-slate-600 max-w-2xl leading-relaxed">
              Liputan kegiatan, informasi resmi, dan catatan gerakan kepanduan Hizbul Wathan Kwartir Wilayah Jawa Tengah.
            </p>
          </div>

          {/* Search & Sort Controls */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 w-full lg:w-auto">
            <div className="relative flex-1 sm:w-72">
              <Search
                size={15}
                className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
              />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari judul atau topik berita..."
                aria-label="Cari artikel"
                className="w-full pl-9 pr-9 py-2.5 rounded-xl bg-white border border-slate-200 text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500 transition-all"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Hapus pencarian"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  <X size={14} />
                </button>
              )}
            </div>

            <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1 shrink-0">
              <button
                type="button"
                onClick={() => setSortBy('newest')}
                className={`flex-1 sm:flex-none px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  sortBy === 'newest'
                    ? 'bg-emerald-700 text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Terbaru
              </button>
              <button
                type="button"
                onClick={() => setSortBy('popular')}
                className={`flex-1 sm:flex-none px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  sortBy === 'popular'
                    ? 'bg-emerald-700 text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Terpopuler
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* Articles Grid */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <div
              key={i}
              className="rounded-2xl border border-slate-200/80 bg-white overflow-hidden"
            >
              <div className="aspect-video w-full bg-slate-100 animate-pulse" />
              <div className="p-5 space-y-3">
                <div className="h-3 w-36 rounded bg-slate-100 animate-pulse" />
                <div className="h-5 w-full rounded bg-slate-200/70 animate-pulse" />
                <div className="h-4 w-4/5 rounded bg-slate-100 animate-pulse" />
              </div>
            </div>
          ))}
        </div>
      ) : pagedArticles.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white py-16 px-6 text-center space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-emerald-50 text-emerald-700 flex items-center justify-center mx-auto">
            <Newspaper size={22} />
          </div>
          <h2 className="font-display font-bold text-lg text-slate-900">
            {searchQuery ? 'Artikel tidak ditemukan' : 'Belum ada artikel terpublikasi'}
          </h2>
          <p className="text-sm text-slate-500 max-w-md mx-auto">
            {searchQuery
              ? `Tidak ada artikel yang cocok dengan kata kunci "${searchQuery}". Coba kata kunci lain.`
              : 'Nantikan informasi dan liputan kegiatan terbaru dari Kwartir Wilayah Hizbul Wathan Jawa Tengah.'}
          </p>
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="mt-2 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold transition-colors cursor-pointer"
            >
              Reset Pencarian
            </button>
          )}
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {pagedArticles.map((article) => {
              const excerpt =
                article.cuplikan?.trim() || generateArticleExcerpt(article.isi_artikel, 155);
              const publishedDate = formatArticleDate(
                article.tanggal_publikasi || article.tanggal_dibuat
              );

              return (
                <article
                  key={article.id}
                  className="group bg-white rounded-2xl border border-slate-200/85 overflow-hidden shadow-xs hover:shadow-md hover:border-teal-300/80 transition-all duration-200 flex flex-col"
                >
                  <Link
                    to={`/artikel/${encodeURIComponent(article.slug)}`}
                    className="block aspect-video w-full overflow-hidden bg-slate-100 shrink-0"
                  >
                    <ListThumbnail src={article.thumbnail_url} alt={article.judul} />
                  </Link>

                  <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                    <div className="space-y-2.5">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 font-medium">
                        <time dateTime={article.tanggal_publikasi || article.tanggal_dibuat}>
                          {publishedDate}
                        </time>
                        <span className="text-slate-300" aria-hidden="true">|</span>
                        <span className="inline-flex items-center gap-1 tabular-nums">
                          <Eye size={13} className="text-slate-400" aria-hidden="true" />
                          {formatArticleViews(article.total_views)}
                        </span>
                      </div>

                      <h2 className="font-display font-bold text-base sm:text-[17px] text-slate-900 group-hover:text-emerald-800 transition-colors leading-snug line-clamp-2">
                        <Link to={`/artikel/${encodeURIComponent(article.slug)}`}>
                          {article.judul}
                        </Link>
                      </h2>

                      {excerpt && (
                        <p className="text-xs sm:text-sm text-slate-600 leading-relaxed line-clamp-3">
                          {excerpt}
                        </p>
                      )}
                    </div>

                    <div className="pt-3 border-t border-slate-100 flex items-center justify-between">
                      <Link
                        to={`/artikel/${encodeURIComponent(article.slug)}`}
                        className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-emerald-700 group-hover:text-teal-700 transition-colors"
                      >
                        <span>Baca Selengkapnya</span>
                        <ArrowRight
                          size={14}
                          className="transition-transform duration-200 group-hover:translate-x-1"
                        />
                      </Link>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>

          {/* Pagination */}
          {totalPages > 1 && (
            <nav
              aria-label="Navigasi Halaman Artikel"
              className="pt-4 flex items-center justify-between border-t border-slate-200/80"
            >
              <p className="text-xs text-slate-500 tabular-nums">
                Halaman {currentPage} dari {totalPages}
              </p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={currentPage <= 1}
                  onClick={() => {
                    setCurrentPage((p) => Math.max(1, p - 1));
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition-colors"
                >
                  <ChevronLeft size={14} />
                  <span>Sebelumnya</span>
                </button>
                <button
                  type="button"
                  disabled={currentPage >= totalPages}
                  onClick={() => {
                    setCurrentPage((p) => Math.min(totalPages, p + 1));
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition-colors"
                >
                  <span>Berikutnya</span>
                  <ChevronRight size={14} />
                </button>
              </div>
            </nav>
          )}
        </>
      )}
    </div>
  );
}
