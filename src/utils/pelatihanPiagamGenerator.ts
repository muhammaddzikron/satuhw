import jsPDF from 'jspdf';
import {
  extractGoogleDriveFileInfo,
  formatPiagamDateIndonesian
} from './kegiatanPiagamGenerator';

/**
 * Official master blank template for Piagam Penghargaan Pelatihan HW Jateng
 * (3300 x 2100 landscape PNG — shifted "pada tanggal" left).
 */
export const DEFAULT_PELATIHAN_PIAGAM_TEMPLATE_PATH =
  '/assets/aistudio/PIAGAM_JAYA_MELATI__4__4931b930.png';

const LEGACY_PELATIHAN_PIAGAM_TEMPLATE_PATH =
  '/assets/aistudio/PIAGAM_JAYA_MELATI__2__e6397188.png';

export interface PelatihanPiagamData {
  /** 1. Nomor surat piagam (diinput dari Manajemen Pelatihan -> Program Pelatihan) */
  nomorSurat: string;
  /** 2. Nama peserta pelatihan (otomatis dicetak CAPSLOCK / UPPERCASE) */
  namaPeserta: string;
  /** 3. Penyelenggara pelatihan */
  penyelenggaraPelatihan: string;
  /** 4. Tanggal dan tempat pelatihan (tepat di samping "pada tanggal") */
  tanggalDanTempat: string;
  /** 5. Tanggal cetak piagam (tepat di samping "Semarang,") */
  tanggalCetak: string;
  /** Opsional: link master template custom (Google Drive / URL gambar) */
  templateUrl?: string;
}

