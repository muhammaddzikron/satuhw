import DOMPurify from 'dompurify';
import { Article } from '../types';
import { extractDriveFileId, getDriveDirectLink } from '../lib/utils';

const DEFAULT_SITE_TITLE = 'SATU HW JATENG';
const DEFAULT_SITE_DESCRIPTION =
  'Aplikasi Super Apps Hizbul Wathan Jawa Tengah - Manajemen KTA, Pelatihan, Kegiatan, Modul Kwarda & Qabilah PTMA, serta Materi Kepanduan HW.';
const DEFAULT_SITE_IMAGE = 'https://upload.wikimedia.org/wikipedia/id/b/ba/Logo_Hizbul_Wathan.png';
export const DEFAULT_ARTICLE_THUMBNAIL = '/assets/aistudio/THUMBNAIL_BERITA_SATUHW__4__1f7c0167.png';

const ALLOWED_HTML_TAGS = [
  'h1', 'h2', 'h3', 'p', 'br', 'strong', 'b', 'em', 'i', 'u', 's', 'strike', 'del',
  'ul', 'ol', 'li', 'blockquote', 'a', 'img', 'figure', 'figcaption', 'hr', 'div', 'span', 'iframe'
];

const ALLOWED_HTML_ATTR = [
  'href', 'target', 'rel', 'src', 'alt', 'title', 'width', 'height', 'style', 'class',
  'loading', 'referrerpolicy', 'align', 'allow', 'allowfullscreen', 'frameborder'
];

const ALLOWED_CSS_CLASSES = new Set([
  'article-video-figure',
  'article-video-embed'
]);

const YOUTUBE_ALLOWED_HOSTS = new Set([
  'youtube.com',
  'www.youtube.com',
  'm.youtube.com',
  'music.youtube.com',
  'youtu.be',
  'www.youtu.be',
  'youtube-nocookie.com',
  'www.youtube-nocookie.com'
]);

const YOUTUBE_VIDEO_ID_REGEX = /^[a-zA-Z0-9_-]{11}$/;

const ALLOWED_STYLE_PROPS = new Set([
  'text-align',
  'width',
  'max-width',
  'display',
  'margin',
  'margin-left',
  'margin-right',
  'margin-top',
  'margin-bottom',
  'float'
]);

const ALLOWED_TEXT_ALIGN = new Set(['left', 'center', 'right', 'justify']);

/**
 * Validates that a URL strictly uses http: or https: (blocks javascript:, vbscript:, data:).
 */
export function isSafeHttpUrl(raw?: string | null): boolean {
  if (!raw || typeof raw !== 'string') return false;
  const trimmed = raw.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

/**
 * Extracts and strictly validates an 11-character YouTube video ID from official YouTube URLs.
 * Supports youtube.com/watch?v=, youtu.be/, youtube.com/shorts/, youtube.com/live/, and /embed/.
 */
export function extractYouTubeVideoId(rawUrl?: string | null): string | null {
  if (!rawUrl || typeof rawUrl !== 'string') return null;
  let trimmed = rawUrl.trim();
  if (!trimmed) return null;

  if (/^(?:www\.|m\.|music\.)?(?:youtube\.com|youtu\.be|youtube-nocookie\.com)\//i.test(trimmed)) {
    trimmed = `https://${trimmed}`;
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return null;
  }

  const host = parsed.hostname.toLowerCase();
  if (!YOUTUBE_ALLOWED_HOSTS.has(host)) {
    return null;
  }

  const segments = parsed.pathname.split('/').filter(Boolean);
  let candidate: string | null = null;

  if (host === 'youtu.be' || host === 'www.youtu.be') {
    candidate = segments[0] || null;
  } else {
    const queryV = parsed.searchParams.get('v');
    if (queryV) {
      candidate = queryV;
    } else if (
      segments.length >= 2 &&
      ['embed', 'shorts', 'live', 'v', 'e'].includes(segments[0].toLowerCase())
    ) {
      candidate = segments[1];
    }
  }

  if (!candidate || !YOUTUBE_VIDEO_ID_REGEX.test(candidate)) {
    return null;
  }

  return candidate;
}

/**
 * Builds a canonical, safe HTTPS YouTube embed URL from any valid YouTube link.
 */
export function buildSafeYouTubeEmbedUrl(rawUrl?: string | null): string | null {
  const videoId = extractYouTubeVideoId(rawUrl);
  if (!videoId) return null;
  return `https://www.youtube.com/embed/${videoId}`;
}

/**
 * Resolves a thumbnail or inline article image URL (handling Google Drive links cleanly).
 */
export function resolveArticleImageUrl(rawUrl?: string | null): string {
  if (!rawUrl || typeof rawUrl !== 'string') return '';
  const trimmed = rawUrl.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('data:image/')) return '';
  const driveDirect = getDriveDirectLink(trimmed);
  const finalUrl = driveDirect || trimmed;
  return isSafeHttpUrl(finalUrl) ? finalUrl : '';
}

