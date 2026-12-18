import fs from 'node:fs/promises';
import path from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';

const DRIVE_ID_RE = /^[a-zA-Z0-9_-]{10,120}$/;
const RESOURCE_KEY_RE = /^[a-zA-Z0-9_-]{4,120}$/;

function isAllowedGoogleHost(hostname: string): boolean {
  const h = hostname.toLowerCase();
  return (
    h === 'drive.google.com' ||
    h === 'drive.usercontent.google.com' ||
    h === 'docs.google.com' ||
    h === 'www.googleapis.com' ||
    /^[a-z0-9-]+\.googleusercontent\.com$/i.test(h)
  );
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
        if (!actionUrl.searchParams.get('id')) actionUrl.searchParams.set('id', fallbackFileId);
        if (!actionUrl.searchParams.get('export')) actionUrl.searchParams.set('export', 'download');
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
      if (uuidMatch && uuidMatch[1]) u.searchParams.set('uuid', uuidMatch[1]);
      if (resourceKey) u.searchParams.set('resourcekey', resourceKey);
      return u.toString();
    }
  } catch {
    return null;
  }
  return null;
}

function hasPdfMagicHeader(chunk: Uint8Array): boolean {
  if (chunk.byteLength < 5) return false;
  const searchLimit = Math.min(chunk.byteLength - 4, 64);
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

async function fetchWithSafeDriveRedirects(
  initialUrl: string,
  extraHeaders: Record<string, string>,
  rangeHeader: string | undefined,
  signal: AbortSignal,
  acceptHeader = 'application/pdf,application/octet-stream;q=0.9,*/*;q=0.8'
): Promise<{
  response: globalThis.Response | null;
  isPrivate: boolean;
  isNotFound: boolean;
  isRateLimited: boolean;
  cookieJar: string;
}> {
  let currentUrl = initialUrl;
  const cookies: string[] = [];

  for (let hop = 0; hop < 6; hop++) {
    const parsed = new URL(currentUrl);
    if (parsed.protocol !== 'https:' || !isAllowedGoogleHost(parsed.hostname)) {
      if (parsed.hostname.toLowerCase() === 'accounts.google.com') {
        return { response: null, isPrivate: true, isNotFound: false, isRateLimited: false, cookieJar: '' };
      }
      return { response: null, isPrivate: false, isNotFound: false, isRateLimited: false, cookieJar: '' };
    }

    const headers: Record<string, string> = {
      'User-Agent': 'Mozilla/5.0 (compatible; SatuHW-DrivePdfProxy/1.0)',
      Accept: acceptHeader,
      ...extraHeaders
    };
    if (rangeHeader) headers.Range = rangeHeader;
    if (cookies.length > 0) headers.Cookie = cookies.join('; ');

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
      if (!loc) return { response: null, isPrivate: false, isNotFound: false, isRateLimited: false, cookieJar: cookies.join('; ') };
      const nextParsed = new URL(loc, currentUrl);
      if (nextParsed.hostname.toLowerCase() === 'accounts.google.com') {
        return { response: null, isPrivate: true, isNotFound: false, isRateLimited: false, cookieJar: cookies.join('; ') };
      }
      if (nextParsed.protocol !== 'https:' || !isAllowedGoogleHost(nextParsed.hostname)) {
        return { response: null, isPrivate: false, isNotFound: false, isRateLimited: false, cookieJar: cookies.join('; ') };
      }
      currentUrl = nextParsed.toString();
      continue;
    }

    return {
      response: res,
      isPrivate: res.status === 401 || res.status === 403,
      isNotFound: res.status === 404,
      isRateLimited: res.status === 429,
      cookieJar: cookies.join('; ')
    };
  }

  return { response: null, isPrivate: false, isNotFound: false, isRateLimited: false, cookieJar: '' };
}

let cachedFirebaseConfig: { projectId?: string; firestoreDatabaseId?: string } | null = null;
async function getFirebaseProjectInfo(): Promise<{ projectId?: string; firestoreDatabaseId?: string }> {
  if (cachedFirebaseConfig) return cachedFirebaseConfig;
  try {
    const raw = await fs.readFile(path.resolve(process.cwd(), 'firebase-applet-config.json'), 'utf8');
    cachedFirebaseConfig = JSON.parse(raw);
    return cachedFirebaseConfig || {};
  } catch {
    return {};
  }
}

