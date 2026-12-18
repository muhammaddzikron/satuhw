import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';

const DRIVE_FILE_ID_RE = /^[a-zA-Z0-9_-]{10,120}$/;
const MAGAZINE_ID_RE = /^[a-zA-Z0-9_-]{3,120}$/;
const READER_KEY_RE = /^[a-zA-Z0-9_-]{4,120}$/;
const RANGE_HEADER_RE = /^bytes=\d*-\d*(,\s*\d*-\d*)*$/i;

const ALLOWED_DRIVE_HOSTS = new Set([
  'drive.google.com',
  'drive.usercontent.google.com',
  'docs.google.com',
  'www.googleapis.com',
]);

interface FirebaseAppletConfig {
  projectId?: string;
  firestoreDatabaseId?: string;
}

let cachedFirebaseConfig: FirebaseAppletConfig | null | undefined;

async function getFirebaseConfig(): Promise<FirebaseAppletConfig | null> {
  if (cachedFirebaseConfig !== undefined) return cachedFirebaseConfig;
  try {
    const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    const raw = await readFile(configPath, 'utf8');
    const parsed = JSON.parse(raw) as FirebaseAppletConfig;
    cachedFirebaseConfig = parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    cachedFirebaseConfig = null;
  }
  return cachedFirebaseConfig;
}

function isAllowedDriveUrl(rawUrl: string): boolean {
  try {
    const u = new URL(rawUrl);
    if (u.protocol !== 'https:') return false;
    const host = u.hostname.toLowerCase();
    return ALLOWED_DRIVE_HOSTS.has(host) || /^[a-z0-9-]+\.googleusercontent\.com$/i.test(host);
  } catch {
    return false;
  }
}

function getQueryParam(req: any, name: string): string {
  const q = req?.query?.[name];
  if (Array.isArray(q)) return String(q[0] || '').trim();
  if (q !== undefined && q !== null) return String(q).trim();
  try {
    const u = new URL(req.url || '/', 'http://localhost');
    return String(u.searchParams.get(name) || '').trim();
  } catch {
    return '';
  }
}

function sendJson(res: any, status: number, payload: Record<string, unknown>) {
  if (res.headersSent) return;
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(payload));
}

function decodeHtmlAttr(val: string): string {
  return val
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>');
}

