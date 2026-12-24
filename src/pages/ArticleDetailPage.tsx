import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  Clock,
  Eye,
  Newspaper,
  ShieldAlert,
  User as UserIcon
} from 'lucide-react';
import { Article } from '../types';
import { articleService } from '../services/articleService';
import { useAuthStore } from '../store/useAuthStore';
import { isAdminPortalUser } from '../utils/authRoles';
import {
  DEFAULT_ARTICLE_THUMBNAIL,
  applyArticleSeoMeta,
  applyArticleThumbnailFallback,
  estimateReadingMinutes,
  formatArticleDate,
  formatArticleViews,
  generateArticleExcerpt,
  resolveArticleImageUrl,
  sanitizeArticleHtml
} from '../utils/articleUtils';
import { ArticleShareButtons } from '../components/articles/ArticleShareButtons';

const RelatedThumbnail: React.FC<{ src?: string; alt: string }> = ({ src, alt }) => {
  const [failed, setFailed] = useState(false);
  const resolved = resolveArticleImageUrl(src);

  useEffect(() => {
    setFailed(false);
  }, [resolved]);

  const effectiveSrc = !resolved || failed ? DEFAULT_ARTICLE_THUMBNAIL : resolved;

  return (
    <img
      key={effectiveSrc}
      src={effectiveSrc}
      alt={alt}
      loading="lazy"
      referrerPolicy="no-referrer"
      onError={(e) => {
        if (resolved && !failed) {
          setFailed(true);
        } else {
          applyArticleThumbnailFallback(e.currentTarget);
        }
      }}
      className="w-full h-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.03]"
    />
  );
};

