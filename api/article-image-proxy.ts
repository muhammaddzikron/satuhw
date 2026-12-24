import dns from 'node:dns/promises';
import net from 'node:net';

const MAX_IMAGE_BYTES = 10 * 1024 * 1024; // 10 MB
const FETCH_TIMEOUT_MS = 15000;
const MAX_REDIRECT_HOPS = 5;

const BROWSER_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

function isPrivateIpv4(ip: string): boolean {
  const parts = ip.split('.').map((n) => Number(n));
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
    return true;
  }
  const [a, b] = parts;
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT
  if (a >= 224) return true; // Multicast & reserved
  return false;
}

function isPrivateIpv6(ip: string): boolean {
  const lower = ip.toLowerCase().split('%')[0];
  if (lower === '::' || lower === '::1') return true;
  if (lower.startsWith('fc') || lower.startsWith('fd')) return true; // Unique local
  if (lower.startsWith('fe8') || lower.startsWith('fe9') || lower.startsWith('fea') || lower.startsWith('feb')) {
    return true; // Link-local fe80::/10
  }
  if (lower.startsWith('ff')) return true; // Multicast
  // IPv4-mapped IPv6 (e.g. ::ffff:127.0.0.1)
  const v4Mapped = lower.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
  if (v4Mapped && v4Mapped[1]) {
    return isPrivateIpv4(v4Mapped[1]);
  }
  return false;
}

function isBlockedIp(ip: string): boolean {
  const family = net.isIP(ip);
  if (family === 4) return isPrivateIpv4(ip);
  if (family === 6) return isPrivateIpv6(ip);
  return true;
}

function isBlockedHostname(hostname: string): boolean {
  const h = hostname.toLowerCase().replace(/\.$/, '');
  if (!h) return true;
  if (
    h === 'localhost' ||
    h.endsWith('.localhost') ||
    h.endsWith('.local') ||
    h.endsWith('.internal') ||
    h === 'metadata.google.internal' ||
    h === 'metadata'
  ) {
    return true;
  }
  if (net.isIP(h)) {
    return isBlockedIp(h);
  }
  return false;
}

async function assertSafePublicUrl(rawUrl: string): Promise<URL> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error('URL gambar tidak valid.');
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new Error('Protokol URL harus HTTP atau HTTPS.');
  }

  if (parsed.username || parsed.password) {
    throw new Error('URL tidak boleh mengandung kredensial.');
  }

  const hostname = parsed.hostname.replace(/^\[|\]$/g, '');
  if (isBlockedHostname(hostname)) {
    throw new Error('Host tujuan tidak diizinkan.');
  }

  if (!net.isIP(hostname)) {
    let records: Array<{ address: string; family: number }>;
    try {
      records = await dns.lookup(hostname, { all: true, verbatim: true });
    } catch {
      throw new Error('Domain gambar tidak dapat ditemukan (DNS error).');
    }
    if (!records || records.length === 0) {
      throw new Error('Domain gambar tidak memiliki alamat IP publik.');
    }
    for (const rec of records) {
      if (isBlockedIp(rec.address)) {
        throw new Error('Alamat IP tujuan tidak diizinkan.');
      }
    }
  }

  return parsed;
}

function detectImageMimeFromBytes(buf: Buffer): string | null {
  if (buf.length < 12) return null;
  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg';
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return 'image/png';
  }
  // GIF: GIF87a / GIF89a
  if (buf[0] === 0x47 && buf[1] === 0x49 && buf[2] === 0x46 && buf[3] === 0x38) return 'image/gif';
  // WEBP: RIFF....WEBP
  if (
    buf[0] === 0x52 &&
    buf[1] === 0x49 &&
    buf[2] === 0x46 &&
    buf[3] === 0x46 &&
    buf[8] === 0x57 &&
    buf[9] === 0x45 &&
    buf[10] === 0x42 &&
    buf[11] === 0x50
  ) {
    return 'image/webp';
  }
  // BMP: BM
  if (buf[0] === 0x42 && buf[1] === 0x4d) return 'image/bmp';
  return null;
}

