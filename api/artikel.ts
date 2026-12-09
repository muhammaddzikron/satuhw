import fs from 'node:fs/promises';
import path from 'node:path';
import {
  fetchPublishedArticleBySlugFromSheet,
  injectArticleMetaIntoHtml,
  resolveSafeOrigin
} from '../server/articleSeo.ts';

async function readBuiltIndexHtml(): Promise<string> {
  const candidates = [
    path.resolve(process.cwd(), 'dist', 'index.html'),
    path.resolve(process.cwd(), 'index.html')
  ];
  for (const filePath of candidates) {
    try {
      return await fs.readFile(filePath, 'utf-8');
    } catch {
      // Try next path
    }
  }
  return '<!doctype html><html lang="id"><head><meta charset="UTF-8" /><title>SATU HW JATENG</title><!-- SEO_HEAD_INJECT --></head><body><div id="root"></div></body></html>';
}

export default async function handler(req: any, res: any) {
  const rawSlug = Array.isArray(req?.query?.slug) ? req.query.slug[0] : req?.query?.slug || '';
  const slug = String(rawSlug || '').trim();

  const forwardedProto = String(req?.headers?.['x-forwarded-proto'] || 'https').split(',')[0].trim();
  const host = String(req?.headers?.['x-forwarded-host'] || req?.headers?.host || '').split(',')[0].trim();
  const origin = resolveSafeOrigin(host ? `${forwardedProto}://${host}` : null);

  try {
    const [baseHtml, article] = await Promise.all([
      readBuiltIndexHtml(),
      slug ? fetchPublishedArticleBySlugFromSheet(slug) : Promise.resolve(null)
    ]);
    const html = injectArticleMetaIntoHtml(baseHtml, article, origin);
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Cache-Control', 's-maxage=60, stale-while-revalidate=300');
    res.status(200).send(html);
  } catch {
    const fallback = await readBuiltIndexHtml();
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.status(200).send(fallback);
  }
}