/**
 * Returns the resolved article thumbnail URL, or the default SATU HW article thumbnail when empty/invalid.
 */
export function getArticleThumbnailSrc(rawUrl?: string | null): string {
  return resolveArticleImageUrl(rawUrl) || DEFAULT_ARTICLE_THUMBNAIL;
}

/**
 * Safely swaps a broken article thumbnail <img> to DEFAULT_ARTICLE_THUMBNAIL once (prevents infinite onError loops).
 */
export function applyArticleThumbnailFallback(img: HTMLImageElement | null): void {
  if (!img || img.dataset.fallbackApplied === '1') return;
  img.dataset.fallbackApplied = '1';
  img.src = DEFAULT_ARTICLE_THUMBNAIL;
}

/**
 * Checks whether an article thumbnail is already stored on Google Drive.
 */
export function isArticleThumbnailInDrive(
  thumbnailUrl?: string | null,
  thumbnailDriveId?: string | null
): boolean {
  if (thumbnailDriveId && String(thumbnailDriveId).trim().length >= 10) {
    return true;
  }
  const url = String(thumbnailUrl || '').trim();
  if (!url) return false;
  if (extractDriveFileId(url)) return true;
  const lower = url.toLowerCase();
  return (
    lower.includes('drive.google.com/') ||
    lower.includes('drive.usercontent.google.com/') ||
    lower.includes('lh3.googleusercontent.com/d/') ||
    lower.includes('docs.google.com/uc')
  );
}

/**
 * Checks whether an article has a non-Drive thumbnail URL that can be migrated to Google Drive.
 */
export function needsThumbnailDriveMigration(article: Pick<Article, 'thumbnail_url' | 'thumbnail_drive_id'>): boolean {
  const url = String(article?.thumbnail_url || '').trim();
  if (!url) return false;
  if (isArticleThumbnailInDrive(url, article?.thumbnail_drive_id)) return false;
  return isSafeHttpUrl(url) || url.startsWith('data:image/');
}

/**
 * Extracts a short readable hostname label from an external thumbnail URL.
 */
export function getExternalImageHost(rawUrl?: string | null): string {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) return '-';
  if (trimmed.startsWith('data:image/')) return 'Base64 Inline';
  try {
    return new URL(trimmed).hostname.replace(/^www\./i, '');
  } catch {
    return trimmed.slice(0, 32);
  }
}

function sanitizeInlineStyle(rawStyle: string): string {
  if (!rawStyle) return '';
  const safeParts: string[] = [];
  rawStyle.split(';').forEach((decl) => {
    const idx = decl.indexOf(':');
    if (idx === -1) return;
    const prop = decl.slice(0, idx).trim().toLowerCase();
    const val = decl.slice(idx + 1).trim().toLowerCase();
    if (!ALLOWED_STYLE_PROPS.has(prop)) return;
    if (val.includes('url(') || val.includes('expression') || val.includes('javascript')) return;

    if (prop === 'text-align') {
      if (ALLOWED_TEXT_ALIGN.has(val)) safeParts.push(`text-align: ${val}`);
    } else if (prop === 'width' || prop === 'max-width') {
      if (/^\d{1,4}(?:%|px)$/.test(val)) safeParts.push(`${prop}: ${val}`);
    } else if (prop === 'display') {
      if (['block', 'inline-block', 'inline'].includes(val)) safeParts.push(`display: ${val}`);
    } else if (prop === 'float') {
      if (['left', 'right', 'none'].includes(val)) safeParts.push(`float: ${val}`);
    } else if (prop.startsWith('margin')) {
      if (/^(?:auto|0|\d{1,3}px)(?:\s+(?:auto|0|\d{1,3}px)){0,3}$/.test(val)) {
        safeParts.push(`${prop}: ${val}`);
      }
    }
  });
  return safeParts.join('; ');
}

