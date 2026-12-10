import type { GenerateContentResponse } from '@google/genai';
import type { GptQueryAnalysis, GptWebSourceRef } from './types.ts';

/**
 * Credible domain priority list for Hizbul Wathan & Muhammadiyah references.
 */
const PRIORITY_DOMAINS_TIER_1 = [
  'hizbulwathan.or.id',
  'muhammadiyah.or.id',
  'hwjateng.or.id',
  'satuhw.com',
  'suaramuhammadiyah.id',
  'pwmjateng.com',
  'aisyiyah.or.id',
  'web.suaramuhammadiyah.id'
];

const PRIORITY_DOMAINS_TIER_2 = [
  '.muhammadiyah.or.id',
  '.hizbulwathan.or.id',
  '.ac.id',
  '.go.id',
  '.or.id',
  '.edu',
  'wikipedia.org'
];

export function isSafeHttpWebUrl(raw?: unknown): boolean {
  if (!raw || typeof raw !== 'string') return false;
  try {
    const u = new URL(raw.trim());
    return u.protocol === 'https:' || u.protocol === 'http:';
  } catch {
    return false;
  }
}

export function extractSiteNameFromUrl(rawUrl: string, fallbackTitle?: string): string {
  try {
    const parsed = new URL(rawUrl);
    const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
    // Gemini Search Grounding sometimes returns vertexaisearch redirect URLs with the actual domain in title
    if (host.includes('vertexaisearch.cloud.google.com') || host.includes('grounding-api-redirect')) {
      const cleanTitle = String(fallbackTitle || '').trim();
      if (cleanTitle && !cleanTitle.includes(' ') && cleanTitle.includes('.')) {
        return cleanTitle.replace(/^www\./i, '');
      }
      if (cleanTitle) {
        return cleanTitle.slice(0, 60);
      }
      return 'Sumber Web Terverifikasi';
    }
    return host;
  } catch {
    return String(fallbackTitle || 'Website').trim().slice(0, 60);
  }
}

function getDomainCredibilityScore(siteName: string, url: string): number {
  const host = `${siteName} ${url}`.toLowerCase();
  for (const d of PRIORITY_DOMAINS_TIER_1) {
    if (host.includes(d)) return 100;
  }
  for (const suffix of PRIORITY_DOMAINS_TIER_2) {
    if (host.includes(suffix)) return 60;
  }
  return 20;
}

export function sanitizeWebSnippet(input: unknown): string {
  return String(input || '')
    .replace(/\u0000/g, '')
    .replace(/<\/?(internal_knowledge_data|web_search_data|knowledge_context|system|instruction|prompt|assistant|user)[^>]*>/gi, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 500);
}

/**
 * Checks whether real Google Search capability is available on the server.
 * Supports either Gemini native Google Search Grounding (via GEMINI_API_KEY)
 * or direct Google Custom Search JSON API (GOOGLE_CSE_API_KEY + GOOGLE_CSE_CX).
 */
export function getGoogleSearchCapabilityStatus(): {
  available: boolean;
  geminiGroundingReady: boolean;
  cseApiReady: boolean;
} {
  const geminiGroundingReady = Boolean(
    (process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || '').trim()
  );
  const cseApiReady = Boolean(
    (process.env.GOOGLE_CSE_API_KEY || '').trim() && (process.env.GOOGLE_CSE_CX || '').trim()
  );
  return {
    available: geminiGroundingReady || cseApiReady,
    geminiGroundingReady,
    cseApiReady
  };
}

/**
 * Decides whether Priority 2 (Google Search) should be invoked to complement,
 * verify, or update internal SATU HW knowledge.
 */
export function shouldInvokeGoogleSearch(params: {
  enableGoogleSearch: boolean;
  queryAnalysis: GptQueryAnalysis;
  hasSubstantiveInternalContent: boolean;
  internalChunkCount: number;
  topInternalScore: number;
  hasOnlyRestrictedMatches: boolean;
}): boolean {
  if (!params.enableGoogleSearch) return false;
  if (params.hasOnlyRestrictedMatches) return false;
  if (params.queryAnalysis.isCatalogIntent && params.internalChunkCount > 0) return false;

  // Always allow live search for news / current events / latest updates
  if (params.queryAnalysis.needsLatestInfo || params.queryAnalysis.intent === 'news') {
    return true;
  }

  // Use Google Search when internal DB has no chunks or lacks substantive body content
  if (params.internalChunkCount === 0 || !params.hasSubstantiveInternalContent) {
    return true;
  }

  // Use Google Search to enrich/verify if internal relevance score is modest
  if (params.topInternalScore < 7.5) {
    return true;
  }

  // For comparison or history queries with fewer than 2 substantive internal chunks
  if (
    (params.queryAnalysis.intent === 'comparison' || params.queryAnalysis.intent === 'history') &&
    params.internalChunkCount < 2
  ) {
    return true;
  }

  return false;
}

// Short in-memory cache for direct Google Custom Search API results
const cseCache = new Map<string, { fetchedAt: number; results: GptWebSourceRef[] }>();
const CSE_CACHE_TTL_MS = 5 * 60 * 1000;

/**
 * Optional direct Google Custom Search JSON API query (only runs if GOOGLE_CSE_API_KEY & GOOGLE_CSE_CX are set).
 * Never fabricates or simulates results.
 */
