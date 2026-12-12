import jsPDF from 'jspdf';

export const DEFAULT_PIAGAM_TEMPLATE_PATH = '/assets/aistudio/SERTIFIKAT_MAHROJAN_2026_205a064b.png';
export const KTA_REGISTRATION_URL = 'https://kta.hwjateng.org';
export const MISSING_KTA_PIAGAM_MESSAGE =
  'Anda belum memiliki KTA HW Jateng, silahkan update untuk download piagam.';

export interface KegiatanPiagamData {
  nomorSurat: string;
  namaLengkap: string;
  jenisKegiatan: string;
  tanggalKegiatan: string;
  tempatKegiatan: string;
  tanggalCetak: string;
  templateUrl?: string;
}

export interface RenderPiagamResult {
  canvas: HTMLCanvasElement;
  usedCustomTemplate: boolean;
  templateWarning?: string;
}

const INDONESIAN_MONTHS = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember'
];

export function hasValidKtaNumber(rawKta?: string | null): boolean {
  const clean = String(rawKta || '').trim();
  if (!clean || clean === '-' || clean === '—') return false;
  const lower = clean.toLowerCase();
  if (
    lower === 'belum ada' ||
    lower === 'belum punya' ||
    lower === 'tidak ada' ||
    lower === 'none' ||
    lower === 'null' ||
    lower === 'undefined' ||
    lower === 'n/a'
  ) {
    return false;
  }
  const digitCount = (clean.match(/\d/g) || []).length;
  return digitCount >= 3;
}

export function formatPiagamDateIndonesian(raw?: string | Date | null): string {
  if (!raw) return '-';
  if (raw instanceof Date && !Number.isNaN(raw.getTime())) {
    return `${raw.getDate()} ${INDONESIAN_MONTHS[raw.getMonth()]} ${raw.getFullYear()}`;
  }
  const text = String(raw).trim();
  if (!text) return '-';

  // ISO date YYYY-MM-DD (avoid timezone off-by-one shift)
  const isoMatch = text.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (isoMatch) {
    const year = Number(isoMatch[1]);
    const month = Number(isoMatch[2]) - 1;
    const day = Number(isoMatch[3]);
    if (month >= 0 && month <= 11 && day >= 1 && day <= 31) {
      return `${day} ${INDONESIAN_MONTHS[month]} ${year}`;
    }
  }
  // Keep readable Indonesian date ranges / strings as entered by Admin (e.g. "10–12 Desember 2026")
  return text;
}

export function extractGoogleDriveFileInfo(rawUrl?: string | null): { fileId: string; resourceKey?: string } | null {
  const clean = String(rawUrl || '').trim();
  if (!clean) return null;
  if (/^[a-zA-Z0-9_-]{15,80}$/.test(clean)) {
    return { fileId: clean };
  }
  try {
    const u = new URL(clean);
    const host = u.hostname.toLowerCase();
    const isGoogle =
      host === 'drive.google.com' ||
      host === 'drive.usercontent.google.com' ||
      host === 'docs.google.com' ||
      host.endsWith('.googleusercontent.com');
    if (!isGoogle) return null;
    const rk = (u.searchParams.get('resourcekey') || '').trim() || undefined;
    const qId = (u.searchParams.get('id') || '').trim();
    if (qId && /^[a-zA-Z0-9_-]{10,80}$/.test(qId)) {
      return { fileId: qId, resourceKey: rk };
    }
    const m =
      u.pathname.match(/\/file\/d\/([a-zA-Z0-9_-]{10,80})/i) ||
      u.pathname.match(/\/d\/([a-zA-Z0-9_-]{10,80})/i);
    if (m && m[1]) {
      return { fileId: m[1], resourceKey: rk };
    }
  } catch {
    return null;
  }
  return null;
}

function loadImageCorsSafe(url: string, timeoutMs = 9000): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    const timer = window.setTimeout(() => resolve(null), timeoutMs);
    img.onload = () => {
      window.clearTimeout(timer);
      if (img.naturalWidth > 0 && img.naturalHeight > 0) {
        resolve(img);
      } else {
        resolve(null);
      }
    };
    img.onerror = () => {
      window.clearTimeout(timer);
      resolve(null);
    };
    img.src = url;
  });
}

async function resolveCustomTemplateImage(templateUrl: string): Promise<HTMLImageElement | null> {
  const clean = templateUrl.trim();
  if (!clean) return null;

  const driveInfo = extractGoogleDriveFileInfo(clean);
  if (driveInfo) {
    const rkParam = driveInfo.resourceKey ? `&rk=${encodeURIComponent(driveInfo.resourceKey)}` : '';
    const candidates = [
      `/api/drive-image?id=${encodeURIComponent(driveInfo.fileId)}${rkParam}`,
      `https://lh3.googleusercontent.com/d/${encodeURIComponent(driveInfo.fileId)}=w2400`
    ];
    for (const url of candidates) {
      const img = await loadImageCorsSafe(url, 10000);
      if (img) return img;
    }
    return null;
  }

  // Allow relative local assets, data URLs, or direct HTTPS image URLs with CORS
  return loadImageCorsSafe(clean, 9000);
}