function extractDriveConfirmUrl(html: string, baseUrl: string): string | null {
  const formMatch = html.match(/<form[^>]*id=["']?download-form["']?[^>]*action=["']([^"']+)["'][^>]*>([\s\S]*?)<\/form>/i)
    || html.match(/<form[^>]*action=["']([^"']*download[^"']*)["'][^>]*>([\s\S]*?)<\/form>/i);

  if (formMatch) {
    const action = decodeHtmlAttr(formMatch[1]);
    const body = formMatch[2] || '';
    try {
      const target = new URL(action, baseUrl);
      const inputRe = /<input[^>]+>/gi;
      let m: RegExpExecArray | null;
      while ((m = inputRe.exec(body)) !== null) {
        const tag = m[0];
        const nameMatch = tag.match(/name=["']([^"']+)["']/i);
        const valueMatch = tag.match(/value=["']([^"']*)["']/i);
        if (nameMatch?.[1]) {
          target.searchParams.set(nameMatch[1], decodeHtmlAttr(valueMatch?.[1] || ''));
        }
      }
      if (isAllowedDriveUrl(target.toString())) {
        return target.toString();
      }
    } catch {
      // ignore invalid form URL
    }
  }

  const hrefMatch = html.match(/href=["']([^"']*confirm=[^"']+)["']/i);
  if (hrefMatch?.[1]) {
    try {
      const target = new URL(decodeHtmlAttr(hrefMatch[1]), baseUrl);
      if (isAllowedDriveUrl(target.toString())) {
        return target.toString();
      }
    } catch {
      // ignore
    }
  }

  const confirmTokenMatch = html.match(/confirm=([0-9A-Za-z_-]+)/i);
  const uuidMatch = html.match(/name=["']uuid["'][^>]*value=["']([^"']+)["']/i);
  if (confirmTokenMatch?.[1]) {
    try {
      const target = new URL(baseUrl);
      target.searchParams.set('confirm', confirmTokenMatch[1]);
      if (uuidMatch?.[1]) target.searchParams.set('uuid', uuidMatch[1]);
      if (isAllowedDriveUrl(target.toString())) {
        return target.toString();
      }
    } catch {
      // ignore
    }
  }

  return null;
}

function mergeCookies(existing: Map<string, string>, setCookieHeaders: string[]) {
  for (const header of setCookieHeaders) {
    const firstPart = header.split(';')[0] || '';
    const eqIdx = firstPart.indexOf('=');
    if (eqIdx > 0) {
      const name = firstPart.slice(0, eqIdx).trim();
      const val = firstPart.slice(eqIdx + 1).trim();
      if (name) existing.set(name, val);
    }
  }
}

function formatCookies(cookies: Map<string, string>): string {
  return Array.from(cookies.entries())
    .map(([k, v]) => `${k}=${v}`)
    .join('; ');
}

function getSetCookieArray(headers: Headers): string[] {
  const anyHeaders = headers as any;
  if (typeof anyHeaders.getSetCookie === 'function') {
    return anyHeaders.getSetCookie() as string[];
  }
  const single = headers.get('set-cookie');
  return single ? [single] : [];
}

async function verifyFirestoreMagazineAccess(
  magazineId: string,
  fileId: string,
): Promise<{ ok: true } | { ok: false; status: number; error: string; message: string }> {
  const fb = await getFirebaseConfig();
  if (!fb?.projectId) return { ok: true };
  const dbId = fb.firestoreDatabaseId || '(default)';
  const docUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(fb.projectId)}/databases/${encodeURIComponent(dbId)}/documents/e_magazines/${encodeURIComponent(magazineId)}`;

  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 5000);
    const resp = await fetch(docUrl, { signal: ctrl.signal });
    clearTimeout(timer);
    if (!resp.ok) {
      // Document might not exist in Firestore (e.g. local/fallback store), allow upstream handling
      return { ok: true };
    }
    const data = (await resp.json()) as { fields?: Record<string, any> };
    const f = data?.fields;
    if (!f) return { ok: true };

    const docFileId = f.google_drive_file_id?.stringValue;
    if (docFileId && docFileId !== fileId) {
      return {
        ok: false,
        status: 403,
        error: 'FILE_MISMATCH',
        message: 'ID file PDF tidak sesuai dengan dokumen E-Majalah.',
      };
    }

    const isPublished = f.is_published?.booleanValue;
    if (isPublished === false) {
      return {
        ok: false,
        status: 403,
        error: 'UNPUBLISHED_ACCESS',
        message: 'E-Majalah ini belum dipublikasikan untuk umum.',
      };
    }

    return { ok: true };
  } catch {
    return { ok: true };
  }
}

async function fetchDriveCandidate(
  initialUrl: string,
  rangeHeader: string | undefined,
  signal: AbortSignal,
): Promise<{
  ok: boolean;
  status: number;
  errorCode?: string;
  response?: Response;
  prefetchedHead?: Uint8Array;
}> {
  const cookies = new Map<string, string>();
  let currentUrl = initialUrl;
  let redirects = 0;
  let confirmAttempted = false;

  while (redirects <= 6) {
    if (!isAllowedDriveUrl(currentUrl)) {
      return { ok: false, status: 403, errorCode: 'UNSAFE_REDIRECT' };
    }

    const reqHeaders: Record<string, string> = {
      'User-Agent': 'Mozilla/5.0 (compatible; SatuHW-Emagazine/1.0)',
      Accept: 'application/pdf,application/octet-stream,*/*;q=0.8',
    };
    if (rangeHeader) {
      reqHeaders.Range = rangeHeader;
    }
    if (cookies.size > 0) {
      reqHeaders.Cookie = formatCookies(cookies);
    }

    const resp = await fetch(currentUrl, {
      method: 'GET',
      headers: reqHeaders,
      redirect: 'manual',
      signal,
    });

    mergeCookies(cookies, getSetCookieArray(resp.headers));

    if (resp.status >= 300 && resp.status < 400) {
      const location = resp.headers.get('location');
      if (!location) {
        return { ok: false, status: 502, errorCode: 'INVALID_REDIRECT' };
      }
      const nextUrl = new URL(location, currentUrl).toString();
      const nextHost = new URL(nextUrl).hostname.toLowerCase();
      if (nextHost === 'accounts.google.com') {
        return { ok: false, status: 403, errorCode: 'DRIVE_PERMISSION_DENIED' };
      }
      if (!isAllowedDriveUrl(nextUrl)) {
        return { ok: false, status: 403, errorCode: 'UNSAFE_REDIRECT' };
      }
      currentUrl = nextUrl;
      redirects += 1;
      continue;
    }

    if (resp.status === 401 || resp.status === 403) {
      return { ok: false, status: 403, errorCode: 'DRIVE_PERMISSION_DENIED' };
    }
    if (resp.status === 404) {
      return { ok: false, status: 404, errorCode: 'DRIVE_NOT_FOUND' };
    }
    if (resp.status === 429) {
      return { ok: false, status: 429, errorCode: 'DRIVE_RATE_LIMIT' };
    }
    if (!resp.ok && resp.status !== 206) {
      return { ok: false, status: resp.status, errorCode: 'UPSTREAM_ERROR' };
    }

    const contentType = (resp.headers.get('content-type') || '').toLowerCase();
    if (contentType.includes('text/html')) {
      const html = await resp.text();
      if (/accounts\.google\.com|Sign in|Request access|Minta akses/i.test(html)) {
        return { ok: false, status: 403, errorCode: 'DRIVE_PERMISSION_DENIED' };
      }
      if (/quota exceeded|too many users have viewed|rate limit/i.test(html)) {
        return { ok: false, status: 429, errorCode: 'DRIVE_RATE_LIMIT' };
      }
      if (!confirmAttempted) {
        const confirmUrl = extractDriveConfirmUrl(html, currentUrl);
        if (confirmUrl) {
          confirmAttempted = true;
          currentUrl = confirmUrl;
          redirects += 1;
          continue;
        }
      }
      return { ok: false, status: 422, errorCode: 'NOT_A_PDF' };
    }

    const needsMagicCheck = !rangeHeader || /^bytes=0-/i.test(rangeHeader);
    if (needsMagicCheck && resp.body) {
      const reader = resp.body.getReader();
      const chunks: Uint8Array[] = [];
      let total = 0;
      while (total < 64) {
        const { value, done } = await reader.read();
        if (done || !value) break;
        chunks.push(value);
        total += value.byteLength;
      }
      const head = Buffer.concat(chunks);
      const hasPdfMagic = head.subarray(0, Math.min(head.byteLength, 64)).includes(Buffer.from('%PDF-'));
      if (!hasPdfMagic) {
        try {
          await reader.cancel();
        } catch {
          // ignore cancel error
        }
        return { ok: false, status: 422, errorCode: 'NOT_A_PDF' };
      }

      // Reconstruct stream with prefetched bytes + remaining reader
      const combinedStream = new ReadableStream<Uint8Array>({
        start(controller) {
          if (head.byteLength > 0) {
            controller.enqueue(head);
          }
        },
        async pull(controller) {
          const { value, done } = await reader.read();
          if (done) {
            controller.close();
            return;
          }
          if (value) controller.enqueue(value);
        },
        cancel(reason) {
          return reader.cancel(reason);
        },
      });

      const patchedResp = new Response(combinedStream, {
        status: resp.status,
        statusText: resp.statusText,
        headers: resp.headers,
      });
      return { ok: true, status: resp.status, response: patchedResp };
    }

    return { ok: true, status: resp.status, response: resp };
  }

  return { ok: false, status: 502, errorCode: 'TOO_MANY_REDIRECTS' };
}

export default async function handler(req: any, res: any) {
  if (req.method && req.method !== 'GET' && req.method !== 'HEAD') {
    return sendJson(res, 405, {
      code: 'METHOD_NOT_ALLOWED',
      error: 'Metode tidak diizinkan.',
      message: 'Metode tidak diizinkan.',
    });
  }

  const fileId = getQueryParam(req, 'id') || getQueryParam(req, 'fileId');
  if (!DRIVE_FILE_ID_RE.test(fileId)) {
    return sendJson(res, 400, {
      code: 'DRIVE_INVALID_LINK',
      error: 'ID file Google Drive tidak valid.',
      message: 'ID file Google Drive tidak valid.',
    });
  }

  const rk = getQueryParam(req, 'rk');
  if (rk && !READER_KEY_RE.test(rk)) {
    return sendJson(res, 400, {
      code: 'DRIVE_INVALID_LINK',
      error: 'Parameter kunci akses Google Drive tidak valid.',
      message: 'Parameter kunci akses Google Drive tidak valid.',
    });
  }

  const magazineId = getQueryParam(req, 'magazineId');
  const preview = getQueryParam(req, 'preview');

  if (magazineId && !MAGAZINE_ID_RE.test(magazineId)) {
    return sendJson(res, 400, {
      code: 'INVALID_MAGAZINE_ID',
      error: 'ID E-Majalah tidak valid.',
      message: 'ID E-Majalah tidak valid.',
    });
  }

  if (magazineId) {
    const accessCheck = await verifyFirestoreMagazineAccess(magazineId, fileId);
    if (!accessCheck.ok) {
      return sendJson(res, accessCheck.status, {
        code: accessCheck.error,
        error: accessCheck.message,
        message: accessCheck.message,
      });
    }
  }

  const rawRange = typeof req.headers?.range === 'string' ? req.headers.range.trim() : '';
  const rangeHeader = rawRange && RANGE_HEADER_RE.test(rawRange) ? rawRange : undefined;

  const rkParam = rk ? `&resourcekey=${encodeURIComponent(rk)}` : '';
  const candidates: string[] = [];
  const driveApiKey = (process.env.GOOGLE_DRIVE_API_KEY || '').trim();
  if (driveApiKey) {
    candidates.push(
      `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?alt=media&key=${encodeURIComponent(driveApiKey)}&supportsAllDrives=true`,
    );
  }
  candidates.push(
    `https://drive.usercontent.google.com/download?id=${encodeURIComponent(fileId)}&export=download&confirm=t${rkParam}`,
    `https://drive.google.com/uc?export=download&id=${encodeURIComponent(fileId)}&confirm=t${rkParam}`,
    `https://docs.google.com/uc?export=download&id=${encodeURIComponent(fileId)}&confirm=t${rkParam}`,
  );

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 45000);
  const onClientClose = () => controller.abort();
  req.on?.('close', onClientClose);

  try {
    let lastErrorStatus = 502;
    let lastErrorCode = 'DRIVE_FETCH_FAILED';

    for (const candidateUrl of candidates) {
      try {
        const result = await fetchDriveCandidate(candidateUrl, rangeHeader, controller.signal);
        if (result.ok && result.response) {
          clearTimeout(timeoutId);
          const upstream = result.response;
          res.statusCode = upstream.status === 206 ? 206 : 200;
          res.setHeader('Content-Type', 'application/pdf');
          res.setHeader('Accept-Ranges', 'bytes');
          res.setHeader('X-Content-Type-Options', 'nosniff');
          res.setHeader(
            'Cache-Control',
            preview === '1' ? 'private, no-store' : 'public, max-age=300, stale-while-revalidate=600',
          );

          const contentLength = upstream.headers.get('content-length');
          if (contentLength) {
            res.setHeader('Content-Length', contentLength);
          }
          const contentRange = upstream.headers.get('content-range');
          if (contentRange && upstream.status === 206) {
            res.setHeader('Content-Range', contentRange);
          }

          if (req.method === 'HEAD' || !upstream.body) {
            res.end();
            return;
          }

          const nodeStream = Readable.fromWeb(upstream.body as any);
          await pipeline(nodeStream, res);
          return;
        }

        lastErrorStatus = result.status || 502;
        lastErrorCode = result.errorCode || 'DRIVE_FETCH_FAILED';
      } catch (err: any) {
        if (controller.signal.aborted) {
          break;
        }
        lastErrorStatus = 502;
        lastErrorCode = err?.name === 'AbortError' ? 'TIMEOUT' : 'DRIVE_FETCH_FAILED';
      }
    }

    if (!res.headersSent && !res.writableEnded) {
      const messages: Record<string, string> = {
        DRIVE_PERMISSION_DENIED:
          'File Google Drive tidak dapat diakses publik. Pastikan akses diubah ke "Siapa saja yang memiliki link" (Viewer).',
        DRIVE_NOT_FOUND: 'File PDF tidak ditemukan di Google Drive.',
        DRIVE_RATE_LIMIT: 'Kuota akses sementara Google Drive tercapai. Silakan coba lagi beberapa saat lagi.',
        NOT_A_PDF: 'File yang ditautkan bukan merupakan dokumen PDF yang valid.',
        TIMEOUT: 'Waktu tunggu pengambilan PDF dari Google Drive habis.',
      };
      const friendlyMsg = messages[lastErrorCode] || 'Gagal mengambil file PDF dari Google Drive.';
      return sendJson(res, lastErrorStatus, {
        code: lastErrorCode,
        error: friendlyMsg,
        message: friendlyMsg,
      });
    }
  } finally {
    clearTimeout(timeoutId);
    req.off?.('close', onClientClose);
  }
}
