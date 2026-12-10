import { getDriveDirectLink } from '../lib/utils';
import { IS_API_VALID, postSheetsApi, updateApiUrlFromStorage } from './sheetsClient';

export const PROFILE_DRIVE_FOLDER_ID = '1VEWQRfIbHjvyG619bnTxzQVtELtc7kn6';

export interface UploadImageOptions {
  /** Descriptive prefix for the Google Drive filename (e.g. 'Profil', 'Kegiatan', 'Materi', 'Pelatihan') */
  prefix?: string;
  /** Optional hint used in filename (e.g. member name or activity title) */
  nameHint?: string;
  /** Optional subfolder name inside the root Drive folder (e.g. 'Profil', 'Kegiatan', 'Materi', 'Pelatihan') */
  folder?: string;
  /** Optional explicit Google Drive folder ID (profile uploads default to PROFILE_DRIVE_FOLDER_ID) */
  folderId?: string;
  /** Max image dimension in pixels when compressing (default: 900 for general images, 400 for profile photos) */
  maxDim?: number;
  /** JPEG compression quality between 0.1 and 1.0 (default: 0.82) */
  quality?: number;
  /** Preserve PNG format/transparency instead of converting to JPEG */
  preservePng?: boolean;
  /** Max allowed source file size in MB (default: 10) */
  maxSizeMb?: number;
}

export interface DriveUploadResult {
  url: string;
  previewUrl: string;
  fileId?: string;
  isDriveUrl: boolean;
  localBase64: string;
  error?: string;
}

export function isBase64Image(val: unknown): val is string {
  return typeof val === 'string' && val.startsWith('data:image/') && val.includes(';base64,');
}

export function isGoogleDriveUrl(val: unknown): val is string {
  if (typeof val !== 'string') return false;
  const lower = val.toLowerCase();
  return lower.includes('drive.google.com') || lower.includes('lh3.googleusercontent.com');
}

function sanitizeFilenamePart(raw?: string): string {
  return (raw || 'image')
    .toString()
    .trim()
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 48) || 'image';
}

function getExtensionFromDataUrl(dataUrl: string): string {
  if (dataUrl.startsWith('data:image/png')) return '.png';
  if (dataUrl.startsWith('data:image/gif')) return '.gif';
  if (dataUrl.startsWith('data:image/webp')) return '.webp';
  if (dataUrl.startsWith('data:image/svg+xml')) return '.svg';
  return '.jpg';
}

export async function compressImageFileToBase64(
  file: File,
  options: Pick<UploadImageOptions, 'maxDim' | 'quality' | 'preservePng' | 'maxSizeMb'> = {}
): Promise<string> {
  const maxSizeMb = options.maxSizeMb ?? 10;
  if (file.size > maxSizeMb * 1024 * 1024) {
    throw new Error(`Ukuran gambar maksimal ${maxSizeMb}MB.`);
  }

  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string' && reader.result.startsWith('data:')) {
        resolve(reader.result);
      } else {
        reject(new Error('Gagal membaca file gambar.'));
      }
    };
    reader.onerror = () => reject(new Error('Gagal membaca file gambar.'));
    reader.readAsDataURL(file);
  });

  // Preserve animated GIFs and vector SVGs as-is
  if (
    file.type === 'image/svg+xml' ||
    file.type === 'image/gif' ||
    rawDataUrl.startsWith('data:image/svg+xml') ||
    rawDataUrl.startsWith('data:image/gif')
  ) {
    return rawDataUrl;
  }

  const maxDim = options.maxDim ?? 900;
  const quality = options.quality ?? 0.82;
  const isPngSource = file.type === 'image/png' || file.name.toLowerCase().endsWith('.png');
  const keepPng = Boolean(options.preservePng && isPngSource);

  return new Promise<string>((resolve) => {
    const img = new Image();
    img.onload = () => {
      let width = img.naturalWidth || img.width || maxDim;
      let height = img.naturalHeight || img.height || maxDim;

      if (width > maxDim || height > maxDim) {
        if (width >= height) {
          height = Math.max(1, Math.round((height * maxDim) / width));
          width = maxDim;
        } else {
          width = Math.max(1, Math.round((width * maxDim) / height));
          height = maxDim;
        }
      }

      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(rawDataUrl);
        return;
      }

      if (!keepPng) {
        // Fill white background before JPEG encoding so transparent areas don't turn black
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, width, height);
      }

      ctx.drawImage(img, 0, 0, width, height);
      try {
        const encoded = keepPng
          ? canvas.toDataURL('image/png')
          : canvas.toDataURL('image/jpeg', quality);
        resolve(encoded && encoded.startsWith('data:image/') ? encoded : rawDataUrl);
      } catch {
        resolve(rawDataUrl);
      }
    };
    img.onerror = () => resolve(rawDataUrl);
    img.src = rawDataUrl;
  });
}

