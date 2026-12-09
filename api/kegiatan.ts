import fs from 'node:fs/promises';
import path from 'node:path';
import {
  fetchActivityByIdFromSheet,
  injectActivityMetaIntoHtml,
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
  const rawParam =
    req?.query?.id || req?.query?.kegiatan || req?.query?.activityId || '';
  const actId = String(Array.isArray(rawParam) ? rawParam[0] : rawParam || '').trim();

  const forwardedProto = String(req?.headers?.['x-forwarded-proto'] || 'https').split(',')[0].trim();
  const host = String(req?.headers?.['x-forwarded-host'] || req?.headers?.host || '').split(',')[0].trim();
  const origin = resolveSafeOrigin(host ? `${forwardedProto}://${host}` : null);

  try {
    const [baseHtml, activity] = await Promise.all([
      readBuiltIndexHtml(),
      actId ? fetchActivityByIdFromSheet(actId) : Promise.resolve(null)
    ]);
    const html = injectActivityMetaIntoHtml(baseHtml, activity, origin, actId);
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Cache-Control', 's-maxage=60, stale-while-revalidate=300');
    res.status(200).send(html);
  } catch {
    const fallback = await readBuiltIndexHtml();
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.status(200).send(fallback);
  }
}
