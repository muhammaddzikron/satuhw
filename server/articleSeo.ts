export interface ServerArticleRecord {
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

const CACHE_TTL_MS = 60_000;
let cachedPublishedArticles: { fetchedAt: number; items: ServerArticleRecord[] } | null = null;
const cachedArticleBySlug = new Map<string, { fetchedAt: number; item: ServerArticleRecord | null }>();

export function escapeHtml(raw: string): string {
  return String(raw || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function escapeXml(raw: string): string {
  return String(raw || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function safeJsonLdStringify(data: Record<string, unknown>): string {
  return JSON.stringify(data)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

export function isSafeHttpUrl(raw?: string | null): boolean {
  if (!raw || typeof raw !== 'string') return false;
  try {
    const u = new URL(raw.trim());
    return u.protocol === 'https:' || u.protocol === 'http:';
  } catch {
    return false;
  }
}

export function resolveCrawlerImageUrl(
  rawUrl?: string | null,
  origin = DEFAULT_ORIGIN,
  fallbackUrl = DEFAULT_SITE_IMAGE
): string {
  if (!rawUrl || typeof rawUrl !== 'string') return fallbackUrl;
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.startsWith('data:')) return fallbackUrl;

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

  return isSafeHttpUrl(trimmed) ? trimmed : fallbackUrl;
}

export function stripHtmlToExcerpt(html?: string | null, maxLen = 160): string {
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

/**
 * Validates the configured Google Apps Script URL against an explicit host allowlist (SSRF guard).
 */
export function getValidatedAppsScriptUrl(): string | null {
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

function normalizeServerArticle(raw: Record<string, unknown>): ServerArticleRecord | null {
  const judul = String(raw?.judul || raw?.title || '').trim();
  const slug = String(raw?.slug || '').trim();
  const status = String(raw?.status || 'draft').trim().toLowerCase();
  if (!judul || !slug) return null;

  const isi = String(raw?.isi_artikel ?? raw?.isiArtikel ?? raw?.content ?? '');
  const cuplikan = String(raw?.cuplikan || raw?.excerpt || '').trim() || stripHtmlToExcerpt(isi, 165);
  const rawThumbStr = String(raw?.thumbnail_url || raw?.thumbnailUrl || '').trim();
  const rawMetaImgStr = String(raw?.meta_image || raw?.metaImage || '').trim();
  const thumb = rawThumbStr ? resolveCrawlerImageUrl(rawThumbStr, DEFAULT_ORIGIN, '') : '';
  const metaImg = (rawMetaImgStr ? resolveCrawlerImageUrl(rawMetaImgStr, DEFAULT_ORIGIN, '') : '') || thumb;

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

async function fetchJsonWithTimeout(url: string, timeoutMs = 4500): Promise<unknown> {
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

export async function fetchPublishedArticlesFromSheet(): Promise<ServerArticleRecord[]> {
  const now = Date.now();
  if (cachedPublishedArticles && now - cachedPublishedArticles.fetchedAt < CACHE_TTL_MS) {
    return cachedPublishedArticles.items;
  }

  const baseUrl = getValidatedAppsScriptUrl();
  if (!baseUrl) return [];

  const reqUrl = new URL(baseUrl);
  reqUrl.searchParams.set('action', 'getArticles');
  reqUrl.searchParams.set('status', 'published');

  const data = (await fetchJsonWithTimeout(reqUrl.toString())) as Record<string, unknown> | null;
  const rawList = Array.isArray(data)
    ? data
    : Array.isArray(data?.articles)
      ? data.articles
      : Array.isArray(data?.data)
        ? data.data
        : [];

  const items = rawList
    .map((r) => normalizeServerArticle(r as Record<string, unknown>))
    .filter((a): a is ServerArticleRecord => Boolean(a && a.status === 'published'));

  cachedPublishedArticles = { fetchedAt: now, items };
  return items;
}

export async function fetchPublishedArticleBySlugFromSheet(
  slug: string
): Promise<ServerArticleRecord | null> {
  const cleanSlug = String(slug || '').trim().toLowerCase();
  if (!cleanSlug || cleanSlug.length > 220) return null;

  const now = Date.now();
  const cached = cachedArticleBySlug.get(cleanSlug);
  if (cached && now - cached.fetchedAt < CACHE_TTL_MS) {
    return cached.item;
  }

  // Check list cache first to avoid extra network call
  if (cachedPublishedArticles && now - cachedPublishedArticles.fetchedAt < CACHE_TTL_MS) {
    const hit =
      cachedPublishedArticles.items.find((a) => a.slug.toLowerCase() === cleanSlug) || null;
    if (hit) {
      cachedArticleBySlug.set(cleanSlug, { fetchedAt: now, item: hit });
      return hit;
    }
  }

  const baseUrl = getValidatedAppsScriptUrl();
  if (!baseUrl) return null;

  const reqUrl = new URL(baseUrl);
  reqUrl.searchParams.set('action', 'getArticleBySlug');
  reqUrl.searchParams.set('slug', cleanSlug);

  const data = (await fetchJsonWithTimeout(reqUrl.toString())) as Record<string, unknown> | null;
  const candidate = (data?.article || data?.data || null) as Record<string, unknown> | null;
  const normalized = candidate ? normalizeServerArticle(candidate) : null;
  const published = normalized && normalized.status === 'published' ? normalized : null;

  cachedArticleBySlug.set(cleanSlug, { fetchedAt: now, item: published });
  return published;
}

export function resolveSafeOrigin(reqOrigin?: string | null): string {
  const configured = (process.env.APP_URL || '').trim().replace(/\/+$/, '');
  if (configured && isSafeHttpUrl(configured)) return configured;
  if (reqOrigin && isSafeHttpUrl(reqOrigin)) return reqOrigin.replace(/\/+$/, '');
  return DEFAULT_ORIGIN;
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
  // Remove static default OG / Twitter tags so crawlers never see duplicate conflicting tags
  out = out.replace(/<meta\s+property="og:[^"]+"\s+content="[^"]*"\s*\/?>\s*/gi, '');
  out = out.replace(/<meta\s+name="twitter:[^"]+"\s+content="[^"]*"\s*\/?>\s*/gi, '');

  if (out.includes('<!-- SEO_HEAD_INJECT -->')) {
    out = out.replace('<!-- SEO_HEAD_INJECT -->', extraHeadTags);
  } else {
    out = out.replace('</head>', `${extraHeadTags}\n  </head>`);
  }
  return out;
}

export function injectArticleMetaIntoHtml(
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
      `<meta property="og:type" content="website" />`,
      `<meta property="og:site_name" content="SATU HW" />`,
      `<meta property="og:title" content="${escapeHtml(title)}" />`,
      `<meta property="og:description" content="${escapeHtml(description)}" />`,
      `<meta property="og:image" content="${escapeHtml(defaultArticleImage)}" />`,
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
    `<meta property="og:type" content="article" />`,
    `<meta property="og:site_name" content="SATU HW" />`,
    `<meta property="og:title" content="${escapeHtml(title)}" />`,
    `<meta property="og:description" content="${escapeHtml(description)}" />`,
    `<meta property="og:image" content="${escapeHtml(image)}" />`,
    `<meta property="og:image:width" content="1200" />`,
    `<meta property="og:image:height" content="630" />`,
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

export function buildSitemapXml(origin: string, articles: ServerArticleRecord[]): string {
  const safeOrigin = resolveSafeOrigin(origin);
  const today = new Date().toISOString().split('T')[0];

  const staticEntries = [
    { loc: `${safeOrigin}/`, changefreq: 'daily', priority: '1.0', lastmod: today },
    { loc: `${safeOrigin}/artikel`, changefreq: 'daily', priority: '0.9', lastmod: today }
  ];

  const articleEntries = articles
    .filter((a) => a.status === 'published' && a.slug)
    .map((a) => {
      const rawDate = a.tanggal_diperbarui || a.tanggal_publikasi || a.tanggal_dibuat || today;
      const parsed = new Date(rawDate);
      const lastmod = !isNaN(parsed.getTime()) ? parsed.toISOString().split('T')[0] : today;
      return {
        loc: `${safeOrigin}/artikel/${encodeURIComponent(a.slug)}`,
        changefreq: 'weekly',
        priority: '0.8',
        lastmod
      };
    });

  const urlsXml = [...staticEntries, ...articleEntries]
    .map(
      (entry) =>
        `  <url>\n` +
        `    <loc>${escapeXml(entry.loc)}</loc>\n` +
        `    <lastmod>${escapeXml(entry.lastmod)}</lastmod>\n` +
        `    <changefreq>${entry.changefreq}</changefreq>\n` +
        `    <priority>${entry.priority}</priority>\n` +
        `  </url>`
    )
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urlsXml}\n</urlset>\n`;
}

export interface ServerActivityRecord {
  id: string;
  namaKegiatan: string;
  kategori: string;
  tanggal: string;
  lokasi: string;
  deskripsi: string;
  gambarUrl: string;
  status: string;
}

let cachedActivitiesList: { fetchedAt: number; items: ServerActivityRecord[] } | null = null;

function pickRecordField(raw: Record<string, unknown>, keys: string[]): string {
  for (const key of keys) {
    const val = raw[key];
    if (val !== undefined && val !== null && String(val).trim() !== '') {
      return String(val).trim();
    }
  }
  const lowerMap = new Map<string, unknown>();
  for (const [k, v] of Object.entries(raw)) {
    lowerMap.set(k.toLowerCase().trim(), v);
  }
  for (const key of keys) {
    const val = lowerMap.get(key.toLowerCase());
    if (val !== undefined && val !== null && String(val).trim() !== '') {
      return String(val).trim();
    }
  }
  return '';
}

function normalizeServerActivity(raw: Record<string, unknown>): ServerActivityRecord | null {
  const id = pickRecordField(raw, ['id', 'Id', 'ID', 'activityId', 'activityid']);
  const namaKegiatan = pickRecordField(raw, [
    'namaKegiatan',
    'namakegiatan',
    'nama_kegiatan',
    'title',
    'judul',
    'jenisPelatihan',
    'jenispelatihan'
  ]);
  if (!id && !namaKegiatan) return null;

  const rawImg = pickRecordField(raw, [
    'gambarUrl',
    'gambarurl',
    'gambar_url',
    'imageUrl',
    'imageurl',
    'image_url',
    'gambar',
    'posterUrl',
    'posterurl',
    'poster',
    'coverImage',
    'coverimage',
    'thumbnailUrl',
    'thumbnailurl',
    'thumbnail',
    'banner',
    'foto',
    'image'
  ]);

  return {
    id,
    namaKegiatan: namaKegiatan || 'Kegiatan HW Jateng',
    kategori: pickRecordField(raw, ['kategori', 'category', 'jenisKegiatan', 'jeniskegiatan']) || 'Kegiatan HW',
    tanggal: pickRecordField(raw, ['tanggal', 'tanggalPelatihan', 'tanggalpelatihan', 'startDate', 'startdate']),
    lokasi: pickRecordField(raw, ['lokasi', 'lokasiPelatihan', 'lokasipelatihan', 'location', 'tempat']),
    deskripsi: pickRecordField(raw, ['deskripsi', 'description', 'keterangan']),
    gambarUrl: resolveCrawlerImageUrl(rawImg),
    status: pickRecordField(raw, ['status']) || 'Buka'
  };
}

function isSameActivityId(a: string, b: string): boolean {
  const x = a.trim().toLowerCase();
  const y = b.trim().toLowerCase();
  if (!x || !y) return false;
  if (x === y) return true;
  if (
    (x === 'keg-silaturahmi-pelatih' || x === 'keg-1') &&
    (y === 'keg-silaturahmi-pelatih' || y === 'keg-1')
  ) {
    return true;
  }
  return false;
}

export async function fetchActivityByIdFromSheet(
  activityId: string
): Promise<ServerActivityRecord | null> {
  const cleanId = String(activityId || '').trim();
  if (!cleanId || cleanId.length > 200) return null;

  const now = Date.now();
  if (cachedActivitiesList && now - cachedActivitiesList.fetchedAt < CACHE_TTL_MS) {
    const hit = cachedActivitiesList.items.find((a) => isSameActivityId(a.id, cleanId));
    if (hit) return hit;
  }

  const baseUrl = getValidatedAppsScriptUrl();
  if (!baseUrl) return null;

  const collected: ServerActivityRecord[] = [];
  const seenIds = new Set<string>();

  const pushRawList = (list: unknown) => {
    if (!Array.isArray(list)) return;
    for (const item of list) {
      if (!item || typeof item !== 'object') continue;
      const norm = normalizeServerActivity(item as Record<string, unknown>);
      if (norm && norm.id && !seenIds.has(norm.id.toLowerCase())) {
        seenIds.add(norm.id.toLowerCase());
        collected.push(norm);
      }
    }
  };

  // Fetch Activities sheet and Settings in parallel for speed & reliability
  const actUrl = new URL(baseUrl);
  actUrl.searchParams.set('action', 'getActivities');
  const settingsUrl = new URL(baseUrl);
  settingsUrl.searchParams.set('action', 'getSettings');

  const [actData, settingsData] = (await Promise.all([
    fetchJsonWithTimeout(actUrl.toString(), 6500),
    fetchJsonWithTimeout(settingsUrl.toString(), 6500)
  ])) as [Record<string, unknown> | unknown[] | null, Record<string, unknown> | null];

  if (Array.isArray(actData)) {
    pushRawList(actData);
  } else if (actData && typeof actData === 'object') {
    pushRawList(actData.data);
    pushRawList(actData.activities);
  }

  if (settingsData && typeof settingsData === 'object') {
    const settingsPayload = (settingsData.data || settingsData) as Record<string, unknown>;
    pushRawList(settingsPayload?.generalActivities);
    pushRawList(settingsPayload?.trainingActivities);
  }

  if (collected.length > 0) {
    cachedActivitiesList = { fetchedAt: now, items: collected };
  }

  return collected.find((a) => isSameActivityId(a.id, cleanId)) || null;
}

export function injectActivityMetaIntoHtml(
  html: string,
  activity: ServerActivityRecord | null,
  origin: string,
  requestedId?: string
): string {
  const safeOrigin = resolveSafeOrigin(origin);

  if (!activity) {
    const title = 'Agenda & Kegiatan HW Jateng | SATU HW';
    const description =
      'Informasi resmi agenda, rapat, silaturahmi, perkemahan, dan musyawarah Gerakan Kepanduan Hizbul Wathan Jawa Tengah.';
    const url = requestedId
      ? `${safeOrigin}/kegiatan?id=${encodeURIComponent(requestedId)}`
      : `${safeOrigin}/kegiatan`;
    const tags = [
      `<link rel="canonical" href="${escapeHtml(url)}" />`,
      `<meta property="og:type" content="website" />`,
      `<meta property="og:site_name" content="SATU HW" />`,
      `<meta property="og:title" content="${escapeHtml(title)}" />`,
      `<meta property="og:description" content="${escapeHtml(description)}" />`,
      `<meta property="og:image" content="${escapeHtml(DEFAULT_SITE_IMAGE)}" />`,
      `<meta property="og:image:secure_url" content="${escapeHtml(DEFAULT_SITE_IMAGE)}" />`,
      `<meta property="og:url" content="${escapeHtml(url)}" />`,
      `<meta name="twitter:card" content="summary_large_image" />`,
      `<meta name="twitter:title" content="${escapeHtml(title)}" />`,
      `<meta name="twitter:description" content="${escapeHtml(description)}" />`,
      `<meta name="twitter:image" content="${escapeHtml(DEFAULT_SITE_IMAGE)}" />`
    ].join('\n    ');
    return replaceOrInjectHeadMeta(html, title, description, tags);
  }

  const title = activity.namaKegiatan;
  const fullTitle = `${title} | SATU HW`;
  const metaParts: string[] = [];
  if (activity.tanggal) metaParts.push(activity.tanggal);
  if (activity.lokasi) metaParts.push(activity.lokasi);
  const descBody = stripHtmlToExcerpt(activity.deskripsi, 140);
  if (descBody) metaParts.push(descBody);
  const description =
    metaParts.join(' · ') ||
    `Pendaftaran & informasi resmi kegiatan ${title} — Kwartir Wilayah Hizbul Wathan Jawa Tengah.`;
  const image = resolveCrawlerImageUrl(activity.gambarUrl, safeOrigin) || DEFAULT_SITE_IMAGE;
  const canonicalUrl = `${safeOrigin}/kegiatan?id=${encodeURIComponent(activity.id)}`;

  const tags = [
    `<link rel="canonical" href="${escapeHtml(canonicalUrl)}" />`,
    `<link rel="image_src" href="${escapeHtml(image)}" />`,
    `<meta property="og:type" content="website" />`,
    `<meta property="og:site_name" content="SATU HW" />`,
    `<meta property="og:title" content="${escapeHtml(title)}" />`,
    `<meta property="og:description" content="${escapeHtml(description)}" />`,
    `<meta property="og:image" content="${escapeHtml(image)}" />`,
    `<meta property="og:image:secure_url" content="${escapeHtml(image)}" />`,
    `<meta property="og:image:alt" content="${escapeHtml(title)}" />`,
    `<meta property="og:image:width" content="800" />`,
    `<meta property="og:image:height" content="450" />`,
    `<meta property="og:url" content="${escapeHtml(canonicalUrl)}" />`,
    `<meta name="twitter:card" content="summary_large_image" />`,
    `<meta name="twitter:title" content="${escapeHtml(title)}" />`,
    `<meta name="twitter:description" content="${escapeHtml(description)}" />`,
    `<meta name="twitter:image" content="${escapeHtml(image)}" />`
  ].join('\n    ');

  return replaceOrInjectHeadMeta(html, fullTitle, description, tags);
}
