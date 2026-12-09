import fs from 'node:fs/promises';
import path from 'node:path';

interface ServerActivityRecord {
  id: string;
  namaKegiatan: string;
  kategori: string;
  tanggal: string;
  lokasi: string;
  deskripsi: string;
  gambarUrl: string;
  status: string;
}

const DEFAULT_ORIGIN = 'https://satuhw.com';
const DEFAULT_SITE_IMAGE = 'https://upload.wikimedia.org/wikipedia/id/b/ba/Logo_Hizbul_Wathan.png';
const ALLOWED_GSCRIPT_HOSTS = new Set([
  'script.google.com',
  'script.googleusercontent.com'
]);

const CACHE_TTL_MS = 120_000;
let cachedActivitiesList: { fetchedAt: number; items: ServerActivityRecord[] } | null = null;
let cachedBaseHtml: string | null = null;

function escapeHtml(raw: string): string {
  return String(raw || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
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

function resolveCrawlerImageUrl(rawUrl?: string | null, origin = DEFAULT_ORIGIN): string {
  if (!rawUrl || typeof rawUrl !== 'string') return DEFAULT_SITE_IMAGE;
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.startsWith('data:')) return DEFAULT_SITE_IMAGE;

  // Resolve relative local asset paths (e.g. /assets/...) against site origin
  if (trimmed.startsWith('/')) {
    return `${resolveSafeOrigin(origin)}${trimmed}`;
  }

  // Convert Google Drive links to direct, WhatsApp-friendly <=800px image URL (stays under WhatsApp's 300KB thumbnail cap)
  const driveMatch =
    trimmed.match(/\/file\/d\/([a-zA-Z0-9_-]{10,})/) ||
    trimmed.match(/[?&]id=([a-zA-Z0-9_-]{10,})/) ||
    trimmed.match(/lh3\.googleusercontent\.com\/d\/([a-zA-Z0-9_-]{10,})/);

  if (driveMatch && driveMatch[1]) {
    return `https://lh3.googleusercontent.com/d/${driveMatch[1]}=w800`;
  }

  return isSafeHttpUrl(trimmed) ? trimmed : DEFAULT_SITE_IMAGE;
}

function stripHtmlToExcerpt(html?: string | null, maxLen = 150): string {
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

async function fetchJsonWithTimeout(url: string, timeoutMs = 6500): Promise<unknown> {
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

function pickField(raw: Record<string, unknown>, keys: string[]): string {
  for (const key of keys) {
    const val = raw[key];
    if (val !== undefined && val !== null && String(val).trim() !== '') {
      return String(val).trim();
    }
  }
  // Case-insensitive fallback scan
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

function normalizeServerActivity(raw: Record<string, unknown>, origin: string): ServerActivityRecord | null {
  const id = pickField(raw, ['id', 'Id', 'ID', 'activityId', 'activityid']);
  const namaKegiatan = pickField(raw, [
    'namaKegiatan',
    'namakegiatan',
    'nama_kegiatan',
    'title',
    'judul',
    'jenisPelatihan',
    'jenispelatihan'
  ]);
  if (!id && !namaKegiatan) return null;

  const rawImg = pickField(raw, [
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
    kategori: pickField(raw, ['kategori', 'category', 'jenisKegiatan', 'jeniskegiatan']) || 'Kegiatan HW',
    tanggal: pickField(raw, ['tanggal', 'tanggalPelatihan', 'tanggalpelatihan', 'startDate', 'startdate']),
    lokasi: pickField(raw, ['lokasi', 'lokasiPelatihan', 'lokasipelatihan', 'location', 'tempat']),
    deskripsi: pickField(raw, ['deskripsi', 'description', 'keterangan']),
    gambarUrl: resolveCrawlerImageUrl(rawImg, origin),
    status: pickField(raw, ['status']) || 'Buka'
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

async function fetchActivityByIdFromSheet(
  activityId: string,
  origin: string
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
      const norm = normalizeServerActivity(item as Record<string, unknown>, origin);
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
      // Never serve the uncompiled Vite dev template referencing /src/main.tsx in production
      if (content && !content.includes('/src/main.tsx')) {
        cachedBaseHtml = content;
        return content;
      }
    } catch {
      // Try next candidate
    }
  }

  // Fallback: fetch compiled index.html directly from the site's static CDN edge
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
    // Ignore and return null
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

function injectActivityMetaIntoHtml(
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
      `<link rel="image_src" href="${escapeHtml(DEFAULT_SITE_IMAGE)}" />`,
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
  const image = activity.gambarUrl || DEFAULT_SITE_IMAGE;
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

export default async function handler(req: any, res: any) {
  const rawParam =
    req?.query?.id || req?.query?.kegiatan || req?.query?.activityId || '';
  const actId = String(Array.isArray(rawParam) ? rawParam[0] : rawParam || '').trim();

  const forwardedProto = String(req?.headers?.['x-forwarded-proto'] || 'https').split(',')[0].trim();
  const host = String(req?.headers?.['x-forwarded-host'] || req?.headers?.host || '').split(',')[0].trim();
  const origin = resolveSafeOrigin(host ? `${forwardedProto}://${host}` : null);
  const isCrawler = isSocialOrSearchCrawler(req?.headers?.['user-agent']);

  try {
    const [baseHtml, activity] = await Promise.all([
      readBuiltIndexHtml(origin),
      actId ? fetchActivityByIdFromSheet(actId, origin) : Promise.resolve(null)
    ]);

    if (!baseHtml) {
      if (!isCrawler) {
        const hashTarget = actId
          ? `${origin}/#/kegiatan?id=${encodeURIComponent(actId)}`
          : `${origin}/#/kegiatan`;
        res.setHeader('Location', hashTarget);
        res.status(302).end();
        return;
      }
      const crawlerShell =
        '<!doctype html><html lang="id"><head><meta charset="UTF-8" /><title>SATU HW JATENG</title><meta name="description" content="SATU HW JATENG" /><!-- SEO_HEAD_INJECT --></head><body><div id="root"></div></body></html>';
      const html = injectActivityMetaIntoHtml(crawlerShell, activity, origin, actId);
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.setHeader('Cache-Control', 'public, s-maxage=60, stale-while-revalidate=300');
      res.status(200).send(html);
      return;
    }

    const html = injectActivityMetaIntoHtml(baseHtml, activity, origin, actId);
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Cache-Control', 'public, s-maxage=60, stale-while-revalidate=300');
    res.status(200).send(html);
  } catch {
    const hashTarget = actId
      ? `${origin}/#/kegiatan?id=${encodeURIComponent(actId)}`
      : `${origin}/#/kegiatan`;
    res.setHeader('Location', hashTarget);
    res.status(302).end();
  }
}
