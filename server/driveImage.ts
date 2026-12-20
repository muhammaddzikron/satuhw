import express from 'express';
import type { Request, Response } from 'express';

const DRIVE_ID_RE = /^[a-zA-Z0-9_-]{10,80}$/;
const RESOURCE_KEY_RE = /^[a-zA-Z0-9_-]{4,80}$/;
const MAX_IMAGE_BYTES = 20 * 1024 * 1024; // 20 MB

function isAllowedGoogleHost(hostname: string): boolean {
  const h = hostname.toLowerCase();
  return (
    h === 'drive.google.com' ||
    h === 'drive.usercontent.google.com' ||
    h === 'docs.google.com' ||
    /^[a-z0-9-]+\.googleusercontent\.com$/i.test(h)
  );
}

function parseDriveInput(rawId: string, rawUrl: string): { fileId: string; resourceKey?: string } | null {
  const directId = rawId.trim();
  if (directId && DRIVE_ID_RE.test(directId)) {
    return { fileId: directId };
  }
  const input = rawUrl.trim();
  if (!input) return null;
  if (DRIVE_ID_RE.test(input)) return { fileId: input };

  try {
    const parsed = new URL(input);
    if (parsed.protocol !== 'https:' || !isAllowedGoogleHost(parsed.hostname)) return null;
    const rkRaw = (parsed.searchParams.get('resourcekey') || '').trim();
    const resourceKey = rkRaw && RESOURCE_KEY_RE.test(rkRaw) ? rkRaw : undefined;

    const queryId = (parsed.searchParams.get('id') || '').trim();
    if (queryId && DRIVE_ID_RE.test(queryId)) {
      return { fileId: queryId, resourceKey };
    }
    const pathMatch =
      parsed.pathname.match(/\/file\/d\/([a-zA-Z0-9_-]{10,80})/i) ||
      parsed.pathname.match(/\/d\/([a-zA-Z0-9_-]{10,80})/i);
    if (pathMatch && pathMatch[1] && DRIVE_ID_RE.test(pathMatch[1])) {
      return { fileId: pathMatch[1], resourceKey };
    }
  } catch {
    return null;
  }
  return null;
}

async function fetchGoogleImageSafe(url: string): Promise<{ buffer: Buffer; contentType: string } | null> {
  let currentUrl = url;
  for (let hop = 0; hop < 6; hop++) {
    const parsed = new URL(currentUrl);
    if (parsed.protocol !== 'https:' || !isAllowedGoogleHost(parsed.hostname)) {
      return null;
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 12000);
    let upstream: globalThis.Response;
    try {
      upstream = await fetch(currentUrl, {
        method: 'GET',
        redirect: 'manual',
        signal: controller.signal,
        headers: {
          'User-Agent': 'Mozilla/5.0 (compatible; SatuHW-PiagamProxy/1.0)',
          Accept: 'image/png,image/jpeg,image/webp,image/*,*/*;q=0.8'
        }
      });
    } finally {
      clearTimeout(timer);
    }

    if (upstream.status >= 300 && upstream.status < 400) {
      const loc = upstream.headers.get('location');
      if (!loc) return null;
      currentUrl = new URL(loc, currentUrl).toString();
      continue;
    }

    if (!upstream.ok) return null;

    const ct = String(upstream.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
    if (!ct.startsWith('image/')) {
      return null;
    }

    const contentLength = Number(upstream.headers.get('content-length') || 0);
    if (Number.isFinite(contentLength) && contentLength > MAX_IMAGE_BYTES) {
      return null;
    }

    const arrayBuf = await upstream.arrayBuffer();
    if (arrayBuf.byteLength === 0 || arrayBuf.byteLength > MAX_IMAGE_BYTES) {
      return null;
    }
    return { buffer: Buffer.from(arrayBuf), contentType: ct };
  }
  return null;
}

/**
 * Serves public Google Drive image files through the same origin so HTML5 Canvas
 * can render master certificate templates and export crisp PDF/PNG files without CORS tainting.
 */
export function createDriveImageRouter() {
  const router = express.Router();

  router.get('/', async (req: Request, res: Response) => {
    try {
      const rawId = typeof req.query.id === 'string' ? req.query.id : '';
      const rawUrl = typeof req.query.url === 'string' ? req.query.url : '';
      const rawRk = typeof req.query.rk === 'string' ? req.query.rk.trim() : '';

      const info = parseDriveInput(rawId, rawUrl);
      if (!info) {
        res.status(400).json({ error: 'Link atau ID gambar Google Drive tidak valid.' });
        return;
      }

      const rk = info.resourceKey || (rawRk && RESOURCE_KEY_RE.test(rawRk) ? rawRk : undefined);
      const rkQuery = rk ? `&resourcekey=${encodeURIComponent(rk)}` : '';
      const encId = encodeURIComponent(info.fileId);

      const candidates = [
        `https://drive.usercontent.google.com/download?id=${encId}&export=download&confirm=t${rkQuery}`,
        `https://lh3.googleusercontent.com/d/${encId}=w2400`,
        `https://drive.google.com/thumbnail?id=${encId}&sz=w1200${rkQuery}`,
        `https://drive.google.com/uc?export=view&id=${encId}${rkQuery}`
      ];

      for (const candidateUrl of candidates) {
        const result = await fetchGoogleImageSafe(candidateUrl).catch(() => null);
        if (result) {
          res.setHeader('Content-Type', result.contentType);
          res.setHeader('Content-Length', String(result.buffer.byteLength));
          res.setHeader('Cache-Control', 'public, max-age=3600');
          res.setHeader('Access-Control-Allow-Origin', '*');
          res.status(200).send(result.buffer);
          return;
        }
      }

      res.status(422).json({
        error:
          'Gambar template Google Drive tidak dapat diakses. Pastikan akses berbagi file diatur ke "Siapa saja yang memiliki link" dan format file adalah gambar PNG/JPG.'
      });
    } catch {
      res.status(500).json({ error: 'Gagal memuat gambar master template Google Drive.' });
    }
  });

  return router;
}