function fitSingleLineFontSize(
  ctx: CanvasRenderingContext2D,
  text: string,
  fontTemplate: (size: number) => string,
  maxWidth: number,
  initialSize: number,
  minSize: number
): number {
  let size = initialSize;
  while (size > minSize) {
    ctx.font = fontTemplate(size);
    if (ctx.measureText(text).width <= maxWidth) return size;
    size -= 1;
  }
  return minSize;
}

function drawFittedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  align: CanvasTextAlign,
  fontTemplate: (size: number) => string,
  initialSize: number,
  minSize: number,
  color = '#0f172a'
) {
  const display = String(text || '-').trim() || '-';
  const size = fitSingleLineFontSize(ctx, display, fontTemplate, maxWidth, initialSize, minSize);
  ctx.save();
  ctx.font = fontTemplate(size);
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(display, x, y, maxWidth);
  ctx.restore();
}

/**
 * Seamless texture patch cloned from an untouched parchment band of the bundled
 * Kwarwil HW Jawa Tengah reference template (y = 32..80 px is pure paper grain).
 */
function patchParchmentRect(
  ctx: CanvasRenderingContext2D,
  srcImg: HTMLImageElement,
  dstX: number,
  dstY: number,
  dstW: number,
  dstH: number
) {
  const sx = Math.max(0, Math.min(srcImg.naturalWidth - dstW, Math.round(dstX)));
  const sy = Math.round(srcImg.naturalHeight * 0.018);
  const sh = Math.max(8, Math.round(srcImg.naturalHeight * 0.026));
  const sw = Math.min(dstW, srcImg.naturalWidth - sx);
  ctx.drawImage(srcImg, sx, sy, sw, sh, dstX, dstY, dstW, dstH);
}

/**
 * Fallback crisp vector layout when neither custom template nor default image loads.
 */
function drawFallbackCertificateBackground(ctx: CanvasRenderingContext2D, W: number, H: number) {
  ctx.fillStyle = '#fbfbf9';
  ctx.fillRect(0, 0, W, H);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#0f172a';
  ctx.font = `700 ${Math.round(W * 0.028)}px "Segoe UI", Arial, sans-serif`;
  ctx.fillText('GERAKAN KEPANDUAN HIZBUL WATHAN', W * 0.5, H * 0.179);
  ctx.fillText('KWARTIR WILAYAH JAWA TENGAH', W * 0.5, H * 0.2);

  ctx.fillStyle = '#c26018';
  ctx.font = `700 ${Math.round(W * 0.044)}px Georgia, "Times New Roman", serif`;
  ctx.fillText('PIAGAM PENGHARGAAN', W * 0.5, H * 0.2447);

  ctx.fillStyle = '#0f172a';
  ctx.font = `600 ${Math.round(W * 0.023)}px "Segoe UI", Arial, sans-serif`;
  ctx.textAlign = 'left';
  ctx.fillText('Nomor:', W * 0.341, H * 0.2705);

  ctx.textAlign = 'center';
  ctx.font = `italic ${Math.round(W * 0.022)}px Georgia, serif`;
  ctx.fillText('Bismillahirrahmanirrahim', W * 0.5, H * 0.3055);

  ctx.font = `400 ${Math.round(W * 0.024)}px "Segoe UI", Arial, sans-serif`;
  ctx.fillText('Kwartir Wilayah Gerakan Kepanduan Hizbul Wathan Jawa', W * 0.5, H * 0.3415);
  ctx.fillText('Tengah memberikan penghargaan kepada:', W * 0.5, H * 0.3635);

  ctx.font = `400 ${Math.round(W * 0.024)}px "Segoe UI", Arial, sans-serif`;
  ctx.fillText('Sebagai:', W * 0.5, H * 0.431);
  ctx.font = `800 ${Math.round(W * 0.032)}px "Segoe UI", Arial, sans-serif`;
  ctx.fillText('PESERTA', W * 0.5, H * 0.4625);

  ctx.font = `400 ${Math.round(W * 0.024)}px "Segoe UI", Arial, sans-serif`;
  ctx.fillText('pada kegiatan', W * 0.5, H * 0.491);
  ctx.fillText('yang dilaksanakan pada tanggal', W * 0.5, H * 0.533);
  ctx.fillText('bertempat di', W * 0.5, H * 0.572);

  ctx.font = `400 ${Math.round(W * 0.023)}px "Segoe UI", Arial, sans-serif`;
  ctx.fillText('Disertai harapan agar pemegang piagam ini, dapat meningkat terus', W * 0.5, H * 0.613);
  ctx.fillText('menerus seumur hidup menambah pengetahuan dan pengalaman, tetap', W * 0.5, H * 0.633);
  ctx.fillText('berjuang dan beribadah didalam Gerakan Kepanduan Hizbul Wathan.', W * 0.5, H * 0.6515);
  ctx.fillText('Fastabiqul Khairat.', W * 0.5, H * 0.6715);

  ctx.textAlign = 'left';
  ctx.font = `400 ${Math.round(W * 0.022)}px "Segoe UI", Arial, sans-serif`;
  ctx.fillText('Semarang,', W * 0.509, H * 0.7173);

  ctx.textAlign = 'center';
  ctx.fillText('Ketua', W * 0.252, H * 0.772);
  ctx.fillText('Sekretaris', W * 0.705, H * 0.772);
  ctx.font = `700 ${Math.round(W * 0.024)}px "Segoe UI", Arial, sans-serif`;
  ctx.fillText('TAUFIQ', W * 0.252, H * 0.858);
  ctx.fillText('MUHAMMAD DZIKRON', W * 0.705, H * 0.858);
  ctx.font = `400 ${Math.round(W * 0.022)}px "Segoe UI", Arial, sans-serif`;
  ctx.fillText('NBM 1015096', W * 0.252, H * 0.876);
  ctx.fillText('NBM 1029863', W * 0.705, H * 0.876);
}

