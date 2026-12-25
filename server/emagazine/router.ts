import express from 'express';
import type { Request, Response } from 'express';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import {
  checkUserRateLimit,
  requireGptAdmin,
  requireGptAuth,
  resolveVerifiedUserFromLoginPayload,
  signSessionToken,
  verifySessionToken,
  type AuthenticatedRequest
} from '../gptHw/accessControl.ts';
import {
  DRIVE_FILE_ID_RE,
  RESOURCE_KEY_RE,
  isAllowedGoogleDriveHost,
  loadEmagazineState,
  lookupEmagazineById,
  mergeEmagazineRecords,
  sanitizeText,
  saveEmagazineState,
  sortMagazinesNewestFirst,
  withEmagazineLock,
  type EMagazineServerRecord
} from './store.ts';

function decodeHtmlAttr(val: string): string {
  return val
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>');
}

function extractDriveConfirmUrl(html: string, fallbackFileId: string, resourceKey?: string): string | null {
  try {
    const formMatch =
      html.match(/<form[^>]*id=["']?download-form["']?[^>]*>([\s\S]*?)<\/form>/i) ||
      html.match(/<form[^>]*action=["'][^"']*download[^"']*["'][^>]*>([\s\S]*?)<\/form>/i);

    if (formMatch) {
      const openTagEnd = formMatch[0].indexOf('>');
      const openTag = openTagEnd > 0 ? formMatch[0].slice(0, openTagEnd + 1) : '';
      const actionMatch = openTag.match(/action=["']([^"']+)["']/i);
      if (actionMatch?.[1]) {
        const actionUrl = new URL(decodeHtmlAttr(actionMatch[1]), 'https://drive.usercontent.google.com');
        if (actionUrl.protocol === 'https:' && isAllowedGoogleDriveHost(actionUrl.hostname)) {
          const inputRegex = /<input[^>]+>/gi;
          const formBody = formMatch[1] || '';
          let inputMatch: RegExpExecArray | null;
          while ((inputMatch = inputRegex.exec(formBody)) !== null) {
            const tag = inputMatch[0];
            const nameM = tag.match(/name=["']([^"']+)["']/i);
            const valM = tag.match(/value=["']([^"']*)["']/i);
            if (nameM && nameM[1]) {
              actionUrl.searchParams.set(nameM[1], decodeHtmlAttr(valM?.[1] || ''));
            }
          }
          if (!actionUrl.searchParams.get('id')) actionUrl.searchParams.set('id', fallbackFileId);
          if (!actionUrl.searchParams.get('export')) actionUrl.searchParams.set('export', 'download');
          if (resourceKey && !actionUrl.searchParams.get('resourcekey')) {
            actionUrl.searchParams.set('resourcekey', resourceKey);
          }
          return actionUrl.toString();
        }
      }
    }

    const hrefMatch = html.match(/href=["']([^"']*confirm=[^"']+)["']/i);
    if (hrefMatch?.[1]) {
      const target = new URL(decodeHtmlAttr(hrefMatch[1]), 'https://drive.usercontent.google.com');
      if (target.protocol === 'https:' && isAllowedGoogleDriveHost(target.hostname)) {
        return target.toString();
      }
    }

    const confirmMatch =
      html.match(/confirm=([a-zA-Z0-9_-]+)/i) ||
      html.match(/name=["']confirm["'][^>]*value=["']([a-zA-Z0-9_-]+)["']/i);
    const uuidMatch = html.match(/name=["']uuid["'][^>]*value=["']([a-zA-Z0-9_-]+)["']/i);
    if (confirmMatch && confirmMatch[1]) {
      const u = new URL('https://drive.usercontent.google.com/download');
      u.searchParams.set('id', fallbackFileId);
      u.searchParams.set('export', 'download');
      u.searchParams.set('confirm', confirmMatch[1]);
      if (uuidMatch && uuidMatch[1]) u.searchParams.set('uuid', uuidMatch[1]);
      if (resourceKey) u.searchParams.set('resourcekey', resourceKey);
      return u.toString();
    }
  } catch {
    return null;
  }
  return null;
}

function mergeCookiesIntoMap(jar: Map<string, string>, rawSetCookies: string[]): void {
  for (const sc of rawSetCookies) {
    const firstPart = sc.split(';')[0] || '';
    const eqIdx = firstPart.indexOf('=');
    if (eqIdx > 0) {
      const name = firstPart.slice(0, eqIdx).trim();
      const val = firstPart.slice(eqIdx + 1).trim();
      if (name) jar.set(name, val);
    }
  }
}

function formatCookieMap(jar: Map<string, string>): string {
  return Array.from(jar.entries())
    .map(([k, v]) => `${k}=${v}`)
    .join('; ');
}

const DRIVE_FETCH_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

async function fetchWithSafeDriveRedirects(
  initialUrl: string,
  extraHeaders: Record<string, string>,
  rangeHeader: string | undefined,
  signal: AbortSignal
): Promise<{
  response: globalThis.Response | null;
  isPrivate: boolean;
  isNotFound: boolean;
  isRateLimited: boolean;
  cookieJar: string;
}> {
  let currentUrl = initialUrl;
  const cookies = new Map<string, string>();
  if (extraHeaders.Cookie) {
    for (const part of extraHeaders.Cookie.split(';')) {
      const eqIdx = part.indexOf('=');
      if (eqIdx > 0) {
        const k = part.slice(0, eqIdx).trim();
        const v = part.slice(eqIdx + 1).trim();
        if (k) cookies.set(k, v);
      }
    }
  }

  for (let hop = 0; hop < 8; hop++) {
    const parsed = new URL(currentUrl);
    if (parsed.protocol !== 'https:' || !isAllowedGoogleDriveHost(parsed.hostname)) {
      if (parsed.hostname.toLowerCase() === 'accounts.google.com') {
        return { response: null, isPrivate: true, isNotFound: false, isRateLimited: false, cookieJar: '' };
      }
      return { response: null, isPrivate: false, isNotFound: false, isRateLimited: false, cookieJar: '' };
    }

    const headers: Record<string, string> = {
      'User-Agent': DRIVE_FETCH_UA,
      Accept: 'application/pdf,application/octet-stream;q=0.9,*/*;q=0.8',
      ...extraHeaders
    };
    if (rangeHeader) headers.Range = rangeHeader;
    if (cookies.size > 0) headers.Cookie = formatCookieMap(cookies);

    const res = await fetch(currentUrl, {
      method: 'GET',
      headers,
      redirect: 'manual',
      signal
    });

    const rawSetCookie = typeof (res.headers as any).getSetCookie === 'function'
      ? ((res.headers as any).getSetCookie() as string[])
      : res.headers.get('set-cookie')
        ? [res.headers.get('set-cookie') as string]
        : [];
    mergeCookiesIntoMap(cookies, rawSetCookie);

    if (res.status >= 300 && res.status < 400) {
      const loc = res.headers.get('location');
      if (!loc) return { response: null, isPrivate: false, isNotFound: false, isRateLimited: false, cookieJar: formatCookieMap(cookies) };
      const nextParsed = new URL(loc, currentUrl);
      if (nextParsed.hostname.toLowerCase() === 'accounts.google.com') {
        return { response: null, isPrivate: true, isNotFound: false, isRateLimited: false, cookieJar: formatCookieMap(cookies) };
      }
      if (nextParsed.protocol !== 'https:' || !isAllowedGoogleDriveHost(nextParsed.hostname)) {
        return { response: null, isPrivate: false, isNotFound: false, isRateLimited: false, cookieJar: formatCookieMap(cookies) };
      }
      currentUrl = nextParsed.toString();
      continue;
    }

    return {
      response: res,
      isPrivate: res.status === 401 || res.status === 403,
      isNotFound: res.status === 404,
      isRateLimited: res.status === 429,
      cookieJar: formatCookieMap(cookies)
    };
  }

  return { response: null, isPrivate: false, isNotFound: false, isRateLimited: false, cookieJar: formatCookieMap(cookies) };
}

function hasPdfMagicHeader(chunk: Uint8Array): boolean {
  if (chunk.byteLength < 5) return false;
  const searchLimit = Math.min(chunk.byteLength - 4, 1024);
  for (let i = 0; i <= searchLimit; i++) {
    if (
      chunk[i] === 0x25 &&
      chunk[i + 1] === 0x50 &&
      chunk[i + 2] === 0x44 &&
      chunk[i + 3] === 0x46 &&
      chunk[i + 4] === 0x2d
    ) {
      return true;
    }
  }
  return false;
}

function extractAdminToken(req: Request): string {
  const auth = String(req.headers.authorization || '').trim();
  if (auth.toLowerCase().startsWith('bearer ')) {
    return auth.slice(7).trim();
  }
  return typeof req.query.token === 'string' ? req.query.token.trim() : '';
}

export function createEmagazineRouter() {
  const router = express.Router();
  router.use(express.json({ limit: '6mb' }));

  router.post('/session', async (req: Request, res: Response) => {
    try {
      const verified = await resolveVerifiedUserFromLoginPayload((req.body || {}) as Record<string, unknown>);
      if (!verified) {
        res.status(401).json({ error: 'Sesi pengguna tidak valid. Silakan login kembali.' });
        return;
      }
      const token = signSessionToken(verified);
      res.status(200).json({ token, user: verified });
    } catch {
      res.status(500).json({ error: 'Gagal memverifikasi sesi E-Majalah.' });
    }
  });

  router.post('/sync', requireGptAuth, requireGptAdmin, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const incoming = Array.isArray(req.body?.magazines)
        ? (req.body.magazines as EMagazineServerRecord[])
        : [];
      const synced = await withEmagazineLock('sync', async () => {
        const state = await loadEmagazineState();
        state.magazines = mergeEmagazineRecords(state.magazines, incoming);
        await saveEmagazineState(state);
        return state.magazines;
      });
      res.status(200).json({ magazines: synced });
    } catch {
      res.status(500).json({ error: 'Gagal menyinkronkan data E-Majalah.' });
    }
  });

  router.post('/upsert', requireGptAuth, requireGptAdmin, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const item = req.body?.magazine as EMagazineServerRecord | undefined;
      if (!item || !item.id || !DRIVE_FILE_ID_RE.test(String(item.google_drive_file_id || ''))) {
        res.status(400).json({ error: 'Data E-Majalah tidak lengkap atau File ID Google Drive tidak valid.' });
        return;
      }
      const saved = await withEmagazineLock(`upsert:${item.id}`, async () => {
        const state = await loadEmagazineState();
        const idx = state.magazines.findIndex((m) => m.id === item.id);
        if (idx >= 0) {
          state.magazines[idx] = item;
        } else {
          state.magazines.unshift(item);
        }
        state.magazines = sortMagazinesNewestFirst(state.magazines);
        await saveEmagazineState(state);
        return item;
      });
      res.status(200).json({ magazine: saved });
    } catch {
      res.status(500).json({ error: 'Gagal menyimpan cache server E-Majalah.' });
    }
  });

  router.delete('/:id', requireGptAuth, requireGptAdmin, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const id = sanitizeText(req.params.id, 120);
      if (!id) {
        res.status(400).json({ error: 'ID E-Majalah tidak valid.' });
        return;
      }
      await withEmagazineLock(`delete:${id}`, async () => {
        const state = await loadEmagazineState();
        state.magazines = state.magazines.filter((m) => m.id !== id);
        await saveEmagazineState(state);
      });
      res.status(200).json({ deleted: true, id });
    } catch {
      res.status(500).json({ error: 'Gagal menghapus data server E-Majalah.' });
    }
  });

  router.get('/list', async (req: Request, res: Response) => {
    try {
      const token = extractAdminToken(req);
      const tokenUser = token ? verifySessionToken(token) : null;
      const includeAll = Boolean(req.query.all === '1' && tokenUser?.isAdmin);
      const state = await loadEmagazineState();
      const magazines = sortMagazinesNewestFirst(
        includeAll ? state.magazines : state.magazines.filter((m) => m.is_published)
      );
      res.status(200).json({ magazines });
    } catch {
      res.status(500).json({ error: 'Gagal memuat daftar E-Majalah.' });
    }
  });

  router.post('/view/:id', async (req: Request, res: Response) => {
    try {
      const id = sanitizeText(req.params.id, 120);
      if (!id) {
        res.status(400).json({ error: 'ID E-Majalah tidak valid.' });
        return;
      }
      const nextCount = await withEmagazineLock(`view:${id}`, async () => {
        const state = await loadEmagazineState();
        const idx = state.magazines.findIndex((m) => m.id === id);
        if (idx === -1 || !state.magazines[idx].is_published) return null;
        state.magazines[idx].view_count = Math.max(0, Number(state.magazines[idx].view_count || 0)) + 1;
        await saveEmagazineState(state);
        return state.magazines[idx].view_count;
      });
      res.status(200).json({ view_count: nextCount });
    } catch {
      res.status(500).json({ error: 'Gagal memperbarui statistik pembaca.' });
    }
  });

  router.get('/cover', async (req: Request, res: Response) => {
    const rawFileId = Array.isArray(req.query.fileId) ? req.query.fileId[0] : req.query.fileId;
    const fileId = sanitizeText(rawFileId, 120);

    if (!DRIVE_FILE_ID_RE.test(fileId)) {
      res.status(400).json({ error: 'ID file Google Drive tidak valid.' });
      return;
    }

    const rawRk = Array.isArray(req.query.rk) ? req.query.rk[0] : req.query.rk;
    const resourceKey = rawRk && RESOURCE_KEY_RE.test(String(rawRk).trim()) ? String(rawRk).trim() : undefined;
    const rawW = Number(Array.isArray(req.query.w) ? req.query.w[0] : req.query.w);
    const width = Number.isFinite(rawW) ? Math.max(240, Math.min(1200, Math.round(rawW))) : 720;

    const encId = encodeURIComponent(fileId);
    const rkParam = resourceKey ? `&resourcekey=${encodeURIComponent(resourceKey)}` : '';
    const candidates = [
      `https://drive.google.com/thumbnail?id=${encId}&sz=w${width}${rkParam}`,
      `https://lh3.googleusercontent.com/d/${encId}=w${width}`
    ];

    const controller = new AbortController();
    const onClientClose = () => controller.abort();
    req.on('close', onClientClose);
    const timeoutTimer = setTimeout(() => controller.abort(), 14_000);

    try {
      for (const candidateUrl of candidates) {
        let currentUrl = candidateUrl;
        let resolved: { buffer: Buffer; contentType: string } | null = null;

        for (let hop = 0; hop < 6; hop++) {
          const parsed = new URL(currentUrl);
          if (parsed.protocol !== 'https:' || !isAllowedGoogleDriveHost(parsed.hostname)) {
            break;
          }

          const upstream = await fetch(currentUrl, {
            method: 'GET',
            redirect: 'manual',
            signal: controller.signal,
            headers: {
              'User-Agent': DRIVE_FETCH_UA,
              Accept: 'image/webp,image/avif,image/png,image/jpeg,image/*;q=0.8'
            }
          });

          if (upstream.status >= 300 && upstream.status < 400) {
            const loc = upstream.headers.get('location');
            if (!loc) break;
            currentUrl = new URL(loc, currentUrl).toString();
            continue;
          }

          if (!upstream.ok) break;

          const ct = String(upstream.headers.get('content-type') || '')
            .split(';')[0]
            .trim()
            .toLowerCase();
          if (!ct.startsWith('image/')) break;

          const contentLength = Number(upstream.headers.get('content-length') || 0);
          if (Number.isFinite(contentLength) && contentLength > 5 * 1024 * 1024) break;

          const arr = await upstream.arrayBuffer();
          if (arr.byteLength > 0 && arr.byteLength <= 5 * 1024 * 1024) {
            resolved = { buffer: Buffer.from(arr), contentType: ct };
          }
          break;
        }

        if (resolved) {
          clearTimeout(timeoutTimer);
          res.setHeader('Content-Type', resolved.contentType);
          res.setHeader('Content-Length', String(resolved.buffer.byteLength));
          res.setHeader('Cache-Control', 'public, max-age=86400, stale-while-revalidate=604800');
          res.setHeader('Access-Control-Allow-Origin', '*');
          res.setHeader('X-Content-Type-Options', 'nosniff');
          res.status(200).send(resolved.buffer);
          return;
        }
      }

      clearTimeout(timeoutTimer);
      if (!res.headersSent) {
        res.status(404).json({ error: 'Sampul E-Majalah belum tersedia dari Google Drive.' });
      }
    } catch (err: any) {
      clearTimeout(timeoutTimer);
      if (err?.name === 'AbortError') return;
      if (!res.headersSent) {
        res.status(502).json({ error: 'Gagal memuat sampul E-Majalah.' });
      }
    } finally {
      req.off('close', onClientClose);
    }
  });

  router.get('/pdf', async (req: Request, res: Response) => {
    const rawFileId = Array.isArray(req.query.fileId) ? req.query.fileId[0] : req.query.fileId;
    const fileId = sanitizeText(rawFileId, 120);

    if (!DRIVE_FILE_ID_RE.test(fileId)) {
      res.status(400).json({
        code: 'DRIVE_INVALID_LINK',
        error: 'ID file Google Drive tidak valid. Pastikan link berasal dari Google Drive.'
      });
      return;
    }

    const rawRk = Array.isArray(req.query.rk) ? req.query.rk[0] : req.query.rk;
    const resourceKey = rawRk && RESOURCE_KEY_RE.test(String(rawRk).trim()) ? String(rawRk).trim() : undefined;
    const magazineId = sanitizeText(Array.isArray(req.query.magazineId) ? req.query.magazineId[0] : req.query.magazineId, 120);
    const isAdminPreview = String(req.query.preview || '') === '1';

    const token = extractAdminToken(req);
    const sessionUser = token ? verifySessionToken(token) : null;
    const isAdminCaller = Boolean(sessionUser?.isAdmin);

    const callerKey = sessionUser?.userId || String(req.ip || 'anon');
    const rate = checkUserRateLimit(`emagazine-pdf:${callerKey}`, 300, 60);
    if (!rate.allowed) {
      res.status(429).json({
        code: 'DRIVE_RATE_LIMIT',
        error: `Terlalu banyak permintaan PDF dalam waktu singkat. Coba lagi dalam ${rate.retryAfterSeconds} detik.`
      });
      return;
    }

    if (!magazineId || isAdminPreview) {
      if (!isAdminCaller) {
        res.status(403).json({
          code: 'UNAUTHORIZED_ACCESS',
          error: 'Pratinjau dokumen sebelum dipublikasikan hanya tersedia untuk Admin.'
        });
        return;
      }
    } else {
      const mag = await lookupEmagazineById(magazineId);
      if (mag) {
        if (mag.google_drive_file_id !== fileId) {
          res.status(403).json({
            code: 'FILE_MISMATCH',
            error: 'ID file Google Drive tidak sesuai dengan data E-Majalah yang terdaftar.'
          });
          return;
        }
        if (!mag.is_published && !isAdminCaller) {
          res.status(403).json({
            code: 'UNPUBLISHED_ACCESS',
            error: 'E-Majalah ini sedang disembunyikan oleh Admin dan belum dapat diakses publik.'
          });
          return;
        }
      }
    }

    const isMetaProbe = String(req.query.meta || '') === '1';
    const rangeHeader = isMetaProbe
      ? 'bytes=0-65535'
      : typeof req.headers.range === 'string' && /^bytes=\d*-\d*(,\s*\d*-\d*)*$/i.test(req.headers.range.trim())
        ? req.headers.range.trim()
        : undefined;

    const encId = encodeURIComponent(fileId);
    const rkParam = resourceKey ? `&resourcekey=${encodeURIComponent(resourceKey)}` : '';
    const driveApiKey = (process.env.GOOGLE_DRIVE_API_KEY || '').trim();

    const candidateRequests: Array<{ url: string; headers: Record<string, string> }> = [];
    if (driveApiKey) {
      candidateRequests.push({
        url: `https://www.googleapis.com/drive/v3/files/${encId}?alt=media&key=${encodeURIComponent(driveApiKey)}`,
        headers: resourceKey ? { 'X-Goog-Drive-Resource-Keys': `${fileId}/${resourceKey}` } : {}
      });
    }
    candidateRequests.push(
      {
        url: `https://drive.usercontent.google.com/download?id=${encId}&export=download&confirm=t${rkParam}`,
        headers: {}
      },
      {
        url: `https://drive.google.com/uc?export=download&id=${encId}&confirm=t${rkParam}`,
        headers: {}
      },
      {
        url: `https://docs.google.com/uc?export=download&id=${encId}&confirm=t${rkParam}`,
        headers: {}
      }
    );

    const controller = new AbortController();
    const onClientClose = () => controller.abort();
    req.on('close', onClientClose);
    const timeoutTimer = setTimeout(() => controller.abort(), 45_000);

    let sawPrivate = false;
    let sawNotFound = false;
    let sawRateLimit = false;
    let sawNonPdf = false;

    try {
      for (const candidate of candidateRequests) {
        let fetched = await fetchWithSafeDriveRedirects(candidate.url, candidate.headers, rangeHeader, controller.signal);
        if (rangeHeader && fetched.response?.status === 416) {
          fetched = await fetchWithSafeDriveRedirects(candidate.url, candidate.headers, undefined, controller.signal);
        }
        if (fetched.isPrivate) {
          sawPrivate = true;
          continue;
        }
        if (fetched.isNotFound) {
          sawNotFound = true;
          continue;
        }
        if (fetched.isRateLimited) {
          sawRateLimit = true;
          continue;
        }

        let upstream = fetched.response;
        if (!upstream) continue;

        const ct = String(upstream.headers.get('content-type') || '').toLowerCase();
        if ((upstream.ok || upstream.status === 206) && ct.includes('text/html')) {
          const htmlText = (await upstream.text()).slice(0, 200_000);
          if (/accounts\.google\.com|ServiceLogin|Request access|You need access|Minta akses/i.test(htmlText)) {
            sawPrivate = true;
            continue;
          }
          if (/quota exceeded|too many users have viewed|rate limit/i.test(htmlText)) {
            sawRateLimit = true;
            continue;
          }
          const confirmedUrl = extractDriveConfirmUrl(htmlText, fileId, resourceKey);
          if (confirmedUrl) {
            const retryHeaders: Record<string, string> = {};
            if (fetched.cookieJar) retryHeaders.Cookie = fetched.cookieJar;
            const retry = await fetchWithSafeDriveRedirects(confirmedUrl, retryHeaders, rangeHeader, controller.signal);
            if (retry.isPrivate) {
              sawPrivate = true;
              continue;
            }
            if (retry.isRateLimited) {
              sawRateLimit = true;
              continue;
            }
            upstream = retry.response;
          } else {
            sawNonPdf = true;
            continue;
          }
        }

        if (!upstream || (!upstream.ok && upstream.status !== 206)) {
          if (upstream?.status === 401 || upstream?.status === 403) sawPrivate = true;
          else if (upstream?.status === 404) sawNotFound = true;
          else if (upstream?.status === 429) sawRateLimit = true;
          continue;
        }

        const finalCt = String(upstream.headers.get('content-type') || '').toLowerCase();
        if (finalCt.includes('text/html')) {
          sawNonPdf = true;
          continue;
        }
        if (
          finalCt &&
          !finalCt.includes('pdf') &&
          !finalCt.includes('octet-stream') &&
          !finalCt.includes('binary') &&
          !finalCt.includes('download') &&
          !finalCt.includes('unknown')
        ) {
          sawNonPdf = true;
          continue;
        }

        if (!upstream.body) continue;

        const reader = upstream.body.getReader();
        const isStartRange = !rangeHeader || /^bytes=0-/i.test(rangeHeader);
        const minProbeBytes = isStartRange ? 1024 : 1;
        const headChunks: Uint8Array[] = [];
        let headLen = 0;

        while (headLen < minProbeBytes) {
          const { done, value } = await reader.read();
          if (done) break;
          if (value && value.byteLength > 0) {
            headChunks.push(value);
            headLen += value.byteLength;
          }
        }

        if (headLen === 0) {
          reader.releaseLock();
          continue;
        }

        const initialChunk = headChunks.length === 1 ? headChunks[0] : Buffer.concat(headChunks);
        if (isStartRange && !hasPdfMagicHeader(initialChunk)) {
          const snippet = new TextDecoder('utf-8', { fatal: false }).decode(initialChunk.slice(0, 512));
          if (/ServiceLogin|accounts\.google\.com|Request access|Minta akses/i.test(snippet)) {
            sawPrivate = true;
          } else if (/quota exceeded|rate limit|too many users/i.test(snippet)) {
            sawRateLimit = true;
          } else {
            sawNonPdf = true;
          }
          await reader.cancel().catch(() => {});
          reader.releaseLock();
          continue;
        }

        clearTimeout(timeoutTimer);

        const contentLength = upstream.headers.get('content-length');
        const contentRange = upstream.headers.get('content-range');

        if (isMetaProbe) {
          const collected: Uint8Array[] = [initialChunk];
          let collectedLen = initialChunk.byteLength;
          try {
            while (collectedLen < 65536) {
              const { done, value } = await reader.read();
              if (done) break;
              if (value && value.byteLength > 0) {
                collected.push(value);
                collectedLen += value.byteLength;
              }
            }
          } finally {
            await reader.cancel().catch(() => {});
            reader.releaseLock();
          }

          const headBuf = Buffer.concat(collected).subarray(0, 65536);
          const rangeTotalMatch = contentRange?.match(/\/(\d+)\s*$/);
          const totalSize = rangeTotalMatch
            ? Number(rangeTotalMatch[1])
            : Number(contentLength || 0);
          const acceptsRanges = upstream.status === 206 || Boolean(rangeTotalMatch);

          res.status(200).json({
            ok: true,
            size: Number.isFinite(totalSize) && totalSize > 0 ? totalSize : 0,
            acceptsRanges,
            headBase64: headBuf.toString('base64')
          });
          return;
        }

        res.status(upstream.status === 206 ? 206 : 200);
        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader('Accept-Ranges', 'bytes');
        res.setHeader('Access-Control-Expose-Headers', 'Content-Length, Content-Range, Accept-Ranges');
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader(
          'Cache-Control',
          isAdminCaller && isAdminPreview ? 'private, no-store' : 'public, max-age=1800, stale-while-revalidate=86400'
        );
        if (contentLength) res.setHeader('Content-Length', contentLength);
        if (contentRange) res.setHeader('Content-Range', contentRange);

        if (req.method === 'HEAD') {
          await reader.cancel().catch(() => {});
          reader.releaseLock();
          res.end();
          return;
        }

        async function* streamWithInitialChunk() {
          yield initialChunk;
          try {
            while (true) {
              const { done, value } = await reader.read();
              if (done) break;
              if (value) yield value;
            }
          } finally {
            reader.releaseLock();
          }
        }

        const nodeStream = Readable.from(streamWithInitialChunk());
        await pipeline(nodeStream, res);
        return;
      }

      clearTimeout(timeoutTimer);
      if (!res.headersSent) {
        if (sawRateLimit) {
          res.status(429).json({
            code: 'DRIVE_RATE_LIMIT',
            error: 'Kuota akses sementara Google Drive tercapai. Silakan coba lagi beberapa saat lagi.'
          });
        } else if (sawPrivate) {
          res.status(403).json({
            code: 'DRIVE_PERMISSION_DENIED',
            error: 'File PDF Google Drive bersifat privat atau belum dibagikan. Ubah akses Berbagi menjadi "Siapa saja yang memiliki link" (Viewer).'
          });
        } else if (sawNonPdf) {
          res.status(422).json({
            code: 'NOT_A_PDF',
            error: 'File pada link Google Drive tersebut bukan dokumen PDF yang valid.'
          });
        } else if (sawNotFound) {
          res.status(404).json({
            code: 'DRIVE_NOT_FOUND',
            error: 'File PDF tidak ditemukan di Google Drive atau telah dihapus/dipindahkan.'
          });
        } else {
          res.status(404).json({
            code: 'DRIVE_NOT_FOUND',
            error: 'File PDF Google Drive tidak dapat diakses. Pastikan link valid dan berbagi publik aktif.'
          });
        }
      }
    } catch (err: any) {
      clearTimeout(timeoutTimer);
      if (err?.name === 'AbortError' || err?.code === 'ERR_STREAM_PREMATURE_CLOSE') {
        return;
      }
      if (!res.headersSent) {
        res.status(502).json({
          code: 'DRIVE_UPSTREAM_ERROR',
          error: 'Gagal mengambil file PDF dari Google Drive. Periksa koneksi internet dan coba lagi.'
        });
      }
    } finally {
      req.off('close', onClientClose);
    }
  });

  return router;
}