/**
 * Sanitizes Rich Text article HTML with DOMPurify and strict URL/style/iframe allowlisting to prevent XSS.
 */
export function sanitizeArticleHtml(dirtyHtml?: string | null): string {
  if (!dirtyHtml || typeof dirtyHtml !== 'string') return '';

  const hasDomParser = typeof window !== 'undefined' && typeof DOMParser !== 'undefined';

  const clean = DOMPurify.sanitize(dirtyHtml, {
    ALLOWED_TAGS: hasDomParser
      ? ALLOWED_HTML_TAGS
      : ALLOWED_HTML_TAGS.filter((tag) => tag !== 'iframe'),
    ALLOWED_ATTR: ALLOWED_HTML_ATTR,
    ALLOW_DATA_ATTR: false,
    FORBID_TAGS: hasDomParser
      ? ['script', 'style', 'object', 'embed', 'form', 'input', 'textarea', 'svg', 'math']
      : ['script', 'style', 'iframe', 'object', 'embed', 'form', 'input', 'textarea', 'svg', 'math'],
    FORBID_ATTR: ['onerror', 'onload', 'onclick', 'onmouseover', 'onfocus', 'srcdoc']
  });

  if (!hasDomParser) {
    return clean;
  }

  try {
    const parser = new DOMParser();
    const doc = parser.parseFromString(`<div>${clean}</div>`, 'text/html');
    const wrapper = doc.body.firstElementChild;
    if (!wrapper) return clean;

    wrapper.querySelectorAll('*').forEach((el) => {
      const legacyAlign = (el.getAttribute('align') || '').trim().toLowerCase();
      if (legacyAlign) {
        el.removeAttribute('align');
      }

      const rawClass = (el.getAttribute('class') || '').trim();
      if (rawClass) {
        const safeClasses = rawClass
          .split(/\s+/)
          .filter((cls) => ALLOWED_CSS_CLASSES.has(cls));
        if (safeClasses.length > 0) {
          el.setAttribute('class', safeClasses.join(' '));
        } else {
          el.removeAttribute('class');
        }
      }

      const styleAttr = el.getAttribute('style') || '';
      let sanitizedStyle = sanitizeInlineStyle(styleAttr);
      if (legacyAlign && ALLOWED_TEXT_ALIGN.has(legacyAlign) && !sanitizedStyle.includes('text-align')) {
        sanitizedStyle = sanitizedStyle
          ? `${sanitizedStyle}; text-align: ${legacyAlign}`
          : `text-align: ${legacyAlign}`;
      }
      if (sanitizedStyle) el.setAttribute('style', sanitizedStyle);
      else el.removeAttribute('style');

      if (el.tagName === 'A') {
        const href = (el.getAttribute('href') || '').trim();
        if (!isSafeHttpUrl(href) && !href.startsWith('mailto:') && !href.startsWith('tel:')) {
          el.removeAttribute('href');
        } else {
          el.setAttribute('target', '_blank');
          el.setAttribute('rel', 'noopener noreferrer');
        }
      }

      if (el.tagName === 'IMG') {
        const src = (el.getAttribute('src') || '').trim();
        const resolved = resolveArticleImageUrl(src);
        if (!resolved) {
          el.remove();
          return;
        }
        el.setAttribute('src', resolved);
        el.setAttribute('loading', 'lazy');
        el.setAttribute('referrerpolicy', 'no-referrer');
        if (!el.getAttribute('alt')) {
          el.setAttribute('alt', 'Ilustrasi artikel SATU HW');
        }
      }

      if (el.tagName === 'IFRAME') {
        const rawSrc = (el.getAttribute('src') || '').trim();
        const safeEmbedUrl = buildSafeYouTubeEmbedUrl(rawSrc);
        if (!safeEmbedUrl) {
          el.remove();
          return;
        }
        const safeTitle = (el.getAttribute('title') || '').trim().slice(0, 150) || 'Video YouTube Artikel SATU HW';
        Array.from(el.attributes).forEach((attr) => {
          el.removeAttribute(attr.name);
        });
        el.setAttribute('src', safeEmbedUrl);
        el.setAttribute('title', safeTitle);
        el.setAttribute('frameborder', '0');
        el.setAttribute(
          'allow',
          'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share'
        );
        el.setAttribute('allowfullscreen', '');
        el.setAttribute('loading', 'lazy');
        el.setAttribute('referrerpolicy', 'strict-origin-when-cross-origin');
        el.innerHTML = '';
      }
    });

    return wrapper.innerHTML;
  } catch {
    return DOMPurify.sanitize(dirtyHtml, {
      ALLOWED_TAGS: ALLOWED_HTML_TAGS.filter((tag) => tag !== 'iframe'),
      ALLOWED_ATTR: ALLOWED_HTML_ATTR,
      ALLOW_DATA_ATTR: false,
      FORBID_TAGS: ['script', 'style', 'iframe', 'object', 'embed', 'form', 'input', 'textarea', 'svg', 'math'],
      FORBID_ATTR: ['onerror', 'onload', 'onclick', 'onmouseover', 'onfocus', 'srcdoc']
    });
  }
}

