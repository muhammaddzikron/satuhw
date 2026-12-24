import { Article, ArticleStatus } from '../types';
import { safeStorageSet } from '../utils/safeStorage';
import { fetchSheetsApi, IS_API_VALID, postSheetsApi, updateApiUrlFromStorage } from '../utils/sheetsClient';
import { compressImageFileToBase64 } from '../utils/imageUploadUtils';
import {
  generateArticleExcerpt,
  generateArticleSlug,
  isArticleThumbnailInDrive,
  isSafeHttpUrl,
  resolveArticleImageUrl,
  sanitizeArticleHtml
} from '../utils/articleUtils';

const ARTICLES_STORAGE_KEY = 'satuhw_articles_cache_v1';
const VIEWED_STORAGE_KEY = 'satuhw_viewed_articles_v1';
const REVIEWED_DRAFTS_STORAGE_KEY = 'satuhw_reviewed_kwarda_drafts_v1';
const VIEW_DEDUP_WINDOW_MS = 6 * 60 * 60 * 1000; // 6 hours per browser/session without storing PII
const ALLOWED_UPLOAD_MIMES = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp']);
const MAX_UPLOAD_BYTES = 5 * 1024 * 1024; // 5 MB

function readReviewedDraftIds(): Set<string> {
  try {
    const raw = localStorage.getItem(REVIEWED_DRAFTS_STORAGE_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? new Set(parsed.map((v) => String(v))) : new Set();
  } catch {
    return new Set();
  }
}

function markReviewedDraftId(id: string, isExplicitDraft: boolean) {
  try {
    const ids = readReviewedDraftIds();
    if (isExplicitDraft) ids.add(id);
    else ids.delete(id);
    safeStorageSet(REVIEWED_DRAFTS_STORAGE_KEY, Array.from(ids));
  } catch {
    // Ignore storage quota issues
  }
}

export function isKwardaSubmittedArticle(article: Pick<Article, 'id' | 'created_by'>): boolean {
  const id = String(article?.id || '').trim().toLowerCase();
  const createdBy = String(article?.created_by || '').trim();
  return id.startsWith('kwarda-art-') || /^Kiriman\s+(Kwarda|Qabilah)/i.test(createdBy);
}

let memoryArticles: Article[] | null = null;
let memoryFetchedAt = 0;
let memoryIncludesAll = false;
const CACHE_TTL_MS = 20000;

function emitArticlesUpdated() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event('articles_updated'));
  }
}

export function clearArticlesCache() {
  memoryArticles = null;
  memoryFetchedAt = 0;
  memoryIncludesAll = false;
}