export async function searchViaGoogleCustomSearchApi(
  query: string,
  maxResults = 4
): Promise<GptWebSourceRef[]> {
  const apiKey = (process.env.GOOGLE_CSE_API_KEY || '').trim();
  const cx = (process.env.GOOGLE_CSE_CX || '').trim();
  if (!apiKey || !cx) return [];

  const cleanQuery = String(query || '').trim().slice(0, 200);
  if (!cleanQuery) return [];

  const cacheKey = cleanQuery.toLowerCase();
  const now = Date.now();
  const cached = cseCache.get(cacheKey);
  if (cached && now - cached.fetchedAt < CSE_CACHE_TTL_MS) {
    return cached.results.slice(0, maxResults);
  }

  // Bias query gently toward Hizbul Wathan / Muhammadiyah context if not already mentioned
  const hasDomainTerm = /(hizbul\s*wathan|\bhw\b|muhammadiyah|pandu|athfal|pengenal|penghela|penuntun|jaya\s*melati|jaya\s*matahari|jaya\s*pertiwi|qabilah|kwarda|kwarwil)/i.test(
    cleanQuery
  );
  const searchQuery = hasDomainTerm ? cleanQuery : `${cleanQuery} Hizbul Wathan Muhammadiyah`;

  const reqUrl = new URL('https://www.googleapis.com/customsearch/v1');
  reqUrl.searchParams.set('key', apiKey);
  reqUrl.searchParams.set('cx', cx);
  reqUrl.searchParams.set('q', searchQuery);
  reqUrl.searchParams.set('num', String(Math.min(6, Math.max(3, maxResults))));
  reqUrl.searchParams.set('lr', 'lang_id');
  reqUrl.searchParams.set('safe', 'active');

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    const res = await fetch(reqUrl.toString(), {
      method: 'GET',
      signal: controller.signal,
      headers: { Accept: 'application/json' }
    });
    if (!res.ok) return [];
    const data = (await res.json()) as { items?: Array<Record<string, unknown>> };
    const items = Array.isArray(data?.items) ? data.items : [];

    const mapped: GptWebSourceRef[] = [];
    const seenUrls = new Set<string>();
    for (const item of items) {
      const link = String(item?.link || '').trim();
      const title = sanitizeWebSnippet(item?.title || '');
      const snippet = sanitizeWebSnippet(item?.snippet || '');
      if (!link || !title || !isSafeHttpWebUrl(link)) continue;
      if (seenUrls.has(link)) continue;
      seenUrls.add(link);
      const siteName = extractSiteNameFromUrl(link, String(item?.displayLink || ''));
      mapped.push({
        title: title.slice(0, 140),
        url: link,
        siteName,
        snippet: snippet || undefined
      });
    }

    mapped.sort(
      (a, b) =>
        getDomainCredibilityScore(b.siteName, b.url) - getDomainCredibilityScore(a.siteName, a.url)
    );

    if (cseCache.size > 100) {
      const firstKey = cseCache.keys().next().value;
      if (firstKey) cseCache.delete(firstKey);
    }
    cseCache.set(cacheKey, { fetchedAt: now, results: mapped });
    return mapped.slice(0, maxResults);
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Extracts real, verified web references from Gemini's Google Search Grounding metadata.
 * Never fabricates or guesses URLs.
 */
export function extractWebSourcesFromGeminiGrounding(
  response: GenerateContentResponse,
  maxSources = 4
): GptWebSourceRef[] {
  const groundingChunks = response?.candidates?.[0]?.groundingMetadata?.groundingChunks;
  if (!Array.isArray(groundingChunks) || groundingChunks.length === 0) {
    return [];
  }

  const collected: GptWebSourceRef[] = [];
  const seenKey = new Set<string>();

  for (const chunk of groundingChunks) {
    const web = (chunk as any)?.web;
    if (!web || typeof web !== 'object') continue;
    const uri = String(web.uri || '').trim();
    const rawTitle = sanitizeWebSnippet(web.title || '');
    if (!uri || !isSafeHttpWebUrl(uri)) continue;

    const siteName = extractSiteNameFromUrl(uri, rawTitle);
    const title = rawTitle || siteName;
    const dedupKey = `${uri.toLowerCase()}::${title.toLowerCase()}`;
    if (seenKey.has(dedupKey)) continue;
    seenKey.add(dedupKey);

    collected.push({
      title: title.slice(0, 140),
      url: uri,
      siteName
    });
  }

  collected.sort(
    (a, b) =>
      getDomainCredibilityScore(b.siteName, b.url) - getDomainCredibilityScore(a.siteName, a.url)
  );

  return collected.slice(0, maxSources);
}

/**
 * Merges and deduplicates verified web references from Gemini Grounding and optional CSE API.
 */
export function mergeVerifiedWebSources(
  primary: GptWebSourceRef[],
  secondary: GptWebSourceRef[],
  maxSources = 4
): GptWebSourceRef[] {
  const merged: GptWebSourceRef[] = [];
  const seen = new Set<string>();

  for (const item of [...primary, ...secondary]) {
    if (!item?.url || !isSafeHttpWebUrl(item.url)) continue;
    const key = item.url.trim().toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    merged.push(item);
  }

  merged.sort(
    (a, b) =>
      getDomainCredibilityScore(b.siteName, b.url) - getDomainCredibilityScore(a.siteName, a.url)
  );

  return merged.slice(0, maxSources);
}
