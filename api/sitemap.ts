const DEFAULT_ORIGIN = 'https://satuhw.com';
const ALLOWED_GSCRIPT_HOSTS = new Set([
  'script.google.com',
  'script.googleusercontent.com'
]);

function escapeXml(raw: string): string {
  return String(raw || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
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

async function fetchPublishedArticles(): Promise<Array<{ slug: string; status: string; date: string }>> {
  const baseUrl = getValidatedAppsScriptUrl();
  if (!baseUrl) return [];
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    const reqUrl = new URL(baseUrl);
    reqUrl.searchParams.set('action', 'getArticles');
    reqUrl.searchParams.set('status', 'published');
    const res = await fetch(reqUrl.toString(), {
      method: 'GET',
      redirect: 'follow',
      signal: controller.signal,
      headers: { Accept: 'application/json' }
    });
    if (!res.ok) return [];
    const data = (await res.json()) as any;
    const rawList = Array.isArray(data)
      ? data
      : Array.isArray(data?.articles)
        ? data.articles
        : Array.isArray(data?.data)
          ? data.data
          : [];
    return rawList
      .map((r: any) => ({
        slug: String(r?.slug || '').trim(),
        status: String(r?.status || '').trim().toLowerCase(),
        date: String(r?.tanggal_diperbarui || r?.tanggal_publikasi || r?.tanggal_dibuat || '').trim()
      }))
      .filter((a: any) => a.slug && a.status === 'published');
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
  }
}

function buildSitemapXml(origin: string, articles: Array<{ slug: string; date: string }>): string {
  const safeOrigin = resolveSafeOrigin(origin);
  const today = new Date().toISOString().split('T')[0];

  const staticEntries = [
    { loc: `${safeOrigin}/`, changefreq: 'daily', priority: '1.0', lastmod: today },
    { loc: `${safeOrigin}/kegiatan`, changefreq: 'daily', priority: '0.9', lastmod: today },
    { loc: `${safeOrigin}/artikel`, changefreq: 'daily', priority: '0.9', lastmod: today }
  ];

  const articleEntries = articles.map((a) => {
    const parsed = new Date(a.date || today);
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

export default async function handler(req: any, res: any) {
  const forwardedProto = String(req?.headers?.['x-forwarded-proto'] || 'https').split(',')[0].trim();
  const host = String(req?.headers?.['x-forwarded-host'] || req?.headers?.host || '').split(',')[0].trim();
  const origin = resolveSafeOrigin(host ? `${forwardedProto}://${host}` : null);

  try {
    const articles = await fetchPublishedArticles();
    const xml = buildSitemapXml(origin, articles);
    res.setHeader('Content-Type', 'application/xml; charset=utf-8');
    res.setHeader('Cache-Control', 's-maxage=300, stale-while-revalidate=600');
    res.status(200).send(xml);
  } catch {
    const xml = buildSitemapXml(origin, []);
    res.setHeader('Content-Type', 'application/xml; charset=utf-8');
    res.status(200).send(xml);
  }
}