/**
 * Renders the Piagam Penghargaan portrait certificate matching the official
 * Kwarwil HW Jawa Tengah layout (1303 x 2000 reference proportions).
 *
 * The 6 dynamic fields overlaid on the template:
 * 1. Nomor Surat (right beside "Nomor:")
 * 2. Nama Lengkap
 * 3. Jenis Kegiatan
 * 4. Tanggal Kegiatan
 * 5. Tempat Kegiatan
 * 6. Tanggal cetak / download surat (right beside "Semarang,")
 */
export async function renderKegiatanPiagamToCanvas(
  data: KegiatanPiagamData
): Promise<RenderPiagamResult> {
  const customUrl = String(data.templateUrl || '').trim();
  let customImg: HTMLImageElement | null = null;
  let templateWarning: string | undefined;

  if (customUrl) {
    customImg = await resolveCustomTemplateImage(customUrl);
    if (!customImg) {
      templateWarning =
        'Link master template belum dapat dimuat (pastikan file Google Drive dibagikan publik "Siapa saja yang memiliki link" dan berformat PNG/JPG). Menampilkan template bawaan.';
    }
  }

  const defaultImg = customImg ? null : await loadImageCorsSafe(DEFAULT_PIAGAM_TEMPLATE_PATH, 6000);
  const bgImg = customImg || defaultImg;

  const W = bgImg ? bgImg.naturalWidth : 1303;
  const H = bgImg ? bgImg.naturalHeight : 2000;

  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D tidak didukung browser.');

  if (bgImg) {
    ctx.drawImage(bgImg, 0, 0, W, H);
  } else {
    drawFallbackCertificateBackground(ctx, W, H);
  }

  // On the bundled reference image, seamlessly mask only the 6 sample guide labels
  // so real parchment texture, HW logo, Bismillah calligraphy, signatures, and stamp remain intact.
  const isUsingBundledRef = !customImg && Boolean(defaultImg);
  if (isUsingBundledRef && defaultImg) {
    // 1. Mask "Posisi Nomor Surat" (keep static "Nomor:" at x=0.341..0.415 intact)
    patchParchmentRect(ctx, defaultImg, W * 0.420, H * 0.261, W * 0.460, H * 0.020);
    // 2. Mask "Posisi Nama Lengkap"
    patchParchmentRect(ctx, defaultImg, W * 0.120, H * 0.384, W * 0.760, H * 0.032);
    // 3. Mask "Posisi Nama Jenis Kegiatan"
    patchParchmentRect(ctx, defaultImg, W * 0.100, H * 0.502, W * 0.800, H * 0.019);
    // 4. Mask "Posisi Tanggal Pelaksanaan"
    patchParchmentRect(ctx, defaultImg, W * 0.120, H * 0.544, W * 0.760, H * 0.019);
    // 5. Mask "Posisi Tempat Pelaksanaan"
    patchParchmentRect(ctx, defaultImg, W * 0.100, H * 0.580, W * 0.800, H * 0.019);
    // 6. Mask "Tanggal di cetak suratnya" (keep static "Semarang," at x=0.509..0.624 intact)
    patchParchmentRect(ctx, defaultImg, W * 0.629, H * 0.706, W * 0.310, H * 0.023);
  }

  const sansFont = (weight: number) => (size: number) =>
    `${weight} ${size}px "Segoe UI", "Liberation Sans", Arial, sans-serif`;

  const nomorText = String(data.nomorSurat || '').trim() || '-';
  const namaText = String(data.namaLengkap || '').trim() || '-';
  const jenisText = String(data.jenisKegiatan || '').trim() || '-';
  const tanggalText = formatPiagamDateIndonesian(data.tanggalKegiatan);
  const tempatText = String(data.tempatKegiatan || '').trim() || '-';
  const cetakText = formatPiagamDateIndonesian(data.tanggalCetak || new Date());

  // 1. Nomor Surat (right next to "Nomor:")
  drawFittedText(
    ctx,
    nomorText,
    W * 0.426,
    H * 0.2705,
    W * 0.48,
    'left',
    sansFont(600),
    Math.round(W * 0.0195),
    Math.round(W * 0.012),
    '#0f172a'
  );

  // 2. Nama Lengkap (prominent centered bold)
  drawFittedText(
    ctx,
    namaText,
    W * 0.5,
    H * 0.400,
    W * 0.78,
    'center',
    sansFont(700),
    Math.round(W * 0.0365),
    Math.round(W * 0.021),
    '#0f172a'
  );

  // 3. Jenis Kegiatan (centered below "pada kegiatan")
  drawFittedText(
    ctx,
    jenisText,
    W * 0.5,
    H * 0.5112,
    W * 0.80,
    'center',
    sansFont(700),
    Math.round(W * 0.0205),
    Math.round(W * 0.0125),
    '#0f172a'
  );

  // 4. Tanggal Kegiatan (centered below "yang dilaksanakan pada tanggal")
  drawFittedText(
    ctx,
    tanggalText,
    W * 0.5,
    H * 0.5533,
    W * 0.76,
    'center',
    sansFont(600),
    Math.round(W * 0.0195),
    Math.round(W * 0.0125),
    '#0f172a'
  );

  // 5. Tempat Kegiatan (centered below "bertempat di")
  drawFittedText(
    ctx,
    tempatText,
    W * 0.5,
    H * 0.5893,
    W * 0.80,
    'center',
    sansFont(600),
    Math.round(W * 0.0195),
    Math.round(W * 0.0125),
    '#0f172a'
  );

  // 6. Tanggal cetak / download surat (right next to "Semarang,")
  drawFittedText(
    ctx,
    cetakText,
    W * 0.635,
    H * 0.7173,
    W * 0.30,
    'left',
    sansFont(500),
    Math.round(W * 0.0195),
    Math.round(W * 0.012),
    '#0f172a'
  );

  return {
    canvas,
    usedCustomTemplate: Boolean(customImg),
    templateWarning
  };
}

