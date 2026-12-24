import fs from 'node:fs/promises';
import path from 'node:path';

interface ServerArticleRecord {
  id: string;
  judul: string;
  slug: string;
  cuplikan: string;
  isi_artikel: string;
  thumbnail_url: string;
  status: string;
  tanggal_dibuat: string;
  tanggal_diperbarui: string;
  tanggal_publikasi: string;
  total_views: number;
  meta_title: string;
  meta_description: string;
  meta_image: string;
  created_by: string;
}

const DEFAULT_ORIGIN = 'https://satuhw.com';
const DEFAULT_SITE_IMAGE = 'https://upload.wikimedia.org/wikipedia/id/b/ba/Logo_Hizbul_Wathan.png';
const DEFAULT_ARTICLE_THUMBNAIL_PATH = '/assets/aistudio/THUMBNAIL_BERITA_SATUHW__4__1f7c0167.png';
const ALLOWED_GSCRIPT_HOSTS = new Set([
  'script.google.com',
  'script.googleusercontent.com'
]);

const CACHE_TTL_MS = 120_000;
const cachedArticleBySlug = new Map<string, { fetchedAt: number; item: ServerArticleRecord | null }>();
let cachedBaseHtml: string | null = null;

function escapeHtml(raw: string): string {
  return String(raw || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function safeJsonLdStringify(data: Record<string, unknown>): string {
  return JSON.stringify(data)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

function isSafeHttpUrl(raw?: string | null): boolean {
  if (!raw || typeof raw !== 'string') return false;
  try {
    const u = new URL(raw.trim());
    return u.protocol === 'https:' || u.protocol === 'http:';
  } catch {
    return false;
  }
}

function resolveSafeOrigin(reqOrigin?: string | null): string {
  const configured = (process.env.APP_URL || '').trim().replace(/\/+$/, '');
  if (configured && isSafeHttpUrl(configured)) return configured;
  if (reqOrigin && isSafeHttpUrl(reqOrigin)) return reqOrigin.replace(/\/+$/, '');
  return DEFAULT_ORIGIN;
}

function resolveCrawlerImageUrl(
  rawUrl?: string | null,
  origin = DEFAULT_ORIGIN,
  fallbackUrl?: string
): string {
  const defaultFallback = fallbackUrl ?? `${resolveSafeOrigin(origin)}${DEFAULT_ARTICLE_THUMBNAIL_PATH}`;
  if (!rawUrl || typeof rawUrl !== 'string') return defaultFallback;
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.startsWith('data:')) return defaultFallback;
  if (trimmed.startsWith('/')) {
    return `${resolveSafeOrigin(origin)}${trimmed}`;
  }
  const driveMatch =
    trimmed.match(/\/file\/d\/([a-zA-Z0-9_-]{10,})/) ||
    trimmed.match(/[?&]id=([a-zA-Z0-9_-]{10,})/) ||
    trimmed.match(/lh3\.googleusercontent\.com\/d\/([a-zA-Z0-9_-]{10,})/);
  if (driveMatch && driveMatch[1]) {
    return `https://lh3.googleusercontent.com/d/${driveMatch[1]}=w800`;
  }
  return isSafeHttpUrl(trimmed) ? trimmed : defaultFallback;
}

function stripHtmlToExcerpt(html?: string | null, maxLen = 160): string {
  if (!html) return '';
  const plain = String(html)
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/\s+/g, ' ')
    .trim();
  if (plain.length <= maxLen) return plain;
  return `${plain.slice(0, maxLen - 3).trimEnd()}...`;
}

function getValidatedAppsScriptUrl(): string | null {
  const raw = (process.env.VITE_GSHEET_API_URL || process.env.GSHEET_API_URL || '').trim();
  if (!raw) return null;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== 'https:') return null;
    if (!ALLOWED_GSCRIPT_HOSTS.has(parsed.hostname.toLowerCase())) return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

async function fetchJsonWithTimeout(url: string, timeoutMs = 6000): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      method: 'GET',
      redirect: 'follow',
      signal: controller.signal,
      headers: { Accept: 'application/json' }
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function normalizeServerArticle(raw: Record<string, unknown>, origin: string): ServerArticleRecord | null {
  const judul = String(raw?.judul || raw?.title || '').trim();
  const slug = String(raw?.slug || '').trim();
  const status = String(raw?.status || 'draft').trim().toLowerCase();
  if (!judul || !slug) return null;

  const isi = String(raw?.isi_artikel ?? raw?.isiArtikel ?? raw?.content ?? '');
  const cuplikan = String(raw?.cuplikan || raw?.excerpt || '').trim() || stripHtmlToExcerpt(isi, 165);
  const rawThumbStr = String(raw?.thumbnail_url || raw?.thumbnailUrl || '').trim();
  const rawMetaImgStr = String(raw?.meta_image || raw?.metaImage || '').trim();
  const thumb = rawThumbStr ? resolveCrawlerImageUrl(rawThumbStr, origin, '') : '';
  const metaImg = (rawMetaImgStr ? resolveCrawlerImageUrl(rawMetaImgStr, origin, '') : '') || thumb;

  return {
    id: String(raw?.id || '').trim(),
    judul,
    slug,
    cuplikan,
    isi_artikel: isi,
    thumbnail_url: thumb,
    status,
    tanggal_dibuat: String(raw?.tanggal_dibuat || raw?.tanggalDibuat || '').trim(),
    tanggal_diperbarui: String(raw?.tanggal_diperbarui || raw?.tanggalDiperbarui || '').trim(),
    tanggal_publikasi: String(raw?.tanggal_publikasi || raw?.tanggalPublikasi || '').trim(),
    total_views: Math.max(0, Math.floor(Number(raw?.total_views ?? raw?.totalViews ?? 0) || 0)),
    meta_title: String(raw?.meta_title || raw?.metaTitle || judul).trim(),
    meta_description: String(raw?.meta_description || raw?.metaDescription || cuplikan).trim(),
    meta_image: metaImg,
    created_by: String(raw?.created_by || raw?.createdBy || 'Redaksi SATU HW').trim()
  };
}

async function fetchPublishedArticleBySlugFromSheet(
  slug: string,
  origin: string
): Promise<ServerArticleRecord | null> {
  const cleanSlug = String(slug || '').trim().toLowerCase();
  if (!cleanSlug || cleanSlug.length > 220) return null;

  const now = Date.now();
  const cached = cachedArticleBySlug.get(cleanSlug);
  if (cached && now - cached.fetchedAt < CACHE_TTL_MS) {
    return cached.item;
  }

  const baseUrl = getValidatedAppsScriptUrl();
  if (!baseUrl) return null;

  const reqUrl = new URL(baseUrl);
  reqUrl.searchParams.set('action', 'getArticleBySlug');
  reqUrl.searchParams.set('slug', cleanSlug);

  const data = (await fetchJsonWithTimeout(reqUrl.toString())) as Record<string, unknown> | null;
  const candidate = (data?.article || data?.data || null) as Record<string, unknown> | null;
  const normalized = candidate ? normalizeServerArticle(candidate, origin) : null;
  const published = normalized && normalized.status === 'published' ? normalized : null;

  cachedArticleBySlug.set(cleanSlug, { fetchedAt: now, item: published });
  return published;
}

function isSocialOrSearchCrawler(userAgent?: string): boolean {
  const ua = String(userAgent || '');
  return /WhatsApp|facebookexternalhit|Facebot|Twitterbot|TelegramBot|LinkedInBot|Slackbot|Discordbot|Googlebot|bingbot|Applebot|Pinterest|Embedly|Quora|vkShare|SkypeUriPreview|Line|Viber|meta-externalagent/i.test(
    ua
  );
}

async function readBuiltIndexHtml(origin: string): Promise<string | null> {
  if (cachedBaseHtml) return cachedBaseHtml;
  const candidates = [
    path.resolve(process.cwd(), 'dist', 'index.html'),
    path.resolve(process.cwd(), 'index.html')
  ];
  for (const filePath of candidates) {
    try {
      const content = await fs.readFile(filePath, 'utf-8');
      if (content && !content.includes('/src/main.tsx')) {
        cachedBaseHtml = content;
        return content;
      }
    } catch {
      // Try next path
    }
  }
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3500);
    const res = await fetch(`${resolveSafeOrigin(origin)}/index.html`, {
      method: 'GET',
      redirect: 'follow',
      signal: controller.signal,
      headers: { Accept: 'text/html' }
    });
    clearTimeout(timer);
    if (res.ok) {
      const html = await res.text();
      if (html && html.includes('<div id="root"') && !html.includes('/src/main.tsx')) {
        cachedBaseHtml = html;
        return html;
      }
    }
  } catch {
    // Ignore
  }
  return null;
}