/**
 * Converts plain-text paragraphs into clean, justified HTML paragraphs.
 */
export function plainTextToJustifiedHtml(plainText?: string | null): string {
  const raw = String(plainText || '').replace(/\r\n/g, '\n').trim();
  if (!raw) return '';
  if (/<[a-z][\s\S]*>/i.test(raw)) {
    return sanitizeArticleHtml(raw);
  }
  const paragraphs = raw
    .split(/\n+/)
    .map((p) => p.trim())
    .filter(Boolean);
  return paragraphs
    .map((p) => {
      const escaped = p
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
      return `<p style="text-align: justify;">${escaped}</p>`;
    })
    .join('');
}

/**
 * Applies text-align: justify to text blocks (p, div, blockquote, li) inside sanitized article HTML.
 */
export function applyJustifyToHtml(html?: string | null): string {
  const clean = sanitizeArticleHtml(html || '');
  if (!clean || typeof window === 'undefined' || typeof DOMParser === 'undefined') return clean;
  try {
    const doc = new DOMParser().parseFromString(`<div>${clean}</div>`, 'text/html');
    const wrapper = doc.body.firstElementChild;
    if (!wrapper) return clean;
    wrapper.querySelectorAll('p, blockquote, li').forEach((el) => {
      const prevStyle = el.getAttribute('style') || '';
      const cleaned = prevStyle
        .split(';')
        .map((s) => s.trim())
        .filter((s) => s && !s.toLowerCase().startsWith('text-align:'))
        .join('; ');
      el.setAttribute('style', cleaned ? `${cleaned}; text-align: justify` : 'text-align: justify');
    });
    return sanitizeArticleHtml(wrapper.innerHTML);
  } catch {
    return clean;
  }
}

/**
 * Generates an SEO-friendly unique slug from an article title or custom slug input.
 */
export function generateArticleSlug(raw: string): string {
  return (raw || '')
    .toString()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 110);
}

/**
 * Extracts a clean plain-text excerpt from Rich Text HTML.
 */
export function generateArticleExcerpt(html: string, maxLength = 175): string {
  if (!html) return '';
  let plain = '';
  if (typeof window !== 'undefined' && typeof DOMParser !== 'undefined') {
    try {
      const doc = new DOMParser().parseFromString(sanitizeArticleHtml(html), 'text/html');
      plain = (doc.body.textContent || '').replace(/\s+/g, ' ').trim();
    } catch {
      plain = html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
    }
  } else {
    plain = html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  }
  if (plain.length <= maxLength) return plain;
  return plain.slice(0, maxLength - 3).trimEnd() + '...';
}