async function fetchExternalImageSafe(startUrl: string): Promise<{ buffer: Buffer; contentType: string }> {
  let currentUrl = startUrl;

  for (let hop = 0; hop <= MAX_REDIRECT_HOPS; hop++) {
    const safeUrl = await assertSafePublicUrl(currentUrl);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

    let upstream: globalThis.Response;
    try {
      upstream = await fetch(safeUrl.toString(), {
        method: 'GET',
        redirect: 'manual',
        signal: controller.signal,
        headers: {
          'User-Agent': BROWSER_UA,
          Accept: 'image/avif,image/webp,image/png,image/jpeg,image/*,*/*;q=0.8',
          'Accept-Language': 'id-ID,id;q=0.9,en-US;q=0.8,en;q=0.7',
          Referer: `${safeUrl.origin}/`
        }
      });
    } catch (err: any) {
      clearTimeout(timer);
      if (err?.name === 'AbortError') {
        throw new Error('Waktu unduh gambar eksternal habis (timeout).');
      }
      throw new Error(err?.message || 'Gagal terhubung ke server gambar eksternal.');
    } finally {
      clearTimeout(timer);
    }

    if (upstream.status >= 300 && upstream.status < 400) {
      const location = upstream.headers.get('location');
      if (!location) {
        throw new Error('Redirect gambar eksternal tidak memiliki tujuan.');
      }
      currentUrl = new URL(location, safeUrl).toString();
      continue;
    }

    if (!upstream.ok) {
      const mitigated = upstream.headers.get('x-vercel-mitigated');
      if (upstream.status === 403 && mitigated) {
        throw new Error(`Server ${safeUrl.hostname} memblokir unduhan server (HTTP 403 Firewall).`);
      }
      throw new Error(`Server gambar (${safeUrl.hostname}) mengembalikan status HTTP ${upstream.status}.`);
    }

    const contentLength = Number(upstream.headers.get('content-length') || 0);
    if (Number.isFinite(contentLength) && contentLength > MAX_IMAGE_BYTES) {
      throw new Error('Ukuran gambar eksternal melebihi batas 10MB.');
    }

    const arrayBuf = await upstream.arrayBuffer();
    if (arrayBuf.byteLength === 0) {
      throw new Error('File gambar eksternal kosong (0 byte).');
    }
    if (arrayBuf.byteLength > MAX_IMAGE_BYTES) {
      throw new Error('Ukuran gambar eksternal melebihi batas 10MB.');
    }

    const buffer = Buffer.from(arrayBuf);
    const headerCt = String(upstream.headers.get('content-type') || '')
      .split(';')[0]
      .trim()
      .toLowerCase();
    const detectedMime = detectImageMimeFromBytes(buffer);

    if (headerCt === 'image/svg+xml') {
      throw new Error('Format SVG tidak didukung untuk thumbnail artikel.');
    }

    const resolvedMime =
      detectedMime ||
      (headerCt.startsWith('image/') ? headerCt : null);

    if (!resolvedMime) {
      throw new Error('Tautan tidak mengembalikan file gambar yang valid.');
    }

    return { buffer, contentType: resolvedMime };
  }

  throw new Error('Terlalu banyak redirect saat mengunduh gambar.');
}

/**
 * SSRF-protected external image proxy for migrating article thumbnails to Google Drive.
 * Works both on Express (server.ts) and as a Vercel Serverless Function (/api/article-image-proxy).
 */
export default async function articleImageProxyHandler(req: any, res: any): Promise<void> {
  if (req.method && req.method !== 'GET' && req.method !== 'HEAD') {
    res.status(405).json({ error: 'Method tidak diizinkan.' });
    return;
  }

  const rawUrl = typeof req.query?.url === 'string' ? req.query.url.trim() : '';
  if (!rawUrl) {
    res.status(400).json({ error: 'Parameter url gambar wajib diisi.' });
    return;
  }

  try {
    const { buffer, contentType } = await fetchExternalImageSafe(rawUrl);
    res.setHeader('Content-Type', contentType);
    res.setHeader('Content-Length', String(buffer.byteLength));
    res.setHeader('Cache-Control', 'private, max-age=300');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.status(200).send(buffer);
  } catch (err: any) {
    const msg = err?.message || 'Gagal mengunduh gambar dari URL eksternal.';
    const status = /tidak valid|tidak diizinkan|Protokol|kredensial/i.test(msg) ? 400 : 422;
    res.status(status).json({ error: msg });
  }
}