function replaceOrInjectHeadMeta(
  html: string,
  title: string,
  description: string,
  extraHeadTags: string
): string {
  let out = html;
  const escapedTitle = escapeHtml(title);
  const escapedDesc = escapeHtml(description);

  out = out.replace(/<title>[\s\S]*?<\/title>/i, `<title>${escapedTitle}</title>`);
  out = out.replace(
    /<meta\s+name="description"\s+content="[^"]*"\s*\/?>/i,
    `<meta name="description" content="${escapedDesc}" />`
  );
  out = out.replace(/<meta\s+property="og:[^"]+"\s+content="[^"]*"\s*\/?>\s*/gi, '');
  out = out.replace(/<meta\s+name="twitter:[^"]+"\s+content="[^"]*"\s*\/?>\s*/gi, '');

  if (out.includes('<!-- SEO_HEAD_INJECT -->')) {
    out = out.replace('<!-- SEO_HEAD_INJECT -->', extraHeadTags);
  } else {
    out = out.replace('</head>', `${extraHeadTags}\n  </head>`);
  }
  return out;
}

function injectArticleMetaIntoHtml(
  html: string,
  article: ServerArticleRecord | null,
  origin: string
): string {
  const safeOrigin = resolveSafeOrigin(origin);

  const defaultArticleImage = `${safeOrigin}${DEFAULT_ARTICLE_THUMBNAIL_PATH}`;

  if (!article) {
    const title = 'Artikel & Berita Terkini | SATU HW';
    const description =
      'Portal berita, liputan kegiatan, dan informasi resmi Gerakan Kepanduan Hizbul Wathan Kwartir Wilayah Jawa Tengah.';
    const url = `${safeOrigin}/artikel`;
    const tags = [
      `<link rel="canonical" href="${escapeHtml(url)}" />`,
      `<link rel="image_src" href="${escapeHtml(defaultArticleImage)}" />`,
      `<meta property="og:type" content="website" />`,
      `<meta property="og:site_name" content="SATU HW" />`,
      `<meta property="og:title" content="${escapeHtml(title)}" />`,
      `<meta property="og:description" content="${escapeHtml(description)}" />`,
      `<meta property="og:image" content="${escapeHtml(defaultArticleImage)}" />`,
      `<meta property="og:image:secure_url" content="${escapeHtml(defaultArticleImage)}" />`,
      `<meta property="og:url" content="${escapeHtml(url)}" />`,
      `<meta name="twitter:card" content="summary_large_image" />`,
      `<meta name="twitter:title" content="${escapeHtml(title)}" />`,
      `<meta name="twitter:description" content="${escapeHtml(description)}" />`,
      `<meta name="twitter:image" content="${escapeHtml(defaultArticleImage)}" />`
    ].join('\n    ');
    return replaceOrInjectHeadMeta(html, title, description, tags);
  }

  const title = (article.meta_title || article.judul || 'Artikel SATU HW').trim();
  const fullTitle = `${title} | SATU HW`;
  const description = (
    article.meta_description ||
    article.cuplikan ||
    stripHtmlToExcerpt(article.isi_artikel, 160) ||
    'Berita resmi Gerakan Kepanduan Hizbul Wathan Jawa Tengah.'
  ).trim();
  const image = resolveCrawlerImageUrl(
    article.meta_image || article.thumbnail_url,
    safeOrigin,
    defaultArticleImage
  );
  const canonicalUrl = `${safeOrigin}/artikel/${encodeURIComponent(article.slug)}`;
  const publishedTime = article.tanggal_publikasi || article.tanggal_dibuat || new Date().toISOString();
  const modifiedTime = article.tanggal_diperbarui || publishedTime;

  const jsonLd = {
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
  };

  const tags = [
    `<link rel="canonical" href="${escapeHtml(canonicalUrl)}" />`,
    `<link rel="image_src" href="${escapeHtml(image)}" />`,
    `<meta property="og:type" content="article" />`,
    `<meta property="og:site_name" content="SATU HW" />`,
    `<meta property="og:title" content="${escapeHtml(title)}" />`,
    `<meta property="og:description" content="${escapeHtml(description)}" />`,
    `<meta property="og:image" content="${escapeHtml(image)}" />`,
    `<meta property="og:image:secure_url" content="${escapeHtml(image)}" />`,
    `<meta property="og:image:width" content="800" />`,
    `<meta property="og:image:height" content="450" />`,
    `<meta property="og:url" content="${escapeHtml(canonicalUrl)}" />`,
    `<meta property="article:published_time" content="${escapeHtml(publishedTime)}" />`,
    `<meta property="article:modified_time" content="${escapeHtml(modifiedTime)}" />`,
    `<meta name="twitter:card" content="summary_large_image" />`,
    `<meta name="twitter:title" content="${escapeHtml(title)}" />`,
    `<meta name="twitter:description" content="${escapeHtml(description)}" />`,
    `<meta name="twitter:image" content="${escapeHtml(image)}" />`,
    `<script id="satuhw-article-jsonld" type="application/ld+json">${safeJsonLdStringify(jsonLd)}</script>`
  ].join('\n    ');

  return replaceOrInjectHeadMeta(html, fullTitle, description, tags);
}

