import express from 'express';
import type { Request, Response } from 'express';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';

const DRIVE_ID_RE = /^[a-zA-Z0-9_-]{10,80}$/;
const RESOURCE_KEY_RE = /^[a-zA-Z0-9_-]{4,80}$/;

function isAllowedGoogleHost(hostname: string): boolean {
  const h = hostname.toLowerCase();
  return (
    h === 'drive.google.com' ||
    h === 'drive.usercontent.google.com' ||
    h === 'docs.google.com' ||
    /^[a-z0-9-]+\.googleusercontent\.com$/i.test(h)
  );
}

function sanitizeDownloadFilename(raw?: string | null): string {
  const base = String(raw || '')
    .replace(/[^a-zA-Z0-9._ -]/g, '_')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 100);
  if (!base) return 'audio-hizbul-wathan.mp3';
  if (/\.(mp3|wav|m4a|ogg|aac|flac|webm)$/i.test(base)) return base;
  return `${base}.mp3`;
}

function inferAudioMimeType(upstreamType: string | null, contentDisposition: string | null): string {
  const ct = String(upstreamType || '').split(';')[0].trim().toLowerCase();
  if (ct.startsWith('audio/') || ct === 'video/mp4' || ct === 'video/webm') {
    return ct;
  }
  const cd = String(contentDisposition || '').toLowerCase();
  if (cd.includes('.m4a') || cd.includes('.mp4')) return 'audio/mp4';
  if (cd.includes('.wav')) return 'audio/wav';
  if (cd.includes('.ogg') || cd.includes('.oga')) return 'audio/ogg';
  if (cd.includes('.aac')) return 'audio/aac';
  if (cd.includes('.flac')) return 'audio/flac';
  if (cd.includes('.webm')) return 'audio/webm';
  return 'audio/mpeg';
}