export default function ArticleDetailPage() {
  const { slug = '' } = useParams<{ slug: string }>();
  const decodedSlug = useMemo(() => {
    try {
      return decodeURIComponent(slug).trim();
    } catch {
      return slug.trim();
    }
  }, [slug]);

  const { user, isAuthenticated } = useAuthStore();
  const isAdmin = isAuthenticated && isAdminPortalUser(user);

  const [article, setArticle] = useState<Article | null>(null);
  const [relatedArticles, setRelatedArticles] = useState<Article[]>([]);
  const [loading, setLoading] = useState(true);
  const [viewsCount, setViewsCount] = useState(0);
  const [heroImageFailed, setHeroImageFailed] = useState(false);
  const trackedArticleIdRef = useRef<string>('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    setHeroImageFailed(false);
    window.scrollTo({ top: 0, behavior: 'auto' });

    const fetchDetail = async () => {
      try {
        const [found, publishedList] = await Promise.all([
          articleService.getArticleBySlug(decodedSlug, { allowDraft: isAdmin }),
          articleService.getPublishedArticles(false)
        ]);

        if (!active) return;

        // Strictly prevent public users from accessing non-published articles
        const visibleArticle =
          found && (found.status === 'published' || isAdmin) ? found : null;

        setArticle(visibleArticle);
        setViewsCount(visibleArticle ? Number(visibleArticle.total_views) || 0 : 0);

        const related = publishedList
          .filter((item) => item.status === 'published' && item.slug !== decodedSlug)
          .slice(0, 3);
        setRelatedArticles(related);
      } catch {
        if (active) setArticle(null);
      } finally {
        if (active) setLoading(false);
      }
    };

    fetchDetail();

    return () => {
      active = false;
    };
  }, [decodedSlug, isAdmin]);

  // Apply dynamic SEO / Open Graph / Twitter Card / JSON-LD metadata
  useEffect(() => {
    if (article && article.status === 'published') {
      applyArticleSeoMeta(article);
    } else if (article) {
      document.title = `${article.judul} (Pratinjau) | SATU HW`;
    } else if (!loading) {
      document.title = 'Artikel Tidak Ditemukan | SATU HW';
    }
    return () => {
      applyArticleSeoMeta(null);
    };
  }, [article, loading]);

  // Deduplicated view counter: only increments when opening a published article detail page
  useEffect(() => {
    if (!article || article.status !== 'published') return;
    if (trackedArticleIdRef.current === article.id) return;
    trackedArticleIdRef.current = article.id;

    let active = true;
    articleService.trackArticleView(article).then((updatedViews) => {
      if (active && typeof updatedViews === 'number') {
        setViewsCount(updatedViews);
      }
    });

    return () => {
      active = false;
    };
  }, [article?.id, article?.status]);

  const sanitizedBodyHtml = useMemo(
    () => sanitizeArticleHtml(article?.isi_artikel || ''),
    [article?.isi_artikel]
  );

  const readingMinutes = useMemo(
    () => estimateReadingMinutes(article?.isi_artikel || ''),
    [article?.isi_artikel]
  );

  const heroImageUrl = useMemo(
    () => resolveArticleImageUrl(article?.thumbnail_url),
    [article?.thumbnail_url]
  );

  if (loading) {
    return (
      <div className="w-full space-y-6 py-4">
        <div className="h-4 w-44 rounded bg-slate-200 animate-pulse" />
        <div className="space-y-3">
          <div className="h-9 w-full rounded bg-slate-200/90 animate-pulse" />
          <div className="h-9 w-3/4 rounded bg-slate-200/80 animate-pulse" />
          <div className="h-4 w-64 rounded bg-slate-100 animate-pulse" />
        </div>
        <div className="aspect-video w-full rounded-2xl bg-slate-200/70 animate-pulse" />
        <div className="space-y-3 pt-2">
          <div className="h-4 w-full rounded bg-slate-100 animate-pulse" />
          <div className="h-4 w-full rounded bg-slate-100 animate-pulse" />
          <div className="h-4 w-5/6 rounded bg-slate-100 animate-pulse" />
        </div>
      </div>
    );
  }

  if (!article) {
    return (
      <div className="max-w-2xl mx-auto my-8 rounded-2xl border border-slate-200 bg-white p-8 sm:p-12 text-center space-y-4">
        <div className="w-14 h-14 rounded-2xl bg-slate-100 text-slate-500 flex items-center justify-center mx-auto">
          <Newspaper size={26} />
        </div>
        <h1 className="font-display font-bold text-2xl text-slate-900">
          Artikel Tidak Ditemukan
        </h1>
        <p className="text-sm text-slate-600 leading-relaxed">
          Maaf, artikel yang Anda cari tidak tersedia, telah dihapus, atau belum dipublikasikan.
        </p>
        <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
          <Link
            to="/artikel"
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-semibold transition-colors"
          >
            <ArrowLeft size={15} />
            <span>Lihat Semua Artikel</span>
          </Link>
          <Link
            to="/"
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 text-sm font-semibold transition-colors"
          >
            <span>Ke Beranda</span>
          </Link>
        </div>
      </div>
    );
  }

  const publishedDate = formatArticleDate(
    article.tanggal_publikasi || article.tanggal_dibuat
  );

  return (
    <div className="space-y-12">
      {/* Main Editorial Article Container */}
      <article className="w-full">
        {/* Top Breadcrumb Navigation */}
        <nav
          aria-label="Navigasi Artikel"
          className="flex flex-wrap items-center justify-between gap-3 pb-6 mb-6 border-b border-slate-200/80"
        >
          <Link
            to="/artikel"
            className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-slate-600 hover:text-emerald-700 transition-colors"
          >
            <ArrowLeft size={15} />
            <span>Kembali ke Daftar Artikel</span>
          </Link>
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <Link to="/" className="hover:text-emerald-700 transition-colors">
              Beranda
            </Link>
            <span aria-hidden="true">/</span>
            <Link to="/artikel" className="hover:text-emerald-700 transition-colors">
              Artikel & Berita
            </Link>
          </div>
        </nav>

        {/* Admin Draft / Archived Notice */}
        {article.status !== 'published' && (
          <div className="mb-6 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 flex items-center justify-between gap-3 text-xs sm:text-sm text-amber-900">
            <div className="flex items-center gap-2.5">
              <ShieldAlert size={17} className="text-amber-700 shrink-0" />
              <span>
                <strong>Mode Pratinjau Admin:</strong> Artikel ini berstatus{' '}
                <strong className="uppercase">{article.status}</strong> dan belum tampil ke publik. Jumlah views tidak bertambah.
              </span>
            </div>
            <Link
              to="/admin?tab=artikel"
              className="text-xs font-semibold text-amber-900 underline whitespace-nowrap shrink-0"
            >
              Kelola
            </Link>
          </div>
        )}

        {/* Article Header */}
        <header className="space-y-4">
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-emerald-700">
            Artikel & Berita SATU HW
          </p>

          <h1 className="font-display font-bold text-2xl sm:text-3xl lg:text-[40px] text-slate-900 leading-[1.18] tracking-tight">
            {article.judul}
          </h1>

          {/* Clean Editorial Meta Bar */}
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2 pt-1 text-xs sm:text-sm text-slate-500 font-medium">
            <time
              dateTime={article.tanggal_publikasi || article.tanggal_dibuat}
              className="text-slate-700 font-semibold"
            >
              {publishedDate}
            </time>
            <span className="text-slate-300" aria-hidden="true">|</span>
            <span className="inline-flex items-center gap-1.5 tabular-nums">
              <Eye size={15} className="text-slate-400" aria-hidden="true" />
              {formatArticleViews(viewsCount)}
            </span>
            <span className="text-slate-300" aria-hidden="true">|</span>
            <span className="inline-flex items-center gap-1.5 tabular-nums">
              <Clock size={14} className="text-slate-400" aria-hidden="true" />
              {readingMinutes} menit baca
            </span>
            {article.created_by && (
              <>
                <span className="text-slate-300" aria-hidden="true">|</span>
                <span className="inline-flex items-center gap-1.5">
                  <UserIcon size={14} className="text-slate-400" aria-hidden="true" />
                  {article.created_by}
                </span>
              </>
            )}
          </div>
        </header>

        {/* Hero 16:9 Thumbnail (falls back to default SATU HW banner if empty or broken) */}
        <figure className="mt-7 mb-8">
          <div className="aspect-video max-h-[540px] w-full overflow-hidden rounded-2xl bg-slate-100 border border-slate-200/80 shadow-xs">
            <img
              key={heroImageUrl && !heroImageFailed ? heroImageUrl : DEFAULT_ARTICLE_THUMBNAIL}
              src={heroImageUrl && !heroImageFailed ? heroImageUrl : DEFAULT_ARTICLE_THUMBNAIL}
              alt={article.judul}
              referrerPolicy="no-referrer"
              onError={(e) => {
                if (heroImageUrl && !heroImageFailed) {
                  setHeroImageFailed(true);
                } else {
                  applyArticleThumbnailFallback(e.currentTarget);
                }
              }}
              className="w-full h-full object-cover"
            />
          </div>
        </figure>

        {/* Sanitized Rich Text Article Body */}
        <div className="mt-8 bg-white rounded-2xl border border-slate-200/75 p-5 sm:p-8 lg:p-10 shadow-xs">
          <div
            className="article-prose max-w-none"
            dangerouslySetInnerHTML={{ __html: sanitizedBodyHtml }}
          />

          {/* Share Section */}
          <div className="mt-10 pt-6 border-t border-slate-200/80 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <h2 className="font-display font-bold text-sm sm:text-base text-slate-900">
                Bagikan Artikel Ini
              </h2>
              <span className="text-xs text-slate-500">
                Bagikan ke WhatsApp, media sosial, atau salin tautan langsung
              </span>
            </div>
            <ArticleShareButtons article={article} />
          </div>
        </div>
      </article>

      {/* Related / Latest Published Articles */}
      {relatedArticles.length > 0 && (
        <section
          aria-labelledby="related-articles-heading"
          className="w-full pt-8 border-t border-slate-200/80 space-y-6"
        >
          <div className="flex items-end justify-between gap-4">
            <div className="flex items-center gap-2.5">
              <span
                className="w-1.5 h-5 rounded-full bg-gradient-to-b from-emerald-600 to-sky-600 shrink-0"
                aria-hidden="true"
              />
              <h2
                id="related-articles-heading"
                className="font-display font-bold text-lg sm:text-xl text-slate-900"
              >
                Artikel & Berita Lainnya
              </h2>
            </div>
            <Link
              to="/artikel"
              className="inline-flex items-center gap-1 text-xs sm:text-sm font-semibold text-teal-700 hover:text-sky-700 transition-colors"
            >
              <span>Lihat Semua</span>
              <ArrowRight size={14} />
            </Link>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {relatedArticles.map((item) => {
              const itemExcerpt =
                item.cuplikan?.trim() || generateArticleExcerpt(item.isi_artikel, 120);
              return (
                <article
                  key={item.id}
                  className="group bg-white rounded-2xl border border-slate-200/85 overflow-hidden shadow-xs hover:shadow-md hover:border-teal-300/80 transition-all duration-200 flex flex-col"
                >
                  <Link
                    to={`/artikel/${encodeURIComponent(item.slug)}`}
                    className="block aspect-video w-full overflow-hidden bg-slate-100 shrink-0"
                  >
                    <RelatedThumbnail src={item.thumbnail_url} alt={item.judul} />
                  </Link>
                  <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                    <div className="space-y-2">
                      <div className="flex items-center gap-2 text-[11px] text-slate-500 font-medium">
                        <time dateTime={item.tanggal_publikasi || item.tanggal_dibuat}>
                          {formatArticleDate(item.tanggal_publikasi || item.tanggal_dibuat)}
                        </time>
                        <span className="text-slate-300" aria-hidden="true">|</span>
                        <span className="inline-flex items-center gap-1 tabular-nums">
                          <Eye size={12} className="text-slate-400" aria-hidden="true" />
                          {formatArticleViews(item.total_views)}
                        </span>
                      </div>
                      <h3 className="font-display font-bold text-sm sm:text-base text-slate-900 group-hover:text-emerald-800 transition-colors leading-snug line-clamp-2">
                        <Link to={`/artikel/${encodeURIComponent(item.slug)}`}>
                          {item.judul}
                        </Link>
                      </h3>
                      {itemExcerpt && (
                        <p className="text-xs text-slate-600 line-clamp-2 leading-relaxed">
                          {itemExcerpt}
                        </p>
                      )}
                    </div>
                    <Link
                      to={`/artikel/${encodeURIComponent(item.slug)}`}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 group-hover:text-teal-700"
                    >
                      <span>Baca Selengkapnya</span>
                      <ArrowRight size={13} />
                    </Link>
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