export async function uploadBase64ImageToDrive(
  base64Data: string,
  options: UploadImageOptions = {}
): Promise<DriveUploadResult> {
  if (!isBase64Image(base64Data)) {
    const direct = getDriveDirectLink(base64Data) || base64Data;
    return {
      url: base64Data,
      previewUrl: direct,
      isDriveUrl: isGoogleDriveUrl(base64Data),
      localBase64: base64Data
    };
  }

  updateApiUrlFromStorage();
  if (!IS_API_VALID) {
    return {
      url: base64Data,
      previewUrl: base64Data,
      isDriveUrl: false,
      localBase64: base64Data,
      error: 'URL Google Spreadsheet Web App belum diatur. Foto disimpan sementara secara lokal dan akan otomatis dikirim saat sinkronisasi aktif.'
    };
  }

  const prefix = sanitizeFilenamePart(options.prefix || 'HW_Img');
  const hint = options.nameHint ? `_${sanitizeFilenamePart(options.nameHint)}` : '';
  const ext = getExtensionFromDataUrl(base64Data);
  const fileName = `${prefix}${hint}_${Date.now()}${ext}`;
  const mimeType = base64Data.split(';base64,')[0].split(':')[1] || 'image/jpeg';

  const resolvedFolder = options.folder || prefix;
  const resolvedFolderLower = resolvedFolder.trim().toLowerCase();
  const resolvedFolderId =
    (options.folderId || '').trim() ||
    (resolvedFolderLower === 'profil' || resolvedFolderLower === 'profile' ? PROFILE_DRIVE_FOLDER_ID : '');

  try {
    const res = await postSheetsApi(
      {
        action: 'uploadImage',
        imageData: base64Data,
        base64: base64Data,
        fileName,
        folder: resolvedFolder,
        folderId: resolvedFolderId,
        mimeType
      },
      45000
    );

    const driveUrl = res?.previewUrl || res?.url || res?.driveUrl || res?.fileUrl || res?.data?.url;
    const fileId = res?.fileId || res?.data?.fileId;

    if (driveUrl && typeof driveUrl === 'string' && driveUrl.startsWith('http')) {
      const directUrl = getDriveDirectLink(driveUrl) || driveUrl;
      return {
        url: directUrl,
        previewUrl: directUrl,
        fileId,
        isDriveUrl: true,
        localBase64: base64Data
      };
    }

    return {
      url: base64Data,
      previewUrl: base64Data,
      isDriveUrl: false,
      localBase64: base64Data,
      error: res?.message || 'Respons unggah Google Drive tidak mengembalikan tautan file.'
    };
  } catch (err: any) {
    return {
      url: base64Data,
      previewUrl: base64Data,
      isDriveUrl: false,
      localBase64: base64Data,
      error: err?.message || 'Gagal mengunggah gambar ke Google Drive.'
    };
  }
}

export async function uploadImageToDrive(
  input: File | string,
  options: UploadImageOptions = {}
): Promise<DriveUploadResult> {
  if (typeof input === 'string') {
    return uploadBase64ImageToDrive(input, options);
  }

  const compressedBase64 = await compressImageFileToBase64(input, {
    maxDim: options.maxDim ?? 900,
    quality: options.quality ?? 0.82,
    preservePng: options.preservePng,
    maxSizeMb: options.maxSizeMb
  });

  const nameHint = options.nameHint || input.name.replace(/\.[^/.]+$/, '');
  return uploadBase64ImageToDrive(compressedBase64, { ...options, nameHint });
}