function extractDriveConfirmUrl(html: string, fallbackFileId: string, resourceKey?: string): string | null {
  try {
    const formMatch = html.match(/<form[^>]+id=["']download-form["'][^>]+action=["']([^"']+)["'][^>]*>([\s\S]*?)<\/form>/i);
    if (formMatch && formMatch[1]) {
      const actionUrl = new URL(formMatch[1].replace(/&amp;/g, '&'), 'https://drive.usercontent.google.com');
      if (actionUrl.protocol === 'https:' && isAllowedGoogleHost(actionUrl.hostname)) {
        const inputRegex = /<input[^>]+type=["']hidden["'][^>]*>/gi;
        const formBody = formMatch[2] || '';
        const inputs = formBody.match(inputRegex) || [];
        for (const tag of inputs) {
          const nameM = tag.match(/name=["']([^"']+)["']/i);
          const valM = tag.match(/value=["']([^"']*)["']/i);
          if (nameM && nameM[1]) {
            actionUrl.searchParams.set(nameM[1], (valM?.[1] || '').replace(/&amp;/g, '&'));
          }
        }
        if (!actionUrl.searchParams.get('id')) {
          actionUrl.searchParams.set('id', fallbackFileId);
        }
        if (!actionUrl.searchParams.get('export')) {
          actionUrl.searchParams.set('export', 'download');
        }
        if (resourceKey && !actionUrl.searchParams.get('resourcekey')) {
          actionUrl.searchParams.set('resourcekey', resourceKey);
        }
        return actionUrl.toString();
      }
    }

    const confirmMatch =
      html.match(/confirm=([a-zA-Z0-9_-]+)/i) ||
      html.match(/name=["']confirm["']\s+value=["']([a-zA-Z0-9_-]+)["']/i);
    const uuidMatch = html.match(/name=["']uuid["']\s+value=["']([a-zA-Z0-9_-]+)["']/i);
    if (confirmMatch && confirmMatch[1]) {
      const u = new URL('https://drive.usercontent.google.com/download');
      u.searchParams.set('id', fallbackFileId);
      u.searchParams.set('export', 'download');
      u.searchParams.set('confirm', confirmMatch[1]);
      if (uuidMatch && uuidMatch[1]) {
        u.searchParams.set('uuid', uuidMatch[1]);
      }
      if (resourceKey) {
        u.searchParams.set('resourcekey', resourceKey);
      }
      return u.toString();
    }
  } catch {
    return null;
  }
  return null;
}

async function fetchWithSafeDriveRedirects(
  initialUrl: string,
  rangeHeader: string | undefined,
  signal: AbortSignal
): Promise<{ response: globalThis.Response | null; isPrivate: boolean; cookieJar: string }> {
  let currentUrl = initialUrl;
  let cookies: string[] = [];

  for (let hop = 0; hop < 6; hop++) {
    const parsed = new URL(currentUrl);
    if (parsed.protocol !== 'https:' || !isAllowedGoogleHost(parsed.hostname)) {
      if (parsed.hostname.toLowerCase() === 'accounts.google.com') {
        return { response: null, isPrivate: true, cookieJar: '' };
      }
      return { response: null, isPrivate: false, cookieJar: '' };
    }

    const headers: Record<string, string> = {
      'User-Agent': 'Mozilla/5.0 (compatible; SatuHW-AudioStream/1.0)',
      Accept: 'audio/*,application/octet-stream;q=0.9,*/*;q=0.8'
    };
    if (rangeHeader) {
      headers.Range = rangeHeader;
    }
    if (cookies.length > 0) {
      headers.Cookie = cookies.join('; ');
    }

    const res = await fetch(currentUrl, {
      method: 'GET',
      headers,
      redirect: 'manual',
      signal
    });

    const rawSetCookie = typeof (res.headers as any).getSetCookie === 'function'
      ? ((res.headers as any).getSetCookie() as string[])
      : [];
    for (const sc of rawSetCookie) {
      const nv = sc.split(';')[0]?.trim();
      if (nv) cookies.push(nv);
    }

    if (res.status >= 300 && res.status < 400) {
      const loc = res.headers.get('location');
      if (!loc) return { response: null, isPrivate: false, cookieJar: cookies.join('; ') };
      const nextParsed = new URL(loc, currentUrl);
      if (nextParsed.hostname.toLowerCase() === 'accounts.google.com') {
        return { response: null, isPrivate: true, cookieJar: cookies.join('; ') };
      }
      if (nextParsed.protocol !== 'https:' || !isAllowedGoogleHost(nextParsed.hostname)) {
        return { response: null, isPrivate: false, cookieJar: cookies.join('; ') };
      }
      currentUrl = nextParsed.toString();
      continue;
    }

    return { response: res, isPrivate: false, cookieJar: cookies.join('; ') };
  }

  return { response: null, isPrivate: false, cookieJar: cookies.join('; ') };
}

export async function handleDriveAudioRequest(req: Request, res: Response): Promise<void> {
  const rawId = Array.isArray(req.query.id) ? req.query.id[0] : req.query.id;
  const fileId = String(rawId || '').trim();

  if (!DRIVE_ID_RE.test(fileId)) {
    res.status(400).json({ error: 'ID file Google Drive tidak valid.' });
    return;
  }

  const rawRk = Array.isArray(req.query.resourcekey) ? req.query.resourcekey[0] : req.query.resourcekey;
  const resourceKey = rawRk && RESOURCE_KEY_RE.test(String(rawRk).trim()) ? String(rawRk).trim() : undefined;

  const downloadFlag = String(Array.isArray(req.query.download) ? req.query.download[0] : req.query.download || '')
    .trim()
    .toLowerCase();
  const isDownload = downloadFlag === '1' || downloadFlag === 'true';

  const rawFilename = Array.isArray(req.query.filename) ? req.query.filename[0] : req.query.filename;
  const safeFilename = sanitizeDownloadFilename(rawFilename ? String(rawFilename) : undefined);

  const rangeHeader = typeof req.headers.range === 'string' && /^bytes=\d*-\d*(,\s*\d*-\d*)*$/i.test(req.headers.range.trim())
    ? req.headers.range.trim()
    : undefined;

  const rkParam = resourceKey ? `&resourcekey=${encodeURIComponent(resourceKey)}` : '';
  const candidateUrls = [
    `https://drive.usercontent.google.com/download?id=${encodeURIComponent(fileId)}&export=download&confirm=t${rkParam}`,
    `https://drive.google.com/uc?export=download&id=${encodeURIComponent(fileId)}&confirm=t${rkParam}`,
    `https://docs.google.com/uc?export=download&id=${encodeURIComponent(fileId)}&confirm=t${rkParam}`
  ];

  const controller = new AbortController();
  const onClientClose = () => controller.abort();
  req.on('close', onClientClose);

  const timeoutTimer = setTimeout(() => controller.abort(), 30_000);
  let sawPrivate = false;

  try {
    for (const candidate of candidateUrls) {
      let { response, isPrivate, cookieJar } = await fetchWithSafeDriveRedirects(candidate, rangeHeader, controller.signal);
      if (isPrivate) {
        sawPrivate = true;
        continue;
      }
      if (!response) continue;

      const contentType = String(response.headers.get('content-type') || '').toLowerCase();
      if (response.ok && contentType.includes('text/html')) {
        const htmlText = (await response.text()).slice(0, 200_000);
        if (/accounts\.google\.com|ServiceLogin|Request access/i.test(htmlText)) {
          sawPrivate = true;
          continue;
        }
        const confirmedUrl = extractDriveConfirmUrl(htmlText, fileId, resourceKey);
        if (confirmedUrl) {
          const headers: Record<string, string> = {
            'User-Agent': 'Mozilla/5.0 (compatible; SatuHW-AudioStream/1.0)',
            Accept: 'audio/*,application/octet-stream;q=0.9,*/*;q=0.8'
          };
          if (rangeHeader) headers.Range = rangeHeader;
          if (cookieJar) headers.Cookie = cookieJar;
          const retry = await fetchWithSafeDriveRedirects(confirmedUrl, rangeHeader, controller.signal);
          if (retry.isPrivate) {
            sawPrivate = true;
            continue;
          }
          response = retry.response;
        } else {
          continue;
        }
      }

      if (!response || (!response.ok && response.status !== 206)) {
        if (response?.status === 401 || response?.status === 403) sawPrivate = true;
        continue;
      }

      const finalCt = String(response.headers.get('content-type') || '').toLowerCase();
      if (finalCt.includes('text/html')) {
        continue;
      }

      clearTimeout(timeoutTimer);

      const contentDisposition = response.headers.get('content-disposition');
      const mimeType = inferAudioMimeType(finalCt, contentDisposition);
      const contentLength = response.headers.get('content-length');
      const contentRange = response.headers.get('content-range');

      res.status(response.status === 206 ? 206 : 200);
      res.setHeader('Content-Type', mimeType);
      res.setHeader('Accept-Ranges', 'bytes');
      res.setHeader('Cache-Control', 'public, max-age=3600, stale-while-revalidate=86400');
      if (contentLength) res.setHeader('Content-Length', contentLength);
      if (contentRange) res.setHeader('Content-Range', contentRange);
      if (isDownload) {
        res.setHeader('Content-Disposition', `attachment; filename="${safeFilename}"`);
      }

      if (!response.body) {
        res.end();
        return;
      }

      const nodeStream = Readable.fromWeb(response.body as any);
      await pipeline(nodeStream, res);
      return;
    }

    clearTimeout(timeoutTimer);
    if (!res.headersSent) {
      res.status(sawPrivate ? 403 : 404).json({
        error: sawPrivate
          ? 'File audio Google Drive bersifat privat. Ubah akses Berbagi menjadi "Siapa saja yang memiliki link".'
          : 'File audio Google Drive tidak ditemukan atau tidak dapat dialirkan.'
      });
    }
  } catch (err: any) {
    clearTimeout(timeoutTimer);
    if (err?.name === 'AbortError' || err?.code === 'ERR_STREAM_PREMATURE_CLOSE') {
      return;
    }
    if (!res.headersSent) {
      res.status(502).json({ error: 'Gagal mengalirkan audio dari Google Drive.' });
    }
  } finally {
    req.off('close', onClientClose);
  }
}

export function createDriveAudioRouter(): express.Router {
  const router = express.Router();
  router.get('/', handleDriveAudioRequest);
  return router;
}