function buildPiagamFilename(namaLengkap: string, jenisKegiatan: string, ext: 'pdf' | 'png'): string {
  const safeName = String(namaLengkap || 'Peserta')
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 40);
  const safeEvent = String(jenisKegiatan || 'Kegiatan_HW')
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 32);
  return `Piagam_${safeEvent}_${safeName}.${ext}`;
}

export async function downloadKegiatanPiagamPdf(data: KegiatanPiagamData): Promise<void> {
  const { canvas } = await renderKegiatanPiagamToCanvas(data);
  const imgData = canvas.toDataURL('image/jpeg', 0.95);
  const isLandscape = canvas.width > canvas.height;
  const pdf = new jsPDF({
    orientation: isLandscape ? 'landscape' : 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true
  });
  const pageW = pdf.internal.pageSize.getWidth();
  const pageH = pdf.internal.pageSize.getHeight();
  const imgRatio = canvas.width / canvas.height;
  const pageRatio = pageW / pageH;

  let drawW = pageW;
  let drawH = pageH;
  let offsetX = 0;
  let offsetY = 0;

  if (imgRatio > pageRatio) {
    drawH = pageW / imgRatio;
    offsetY = (pageH - drawH) / 2;
  } else {
    drawW = pageH * imgRatio;
    offsetX = (pageW - drawW) / 2;
  }

  pdf.setFillColor(255, 255, 255);
  pdf.rect(0, 0, pageW, pageH, 'F');
  pdf.addImage(imgData, 'JPEG', offsetX, offsetY, drawW, drawH, undefined, 'FAST');
  pdf.save(buildPiagamFilename(data.namaLengkap, data.jenisKegiatan, 'pdf'));
}

export async function downloadKegiatanPiagamPng(data: KegiatanPiagamData): Promise<void> {
  const { canvas } = await renderKegiatanPiagamToCanvas(data);
  const pngUrl = canvas.toDataURL('image/png');
  const link = document.createElement('a');
  link.href = pngUrl;
  link.download = buildPiagamFilename(data.namaLengkap, data.jenisKegiatan, 'png');
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}
