import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.mjs';
import pdfWorkerUrl from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url';

let workerConfigured = false;
export function ensurePdfWorker(): void {
  if (!workerConfigured) {
    pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;
    workerConfigured = true;
  }
}

export { pdfjsLib };

const DRIVE_FILE_ID_RE = /^[a-zA-Z0-9_-]{10,120}$/;
const RESOURCE_KEY_RE = /^[a-zA-Z0-9_-]{4,120}$/;
const LOCAL_PDF_ASSET_RE = /^\/assets\/[a-zA-Z0-9/_-]+\.pdf(?:\?[^#\s]*)?$/i;

export interface ParsedDrivePdfUrl {
  fileId: string;
  resourceKey?: string;
  normalizedUrl: string;
}

export type EMagazineErrorCode =
  | 'DRIVE_INVALID_LINK'
  | 'GOOGLE_DOC_NOT_PDF'
  | 'DRIVE_NOT_FOUND'
  | 'DRIVE_PERMISSION_DENIED'
  | 'NOT_A_PDF'
  | 'PDF_CORRUPT_OR_ENCRYPTED'
  | 'DRIVE_RATE_LIMIT'
  | 'NETWORK_ERROR'
  | 'UNPUBLISHED_ACCESS'
  | 'UNKNOWN';

export interface EMagazineFriendlyError {
  code: EMagazineErrorCode;
  title: string;
  message: string;
}

export function isSafeLocalPdfAssetUrl(rawInput: string): boolean {
  const trimmed = String(rawInput || '').trim();
  return Boolean(trimmed && !trimmed.includes('..') && LOCAL_PDF_ASSET_RE.test(trimmed));
}

export function buildLocalPdfAssetFileId(assetUrl: string): string {
  const cleanPath = String(assetUrl || '')
    .trim()
    .split('?')[0]
    .replace(/^\/assets\//i, '')
    .replace(/\.pdf$/i, '')
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '');
  const base = `local-${cleanPath || 'emagazine-pdf'}`;
  return (base.length >= 10 ? base : `${base}-emagazine`).slice(0, 110);
}

export function parseEmagazinePdfSource(
  rawInput: string
): { ok: true; data: ParsedDrivePdfUrl } | { ok: false; error: EMagazineFriendlyError } {
  const trimmed = String(rawInput || '').trim();
  if (isSafeLocalPdfAssetUrl(trimmed)) {
    return {
      ok: true,
      data: {
        fileId: buildLocalPdfAssetFileId(trimmed),
        normalizedUrl: trimmed
      }
    };
  }
  return parseGoogleDrivePdfUrl(rawInput);
}

/**
 * Extracts Google Drive File ID & optional resourcekey from any Google Drive PDF link format.
 */
export function parseGoogleDrivePdfUrl(rawInput: string): { ok: true; data: ParsedDrivePdfUrl } | { ok: false; error: EMagazineFriendlyError } {
  const trimmed = String(rawInput || '').trim();
  if (!trimmed) {
    return {
      ok: false,
      error: {
        code: 'DRIVE_INVALID_LINK',
        title: 'Link Google Drive Kosong',
        message: 'Harap masukkan link file PDF Google Drive terlebih dahulu.'
      }
    };
  }

  if (DRIVE_FILE_ID_RE.test(trimmed)) {
    return {
      ok: true,
      data: {
        fileId: trimmed,
        normalizedUrl: `https://drive.google.com/file/d/${trimmed}/view`
      }
    };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed.startsWith('http://') || trimmed.startsWith('https://') ? trimmed : `https://${trimmed}`);
  } catch {
    return {
      ok: false,
      error: {
        code: 'DRIVE_INVALID_LINK',
        title: 'Format Link Tidak Valid',
        message: 'Link yang dimasukkan tidak dikenali sebagai URL Google Drive yang valid.'
      }
    };
  }

  const host = parsed.hostname.toLowerCase();
  const isGoogleDriveHost =
    host === 'drive.google.com' ||
    host === 'docs.google.com' ||
    host === 'drive.usercontent.google.com';

  if (!isGoogleDriveHost) {
    return {
      ok: false,
      error: {
        code: 'DRIVE_INVALID_LINK',
        title: 'Bukan Link Google Drive',
        message: 'Pastikan link berasal dari Google Drive (contoh: https://drive.google.com/file/d/.../view).'
      }
    };
  }

  if (/\/(document|spreadsheets|presentation|forms)\/d\//i.test(parsed.pathname)) {
    return {
      ok: false,
      error: {
        code: 'GOOGLE_DOC_NOT_PDF',
        title: 'Link Bukan File PDF',
        message: 'Link mengarah ke Google Docs/Sheets/Slides. Ekspor terlebih dahulu ke format PDF lalu unggah PDF-nya ke Google Drive.'
      }
    };
  }

  if (/\/folders\//i.test(parsed.pathname)) {
    return {
      ok: false,
      error: {
        code: 'DRIVE_INVALID_LINK',
        title: 'Link Mengarah ke Folder Google Drive',
        message: 'Masukkan link langsung ke file PDF (contoh: drive.google.com/file/d/ID_FILE/view), bukan link folder.'
      }
    };
  }

  const rkRaw = (parsed.searchParams.get('resourcekey') || '').trim();
  const resourceKey = rkRaw && RESOURCE_KEY_RE.test(rkRaw) ? rkRaw : undefined;

  let fileId = '';
  const queryId = (parsed.searchParams.get('id') || parsed.searchParams.get('srcid') || '').trim();
  if (queryId && DRIVE_FILE_ID_RE.test(queryId)) {
    fileId = queryId;
  } else {
    const pathMatch =
      parsed.pathname.match(/\/file\/d\/([a-zA-Z0-9_-]{10,120})/i) ||
      parsed.pathname.match(/\/d\/([a-zA-Z0-9_-]{10,120})/i);
    if (pathMatch?.[1] && DRIVE_FILE_ID_RE.test(pathMatch[1])) {
      fileId = pathMatch[1];
    }
  }

  if (!fileId) {
    return {
      ok: false,
      error: {
        code: 'DRIVE_INVALID_LINK',
        title: 'File ID Google Drive Tidak Ditemukan',
        message: 'Pastikan link Google Drive mengandung ID file PDF (contoh: drive.google.com/file/d/ID_FILE/view).'
      }
    };
  }

  const normalizedUrl = `https://drive.google.com/file/d/${fileId}/view${resourceKey ? `?resourcekey=${encodeURIComponent(resourceKey)}` : ''}`;
  return {
    ok: true,
    data: {
      fileId,
      resourceKey,
      normalizedUrl
    }
  };
}

export function classifyEmagazineError(err: unknown, serverCode?: string, statusCode?: number): EMagazineFriendlyError {
  const code = String(serverCode || '').trim().toUpperCase();
  const rawMsg = err instanceof Error ? err.message : String(err || '');
  const lower = rawMsg.toLowerCase();

  if (code === 'DRIVE_PERMISSION_DENIED' || (statusCode === 403 && code !== 'UNPUBLISHED_ACCESS')) {
    return {
      code: 'DRIVE_PERMISSION_DENIED',
      title: 'Akses File Google Drive Ditolak',
      message: rawMsg || 'File PDF masih bersifat privat. Ubah setelan Berbagi di Google Drive menjadi "Siapa saja yang memiliki link" (Pelihat).'
    };
  }
  if (code === 'UNPUBLISHED_ACCESS') {
    return {
      code: 'UNPUBLISHED_ACCESS',
      title: 'E-Majalah Belum Dipublikasikan',
      message: rawMsg || 'E-Majalah ini sedang disembunyikan oleh Admin dan belum tersedia untuk pembaca.'
    };
  }
  if (code === 'DRIVE_NOT_FOUND' || code === 'FILE_NOT_FOUND' || statusCode === 404) {
    return {
      code: 'DRIVE_NOT_FOUND',
      title: 'File PDF Tidak Ditemukan',
      message: rawMsg || 'File PDF tidak ditemukan di Google Drive atau telah dihapus/dipindahkan.'
    };
  }
  if (code === 'NOT_A_PDF' || statusCode === 422) {
    return {
      code: 'NOT_A_PDF',
      title: 'Format File Bukan PDF',
      message: rawMsg || 'File pada link Google Drive tersebut bukan dokumen PDF yang valid.'
    };
  }
  if (code === 'DRIVE_RATE_LIMIT' || statusCode === 429) {
    return {
      code: 'DRIVE_RATE_LIMIT',
      title: 'Batas Akses Google Drive Tercapai',
      message: rawMsg || 'Terlalu banyak permintaan atau kuota sementara Google Drive penuh. Silakan coba lagi sebentar lagi.'
    };
  }
  if (code === 'DRIVE_INVALID_LINK' || code === 'INVALID_FILE_ID') {
    return {
      code: 'DRIVE_INVALID_LINK',
      title: 'Link Google Drive Tidak Valid',
      message: rawMsg || 'Periksa kembali format link file PDF Google Drive Anda.'
    };
  }

  const errName = String((err as any)?.name || '');
  if (errName === 'PasswordException' || lower.includes('password')) {
    return {
      code: 'PDF_CORRUPT_OR_ENCRYPTED',
      title: 'PDF Dilindungi Password',
      message: 'Dokumen PDF terproteksi kata sandi sehingga tidak dapat dirender ke flipbook. Lepas proteksi password terlebih dahulu.'
    };
  }
  if (errName === 'InvalidPDFException' || lower.includes('invalid pdf')) {
    return {
      code: 'PDF_CORRUPT_OR_ENCRYPTED',
      title: 'File PDF Rusak atau Tidak Valid',
      message: 'Struktur PDF rusak atau file yang diunduh bukan dokumen PDF yang utuh.'
    };
  }
  if (
    (typeof navigator !== 'undefined' && navigator.onLine === false) ||
    lower.includes('failed to fetch') ||
    lower.includes('networkerror') ||
    lower.includes('err_internet_disconnected')
  ) {
    return {
      code: 'NETWORK_ERROR',
      title: 'Koneksi Internet Bermasalah',
      message: 'Tidak dapat terhubung ke server atau Google Drive. Periksa koneksi internet Anda lalu coba lagi.'
    };
  }

  return {
    code: 'UNKNOWN',
    title: 'Gagal Memuat Dokumen PDF',
    message: rawMsg || 'Terjadi kendala saat memproses dokumen PDF E-Majalah. Silakan coba lagi.'
  };
}

export interface DrivePdfFetchOptions {
  fileId: string;
  pdfUrl?: string;
  resourceKey?: string;
  magazineId?: string;
  preview?: boolean;
  sessionToken?: string | null;
  signal?: AbortSignal;
  onProgress?: (percent: number) => void;
}

function buildEmagazineProxyUrl(options: DrivePdfFetchOptions): string {
  const params = new URLSearchParams();
  params.set('fileId', options.fileId);
  if (options.resourceKey) params.set('rk', options.resourceKey);
  if (options.magazineId) params.set('magazineId', options.magazineId);
  if (options.preview) params.set('preview', '1');
  return `/api/emagazine/pdf?${params.toString()}`;
}

function buildDrivePdfFallbackUrl(options: DrivePdfFetchOptions): string {
  const params = new URLSearchParams();
  params.set('id', options.fileId);
  if (options.resourceKey) params.set('rk', options.resourceKey);
  if (options.magazineId) params.set('magazineId', options.magazineId);
  if (options.preview) params.set('preview', '1');
  return `/api/drive-pdf?${params.toString()}`;
}

function attachLoadingProgress(
  task: pdfjsLib.PDFDocumentLoadingTask,
  onProgress?: (percent: number) => void
): void {
  if (!onProgress) return;
  task.onProgress = (progressData: { loaded: number; total: number }) => {
    if (progressData && progressData.total > 0) {
      const pct = Math.max(1, Math.min(99, Math.round((progressData.loaded / progressData.total) * 100)));
      onProgress(pct);
    }
  };
}

export async function fetchDrivePdfBytes(options: DrivePdfFetchOptions): Promise<Uint8Array> {
  const headers: Record<string, string> = {};
  if (options.sessionToken) {
    headers.Authorization = `Bearer ${options.sessionToken}`;
  }

  const endpoints = [
    { url: buildEmagazineProxyUrl(options), headers },
    { url: buildDrivePdfFallbackUrl(options), headers }
  ];

  let lastError: EMagazineFriendlyError | null = null;

  for (let i = 0; i < endpoints.length; i++) {
    const endpoint = endpoints[i];
    let response: globalThis.Response;
    try {
      response = await fetch(endpoint.url, {
        method: 'GET',
        headers: endpoint.headers,
        signal: options.signal
      });
    } catch (err) {
      if ((err as any)?.name === 'AbortError') throw err;
      lastError = classifyEmagazineError(err);
      continue;
    }

    if (!response.ok) {
      let payload: { error?: string; code?: string; message?: string } = {};
      let hasJson = false;
      try {
        payload = await response.json();
        hasJson = Boolean(payload && (payload.error || payload.code || payload.message));
      } catch {
        // non-json response (e.g. host 404 or 413 payload limit)
      }

      const inferredCode =
        payload.code ||
        (payload.error && /^[A-Z0-9_]{3,64}$/.test(payload.error) ? payload.error : undefined);
      const inferredMessage = payload.message || payload.error || `HTTP ${response.status}`;

      const friendly = classifyEmagazineError(
        new Error(inferredMessage),
        inferredCode,
        response.status
      );
      lastError = friendly;

      const shouldTryNextEndpoint =
        i === 0 &&
        (!hasJson || response.status === 404 || response.status === 403 || response.status >= 500 || response.status === 413);
      if (shouldTryNextEndpoint) {
        continue;
      }
      throw friendly;
    }

    const ct = String(response.headers.get('content-type') || '').toLowerCase();
    if (ct.includes('text/html')) {
      lastError = classifyEmagazineError(new Error('Endpoint mengembalikan HTML alih-alih PDF.'), 'NOT_A_PDF', 422);
      if (i === 0) continue;
      throw lastError;
    }

    const totalBytes = Number(response.headers.get('content-length') || 0);
    if (options.onProgress && response.body && totalBytes > 0) {
      const reader = response.body.getReader();
      const chunks: Uint8Array[] = [];
      let received = 0;
      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          if (value) {
            chunks.push(value);
            received += value.byteLength;
            options.onProgress(Math.max(1, Math.min(99, Math.round((received / totalBytes) * 100))));
          }
        }
      } finally {
        reader.releaseLock();
      }
      if (received < 5) {
        lastError = classifyEmagazineError(new Error('File PDF kosong atau gagal diunduh penuh.'), 'NOT_A_PDF', 422);
        if (i === 0) continue;
        throw lastError;
      }
      const combined = new Uint8Array(received);
      let offset = 0;
      for (const chunk of chunks) {
        combined.set(chunk, offset);
        offset += chunk.byteLength;
      }
      return combined;
    }

    const buffer = await response.arrayBuffer();
    if (!buffer || buffer.byteLength < 5) {
      lastError = classifyEmagazineError(new Error('File PDF kosong atau gagal diunduh penuh.'), 'NOT_A_PDF', 422);
      if (i === 0) continue;
      throw lastError;
    }

    return new Uint8Array(buffer);
  }

  throw lastError || classifyEmagazineError(new Error('Gagal mengunduh file PDF Google Drive.'));
}