export default async function handler(req: any, res: any) {
  const rawSlug = Array.isArray(req?.query?.slug) ? req.query.slug[0] : req?.query?.slug || '';
  const slug = String(rawSlug || '').trim();

  const forwardedProto = String(req?.headers?.['x-forwarded-proto'] || 'https').split(',')[0].trim();
  const host = String(req?.headers?.['x-forwarded-host'] || req?.headers?.host || '').split(',')[0].trim();
  const origin = resolveSafeOrigin(host ? `${forwardedProto}://${host}` : null);
  const isCrawler = isSocialOrSearchCrawler(req?.headers?.['user-agent']);

  try {
    const [baseHtml, article] = await Promise.all([
      readBuiltIndexHtml(origin),
      slug ? fetchPublishedArticleBySlugFromSheet(slug, origin) : Promise.resolve(null)
    ]);

    if (!baseHtml) {
      if (!isCrawler) {
        const hashTarget = slug
          ? `${origin}/#/artikel/${encodeURIComponent(slug)}`
          : `${origin}/#/artikel`;
        res.setHeader('Location', hashTarget);
        res.status(302).end();
        return;
      }
      const crawlerShell =
        '<!doctype html><html lang="id"><head><meta charset="UTF-8" /><title>SATU HW JATENG</title><meta name="description" content="SATU HW JATENG" /><!-- SEO_HEAD_INJECT --></head><body><div id="root"></div></body></html>';
      const html = injectArticleMetaIntoHtml(crawlerShell, article, origin);
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.setHeader('Cache-Control', 'public, s-maxage=60, stale-while-revalidate=300');
      res.status(200).send(html);
      return;
    }

    const html = injectArticleMetaIntoHtml(baseHtml, article, origin);
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Cache-Control', 'public, s-maxage=60, stale-while-revalidate=300');
    res.status(200).send(html);
  } catch {
    const hashTarget = slug
      ? `${origin}/#/artikel/${encodeURIComponent(slug)}`
      : `${origin}/#/artikel`;
    res.setHeader('Location', hashTarget);
    res.status(302).end();
  }
}
