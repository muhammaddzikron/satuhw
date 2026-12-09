import {
  buildSitemapXml,
  fetchPublishedArticlesFromSheet,
  resolveSafeOrigin
} from '../server/articleSeo.ts';

export default async function handler(req: any, res: any) {
  const forwardedProto = String(req?.headers?.['x-forwarded-proto'] || 'https').split(',')[0].trim();
  const host = String(req?.headers?.['x-forwarded-host'] || req?.headers?.host || '').split(',')[0].trim();
  const origin = resolveSafeOrigin(host ? `${forwardedProto}://${host}` : null);

  try {
    const articles = await fetchPublishedArticlesFromSheet();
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