export function estimateReadingMinutes(html: string): number {
  const text = generateArticleExcerpt(html, 50000);
  const words = text ? text.split(/\s+/).filter(Boolean).length : 0;
  return Math.max(1, Math.ceil(words / 200));
}

export function formatArticleDate(dateStr?: string | null): string {
  if (!dateStr) return '-';
  const dt = new Date(dateStr);
  if (isNaN(dt.getTime())) return String(dateStr);
  return new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric'
  }).format(dt);
}

export function formatArticleDateTime(dateStr?: string | null): string {
  if (!dateStr) return '-';
  const dt = new Date(dateStr);
  if (isNaN(dt.getTime())) return String(dateStr);
  return new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  }).format(dt);
}

export function formatArticleViews(views?: number | null): string {
  const n = Math.max(0, Math.floor(Number(views) || 0));
  return `${new Intl.NumberFormat('id-ID').format(n)} Views`;
}

/**
 * Builds the canonical, crawler-friendly article URL (e.g. https://satuhw.com/artikel/judul-berita)
 * so WhatsApp, Facebook, X, and Telegram crawlers receive server-rendered OG metadata
 * while browsers immediately route into the React detail view.
 */
export function buildArticleShareUrl(slug: string): string {
  const cleanSlug = encodeURIComponent((slug || '').trim());
  if (typeof window === 'undefined') {
    return `https://satuhw.com/artikel/${cleanSlug}`;
  }
  const origin = window.location.origin;
  return `${origin}/artikel/${cleanSlug}`;
}

export function buildSocialShareLinks(article: Article) {
  const url = buildArticleShareUrl(article.slug);
  const title = (article.meta_title || article.judul || 'Artikel SATU HW').trim();
  const excerpt = (article.meta_description || article.cuplikan || generateArticleExcerpt(article.isi_artikel, 140)).trim();
  const whatsappText = `*${title}*\n\n${excerpt}\n\nBaca selengkapnya:\n${url}`;

  return {
    url,
    whatsapp: `https://wa.me/?text=${encodeURIComponent(whatsappText)}`,
    facebook: `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}`,
    telegram: `https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(`${title}\n${excerpt}`)}`,
    twitter: `https://twitter.com/intent/tweet?text=${encodeURIComponent(title)}&url=${encodeURIComponent(url)}`
  };
}

function upsertMetaTag(selector: string, attrName: 'name' | 'property', attrValue: string, content: string) {
  if (typeof document === 'undefined') return;
  let el = document.head.querySelector(selector) as HTMLMetaElement | null;
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attrName, attrValue);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

function upsertCanonicalLink(href: string) {
  if (typeof document === 'undefined') return;
  let link = document.head.querySelector('link[rel="canonical"]') as HTMLLinkElement | null;
  if (!link) {
    link = document.createElement('link');
    link.setAttribute('rel', 'canonical');
    document.head.appendChild(link);
  }
  link.setAttribute('href', href);
}

function upsertJsonLd(data: Record<string, any> | null) {
  if (typeof document === 'undefined') return;
  const id = 'satuhw-article-jsonld';
  const existing = document.getElementById(id);
  if (!data) {
    if (existing) existing.remove();
    return;
  }
  let script = existing as HTMLScriptElement | null;
  if (!script) {
    script = document.createElement('script');
    script.id = id;
    script.type = 'application/ld+json';
    document.head.appendChild(script);
  }
  script.textContent = JSON.stringify(data);
}

/**
 * Dynamically updates document title, Open Graph, Twitter Card, Canonical URL, and Schema.org NewsArticle JSON-LD.
 * Call with null on unmount to restore default SATU HW site metadata.
 */