const SERVERLESS_DIRECT_MAX_BYTES = 3_200_000;
const RANGE_CHUNK_SIZE = 524_288; // 512 KB per request (safe under Vercel 4.5MB limit)

function decodeBase64ToBytes(b64: string): Uint8Array {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

interface DrivePdfMetaResult {
  size: number;
  acceptsRanges: boolean;
  initialBytes: Uint8Array | null;
  primaryUrl: string;
  primaryHeaders: Record<string, string>;
  fallbackUrl: string;
  fallbackHeaders: Record<string, string>;
}

async function probeDrivePdfMeta(
  options: DrivePdfFetchOptions
): Promise<{ ok: true; meta: DrivePdfMetaResult } | { ok: false; definitiveError?: EMagazineFriendlyError }> {
  const headers: Record<string, string> = {};
  if (options.sessionToken) {
    headers.Authorization = `Bearer ${options.sessionToken}`;
  }

  const primaryUrl = buildEmagazineProxyUrl(options);
  const fallbackUrl = buildDrivePdfFallbackUrl(options);
  const endpoints = [
    { baseUrl: primaryUrl, metaUrl: `${primaryUrl}&meta=1`, headers },
    { baseUrl: fallbackUrl, metaUrl: `${fallbackUrl}&meta=1`, headers }
  ];

  let lastDefinitive: EMagazineFriendlyError | undefined;

  for (let i = 0; i < endpoints.length; i++) {
    const ep = endpoints[i];
    let response: globalThis.Response;
    try {
      response = await fetch(ep.metaUrl, {
        method: 'GET',
        headers: ep.headers,
        signal: options.signal
      });
    } catch (err: any) {
      if (err?.name === 'AbortError') throw err;
      continue;
    }

    if (!response.ok) {
      let payload: { error?: string; code?: string; message?: string } = {};
      let hasJson = false;
      try {
        payload = await response.json();
        hasJson = Boolean(payload && (payload.error || payload.code || payload.message));
      } catch {
        // non-json error
      }
      const inferredCode =
        payload.code ||
        (payload.error && /^[A-Z0-9_]{3,64}$/.test(payload.error) ? payload.error : undefined);
      const inferredMessage = payload.message || payload.error || `HTTP ${response.status}`;
      const friendly = classifyEmagazineError(new Error(inferredMessage), inferredCode, response.status);

      const isDefinitiveDriveError =
        hasJson &&
        (friendly.code === 'DRIVE_PERMISSION_DENIED' ||
          friendly.code === 'UNPUBLISHED_ACCESS' ||
          friendly.code === 'DRIVE_NOT_FOUND' ||
          friendly.code === 'NOT_A_PDF' ||
          friendly.code === 'DRIVE_RATE_LIMIT' ||
          friendly.code === 'DRIVE_INVALID_LINK');

      if (i === 0 && (!hasJson || inferredCode === 'UNAUTHORIZED_ACCESS' || response.status === 404 || response.status === 403 || response.status >= 500)) {
        if (isDefinitiveDriveError && inferredCode !== 'UNAUTHORIZED_ACCESS') {
          lastDefinitive = friendly;
        }
        continue;
      }

      if (isDefinitiveDriveError) {
        return { ok: false, definitiveError: friendly };
      }
      continue;
    }

    const ct = String(response.headers.get('content-type') || '').toLowerCase();
    if (!ct.includes('application/json')) {
      // Fallback for older proxy deployments that ignore meta=1 and return PDF directly:
      // cancel body and probe with a lightweight 64KB Range request.
      try {
        await response.body?.cancel();
      } catch {
        // ignore cancel error
      }
      try {
        const rangeResp = await fetch(ep.baseUrl, {
          method: 'GET',
          headers: { ...ep.headers, Range: 'bytes=0-65535' },
          signal: options.signal
        });
        const rangeCt = String(rangeResp.headers.get('content-type') || '').toLowerCase();
        if ((rangeResp.status === 206 || rangeResp.ok) && !rangeCt.includes('text/html') && !rangeCt.includes('application/json')) {
          const cr = rangeResp.headers.get('content-range');
          const cl = rangeResp.headers.get('content-length');
          const totalMatch = cr?.match(/\/(\d+)\s*$/);
          const totalSize = totalMatch ? Number(totalMatch[1]) : Number(cl || 0);
          const acceptsRanges = rangeResp.status === 206 || Boolean(totalMatch);
          let initialBytes: Uint8Array | null = null;
          if (rangeResp.status === 206) {
            initialBytes = new Uint8Array(await rangeResp.arrayBuffer());
          } else {
            await rangeResp.body?.cancel().catch(() => {});
          }
          if (Number.isFinite(totalSize) && totalSize > 0) {
            const otherIdx = i === 0 ? 1 : 0;
            return {
              ok: true,
              meta: {
                size: totalSize,
                acceptsRanges,
                initialBytes,
                primaryUrl: ep.baseUrl,
                primaryHeaders: ep.headers,
                fallbackUrl: endpoints[otherIdx].baseUrl,
                fallbackHeaders: endpoints[otherIdx].headers
              }
            };
          }
        }
      } catch (rangeProbeErr: any) {
        if (rangeProbeErr?.name === 'AbortError') throw rangeProbeErr;
      }
      continue;
    }

    try {
      const data = (await response.json()) as {
        ok?: boolean;
        size?: number;
        acceptsRanges?: boolean;
        headBase64?: string;
      };
      if (!data?.ok) continue;
      const size = Number(data.size || 0);
      const initialBytes =
        typeof data.headBase64 === 'string' && data.headBase64.length > 0
          ? decodeBase64ToBytes(data.headBase64)
          : null;
      const otherIdx = i === 0 ? 1 : 0;
      return {
        ok: true,
        meta: {
          size: Number.isFinite(size) && size > 0 ? size : 0,
          acceptsRanges: Boolean(data.acceptsRanges),
          initialBytes,
          primaryUrl: ep.baseUrl,
          primaryHeaders: ep.headers,
          fallbackUrl: endpoints[otherIdx].baseUrl,
          fallbackHeaders: endpoints[otherIdx].headers
        }
      };
    } catch {
      continue;
    }
  }

  return { ok: false, definitiveError: lastDefinitive };
}

class DrivePdfRangeTransport extends pdfjsLib.PDFDataRangeTransport {
  private readonly primaryUrl: string;
  private readonly primaryHeaders: Record<string, string>;
  private readonly fallbackUrl: string;
  private readonly fallbackHeaders: Record<string, string>;
  private readonly signal?: AbortSignal;
  private readonly onProgress?: (percent: number) => void;
  private readonly totalLength: number;
  private loadedBytes: number;
  private activeControllers = new Set<AbortController>();
  private inFlightRanges = new Set<string>();
  private aborted = false;

  constructor(meta: DrivePdfMetaResult, signal?: AbortSignal, onProgress?: (percent: number) => void) {
    super(meta.size, meta.initialBytes);
    this.primaryUrl = meta.primaryUrl;
    this.primaryHeaders = meta.primaryHeaders;
    this.fallbackUrl = meta.fallbackUrl;
    this.fallbackHeaders = meta.fallbackHeaders;
    this.signal = signal;
    this.onProgress = onProgress;
    this.totalLength = meta.size;
    this.loadedBytes = meta.initialBytes?.byteLength || 0;
    if (this.onProgress && this.totalLength > 0 && this.loadedBytes > 0) {
      this.onProgress(Math.max(5, Math.min(95, Math.round((this.loadedBytes / this.totalLength) * 100))));
    }
  }

  override requestDataRange(begin: number, end: number): void {
    if (this.aborted) return;
    const safeEnd = Math.min(end, this.totalLength);
    if (begin >= safeEnd) {
      this.onDataRange(begin, new Uint8Array(0));
      return;
    }

    const rangeKey = `${begin}-${safeEnd}`;
    if (this.inFlightRanges.has(rangeKey)) return;
    this.inFlightRanges.add(rangeKey);

    const rangeHeader = `bytes=${begin}-${safeEnd - 1}`;
    const expectedLen = safeEnd - begin;
    const localCtrl = new AbortController();
    this.activeControllers.add(localCtrl);

    const onOuterAbort = () => localCtrl.abort();
    if (this.signal) {
      if (this.signal.aborted) {
        localCtrl.abort();
      } else {
        this.signal.addEventListener('abort', onOuterAbort, { once: true });
      }
    }

    const fetchSlice = async () => {
      const targets = [
        { url: this.primaryUrl, headers: this.primaryHeaders },
        { url: this.fallbackUrl, headers: this.fallbackHeaders }
      ];

      for (let attempt = 0; attempt < 3; attempt++) {
        for (const target of targets) {
          if (localCtrl.signal.aborted || this.aborted) return;
          try {
            const resp = await fetch(target.url, {
              method: 'GET',
              headers: {
                ...target.headers,
                Range: rangeHeader
              },
              signal: localCtrl.signal
            });
            if (!resp.ok && resp.status !== 206) continue;
            const ct = String(resp.headers.get('content-type') || '').toLowerCase();
            if (ct.includes('text/html') || ct.includes('application/json')) continue;
            const buf = await resp.arrayBuffer();
            const chunk = new Uint8Array(buf);
            if (chunk.byteLength === 0) continue;
            const slice =
              resp.status === 200 && chunk.byteLength >= safeEnd
                ? chunk.subarray(begin, safeEnd)
                : chunk.byteLength > expectedLen
                  ? chunk.subarray(0, expectedLen)
                  : chunk;
            this.loadedBytes = Math.min(this.totalLength, this.loadedBytes + slice.byteLength);
            if (this.onProgress && this.totalLength > 0) {
              this.onProgress(Math.max(10, Math.min(99, Math.round((this.loadedBytes / this.totalLength) * 100))));
            }
            this.onDataRange(begin, slice);
            return;
          } catch (err: any) {
            if (err?.name === 'AbortError') return;
          }
        }
        if (attempt < 2 && !localCtrl.signal.aborted && !this.aborted) {
          await new Promise((r) => window.setTimeout(r, 320 * (attempt + 1)));
        }
      }

      if (this.signal?.aborted) {
        this.abort();
      }
    };

    void fetchSlice().finally(() => {
      this.inFlightRanges.delete(rangeKey);
      this.activeControllers.delete(localCtrl);
      this.signal?.removeEventListener('abort', onOuterAbort);
    });
  }

  override abort(): void {
    this.aborted = true;
    for (const ctrl of this.activeControllers) {
      try {
        ctrl.abort();
      } catch {
        // ignore
      }
    }
    this.activeControllers.clear();
    this.inFlightRanges.clear();
    try {
      super.abort();
    } catch {
      // ignore if base abort throws on double-call
    }
  }
}

export async function openDrivePdfDocument(options: DrivePdfFetchOptions): Promise<{
  loadingTask: pdfjsLib.PDFDocumentLoadingTask;
  pdfDoc: pdfjsLib.PDFDocumentProxy;
}> {
  ensurePdfWorker();

  if (options.pdfUrl && isSafeLocalPdfAssetUrl(options.pdfUrl)) {
    const localUrl = options.pdfUrl.trim();
    const streamTask = pdfjsLib.getDocument({
      url: localUrl,
      rangeChunkSize: 262144,
      disableAutoFetch: false,
      disableFontFace: false,
      useSystemFonts: true
    });
    attachLoadingProgress(streamTask, options.onProgress);
    try {
      const pdfDoc = await streamTask.promise;
      options.onProgress?.(100);
      return { loadingTask: streamTask, pdfDoc };
    } catch (streamErr: any) {
      await streamTask.destroy().catch(() => {});
      if (options.signal?.aborted || streamErr?.name === 'AbortError') {
        throw streamErr;
      }
      const response = await fetch(localUrl, { method: 'GET', signal: options.signal });
      if (!response.ok) {
        throw classifyEmagazineError(new Error(`HTTP ${response.status}`), undefined, response.status);
      }
      const ct = String(response.headers.get('content-type') || '').toLowerCase();
      if (ct.includes('text/html')) {
        throw classifyEmagazineError(new Error('File lokal tidak ditemukan atau bukan PDF.'), 'NOT_A_PDF', 422);
      }
      const buffer = await response.arrayBuffer();
      if (!buffer || buffer.byteLength < 5) {
        throw classifyEmagazineError(new Error('File PDF lokal kosong atau rusak.'), 'NOT_A_PDF', 422);
      }
      const loadingTask = pdfjsLib.getDocument({
        data: new Uint8Array(buffer),
        disableFontFace: false,
        useSystemFonts: true
      });
      const pdfDoc = await loadingTask.promise;
      options.onProgress?.(100);
      return { loadingTask, pdfDoc };
    }
  }

  // Reconcile Drive File ID & resourceKey from pdfUrl when needed
  let effectiveOptions = options;
  if (options.pdfUrl) {
    const parsedFromUrl = parseGoogleDrivePdfUrl(options.pdfUrl);
    if (parsedFromUrl.ok) {
      const nextFileId = DRIVE_FILE_ID_RE.test(options.fileId)
        ? options.fileId
        : parsedFromUrl.data.fileId;
      const nextRk = options.resourceKey || parsedFromUrl.data.resourceKey;
      if (nextFileId !== options.fileId || nextRk !== options.resourceKey) {
        effectiveOptions = {
          ...options,
          fileId: nextFileId,
          resourceKey: nextRk
        };
      }
    }
  }

  // 1. Lightweight 64KB metadata probe to decide between direct download (<3.2MB) or 512KB Range streaming
  const probe = await probeDrivePdfMeta(effectiveOptions);
  if (probe.ok === false && probe.definitiveError) {
    throw probe.definitiveError;
  }

  if (probe.ok && probe.meta.acceptsRanges && probe.meta.size > SERVERLESS_DIRECT_MAX_BYTES) {
    const transport = new DrivePdfRangeTransport(probe.meta, effectiveOptions.signal, effectiveOptions.onProgress);
    const rangeTask = pdfjsLib.getDocument({
      range: transport,
      rangeChunkSize: RANGE_CHUNK_SIZE,
      disableAutoFetch: true,
      disableStream: true,
      disableFontFace: false,
      useSystemFonts: true
    });
    try {
      const pdfDoc = await rangeTask.promise;
      effectiveOptions.onProgress?.(100);
      return { loadingTask: rangeTask, pdfDoc };
    } catch (rangeErr: any) {
      await rangeTask.destroy().catch(() => {});
      if (effectiveOptions.signal?.aborted || rangeErr?.name === 'AbortError') {
        throw rangeErr;
      }
    }
  }

  try {
    const pdfBytes = await fetchDrivePdfBytes(effectiveOptions);
    const loadingTask = pdfjsLib.getDocument({
      data: pdfBytes,
      disableFontFace: false,
      useSystemFonts: true
    });
    const pdfDoc = await loadingTask.promise;
    effectiveOptions.onProgress?.(100);
    return { loadingTask, pdfDoc };
  } catch (primaryErr: any) {
    if (effectiveOptions.signal?.aborted || primaryErr?.name === 'AbortError') {
      throw primaryErr;
    }

    const code = String(primaryErr?.code || '');
    if (
      code === 'DRIVE_PERMISSION_DENIED' ||
      code === 'UNPUBLISHED_ACCESS' ||
      code === 'GOOGLE_DOC_NOT_PDF' ||
      code === 'DRIVE_INVALID_LINK' ||
      code === 'NOT_A_PDF'
    ) {
      throw primaryErr;
    }

    if (probe.ok && probe.meta.acceptsRanges && probe.meta.size > 0) {
      const transport = new DrivePdfRangeTransport(probe.meta, effectiveOptions.signal, effectiveOptions.onProgress);
      const fallbackTask = pdfjsLib.getDocument({
        range: transport,
        rangeChunkSize: RANGE_CHUNK_SIZE,
        disableAutoFetch: true,
        disableStream: true,
        disableFontFace: false,
        useSystemFonts: true
      });
      try {
        const pdfDoc = await fallbackTask.promise;
        effectiveOptions.onProgress?.(100);
        return { loadingTask: fallbackTask, pdfDoc };
      } catch {
        await fallbackTask.destroy().catch(() => {});
      }
    }

    throw primaryErr;
  }
}

export interface InspectedDrivePdfResult {
  fileId: string;
  resourceKey?: string;
  normalizedUrl: string;
  totalPages: number;
  coverDataUrl: string;
  aspectRatio: number;
}

/**
 * Validates Google Drive PDF accessibility, extracts total pages,
 * and renders PDF page 1 cleanly as compressed cover image preserving exact aspect ratio.
 */
export async function inspectAndExtractDrivePdfCover(
  driveUrl: string,
  options: { sessionToken?: string | null; signal?: AbortSignal } = {}
): Promise<InspectedDrivePdfResult> {
  const parsed = parseEmagazinePdfSource(driveUrl);
  if (parsed.ok === false) {
    throw parsed.error;
  }

  const canvas = document.createElement('canvas');
  let loadingTask: pdfjsLib.PDFDocumentLoadingTask | null = null;
  let pdfDoc: pdfjsLib.PDFDocumentProxy | null = null;

  try {
    const opened = await openDrivePdfDocument({
      fileId: parsed.data.fileId,
      pdfUrl: parsed.data.normalizedUrl,
      resourceKey: parsed.data.resourceKey,
      preview: true,
      sessionToken: options.sessionToken,
      signal: options.signal
    });
    loadingTask = opened.loadingTask;
    pdfDoc = opened.pdfDoc;

    const totalPages = Math.max(1, Number(pdfDoc.numPages || 1));
    const page1 = await pdfDoc.getPage(1);

    const baseViewport = page1.getViewport({ scale: 1 });
    const aspectRatio = baseViewport.width > 0 && baseViewport.height > 0
      ? Number((baseViewport.width / baseViewport.height).toFixed(4))
      : 0.707;

    const targetWidth = 420;
    const scale = Math.min(2.0, Math.max(0.4, targetWidth / Math.max(1, baseViewport.width)));
    const viewport = page1.getViewport({ scale });

    canvas.width = Math.max(1, Math.floor(viewport.width));
    canvas.height = Math.max(1, Math.floor(viewport.height));

    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw classifyEmagazineError(new Error('Gagal membuat kanvas pratinjau sampul PDF.'));
    }

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    await page1.render({
      canvasContext: ctx,
      viewport,
      canvas
    }).promise;

    page1.cleanup();

    let coverDataUrl = canvas.toDataURL('image/webp', 0.8);
    if (!coverDataUrl.startsWith('data:image/webp') || coverDataUrl.length > 180_000) {
      coverDataUrl = canvas.toDataURL('image/jpeg', 0.78);
    }
    if (coverDataUrl.length > 180_000) {
      coverDataUrl = canvas.toDataURL('image/jpeg', 0.64);
    }

    return {
      fileId: parsed.data.fileId,
      resourceKey: parsed.data.resourceKey,
      normalizedUrl: parsed.data.normalizedUrl,
      totalPages,
      coverDataUrl,
      aspectRatio
    };
  } catch (err) {
    if ((err as EMagazineFriendlyError)?.code && (err as EMagazineFriendlyError)?.title) {
      throw err;
    }
    throw classifyEmagazineError(err);
  } finally {
    canvas.width = 0;
    canvas.height = 0;
    if (pdfDoc) {
      await pdfDoc.cleanup().catch(() => {});
    }
    if (loadingTask) {
      await loadingTask.destroy().catch(() => {});
    }
  }
}