async function checkMagazinePublicationAccess(magazineId: string, fileId: string): Promise<{ allowed: boolean; code?: string; error?: string }> {
  const cleanId = magazineId.trim().slice(0, 120);
  if (!cleanId) return { allowed: true };

  try {
    const cfg = await getFirebaseProjectInfo();
    const projectId = cfg.projectId;
    if (!projectId) return { allowed: true };
    const dbId = cfg.firestoreDatabaseId || '(default)';
    const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/databases/${encodeURIComponent(dbId)}/documents/e_magazines/${encodeURIComponent(cleanId)}`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4500);
    try {
      const resp = await fetch(url, { signal: controller.signal });
      if (!resp.ok) return { allowed: true };
      const json = (await resp.json()) as { fields?: Record<string, any> };
      const f = json?.fields;
      if (!f) return { allowed: true };

      const storedFileId = String(f.google_drive_file_id?.stringValue || '').trim();
      const isPublished = Boolean(f.is_published?.booleanValue);
      if (storedFileId && storedFileId !== fileId) {
        return {
          allowed: false,
          code: 'FILE_MISMATCH',
          error: 'ID file Google Drive tidak sesuai dengan data E-Majalah.'
        };
      }
      if (!isPublished) {
        return {
          allowed: false,
          code: 'UNPUBLISHED_ACCESS',
          error: 'E-Majalah ini sedang disembunyikan oleh Admin.'
        };
      }
    } finally {
      clearTimeout(timer);
    }
  } catch {
    // Non-blocking fallback when Firestore REST lookup is unavailable
  }
  return { allowed: true };
}

export default async function handler(req: any, res: any) {
  const rawId = Array.isArray(req?.query?.id)
    ? req.query.id[0]
    : (req?.query?.id || (Array.isArray(req?.query?.fileId) ? req.query.fileId[0] : req?.query?.fileId));
  const fileId = String(rawId || '').trim();

  if (!DRIVE_ID_RE.test(fileId)) {
    res.status(400).json({
      code: 'DRIVE_INVALID_LINK',
      error: 'ID file Google Drive tidak valid. Pastikan link berasal dari Google Drive.'
    });
    return;
  }

  const rawRk = Array.isArray(req?.query?.rk) ? req.query.rk[0] : (req?.query?.rk || req?.query?.resourcekey);
  const resourceKey = rawRk && RESOURCE_KEY_RE.test(String(rawRk).trim()) ? String(rawRk).trim() : undefined;
  const magazineId = String(Array.isArray(req?.query?.magazineId) ? req.query.magazineId[0] : req?.query?.magazineId || '').trim();
  const isPreview = String(Array.isArray(req?.query?.preview) ? req.query.preview[0] : req?.query?.preview || '') === '1';
  const mode = String(Array.isArray(req?.query?.mode) ? req.query.mode[0] : req?.query?.mode || '').trim().toLowerCase();

  if (magazineId && !isPreview) {
    const access = await checkMagazinePublicationAccess(magazineId, fileId);
    if (!access.allowed) {
      res.status(403).json({
        code: access.code || 'UNPUBLISHED_ACCESS',
        error: access.error || 'Akses ditolak.'
      });
      return;
    }
  }

  const rawRange = req?.headers?.range;
  const rangeHeader =
    typeof rawRange === 'string' && /^bytes=\d*-\d*(,\s*\d*-\d*)*$/i.test(rawRange.trim())
      ? rawRange.trim()
      : undefined;

  const encId = encodeURIComponent(fileId);
  const rkParam = resourceKey ? `&resourcekey=${encodeURIComponent(resourceKey)}` : '';

  if (mode === 'thumbnail') {
    const thumbController = new AbortController();
    const thumbTimer = setTimeout(() => thumbController.abort(), 12_000);
    try {
      const thumbUrl = `https://drive.google.com/thumbnail?id=${encId}&sz=w1000${rkParam}`;
      const fetched = await fetchWithSafeDriveRedirects(
        thumbUrl,
        {},
        undefined,
        thumbController.signal,
        'image/webp,image/jpeg,image/png,image/*,*/*;q=0.8'
      );
      clearTimeout(thumbTimer);
      if (fetched.isPrivate) {
        res.status(403).json({ code: 'DRIVE_PERMISSION_DENIED', error: 'File Google Drive masih bersifat privat.' });
        return;
      }
      if (fetched.isNotFound || !fetched.response || !fetched.response.ok) {
        res.status(404).json({ code: 'DRIVE_NOT_FOUND', error: 'Thumbnail halaman 1 tidak tersedia.' });
        return;
      }
      const ct = String(fetched.response.headers.get('content-type') || '').toLowerCase();
      if (!ct.startsWith('image/')) {
        res.status(422).json({ code: 'NOT_A_PDF', error: 'Pratinjau sampul tidak valid.' });
        return;
      }
      const buf = Buffer.from(await fetched.response.arrayBuffer());
      res.status(200);
      res.setHeader('Content-Type', ct.split(';')[0]);
      res.setHeader('Content-Length', String(buf.byteLength));
      res.setHeader('Cache-Control', 'public, max-age=3600');
      res.send(buf);
      return;
    } catch {
      clearTimeout(thumbTimer);
      if (!res.headersSent) {
        res.status(502).json({ code: 'DRIVE_UPSTREAM_ERROR', error: 'Gagal memuat thumbnail Google Drive.' });
      }
      return;
    }
  }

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
  const timeoutTimer = setTimeout(() => controller.abort(), 35_000);

  let sawPrivate = false;
  let sawNotFound = false;
  let sawRateLimit = false;
  let sawNonPdf = false;

  try {
    for (const candidate of candidateRequests) {
      const fetched = await fetchWithSafeDriveRedirects(candidate.url, candidate.headers, rangeHeader, controller.signal);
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
      if (upstream.ok && ct.includes('text/html')) {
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
      if (finalCt && !finalCt.includes('pdf') && !finalCt.includes('octet-stream') && !finalCt.includes('binary')) {
        sawNonPdf = true;
        continue;
      }

      if (!upstream.body) continue;

      const reader = upstream.body.getReader();
      const firstRead = await reader.read();
      if (firstRead.done || !firstRead.value || firstRead.value.byteLength === 0) {
        reader.releaseLock();
        continue;
      }

      const firstChunk = firstRead.value;
      const isStartRange = !rangeHeader || /^bytes=0-/i.test(rangeHeader);
      if (isStartRange && !hasPdfMagicHeader(firstChunk)) {
        const snippet = new TextDecoder('utf-8', { fatal: false }).decode(firstChunk.slice(0, 512));
        if (/ServiceLogin|accounts\.google\.com|Request access/i.test(snippet)) {
          sawPrivate = true;
        } else if (/quota exceeded|rate limit/i.test(snippet)) {
          sawRateLimit = true;
        } else {
          sawNonPdf = true;
        }
        await reader.cancel().catch(() => {});
        continue;
      }

      clearTimeout(timeoutTimer);

      const contentLength = upstream.headers.get('content-length');
      const contentRange = upstream.headers.get('content-range');

      res.status(upstream.status === 206 ? 206 : 200);
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Accept-Ranges', 'bytes');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader(
        'Cache-Control',
        isPreview ? 'private, no-store' : 'public, max-age=1800, stale-while-revalidate=86400'
      );
      if (contentLength) res.setHeader('Content-Length', contentLength);
      if (contentRange) res.setHeader('Content-Range', contentRange);

      async function* streamWithFirstChunk() {
        yield firstChunk;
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

      const nodeStream = Readable.from(streamWithFirstChunk());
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
    if (err?.name === 'AbortError' || err?.code === 'ERR_STREAM_PREMATURE_CLOSE') return;
    if (!res.headersSent) {
      res.status(502).json({
        code: 'DRIVE_UPSTREAM_ERROR',
        error: 'Gagal mengambil file PDF dari Google Drive. Periksa koneksi internet dan coba lagi.'
      });
    }
  }
}
