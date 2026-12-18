import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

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

  const rkRaw = (parsed.searchParams.get('resourcekey') || '').trim();
  const resourceKey = rkRaw && RESOURCE_KEY_RE.test(rkRaw) ? rkRaw : undefined;

  let fileId = '';
  const queryId = (parsed.searchParams.get('id') || '').trim();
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
      disableFontFace: false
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
        disableFontFace: false
      });
      const pdfDoc = await loadingTask.promise;
      options.onProgress?.(100);
      return { loadingTask, pdfDoc };
    }
  }

  try {
    const pdfBytes = await fetchDrivePdfBytes(options);
    const loadingTask = pdfjsLib.getDocument({
      data: pdfBytes,
      disableFontFace: false
    });
    const pdfDoc = await loadingTask.promise;
    options.onProgress?.(100);
    return { loadingTask, pdfDoc };
  } catch (primaryErr: any) {
    if (options.signal?.aborted || primaryErr?.name === 'AbortError') {
      throw primaryErr;
    }

    const code = String(primaryErr?.code || '');
    // Do not retry Range streaming if Google Drive explicitly says file is private, unpublished, missing, invalid link, or non-PDF
    if (
      code === 'DRIVE_PERMISSION_DENIED' ||
      code === 'UNPUBLISHED_ACCESS' ||
      code === 'GOOGLE_DOC_NOT_PDF' ||
      code === 'DRIVE_INVALID_LINK' ||
      code === 'NOT_A_PDF'
    ) {
      throw primaryErr;
    }

    // Fallback to HTTP Range streaming via proxy (handles large PDFs > 4.5MB cleanly on serverless hosts)
    const httpHeaders: Record<string, string> = {};
    if (options.sessionToken) {
      httpHeaders.Authorization = `Bearer ${options.sessionToken}`;
    }
    const rangeCandidates = [
      buildEmagazineProxyUrl(options),
      buildDrivePdfFallbackUrl(options)
    ];

    for (const rangeUrl of rangeCandidates) {
      const rangeTask = pdfjsLib.getDocument({
        url: rangeUrl,
        httpHeaders,
        rangeChunkSize: 262144,
        disableAutoFetch: true,
        disableStream: true,
        disableFontFace: false
      });
      attachLoadingProgress(rangeTask, options.onProgress);
      try {
        const pdfDoc = await rangeTask.promise;
        options.onProgress?.(100);
        return { loadingTask: rangeTask, pdfDoc };
      } catch {
        await rangeTask.destroy().catch(() => {});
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

    const targetWidth = 520;
    const scale = Math.min(2.2, Math.max(0.4, targetWidth / Math.max(1, baseViewport.width)));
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

    let coverDataUrl = canvas.toDataURL('image/webp', 0.84);
    if (!coverDataUrl.startsWith('data:image/webp') || coverDataUrl.length > 420_000) {
      coverDataUrl = canvas.toDataURL('image/jpeg', 0.82);
    }
    if (coverDataUrl.length > 420_000) {
      coverDataUrl = canvas.toDataURL('image/jpeg', 0.68);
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