export function isUsableCoverUrl(raw?: string | null): boolean {
  const value = String(raw || '').trim();
  if (!value) return false;
  if (value.includes('[truncated-local-cache]')) return false;
  if (value.startsWith('data:image/')) {
    return value.includes(';base64,') && value.length > 100;
  }
  return value.startsWith('https://') || value.startsWith('http://') || value.startsWith('/');
}

export function buildEmagazineCoverCandidates(magazine: {
  cover_url?: string;
  google_drive_file_id?: string;
  google_drive_url?: string;
  resource_key?: string;
}): string[] {
  const candidates: string[] = [];
  const pushUnique = (url?: string) => {
    const clean = String(url || '').trim();
    if (clean && !candidates.includes(clean)) {
      candidates.push(clean);
    }
  };

  if (isUsableCoverUrl(magazine.cover_url)) {
    pushUnique(magazine.cover_url);
  }

  let fileId = String(magazine.google_drive_file_id || '').trim();
  let resourceKey = magazine.resource_key ? String(magazine.resource_key).trim() : undefined;

  if ((!fileId || fileId.startsWith('local-')) && magazine.google_drive_url) {
    const parsed = parseEmagazinePdfSource(magazine.google_drive_url);
    if (parsed.ok && !parsed.data.fileId.startsWith('local-')) {
      fileId = parsed.data.fileId;
      resourceKey = resourceKey || parsed.data.resourceKey;
    }
  }

  const isDriveId = Boolean(fileId) && !fileId.startsWith('local-') && /^[a-zA-Z0-9_-]{10,120}$/.test(fileId);
  if (isDriveId) {
    const encId = encodeURIComponent(fileId);
    const rkQuery = resourceKey ? `&rk=${encodeURIComponent(resourceKey)}` : '';
    const rkDrive = resourceKey ? `&resourcekey=${encodeURIComponent(resourceKey)}` : '';
    pushUnique(`/api/emagazine/cover?fileId=${encId}${rkQuery}&w=720`);
    pushUnique(`https://drive.google.com/thumbnail?id=${encId}&sz=w800${rkDrive}`);
    pushUnique(`https://lh3.googleusercontent.com/d/${encId}=w800`);
  }

  return candidates;
}

export function buildEmagazineShareLink(magazine: { id: string }): string {
  const origin =
    typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin.replace(/\/+$/, '')
      : 'https://satuhw.com';
  return `${origin}/e-majalah?id=${encodeURIComponent(magazine.id)}`;
}

export function buildEmagazineWhatsappUrl(magazine: {
  id: string;
  title: string;
  total_pages?: number;
}): string {
  const shareLink = buildEmagazineShareLink(magazine);
  const pageInfo =
    magazine.total_pages && magazine.total_pages > 0 ? ` (${magazine.total_pages} Halaman)` : '';
  const message = [
    `📖 *E-Majalah Hizbul Wathan*`,
    `*${magazine.title}*${pageInfo}`,
    ``,
    `Baca dalam tampilan flipbook interaktif di SATU HW Jateng:`,
    shareLink
  ].join('\n');
  return `https://wa.me/?text=${encodeURIComponent(message)}`;
}

export function formatMagazineDate(iso?: string): string {
  if (!iso) return '-';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '-';
  return d.toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric'
  });
}