export function applyArticleSeoMeta(article: Article | null) {
  if (typeof document === 'undefined') return;

  if (!article) {
    document.title = DEFAULT_SITE_TITLE;
    upsertMetaTag('meta[name="description"]', 'name', 'description', DEFAULT_SITE_DESCRIPTION);
    upsertMetaTag('meta[property="og:type"]', 'property', 'og:type', 'website');
    upsertMetaTag('meta[property="og:title"]', 'property', 'og:title', DEFAULT_SITE_TITLE);
    upsertMetaTag('meta[property="og:description"]', 'property', 'og:description', DEFAULT_SITE_DESCRIPTION);
    upsertMetaTag('meta[property="og:image"]', 'property', 'og:image', DEFAULT_SITE_IMAGE);
    upsertMetaTag('meta[property="og:url"]', 'property', 'og:url', typeof window !== 'undefined' ? window.location.origin : 'https://satuhw.com');
    upsertMetaTag('meta[name="twitter:card"]', 'name', 'twitter:card', 'summary_large_image');
    upsertMetaTag('meta[name="twitter:title"]', 'name', 'twitter:title', DEFAULT_SITE_TITLE);
    upsertMetaTag('meta[name="twitter:description"]', 'name', 'twitter:description', DEFAULT_SITE_DESCRIPTION);
    upsertMetaTag('meta[name="twitter:image"]', 'name', 'twitter:image', DEFAULT_SITE_IMAGE);
    upsertCanonicalLink(typeof window !== 'undefined' ? window.location.origin + '/' : 'https://satuhw.com/');
    upsertJsonLd(null);
    return;
  }

  const origin = typeof window !== 'undefined' ? window.location.origin : 'https://satuhw.com';
  const defaultArticleOgImage = `${origin}${DEFAULT_ARTICLE_THUMBNAIL}`;
  const title = (article.meta_title || article.judul || DEFAULT_SITE_TITLE).trim();
  const description = (article.meta_description || article.cuplikan || generateArticleExcerpt(article.isi_artikel, 160) || DEFAULT_SITE_DESCRIPTION).trim();
  const image = resolveArticleImageUrl(article.meta_image || article.thumbnail_url) || defaultArticleOgImage;
  const canonicalUrl = buildArticleShareUrl(article.slug);
  const publishedTime = article.tanggal_publikasi || article.tanggal_dibuat || new Date().toISOString();
  const modifiedTime = article.tanggal_diperbarui || publishedTime;

  document.title = `${title} | SATU HW`;
  upsertMetaTag('meta[name="description"]', 'name', 'description', description);
  upsertMetaTag('meta[property="og:type"]', 'property', 'og:type', 'article');
  upsertMetaTag('meta[property="og:site_name"]', 'property', 'og:site_name', 'SATU HW');
  upsertMetaTag('meta[property="og:title"]', 'property', 'og:title', title);
  upsertMetaTag('meta[property="og:description"]', 'property', 'og:description', description);
  upsertMetaTag('meta[property="og:image"]', 'property', 'og:image', image);
  upsertMetaTag('meta[property="og:url"]', 'property', 'og:url', canonicalUrl);
  upsertMetaTag('meta[property="article:published_time"]', 'property', 'article:published_time', publishedTime);
  upsertMetaTag('meta[property="article:modified_time"]', 'property', 'article:modified_time', modifiedTime);
  upsertMetaTag('meta[name="twitter:card"]', 'name', 'twitter:card', 'summary_large_image');
  upsertMetaTag('meta[name="twitter:title"]', 'name', 'twitter:title', title);
  upsertMetaTag('meta[name="twitter:description"]', 'name', 'twitter:description', description);
  upsertMetaTag('meta[name="twitter:image"]', 'name', 'twitter:image', image);
  upsertCanonicalLink(canonicalUrl);

  upsertJsonLd({
    '@context': 'https://schema.org',
    '@type': 'NewsArticle',
    headline: title,
    description,
    image: [image],
    datePublished: publishedTime,
    dateModified: modifiedTime,
    mainEntityOfPage: {
      '@type': 'WebPage',
      '@id': canonicalUrl
    },
    author: {
      '@type': 'Organization',
      name: article.created_by || 'Redaksi SATU HW Jawa Tengah'
    },
    publisher: {
      '@type': 'Organization',
      name: 'SATU HW - Kwartir Wilayah Hizbul Wathan Jawa Tengah',
      logo: {
        '@type': 'ImageObject',
        url: DEFAULT_SITE_IMAGE
      }
    }
  });
}