export interface RenderPelatihanPiagamResult {
  canvas: HTMLCanvasElement;
  usedCustomTemplate: boolean;
  templateWarning?: string;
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

async function resolveTemplateImage(templateUrl: string): Promise<HTMLImageElement | null> {
  const clean = templateUrl.trim();
  if (!clean) return null;

  const driveInfo = extractGoogleDriveFileInfo(clean);
  if (driveInfo) {
    const rkParam = driveInfo.resourceKey ? `&rk=${encodeURIComponent(driveInfo.resourceKey)}` : '';
    const candidates = [
      `/api/drive-image?id=${encodeURIComponent(driveInfo.fileId)}${rkParam}`,
      `https://lh3.googleusercontent.com/d/${encodeURIComponent(driveInfo.fileId)}=w3300`
    ];
    for (const url of candidates) {
      const img = await loadImageCorsSafe(url, 10000);
      if (img) return img;
    }
    return null;
  }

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
  color = '#0c2539'
) {
  const display = String(text || '').trim();
  if (!display) return;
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
 * Fallback crisp vector background if template asset fails to load.
 */
function drawFallbackLandscapeTemplate(ctx: CanvasRenderingContext2D, W: number, H: number) {
  ctx.fillStyle = '#f8f7f2';
  ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = '#c9a459';
  ctx.lineWidth = Math.max(4, Math.round(W * 0.002));
  ctx.strokeRect(W * 0.025, H * 0.035, W * 0.95, H * 0.93);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#c85a17';
  ctx.font = `700 ${Math.round(W * 0.044)}px Georgia, "Times New Roman", serif`;
  ctx.fillText('PIAGAM PENGHARGAAN', W * 0.5, H * 0.305);

  ctx.fillStyle = '#0c2539';
  ctx.textAlign = 'left';
  ctx.font = `500 ${Math.round(W * 0.0155)}px "Segoe UI", Arial, sans-serif`;
  ctx.fillText('Nomor:', W * 0.3679, H * 0.3575);

  ctx.textAlign = 'center';
  ctx.fillText('Di berikan kepada :', W * 0.5, H * 0.405);

  ctx.strokeStyle = '#1b6f6a';
  ctx.setLineDash([12, 8]);
  ctx.beginPath();
  ctx.moveTo(W * 0.333, H * 0.4893);
  ctx.lineTo(W * 0.667, H * 0.4893);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.fillText('Sebagai: PESERTA', W * 0.5, H * 0.517);
  ctx.fillText('Pelatihan Jaya Melati 1 Gerakan Kepanduan Hizbul Wathan', W * 0.5, H * 0.558);

  ctx.textAlign = 'left';
  ctx.fillText('pada tanggal', W * 0.2700, H * 0.6212);
  ctx.textAlign = 'center';
  ctx.fillText('Fastabiqul khairat.', W * 0.514, H * 0.682);
  ctx.textAlign = 'left';
  ctx.fillText('Semarang,', W * 0.5303, H * 0.7107);
}

/**
 * Derives a clean default "Penyelenggara Pelatihan" string from a program title
 * when the admin hasn't entered a custom penyelenggara string.
 */
export function derivePenyelenggaraPelatihan(
  activity?: any,
  fallbackProgramName?: string
): string {
  const explicit = String(
    activity?.penyelenggaraPelatihan ||
      activity?.penyelenggara ||
      activity?.organizer ||
      ''
  ).trim();
  if (explicit) return explicit;

  const title = String(
    activity?.namaKegiatan ||
      activity?.namaPelatihan ||
      fallbackProgramName ||
      ''
  ).trim();

  // Example: "Jaya Melati 1 Kwarda HW Kota Semarang" -> "Kwartir Daerah Hizbul Wathan Kota Semarang"
  const kwardaMatch = title.match(/kwarda\s*(?:hw\s*)?(.+)$/i);
  if (kwardaMatch && kwardaMatch[1]) {
    const daerah = kwardaMatch[1].replace(/\b20\d{2}\b/g, '').trim();
    if (daerah) return `Kwartir Daerah Hizbul Wathan ${daerah}`;
  }

  const kwarwilMatch = title.match(/kwarwil\s*(?:hw\s*)?(.+)$/i);
  if (kwarwilMatch && kwarwilMatch[1]) {
    const wil = kwarwilMatch[1].replace(/\b20\d{2}\b/g, '').trim();
    if (wil) return `Kwartir Wilayah Hizbul Wathan ${wil}`;
  }

  return 'Kwartir Wilayah Gerakan Kepanduan Hizbul Wathan Jawa Tengah';
}

/**
 * Formats combined "Tanggal dan Tempat Pelatihan" string placed after "pada tanggal".
 */
export function buildTanggalDanTempatPelatihan(app?: any, activity?: any): string {
  const tanggalRaw = String(
    activity?.tanggalPelatihan ||
      activity?.tanggal ||
      app?.tanggalPelatihan ||
      app?.tanggal ||
      ''
  ).trim();
  const tempatRaw = String(
    activity?.lokasiPelatihan ||
      activity?.lokasi ||
      app?.lokasiPelatihan ||
      app?.lokasi ||
      ''
  ).trim();

  const tanggalFormatted = tanggalRaw ? formatPiagamDateIndonesian(tanggalRaw) : '';
  if (tanggalFormatted && tanggalFormatted !== '-' && tempatRaw) {
    if (tanggalFormatted.toLowerCase().includes(tempatRaw.toLowerCase())) {
      return tanggalFormatted;
    }
    return `${tanggalFormatted} di ${tempatRaw}`;
  }
  if (tanggalFormatted && tanggalFormatted !== '-') return tanggalFormatted;
  if (tempatRaw) return `di ${tempatRaw}`;
  return '-';
}

/**
 * Builds default pre-filled values for the 5 dynamic fields of Piagam Pelatihan.
 */
export function buildDefaultPelatihanPiagamData(
  app: any,
  matchedActivity?: any,
  fallbackParticipantName?: string
): PelatihanPiagamData {
  const nomorSurat = String(
    matchedActivity?.nomorSuratPiagam ||
      matchedActivity?.noSuratPiagam ||
      matchedActivity?.nomorPiagam ||
      app?.nomorSuratPiagam ||
      app?.noSuratPiagam ||
      ''
  ).trim();

  const namaPeserta = String(
    app?.nama || app?.namaLengkap || fallbackParticipantName || ''
  )
    .trim()
    .toUpperCase();

  const penyelenggaraPelatihan = derivePenyelenggaraPelatihan(
    matchedActivity,
    app?.pelatihanAkanDiikuti || app?.jenisPelatihan
  );

  const tanggalDanTempat = buildTanggalDanTempatPelatihan(app, matchedActivity);

  const rawDateCetak = app?.validasiPiagamAt || new Date();
  let tanggalCetak = new Date().toISOString().slice(0, 10);
  if (rawDateCetak instanceof Date && !Number.isNaN(rawDateCetak.getTime())) {
    tanggalCetak = rawDateCetak.toISOString().slice(0, 10);
  } else if (typeof rawDateCetak === 'string' && rawDateCetak.trim()) {
    const parsed = new Date(rawDateCetak);
    if (!Number.isNaN(parsed.getTime())) {
      tanggalCetak = parsed.toISOString().slice(0, 10);
    }
  }

  const templateUrl = String(
    matchedActivity?.piagamTemplateUrl ||
      matchedActivity?.templatePiagamUrl ||
      matchedActivity?.linkTemplatePiagam ||
      ''
  ).trim();

  return {
    nomorSurat,
    namaPeserta,
    penyelenggaraPelatihan,
    tanggalDanTempat,
    tanggalCetak,
    templateUrl
  };
}

/**
 * Renders the Piagam Penghargaan Pelatihan onto a high-res canvas (3300 x 2100)
 * placing the 5 dynamic fields at the exact measured coordinates of the italic
 * placeholders in Lampiran 1 on top of the clean master template (Lampiran 2).
 */
export async function renderPelatihanPiagamToCanvas(
  data: PelatihanPiagamData
): Promise<RenderPelatihanPiagamResult> {
  const customUrl = String(data.templateUrl || '').trim();
  let customImg: HTMLImageElement | null = null;
  let templateWarning: string | undefined;

  if (
    customUrl &&
    customUrl !== DEFAULT_PELATIHAN_PIAGAM_TEMPLATE_PATH &&
    customUrl !== LEGACY_PELATIHAN_PIAGAM_TEMPLATE_PATH
  ) {
    customImg = await resolveTemplateImage(customUrl);
    if (!customImg) {
      templateWarning =
        'Link master template kustom belum dapat dimuat (pastikan link publik PNG/JPG). Menampilkan Master Template Piagam Pelatihan resmi bawaan.';
    }
  }

  const defaultImg = customImg
    ? null
    : await loadImageCorsSafe(DEFAULT_PELATIHAN_PIAGAM_TEMPLATE_PATH, 8000);
  const bgImg = customImg || defaultImg;

  const W = bgImg ? bgImg.naturalWidth : 3300;
  const H = bgImg ? bgImg.naturalHeight : 2100;

  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D tidak didukung browser.');

  if (bgImg) {
    ctx.drawImage(bgImg, 0, 0, W, H);
  } else {
    drawFallbackLandscapeTemplate(ctx, W, H);
  }

  const sansFont = (weight: number, italic = false) => (size: number) =>
    `${italic ? 'italic ' : ''}${weight} ${size}px "Segoe UI", "Liberation Sans", Arial, sans-serif`;

  const nomorText = String(data.nomorSurat || '').trim() || '-';
  // Enforce CAPSLOCK / UPPERCASE for Nama Peserta Pelatihan
  const namaCapslock = String(data.namaPeserta || '').trim().toUpperCase() || '-';
  const penyelenggaraText = String(data.penyelenggaraPelatihan || '').trim();
  const tanggalTempatText = String(data.tanggalDanTempat || '').trim();
  const cetakFormatted = formatPiagamDateIndonesian(data.tanggalCetak || new Date());

  // 1. Nomor Surat Piagam — right next to static "Nomor:" (ends at x=0.4139, cy=0.3569)
  drawFittedText(
    ctx,
    nomorText,
    W * 0.4255,
    H * 0.3575,
    W * 0.48,
    'left',
    sansFont(600),
    Math.round(W * 0.0155),
    Math.round(W * 0.010),
    '#0c2539'
  );

  // 2. Nama Peserta Pelatihan (CAPSLOCK) — centered above the dashed green line (y=0.4893)
  drawFittedText(
    ctx,
    namaCapslock,
    W * 0.5,
    H * 0.4535,
    W * 0.68,
    'center',
    sansFont(700),
    Math.round(W * 0.0255),
    Math.round(W * 0.0145),
    '#0c2539'
  );

  // 3. Penyelenggara Pelatihan — centered below "Pelatihan Jaya Melati 1 Gerakan Kepanduan Hizbul Wathan"
  if (penyelenggaraText) {
    drawFittedText(
      ctx,
      penyelenggaraText,
      W * 0.5,
      H * 0.5926,
      W * 0.72,
      'center',
      sansFont(600),
      Math.round(W * 0.0155),
      Math.round(W * 0.010),
      '#0c2539'
    );
  }

  // 4. Tanggal dan Tempat Pelatihan — right next to static "pada tanggal" (ends at x=0.3573, cy=0.6212)
  if (tanggalTempatText) {
    drawFittedText(
      ctx,
      tanggalTempatText,
      W * 0.3655,
      H * 0.6212,
      W * 0.56,
      'left',
      sansFont(500),
      Math.round(W * 0.0155),
      Math.round(W * 0.010),
      '#0c2539'
    );
  }

  // 5. Tanggal Cetak — right next to static "Semarang," (ends at x=0.6233, cy=0.7107)
  drawFittedText(
    ctx,
    cetakFormatted,
    W * 0.629,
    H * 0.7107,
    W * 0.28,
    'left',
    sansFont(500),
    Math.round(W * 0.0155),
    Math.round(W * 0.010),
    '#0c2539'
  );

  return {
    canvas,
    usedCustomTemplate: Boolean(customImg),
    templateWarning
  };
}

function buildPelatihanPiagamFilename(namaPeserta: string, ext: 'pdf' | 'png'): string {
  const safeName = String(namaPeserta || 'PESERTA')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 48);
  return `Piagam_Pelatihan_HW_Jateng_${safeName || 'PESERTA'}.${ext}`;
}

export async function downloadPelatihanPiagamPdf(data: PelatihanPiagamData): Promise<void> {
  const { canvas } = await renderPelatihanPiagamToCanvas(data);
  const imgData = canvas.toDataURL('image/jpeg', 0.95);
  const isLandscape = canvas.width >= canvas.height;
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
  pdf.save(buildPelatihanPiagamFilename(data.namaPeserta, 'pdf'));
}

export async function downloadPelatihanPiagamPng(data: PelatihanPiagamData): Promise<void> {
  const { canvas } = await renderPelatihanPiagamToCanvas(data);
  const pngUrl = canvas.toDataURL('image/png');
  const link = document.createElement('a');
  link.href = pngUrl;
  link.download = buildPelatihanPiagamFilename(data.namaPeserta, 'png');
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}
