import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, ChevronRight, Eye, Newspaper } from 'lucide-react';
import { Article } from '../../types';
import { articleService } from '../../services/articleService';
import { useAuthStore } from '../../store/useAuthStore';
import { isAdminPortalUser } from '../../utils/authRoles';
import {
  formatArticleDate,
  formatArticleViews,
  generateArticleExcerpt,
  resolveArticleImageUrl
} from '../../utils/articleUtils';

const MAX_HOME_ARTICLES_DESKTOP = 3;
const MAX_HOME_ARTICLES_COMPACT = 2;

const ArticleCardThumbnail: React.FC<{ src?: string; alt: string }> = ({ src, alt }) => {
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

export const HomeArticlesSection: React.FC = () => {
  const { user, isAuthenticated } = useAuthStore();
  const isAdmin = isAuthenticated && isAdminPortalUser(user);

  const [articles, setArticles] = useState<Article[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;

    const loadPublished = async (forceRefresh = false) => {
      try {
        const list = await articleService.getPublishedArticles(forceRefresh);
        if (active) {
          setArticles(list.filter((a) => a.status === 'published'));
        }
      } catch {
        // Keep current state on transient network failure
      } finally {
        if (active) setLoading(false);
      }
    };

    loadPublished(false);

    const handleRealtimeUpdate = () => {
      loadPublished(false);
    };
    window.addEventListener('articles_updated', handleRealtimeUpdate);

    return () => {
      active = false;
      window.removeEventListener('articles_updated', handleRealtimeUpdate);
    };
  }, []);

  if (loading) {
    return (
      <section
        aria-label="Artikel dan Berita Terkini"
        className="pt-8 border-t border-slate-200/80 space-y-5 sm:space-y-6"
      >
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 sm:gap-4">
          <div className="space-y-2">
            <div className="h-5 w-48 rounded bg-slate-200/80 animate-pulse" />
            <div className="h-3.5 w-64 sm:w-72 rounded bg-slate-100 animate-pulse" />
          </div>
          <div className="h-4 w-28 rounded bg-slate-100 animate-pulse" />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5 lg:gap-6">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className={`rounded-2xl border border-slate-200/80 bg-white overflow-hidden ${
                i > MAX_HOME_ARTICLES_COMPACT ? 'hidden lg:block' : ''
              }`}
            >
              <div className="aspect-video w-full bg-slate-100 animate-pulse" />
              <div className="p-4 sm:p-5 space-y-3">
                <div className="h-3 w-36 rounded bg-slate-100 animate-pulse" />
                <div className="h-5 w-full rounded bg-slate-200/70 animate-pulse" />
                <div className="h-4 w-4/5 rounded bg-slate-100 animate-pulse" />
              </div>
            </div>
          ))}
        </div>
      </section>
    );
  }

  if (articles.length === 0) {
    if (!isAdmin) return null;
    return (
      <section
        aria-label="Artikel dan Berita Terkini"
        className="pt-8 border-t border-slate-200/80"
      >
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white/80 p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2.5">
              <span
                className="w-1.5 h-5 rounded-full bg-gradient-to-b from-emerald-600 to-sky-600 shrink-0"
                aria-hidden="true"
              />
              <h2 className="font-display font-bold text-lg text-slate-900">
                Artikel & Berita Terkini
              </h2>
            </div>
            <p className="text-sm text-slate-500">
              Belum ada artikel yang dipublikasikan. Publikasikan berita pertama Anda melalui Dasbor Admin.
            </p>
          </div>
          <Link
            to="/admin?tab=artikel"
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
          >
            <Newspaper size={15} />
            <span>Kelola Artikel / Berita</span>
          </Link>
        </div>
      </section>
    );
  }

  const displayedArticles = articles.slice(0, MAX_HOME_ARTICLES_DESKTOP);
  const hasMoreDesktop = articles.length > MAX_HOME_ARTICLES_DESKTOP;
  const hasMoreCompact = articles.length > MAX_HOME_ARTICLES_COMPACT;
  const gridColsClass =
    displayedArticles.length === 1
      ? 'grid-cols-1'
      : displayedArticles.length === 2
        ? 'grid-cols-1 sm:grid-cols-2'
        : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3';

  return (
    <section
      aria-labelledby="home-articles-heading"
      className="pt-8 border-t border-slate-200/80 space-y-5 sm:space-y-6"
    >
      {/* Editorial Section Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 sm:gap-4">
        <div className="space-y-1 max-w-2xl">
          <div className="flex items-center gap-2.5">
            <span
              className="w-1.5 h-5 rounded-full bg-gradient-to-b from-emerald-600 to-sky-600 shrink-0"
              aria-hidden="true"
            />
            <h2
              id="home-articles-heading"
              className="font-display font-bold text-lg sm:text-xl text-slate-900 tracking-tight"
            >
              Artikel & Berita Terkini
            </h2>
          </div>
          <p className="text-xs sm:text-sm text-slate-500 leading-relaxed">
            Kabar terbaru, liputan kegiatan, dan informasi resmi Gerakan Kepanduan Hizbul Wathan Jawa Tengah
          </p>
        </div>

        <Link
          to="/artikel"
          className="inline-flex items-center gap-1 text-xs sm:text-sm font-semibold text-teal-700 hover:text-sky-700 group whitespace-nowrap transition-colors self-start sm:self-auto shrink-0"
        >
          <span>Lihat Semua Artikel</span>
          <ChevronRight
            size={15}
            className="transition-transform duration-200 group-hover:translate-x-0.5"
          />
        </Link>
      </div>

      {/* Responsive News Card Grid: max 2 on mobile & tablet (< lg), max 3 on desktop (lg+) */}
      <div className={`grid ${gridColsClass} gap-4 sm:gap-5 lg:gap-6`}>
        {displayedArticles.map((article, idx) => {
          const excerpt =
            article.cuplikan?.trim() || generateArticleExcerpt(article.isi_artikel, 155);
          const publishedDate = formatArticleDate(
            article.tanggal_publikasi || article.tanggal_dibuat
          );
          const isSingleCard = displayedArticles.length === 1;
          const hideOnCompact = idx >= MAX_HOME_ARTICLES_COMPACT;

          return (
            <article
              key={article.id}
              className={`group bg-white rounded-2xl border border-slate-200/85 overflow-hidden shadow-xs hover:shadow-md hover:border-teal-300/80 transition-all duration-200 ${
                hideOnCompact ? 'hidden lg:flex' : 'flex'
              } ${isSingleCard ? 'flex-col md:flex-row' : 'flex-col'}`}
            >
              <Link
                to={`/artikel/${encodeURIComponent(article.slug)}`}
                className={`block overflow-hidden bg-slate-100 shrink-0 ${
                  isSingleCard
                    ? 'aspect-video md:w-1/2 lg:w-[46%]'
                    : 'aspect-video w-full'
                }`}
              >
                <ArticleCardThumbnail
                  src={article.thumbnail_url}
                  alt={article.judul}
                />
              </Link>

              <div className="p-4 sm:p-5 flex-1 flex flex-col justify-between gap-3.5 sm:gap-4">
                <div className="space-y-2 sm:space-y-2.5">
                  {/* Clean Editorial Metadata Line */}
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

                  {/* Headline */}
                  <h3 className="font-display font-bold text-base sm:text-[17px] text-slate-900 group-hover:text-emerald-800 transition-colors leading-snug line-clamp-2">
                    <Link
                      to={`/artikel/${encodeURIComponent(article.slug)}`}
                      className="focus:outline-none focus-visible:underline"
                    >
                      {article.judul}
                    </Link>
                  </h3>

                  {/* 2-3 Line Excerpt */}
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

      {/* Explicit "Lihat Semua Artikel" CTA Button when more published articles exist than displayed */}
      {hasMoreCompact && (
        <div className={`pt-1 sm:pt-2 justify-center ${hasMoreDesktop ? 'flex' : 'flex lg:hidden'}`}>
          <Link
            to="/artikel"
            className="inline-flex items-center justify-center gap-2 w-full sm:w-auto px-6 py-3 rounded-xl bg-white hover:bg-emerald-50 text-emerald-800 border border-emerald-200 hover:border-emerald-300 text-sm font-semibold shadow-xs transition-all"
          >
            <span>Lihat Semua Artikel ({articles.length})</span>
            <ArrowRight size={15} />
          </Link>
        </div>
      )}
    </section>
  );
};