function readLocalArticles(): Article[] {
  try {
    const raw = localStorage.getItem(ARTICLES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.map(normalizeArticleRecord).filter((a) => Boolean(a.id && a.judul)) : [];
  } catch {
    return [];
  }
}

function writeLocalArticles(articles: Article[]) {
  try {
    safeStorageSet(ARTICLES_STORAGE_KEY, articles);
  } catch {
    // Ignore storage quota issues
  }
}

export function normalizeArticleRecord(raw: any): Article {
  const id = String(raw?.id || '').trim();
  const rawStatus = String(raw?.status || 'draft').trim().toLowerCase();
  const createdBy = String(raw?.created_by || raw?.createdBy || 'Redaksi SATU HW').trim();
  const tanggalPublikasi = String(raw?.tanggal_publikasi || raw?.tanggalPublikasi || raw?.publishedAt || '').trim();
  const reviewedDraftIds = typeof window !== 'undefined' ? readReviewedDraftIds() : new Set<string>();
  const isLegacyPendingKwarda =
    rawStatus === 'draft' &&
    !tanggalPublikasi &&
    !reviewedDraftIds.has(id) &&
    (id.toLowerCase().startsWith('kwarda-art-') || /^Kiriman\s+(Kwarda|Qabilah)/i.test(createdBy));

  const status: ArticleStatus =
    rawStatus === 'published' || rawStatus === 'publish' || rawStatus === 'publikasi'
      ? 'published'
      : rawStatus === 'pending_review' || rawStatus === 'pending' || rawStatus === 'menunggu_review' || isLegacyPendingKwarda
        ? 'pending_review'
        : rawStatus === 'archived' || rawStatus === 'arsip'
          ? 'archived'
          : 'draft';

  const judul = String(raw?.judul || raw?.title || '').trim();
  const slug = String(raw?.slug || '').trim() || generateArticleSlug(judul);
  const isi = String(raw?.isi_artikel ?? raw?.isiArtikel ?? raw?.content ?? '');
  const cuplikan = String(raw?.cuplikan || raw?.excerpt || '').trim() || generateArticleExcerpt(isi, 175);
  const rawThumb = String(raw?.thumbnail_url || raw?.thumbnailUrl || raw?.thumbnail || '').trim();
  const thumbnailUrl = resolveArticleImageUrl(rawThumb);
  const metaImg = resolveArticleImageUrl(raw?.meta_image || raw?.metaImage) || thumbnailUrl;
  const views = Math.max(0, Math.floor(Number(raw?.total_views ?? raw?.totalViews ?? raw?.views ?? 0) || 0));

  return {
    id,
    judul,
    slug,
    cuplikan,
    isi_artikel: isi,
    thumbnail_url: thumbnailUrl,
    thumbnail_drive_id: String(raw?.thumbnail_drive_id || raw?.thumbnailDriveId || '').trim(),
    status,
    tanggal_dibuat: String(raw?.tanggal_dibuat || raw?.tanggalDibuat || raw?.createdAt || '').trim(),
    tanggal_diperbarui: String(raw?.tanggal_diperbarui || raw?.tanggalDiperbarui || raw?.updatedAt || '').trim(),
    tanggal_publikasi: tanggalPublikasi,
    total_views: views,
    meta_title: String(raw?.meta_title || raw?.metaTitle || judul).trim(),
    meta_description: String(raw?.meta_description || raw?.metaDescription || cuplikan).trim(),
    meta_image: metaImg,
    created_by: createdBy
  };
}

function sortArticlesNewest(list: Article[]): Article[] {
  return [...list].sort((a, b) => {
    const da = new Date(a.tanggal_publikasi || a.tanggal_dibuat || 0).getTime() || 0;
    const db = new Date(b.tanggal_publikasi || b.tanggal_dibuat || 0).getTime() || 0;
    return db - da;
  });
}

export interface UploadArticleImageResult {
  url: string;
  fileId: string;
  previewUrl: string;
}

export const articleService = {
  /**
   * Fetches all articles from Spreadsheet (ARTIKEL_BERITA) when API is configured,
   * falling back cleanly to local cache when offline or before Apps Script URL is set.
   */
  async getAllArticles(options: { includeAll?: boolean; forceRefresh?: boolean } = {}): Promise<Article[]> {
    const includeAll = Boolean(options.includeAll);
    const forceRefresh = Boolean(options.forceRefresh);
    const now = Date.now();

    if (
      !forceRefresh &&
      memoryArticles &&
      now - memoryFetchedAt < CACHE_TTL_MS &&
      (!includeAll || memoryIncludesAll)
    ) {
      const list = includeAll ? memoryArticles : memoryArticles.filter((a) => a.status === 'published');
      return sortArticlesNewest(list);
    }

    updateApiUrlFromStorage();
    let fetched: Article[] | null = null;

    if (IS_API_VALID) {
      const res = await fetchSheetsApi(
        'getArticles',
        { includeAll: includeAll ? 'true' : 'false' },
        15000
      );
      if (Array.isArray(res)) {
        fetched = sortArticlesNewest(res.map(normalizeArticleRecord).filter((a) => Boolean(a.id && a.judul)));
      }
    }

    if (fetched !== null) {
      if (includeAll) {
        memoryArticles = fetched;
        memoryIncludesAll = true;
        memoryFetchedAt = Date.now();
        writeLocalArticles(fetched);
      } else {
        // Merge published list into local cache without wiping local drafts when offline
        const existingLocal = readLocalArticles();
        const byId = new Map<string, Article>();
        existingLocal.filter((a) => a.status !== 'published').forEach((a) => byId.set(a.id, a));
        fetched.forEach((a) => byId.set(a.id, a));
        const merged = sortArticlesNewest(Array.from(byId.values()));
        memoryArticles = fetched;
        memoryIncludesAll = false;
        memoryFetchedAt = Date.now();
        writeLocalArticles(merged);
      }
      return includeAll ? fetched : fetched.filter((a) => a.status === 'published');
    }

    const local = sortArticlesNewest(readLocalArticles());
    memoryArticles = local;
    memoryIncludesAll = true;
    memoryFetchedAt = Date.now();
    return includeAll ? local : local.filter((a) => a.status === 'published');
  },

  async getPublishedArticles(forceRefresh = false): Promise<Article[]> {
    return this.getAllArticles({ includeAll: false, forceRefresh });
  },

  async getAdminArticles(forceRefresh = false): Promise<Article[]> {
    return this.getAllArticles({ includeAll: true, forceRefresh });
  },

  async getArticleBySlug(
    slug: string,
    options: { allowDraft?: boolean; forceRefresh?: boolean } = {}
  ): Promise<Article | null> {
    const cleanSlug = (slug || '').trim().toLowerCase();
    if (!cleanSlug) return null;
    const allowDraft = Boolean(options.allowDraft);

    updateApiUrlFromStorage();
    if (IS_API_VALID) {
      const res = await fetchSheetsApi(
        'getArticleBySlug',
        { slug: cleanSlug, includeDrafts: allowDraft ? 'true' : 'false' },
        12000
      );
      if (res && typeof res === 'object' && !Array.isArray(res) && res.id && res.judul) {
        const normalized = normalizeArticleRecord(res);
        if (!allowDraft && normalized.status !== 'published') return null;
        return normalized;
      }
    }

    const all = await this.getAllArticles({ includeAll: allowDraft, forceRefresh: options.forceRefresh });
    const found = all.find(
      (a) => a.slug.toLowerCase() === cleanSlug || a.id.toLowerCase() === cleanSlug
    );
    if (!found) return null;
    if (!allowDraft && found.status !== 'published') return null;
    return found;
  },

  /**
   * Validates file type (JPG, JPEG, PNG, WEBP) and size (max 5MB), compresses cleanly,
   * and uploads to Google Drive inside SATU_HW/ARTIKEL_BERITA/THUMBNAIL or GAMBAR_ARTIKEL.
   */
  async uploadArticleImage(
    file: File,
    category: 'thumbnail' | 'content' = 'thumbnail',
    nameHint?: string
  ): Promise<UploadArticleImageResult> {
    if (!file) throw new Error('File gambar tidak ditemukan.');

    const extMatch = /\.(jpe?g|png|webp)$/i.test(file.name);
    if (!ALLOWED_UPLOAD_MIMES.has(file.type.toLowerCase()) && !extMatch) {
      throw new Error('Format gambar harus JPG, JPEG, PNG, atau WEBP.');
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      throw new Error('Ukuran gambar maksimal 5MB.');
    }

    updateApiUrlFromStorage();
    if (!IS_API_VALID) {
      throw new Error('Google Spreadsheet/Drive Web App URL belum dikonfigurasi. Gunakan URL gambar eksternal atau atur URL Apps Script di Pengaturan.');
    }

    const compressedBase64 = await compressImageFileToBase64(file, {
      maxDim: category === 'thumbnail' ? 1280 : 1100,
      quality: 0.84,
      preservePng: file.type === 'image/png',
      maxSizeMb: 5
    });

    const res = await postSheetsApi(
      {
        action: 'uploadArticleImage',
        imageData: compressedBase64,
        category,
        fileName: file.name,
        nameHint: nameHint || file.name
      },
      45000
    );

    const url = String(res?.previewUrl || res?.url || res?.driveUrl || '').trim();
    const fileId = String(res?.fileId || '').trim();

    if (!url || !url.startsWith('http')) {
      throw new Error(res?.message || 'Gagal mengunggah gambar ke Google Drive. Pastikan Code.gs terbaru sudah di-deploy.');
    }

    return {
      url,
      fileId,
      previewUrl: url
    };
  },

  /**
   * Downloads an external thumbnail URL using a browser-first + proxy fallback chain:
   * 1) Browser direct CORS fetch on www/apex/same-origin variants (with cache: 'no-store' to avoid opaque <img> cache poisoning, skipping 308 apex redirects that drop CORS headers),
   * 2) Browser HTMLImageElement (crossOrigin='anonymous') -> canvas export,
   * 3) Same-origin SSRF-safe server proxy (/api/article-image-proxy),
   * 4) Public image proxies (images.weserv.nl / wsrv.nl),
   * 5) Google Apps Script UrlFetchApp fallback (if deployed).
   * Then compresses cleanly to JPEG/PNG/WEBP <= 5MB and uploads to Google Drive (SATU_HW/ARTIKEL_BERITA/THUMBNAIL).
   */
  async migrateThumbnailUrlToDrive(
    rawImageUrl: string,
    nameHint?: string,
    options?: {
      mirrorOrigin?: string;
    }
  ): Promise<UploadArticleImageResult> {
    const cleanUrl = String(rawImageUrl || '').trim();
    if (!cleanUrl) {
      throw new Error('URL thumbnail kosong.');
    }

    updateApiUrlFromStorage();
    if (!IS_API_VALID) {
      throw new Error(
        'URL Google Spreadsheet/Drive Web App belum dikonfigurasi. Atur URL Apps Script terlebih dahulu di Pengaturan.'
      );
    }

    const cleanHint = (nameHint || 'artikel')
      .replace(/[^a-zA-Z0-9_-]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 40) || 'artikel';

    const normalizeBlobToDataUrl = async (blob: Blob): Promise<{ dataUrl: string; fileName: string }> => {
      const rawType = (blob.type || '').toLowerCase().split(';')[0].trim();
      const isPng = rawType === 'image/png';
      const isWebp = rawType === 'image/webp';
      const ext = isPng ? '.png' : isWebp ? '.webp' : '.jpg';
      const safeType = isPng ? 'image/png' : isWebp ? 'image/webp' : 'image/jpeg';

      // Wrap as File so compressImageFileToBase64 resizes cleanly (max 1280px) and converts GIF/AVIF/BMP -> JPEG
      const tempFile = new File([blob], `${cleanHint}${ext}`, {
        type: rawType.startsWith('image/') && rawType !== 'image/svg+xml' ? rawType : safeType
      });

      let base64Data = await compressImageFileToBase64(tempFile, {
        maxDim: 1280,
        quality: 0.84,
        preservePng: isPng,
        maxSizeMb: 10
      });

      // Guarantee MIME accepted by Apps Script (jpeg/png/webp only)
      const mimeOut = (base64Data.split(';base64,')[0].split(':')[1] || '').toLowerCase();
      if (!ALLOWED_UPLOAD_MIMES.has(mimeOut)) {
        base64Data = await new Promise<string>((resolve, reject) => {
          const img = new Image();
          img.onload = () => {
            const maxDim = 1280;
            let w = img.naturalWidth || img.width || maxDim;
            let h = img.naturalHeight || img.height || maxDim;
            if (w > maxDim || h > maxDim) {
              if (w >= h) {
                h = Math.max(1, Math.round((h * maxDim) / w));
                w = maxDim;
              } else {
                w = Math.max(1, Math.round((w * maxDim) / h));
                h = maxDim;
              }
            }
            const canvas = document.createElement('canvas');
            canvas.width = w;
            canvas.height = h;
            const ctx = canvas.getContext('2d');
            if (!ctx) {
              reject(new Error('Gagal memproses kanvas gambar.'));
              return;
            }
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(0, 0, w, h);
            ctx.drawImage(img, 0, 0, w, h);
            const encoded = canvas.toDataURL('image/jpeg', 0.84);
            if (encoded.startsWith('data:image/jpeg;base64,')) resolve(encoded);
            else reject(new Error('Gagal mengonversi format gambar ke JPEG.'));
          };
          img.onerror = () => reject(new Error('Gambar tidak dapat dibaca oleh browser.'));
          img.src = base64Data;
        });
      }

      const finalMime = (base64Data.split(';base64,')[0].split(':')[1] || 'image/jpeg').toLowerCase();
      const finalExt = finalMime === 'image/png' ? '.png' : finalMime === 'image/webp' ? '.webp' : '.jpg';
      return { dataUrl: base64Data, fileName: `${cleanHint}${finalExt}` };
    };

    const uploadNormalizedBase64 = async (
      dataUrl: string,
      fileName: string
    ): Promise<UploadArticleImageResult> => {
      const res = await postSheetsApi(
        {
          action: 'uploadArticleImage',
          imageData: dataUrl,
          category: 'thumbnail',
          fileName,
          nameHint: nameHint || fileName
        },
        45000
      );

      const url = String(res?.previewUrl || res?.url || res?.driveUrl || '').trim();
      const fileId = String(res?.fileId || '').trim();
      if (!url || !url.startsWith('http')) {
        throw new Error(res?.message || 'Respons unggah Google Drive tidak mengembalikan tautan file.');
      }
      return { url, fileId, previewUrl: url };
    };

    // Case 1: Inline base64 thumbnail
    if (cleanUrl.startsWith('data:image/')) {
      const resp = await fetch(cleanUrl);
      const blob = await resp.blob();
      const { dataUrl, fileName } = await normalizeBlobToDataUrl(blob);
      return uploadNormalizedBase64(dataUrl, fileName);
    }

    if (!isSafeHttpUrl(cleanUrl)) {
      throw new Error('URL thumbnail tidak valid (harus diawali http:// atau https://).');
    }

    // Build smart URL variants (handling apex -> www 308 redirects, same-origin, and optional mirror origin)
    const buildDirectVariants = (rawUrl: string): string[] => {
      const variants: string[] = [];
      const addUnique = (u: string) => {
        if (u && !variants.includes(u)) variants.push(u);
      };

      try {
        const parsed = new URL(rawUrl);
        const mirror = String(options?.mirrorOrigin || '').trim().replace(/\/+$/, '');
        if (mirror && isSafeHttpUrl(mirror)) {
          addUnique(`${mirror}${parsed.pathname}${parsed.search}`);
        }

        // If user is currently viewing the same site (with or without www), prefer same-origin relative path first
        if (typeof window !== 'undefined' && window.location?.hostname) {
          const curHost = window.location.hostname.toLowerCase().replace(/^www\./, '');
          const imgHost = parsed.hostname.toLowerCase().replace(/^www\./, '');
          if (curHost && curHost === imgHost) {
            addUnique(`${window.location.origin}${parsed.pathname}${parsed.search}`);
          }
        }

        // Prefer www. variant before apex to avoid 308 redirect without CORS headers (e.g. hwjateng.com -> www.hwjateng.com)
        if (!parsed.hostname.toLowerCase().startsWith('www.') && parsed.hostname.includes('.')) {
          const wwwUrl = new URL(rawUrl);
          wwwUrl.hostname = `www.${parsed.hostname}`;
          addUnique(wwwUrl.toString());
        }

        addUnique(rawUrl);

        if (parsed.hostname.toLowerCase().startsWith('www.')) {
          const apexUrl = new URL(rawUrl);
          apexUrl.hostname = parsed.hostname.replace(/^www\./i, '');
          addUnique(apexUrl.toString());
        }
      } catch {
        addUnique(rawUrl);
      }

      return variants;
    };

    const directVariants = buildDirectVariants(cleanUrl);

    const tryFetchBlob = async (
      fetchUrl: string,
      timeoutMs: number,
      isProxyServer = false
    ): Promise<{ blob: Blob | null; error?: string }> => {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      try {
        const resp = await fetch(fetchUrl, {
          method: 'GET',
          mode: 'cors',
          cache: 'no-store',
          credentials: 'omit',
          signal: controller.signal
        });
        clearTimeout(timer);

        if (!resp.ok) {
          let errText = `HTTP ${resp.status}`;
          if (isProxyServer) {
            try {
              const jsonErr = await resp.json();
              if (jsonErr?.error) errText = String(jsonErr.error);
            } catch {
              // ignore non-JSON
            }
          }
          return { blob: null, error: errText };
        }

        const ct = String(resp.headers.get('content-type') || '').toLowerCase();
        if (ct.includes('text/html') || ct.includes('application/json') || ct.includes('image/svg')) {
          return { blob: null, error: `Respons bukan file gambar (${ct || 'unknown'})` };
        }

        const blob = await resp.blob();
        if (blob.size > 0 && blob.size <= 10 * 1024 * 1024) {
          return { blob };
        }
        return {
          blob: null,
          error: blob.size === 0 ? 'File gambar kosong (0 byte).' : 'Ukuran gambar melebihi 10MB.'
        };
      } catch (err: any) {
        clearTimeout(timer);
        return {
          blob: null,
          error:
            err?.name === 'AbortError'
              ? 'Waktu unduh habis (timeout).'
              : err?.message || 'Gagal mengunduh gambar (CORS/jaringan).'
        };
      }
    };

    const tryCanvasLoad = (imgUrl: string, timeoutMs = 9000): Promise<string | null> => {
      if (typeof window === 'undefined' || typeof document === 'undefined') {
        return Promise.resolve(null);
      }
      return new Promise((resolve) => {
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.referrerPolicy = 'no-referrer';
        const timer = setTimeout(() => {
          img.src = '';
          resolve(null);
        }, timeoutMs);

        img.onload = () => {
          clearTimeout(timer);
          try {
            const maxDim = 1280;
            let w = img.naturalWidth || img.width;
            let h = img.naturalHeight || img.height;
            if (!w || !h) {
              resolve(null);
              return;
            }
            if (w > maxDim || h > maxDim) {
              if (w >= h) {
                h = Math.max(1, Math.round((h * maxDim) / w));
                w = maxDim;
              } else {
                w = Math.max(1, Math.round((w * maxDim) / h));
                h = maxDim;
              }
            }
            const canvas = document.createElement('canvas');
            canvas.width = w;
            canvas.height = h;
            const ctx = canvas.getContext('2d');
            if (!ctx) {
              resolve(null);
              return;
            }
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(0, 0, w, h);
            ctx.drawImage(img, 0, 0, w, h);
            const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
            resolve(dataUrl.startsWith('data:image/jpeg;base64,') ? dataUrl : null);
          } catch {
            // Tainted canvas (no ACAO header from remote host)
            resolve(null);
          }
        };

        img.onerror = () => {
          clearTimeout(timer);
          resolve(null);
        };

        // Append cache-buster so Chrome doesn't reuse a cached no-cors <img> response
        const sep = imgUrl.includes('?') ? '&' : '?';
        img.src = `${imgUrl}${sep}_cors_cb=${Date.now()}`;
      });
    };

    let downloadedBlob: Blob | null = null;
    let originError = '';
    let browserCorsBlocked = false;

    // Stage 1: Direct browser CORS fetch (uses user's real browser IP — bypasses Vercel/Cloudflare datacenter firewall!)
    for (const variantUrl of directVariants) {
      const res = await tryFetchBlob(variantUrl, 10000, false);
      if (res.blob) {
        downloadedBlob = res.blob;
        break;
      }
      if (res.error && /failed to fetch|cors|network/i.test(res.error)) {
        browserCorsBlocked = true;
      }
    }

    // Stage 2: Browser <img> crossOrigin="anonymous" -> canvas export
    if (!downloadedBlob) {
      for (const variantUrl of directVariants) {
        const canvasDataUrl = await tryCanvasLoad(variantUrl, 8000);
        if (canvasDataUrl) {
          return uploadNormalizedBase64(canvasDataUrl, `${cleanHint}.jpg`);
        }
      }
    }

    // Stage 3: Same-origin SSRF-safe server proxy (/api/article-image-proxy)
    if (!downloadedBlob) {
      const proxyTargets = directVariants.slice(0, 2);
      for (const targetUrl of proxyTargets) {
        const res = await tryFetchBlob(
          `/api/article-image-proxy?url=${encodeURIComponent(targetUrl)}`,
          15000,
          true
        );
        if (res.blob) {
          downloadedBlob = res.blob;
          break;
        }
        if (res.error && !originError) {
          originError = res.error;
        }
      }
    }

    // Stage 4: Public image proxies (weserv / wsrv)
    if (!downloadedBlob) {
      const primaryUrl = directVariants[0] || cleanUrl;
      const strippedProto = primaryUrl.replace(/^https?:\/\//i, '');
      const publicProxies = [
        `https://images.weserv.nl/?url=${encodeURIComponent(strippedProto)}&output=jpg&q=85`,
        `https://wsrv.nl/?url=${encodeURIComponent(primaryUrl)}&output=jpg&q=85`
      ];
      for (const proxyUrl of publicProxies) {
        const res = await tryFetchBlob(proxyUrl, 10000, false);
        if (res.blob) {
          downloadedBlob = res.blob;
          break;
        }
      }
    }

    if (downloadedBlob) {
      const { dataUrl, fileName } = await normalizeBlobToDataUrl(downloadedBlob);
      return uploadNormalizedBase64(dataUrl, fileName);
    }

    // Stage 5: Final fallback via Google Apps Script UrlFetchApp (if latest Code.gs is deployed)
    try {
      const primaryUrl = directVariants[0] || cleanUrl;
      const gasRes = await postSheetsApi(
        {
          action: 'uploadArticleImageFromUrl',
          imageUrl: primaryUrl,
          category: 'thumbnail',
          nameHint: nameHint || cleanHint
        },
        45000
      );
      const url = String(gasRes?.previewUrl || gasRes?.url || gasRes?.driveUrl || '').trim();
      const fileId = String(gasRes?.fileId || '').trim();
      if (url && url.startsWith('http')) {
        return { url, fileId, previewUrl: url };
      }
    } catch {
      // Ignore if GAS doesn't yet have uploadArticleImageFromUrl deployed
    }

    if (originError && /403|firewall/i.test(originError)) {
      throw new Error(
        `${originError}${browserCorsBlocked ? ' & diblokir CORS browser' : ''}. Gunakan "Upload Folder/File" atau "Upload Manual".`
      );
    }

    throw new Error(
      originError ||
        (browserCorsBlocked
          ? 'Server gambar memblokir akses CORS/unduhan otomatis. Gunakan "Upload Folder/File" atau "Upload Manual".'
          : 'Gambar thumbnail tidak dapat diunduh dari server asalnya.')
    );
  },

  /**
   * Migrates a single article's external thumbnail into Google Drive and saves the updated
   * thumbnail_url, thumbnail_drive_id, and meta_image back to ARTIKEL_BERITA sheet.
   */
  async migrateArticleThumbnailToDrive(
    article: Article,
    options?: {
      dedupCache?: Map<string, UploadArticleImageResult>;
      reuseIdenticalUrl?: boolean;
      mirrorOrigin?: string;
    }
  ): Promise<{
    article: Article;
    driveResult: UploadArticleImageResult;
    synced: boolean;
    reusedCache: boolean;
  }> {
    const rawThumb = String(article.thumbnail_url || '').trim();
    if (!rawThumb) {
      throw new Error('Artikel ini tidak memiliki thumbnail.');
    }
    if (isArticleThumbnailInDrive(rawThumb, article.thumbnail_drive_id)) {
      throw new Error('Thumbnail artikel ini sudah tersimpan di Google Drive.');
    }

    const cacheKey = `${options?.mirrorOrigin || ''}|${rawThumb.trim()}`;
    const shouldReuse = Boolean(options?.reuseIdenticalUrl && options?.dedupCache);
    let driveResult: UploadArticleImageResult;
    let reusedCache = false;

    if (shouldReuse && options!.dedupCache!.has(cacheKey)) {
      driveResult = options!.dedupCache!.get(cacheKey)!;
      reusedCache = true;
    } else {
      driveResult = await this.migrateThumbnailUrlToDrive(rawThumb, article.slug || article.judul, {
        mirrorOrigin: options?.mirrorOrigin
      });
      if (options?.dedupCache) {
        options.dedupCache.set(cacheKey, driveResult);
      }
    }

    const currentMetaImg = String(article.meta_image || '').trim();
    const shouldUpdateMeta =
      !currentMetaImg ||
      currentMetaImg === rawThumb ||
      !isArticleThumbnailInDrive(currentMetaImg, null);

    const { article: savedArticle, synced } = await this.saveArticle({
      ...article,
      thumbnail_url: driveResult.url,
      thumbnail_drive_id: driveResult.fileId,
      meta_image: shouldUpdateMeta ? driveResult.url : currentMetaImg
    });

    return {
      article: savedArticle,
      driveResult,
      synced,
      reusedCache
    };
  },

  /**
   * Uploads a local image File directly to Google Drive and updates the article's thumbnail & meta_image
   * in Google Spreadsheet (used by Manual Upload & Batch Folder Auto-Match tools).
   */
  async uploadArticleThumbnailFileAndSave(
    article: Article,
    file: File
  ): Promise<{
    article: Article;
    driveResult: UploadArticleImageResult;
    synced: boolean;
  }> {
    const driveResult = await this.uploadArticleImage(file, 'thumbnail', article.slug || article.judul || file.name);
    const rawThumb = String(article.thumbnail_url || '').trim();
    const currentMetaImg = String(article.meta_image || '').trim();
    const shouldUpdateMeta =
      !currentMetaImg ||
      currentMetaImg === rawThumb ||
      !isArticleThumbnailInDrive(currentMetaImg, null);

    const { article: savedArticle, synced } = await this.saveArticle({
      ...article,
      thumbnail_url: driveResult.url,
      thumbnail_drive_id: driveResult.fileId,
      meta_image: shouldUpdateMeta ? driveResult.url : currentMetaImg
    });

    return {
      article: savedArticle,
      driveResult,
      synced
    };
  },

  /**
   * Saves (creates or updates by permanent ID) an article and syncs realtime to ARTIKEL_BERITA sheet.
   */
  async saveArticle(input: Partial<Article>): Promise<{ article: Article; synced: boolean }> {
    const judul = String(input.judul || '').trim();
    if (!judul) {
      throw new Error('Judul artikel wajib diisi.');
    }

    const sanitizedHtml = sanitizeArticleHtml(input.isi_artikel || '');
    const nowIso = new Date().toISOString();
    const status: ArticleStatus =
      input.status === 'published' || input.status === 'archived' || input.status === 'pending_review'
        ? input.status
        : 'draft';

    const existingList =
      memoryArticles && memoryIncludesAll ? memoryArticles : readLocalArticles();
    const existing = input.id ? existingList.find((a) => a.id === input.id) : undefined;
    const resolvedId = existing?.id || input.id || `art-${Date.now()}-${Math.floor(Math.random() * 10000)}`;

    // Track explicit Admin draft decisions so legacy GAS fallback won't revert them to pending_review
    if (status === 'draft') {
      markReviewedDraftId(resolvedId, true);
    } else if (status === 'pending_review') {
      markReviewedDraftId(resolvedId, false);
    }

    const baseSlug = generateArticleSlug(input.slug || judul) || `artikel-${Date.now()}`;
    let uniqueSlug = baseSlug;
    let counter = 2;
    while (existingList.some((a) => a.id !== resolvedId && a.slug.toLowerCase() === uniqueSlug.toLowerCase())) {
      uniqueSlug = `${baseSlug}-${counter}`;
      counter++;
    }

    const cuplikan = String(input.cuplikan || '').trim() || generateArticleExcerpt(sanitizedHtml, 175);
    const thumbUrl = resolveArticleImageUrl(input.thumbnail_url || '');
    const metaTitle = String(input.meta_title || '').trim() || judul;
    const metaDesc = String(input.meta_description || '').trim() || cuplikan;
    const metaImage = resolveArticleImageUrl(input.meta_image || '') || thumbUrl;
    const resolvedCreatedAt =
      String(existing?.tanggal_dibuat || '').trim() ||
      String(input.tanggal_dibuat || '').trim() ||
      nowIso;
    const tanggalPublikasi =
      status === 'pending_review'
        ? ''
        : String(input.tanggal_publikasi || '').trim() ||
          (status === 'published'
            ? (existing?.tanggal_publikasi || String(input.tanggal_dibuat || '').trim() || nowIso)
            : (existing?.tanggal_publikasi || ''));

    const payload: Article = {
      id: resolvedId,
      judul,
      slug: uniqueSlug,
      cuplikan,
      isi_artikel: sanitizedHtml,
      thumbnail_url: thumbUrl,
      thumbnail_drive_id: String(input.thumbnail_drive_id || '').trim(),
      status,
      tanggal_dibuat: resolvedCreatedAt,
      tanggal_diperbarui: nowIso,
      tanggal_publikasi: tanggalPublikasi,
      total_views: existing ? existing.total_views : Math.max(0, Number(input.total_views) || 0),
      meta_title: metaTitle,
      meta_description: metaDesc,
      meta_image: metaImage,
      created_by: String(input.created_by || existing?.created_by || 'Admin SATU HW').trim()
    };

    updateApiUrlFromStorage();
    let synced = false;
    let finalArticle = payload;

    if (IS_API_VALID) {
      const res = await postSheetsApi({ action: 'saveArticle', ...payload }, 30000);
      if (res && res.article) {
        finalArticle = normalizeArticleRecord(res.article);
        synced = true;
      } else if (res && res.success) {
        synced = true;
      }
    }

    const nextList = sortArticlesNewest([
      finalArticle,
      ...existingList.filter((a) => a.id !== finalArticle.id)
    ]);
    writeLocalArticles(nextList);
    clearArticlesCache();
    emitArticlesUpdated();

    return { article: finalArticle, synced };
  },

  /**
   * Submits a news/article draft from a Kwarda / Qabilah PTMA workspace for Admin review.
   * Always forces status to 'pending_review' (never publishes directly).
   */
  async submitKwardaArticle(
    input: {
      judul: string;
      slug?: string;
      isi_artikel: string;
      cuplikan?: string;
      thumbnail_url?: string;
      thumbnail_drive_id?: string;
      meta_title?: string;
      meta_description?: string;
    },
    meta: {
      orgType: 'Kwarda' | 'PTMA';
      orgName: string;
      senderName: string;
    }
  ): Promise<{ article: Article; synced: boolean }> {
    const judul = String(input.judul || '').trim();
    if (!judul) {
      throw new Error('Judul berita wajib diisi.');
    }

    const sanitizedHtml = sanitizeArticleHtml(input.isi_artikel || '');
    const plainBody = generateArticleExcerpt(sanitizedHtml, 5000).trim();
    if (!plainBody) {
      throw new Error('Isi berita wajib diisi sebelum dikirim untuk review.');
    }

    const orgLabel = meta.orgType === 'Kwarda' ? `Kwarda ${meta.orgName}` : `Qabilah PTMA ${meta.orgName}`;
    const cleanSender = String(meta.senderName || 'Pengurus').trim().slice(0, 80);
    const attribution = `Kiriman ${orgLabel} · ${cleanSender}`;

    const nowIso = new Date().toISOString();
    const existingList = readLocalArticles();
    const resolvedId = `kwarda-art-${Date.now()}-${Math.floor(Math.random() * 10000)}`;
    markReviewedDraftId(resolvedId, false);

    const baseSlug = generateArticleSlug(input.slug || judul) || `berita-${Date.now()}`;
    let uniqueSlug = baseSlug;
    let counter = 2;
    while (existingList.some((a) => a.slug.toLowerCase() === uniqueSlug.toLowerCase())) {
      uniqueSlug = `${baseSlug}-${counter}`;
      counter++;
    }

    const cuplikan = String(input.cuplikan || '').trim() || generateArticleExcerpt(sanitizedHtml, 175);
    const thumbUrl = resolveArticleImageUrl(input.thumbnail_url || '');
    const metaTitle = String(input.meta_title || '').trim() || judul;
    const metaDesc = String(input.meta_description || '').trim() || cuplikan;

    const payload: Article = {
      id: resolvedId,
      judul,
      slug: uniqueSlug,
      cuplikan,
      isi_artikel: sanitizedHtml,
      thumbnail_url: thumbUrl,
      thumbnail_drive_id: String(input.thumbnail_drive_id || '').trim(),
      status: 'pending_review',
      tanggal_dibuat: nowIso,
      tanggal_diperbarui: nowIso,
      tanggal_publikasi: '',
      total_views: 0,
      meta_title: metaTitle,
      meta_description: metaDesc,
      meta_image: thumbUrl,
      created_by: attribution
    };

    updateApiUrlFromStorage();
    let synced = false;
    let finalArticle: Article = payload;

    if (IS_API_VALID) {
      const res = await postSheetsApi(
        {
          action: 'saveArticle',
          ...payload,
          submissionSource: 'kwarda'
        },
        30000
      );
      if (res && res.article) {
        const normalized = normalizeArticleRecord(res.article);
        finalArticle = {
          ...normalized,
          status: 'pending_review',
          tanggal_publikasi: ''
        };
        synced = true;
      } else if (res && res.success) {
        synced = true;
      }
    }

    const nextList = sortArticlesNewest([
      finalArticle,
      ...existingList.filter((a) => a.id !== finalArticle.id)
    ]);
    writeLocalArticles(nextList);
    clearArticlesCache();
    emitArticlesUpdated();

    return { article: finalArticle, synced };
  },

  async toggleArticleStatus(id: string, nextStatus: ArticleStatus): Promise<{ article: Article | null; synced: boolean }> {
    const cleanId = String(id || '').trim();
    if (!cleanId) throw new Error('ID artikel tidak valid.');

    if (nextStatus === 'draft') {
      markReviewedDraftId(cleanId, true);
    } else if (nextStatus === 'pending_review') {
      markReviewedDraftId(cleanId, false);
    }

    const nowIso = new Date().toISOString();
    const existingList = readLocalArticles();
    const current = existingList.find((a) => a.id === cleanId);
    const pubDate =
      nextStatus === 'published'
        ? (current?.tanggal_publikasi || nowIso)
        : nextStatus === 'pending_review'
          ? ''
          : (current?.tanggal_publikasi || '');

    updateApiUrlFromStorage();
    let synced = false;
    let updated: Article | null = current
      ? {
          ...current,
          status: nextStatus,
          tanggal_diperbarui: nowIso,
          tanggal_publikasi: pubDate
        }
      : null;

    if (IS_API_VALID) {
      const res = await postSheetsApi(
        {
          action: 'toggleArticleStatus',
          id: cleanId,
          status: nextStatus,
          tanggal_publikasi: pubDate
        },
        20000
      );
      if (res && res.article) {
        updated = normalizeArticleRecord(res.article);
        synced = true;
      } else if (res && res.success) {
        synced = true;
      }
    }

    if (updated) {
      const nextList = sortArticlesNewest([
        updated,
        ...existingList.filter((a) => a.id !== cleanId)
      ]);
      writeLocalArticles(nextList);
    }

    clearArticlesCache();
    emitArticlesUpdated();
    return { article: updated, synced };
  },

  async deleteArticle(id: string): Promise<{ synced: boolean }> {
    const cleanId = String(id || '').trim();
    if (!cleanId) throw new Error('ID artikel tidak valid.');

    updateApiUrlFromStorage();
    let synced = false;
    if (IS_API_VALID) {
      const res = await postSheetsApi({ action: 'deleteArticle', id: cleanId }, 20000);
      if (res && res.success) {
        synced = true;
      }
    }

    const existingList = readLocalArticles();
    const nextList = existingList.filter((a) => a.id !== cleanId);
    writeLocalArticles(nextList);
    clearArticlesCache();
    emitArticlesUpdated();
    return { synced };
  },

  /**
   * Increments total_views once per anonymous browser session window (6h cooldown)
   * when opening the detail page of a published article. Never increments for drafts or card impressions.
   */
  async trackArticleView(article: Article): Promise<number> {
    if (!article || !article.id || article.status !== 'published') {
      return Number(article?.total_views) || 0;
    }

    const now = Date.now();
    let viewedMap: Record<string, number> = {};
    try {
      const raw = localStorage.getItem(VIEWED_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') viewedMap = parsed;
      }
    } catch {
      viewedMap = {};
    }

    // Prune expired entries older than cooldown window
    Object.keys(viewedMap).forEach((k) => {
      if (now - Number(viewedMap[k] || 0) > VIEW_DEDUP_WINDOW_MS) {
        delete viewedMap[k];
      }
    });

    const lastViewed = Number(viewedMap[article.id] || 0);
    if (lastViewed && now - lastViewed < VIEW_DEDUP_WINDOW_MS) {
      return Number(article.total_views) || 0;
    }

    // Mark immediately to prevent duplicate triggers on rapid refresh / strict mode double-effects
    viewedMap[article.id] = now;
    try {
      localStorage.setItem(VIEWED_STORAGE_KEY, JSON.stringify(viewedMap));
    } catch {
      // Ignore storage write failures
    }

    let updatedViews = (Number(article.total_views) || 0) + 1;

    updateApiUrlFromStorage();
    if (IS_API_VALID) {
      try {
        const res = await postSheetsApi(
          {
            action: 'incrementArticleView',
            id: article.id,
            slug: article.slug
          },
          12000
        );
        if (res && typeof res.total_views === 'number') {
          updatedViews = res.total_views;
        }
      } catch {
        // Keep optimistic count locally if transient network error occurs
      }
    }

    // Update cached views immediately for realtime display across Home, Detail, and Admin
    const localList = readLocalArticles();
    const updatedList = localList.map((a) =>
      a.id === article.id ? { ...a, total_views: updatedViews } : a
    );
    writeLocalArticles(updatedList);
    if (memoryArticles) {
      memoryArticles = memoryArticles.map((a) =>
        a.id === article.id ? { ...a, total_views: updatedViews } : a
      );
    }
    emitArticlesUpdated();

    return updatedViews;
  }
};
