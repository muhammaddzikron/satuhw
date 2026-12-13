import QRCode from 'qrcode';
import { jsPDF } from 'jspdf';
import type { MemberQrRecord } from '../types';
import { getCorsSafeUrl, getDriveDirectLink, imageUrlToBase64 } from '../lib/utils';

export const HW_OFFICIAL_LOGO_URL = 'https://upload.wikimedia.org/wikipedia/id/b/ba/Logo_Hizbul_Wathan.png';

export type DigitalCardSide = 'front' | 'back';

const CARD_WIDTH = 1200;
const CARD_HEIGHT = 2000; // 3:5 vertical aspect ratio, 2000px long edge (>= 1600px print-ready)

function sanitizeKtaFilename(kta: string): string {
  const cleaned = String(kta || 'ANGGOTA')
    .trim()
    .replace(/[^a-zA-Z0-9._-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
  return cleaned || 'ANGGOTA';
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const clean = String(text || '').trim().replace(/\s+/g, ' ');
  if (!clean) return ['-'];
  const words = clean.split(' ');
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      if (current) {
        lines.push(current);
        current = word;
      } else {
        lines.push(word);
        current = '';
      }
      if (lines.length === maxLines) {
        break;
      }
    }
  }
  if (current && lines.length < maxLines) {
    lines.push(current);
  }
  if (lines.length === 0) return [clean];
  return lines.slice(0, maxLines);
}

function formatOrgOrigin(record: MemberQrRecord): string {
  const kwarda = String(record.kwarda || '').trim();
  const qabilah = String(record.qabilah || '').trim();
  const validKwarda = kwarda && kwarda !== '-' ? kwarda : '';
  const validQabilah = qabilah && qabilah !== '-' ? qabilah : '';

  if (validKwarda && validQabilah) {
    if (validKwarda.toLowerCase() === validQabilah.toLowerCase()) {
      return validKwarda;
    }
    return `${validKwarda} · ${validQabilah}`;
  }
  if (validKwarda) return validKwarda;
  if (validQabilah) return validQabilah;
  return 'Kwartir Wilayah Jawa Tengah';
}

async function loadImageElement(url: string, withCors: boolean): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    if (withCors) {
      img.crossOrigin = 'anonymous';
      img.referrerPolicy = 'no-referrer';
    }
    const timer = window.setTimeout(() => resolve(null), 5000);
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

async function loadImageCorsSafe(url: string): Promise<HTMLImageElement | null> {
  if (!url) return null;
  if (url.startsWith('data:image/')) {
    return loadImageElement(url, false);
  }
  return loadImageElement(url, true);
}

async function loadMemberPhotoCorsSafe(photoUrl?: string | null): Promise<HTMLImageElement | null> {
  if (!photoUrl || typeof photoUrl !== 'string') return null;
  const trimmed = photoUrl.trim();
  if (
    !trimmed ||
    trimmed === '-' ||
    trimmed === 'null' ||
    trimmed === 'undefined' ||
    trimmed.includes('...[truncated-local-cache]')
  ) {
    return null;
  }

  // Data URL loads directly without CORS risk
  if (trimmed.startsWith('data:image/')) {
    return loadImageElement(trimmed, false);
  }

  // Convert remote URL (including Google Drive) to base64 first so canvas export is never tainted
  try {
    const b64 = await imageUrlToBase64(trimmed);
    if (b64 && b64.startsWith('data:image/')) {
      const img = await loadImageElement(b64, false);
      if (img) return img;
    }
  } catch {
    // Fallback below
  }

  const candidates = Array.from(
    new Set([getCorsSafeUrl(trimmed), getDriveDirectLink(trimmed), trimmed].filter(Boolean))
  );

  for (const candidate of candidates) {
    const img = await loadImageCorsSafe(candidate);
    if (img) return img;
  }

  return null;
}

function drawCardBase(ctx: CanvasRenderingContext2D): void {
  // 1. Background: Deep Green to Teal Blue vertical-diagonal premium gradient
  const bgGrad = ctx.createLinearGradient(0, 0, CARD_WIDTH * 0.45, CARD_HEIGHT);
  bgGrad.addColorStop(0, '#043B2C');
  bgGrad.addColorStop(0.35, '#065F46');
  bgGrad.addColorStop(0.72, '#0B6E7D');
  bgGrad.addColorStop(1, '#0A4362');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, CARD_WIDTH, CARD_HEIGHT);

  // Subtle decorative atmospheric glows
  ctx.save();
  const topGlow = ctx.createRadialGradient(CARD_WIDTH * 0.85, 160, 40, CARD_WIDTH * 0.85, 160, 560);
  topGlow.addColorStop(0, 'rgba(52, 211, 153, 0.22)');
  topGlow.addColorStop(1, 'rgba(52, 211, 153, 0)');
  ctx.fillStyle = topGlow;
  ctx.fillRect(0, 0, CARD_WIDTH, CARD_HEIGHT);

  const bottomGlow = ctx.createRadialGradient(
    CARD_WIDTH * 0.14,
    CARD_HEIGHT - 220,
    40,
    CARD_WIDTH * 0.14,
    CARD_HEIGHT - 220,
    540
  );
  bottomGlow.addColorStop(0, 'rgba(56, 189, 248, 0.22)');
  bottomGlow.addColorStop(1, 'rgba(56, 189, 248, 0)');
  ctx.fillStyle = bottomGlow;
  ctx.fillRect(0, 0, CARD_WIDTH, CARD_HEIGHT);

  // Crisp inner border frame
  drawRoundedRect(ctx, 38, 38, CARD_WIDTH - 76, CARD_HEIGHT - 76, 56);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
  ctx.lineWidth = 3;
  ctx.stroke();

  // Top gold organizational accent strip
  const accentGrad = ctx.createLinearGradient(220, 0, CARD_WIDTH - 220, 0);
  accentGrad.addColorStop(0, 'rgba(251, 191, 36, 0)');
  accentGrad.addColorStop(0.5, 'rgba(251, 191, 36, 0.92)');
  accentGrad.addColorStop(1, 'rgba(251, 191, 36, 0)');
  ctx.fillStyle = accentGrad;
  ctx.fillRect(220, 40, CARD_WIDTH - 440, 6);
  ctx.restore();
}

async function drawOfficialHeader(ctx: CanvasRenderingContext2D): Promise<void> {
  const logoCenterX = CARD_WIDTH / 2;
  const logoCenterY = 196;
  const logoBadgeRadius = 92;

  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.28)';
  ctx.shadowBlur = 28;
  ctx.shadowOffsetY = 10;
  ctx.beginPath();
  ctx.arc(logoCenterX, logoCenterY, logoBadgeRadius, 0, Math.PI * 2);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.restore();

  ctx.beginPath();
  ctx.arc(logoCenterX, logoCenterY, logoBadgeRadius + 8, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.26)';
  ctx.lineWidth = 3;
  ctx.stroke();

  const logoImg = await loadImageCorsSafe(HW_OFFICIAL_LOGO_URL);
  if (logoImg) {
    const imgSize = 148;
    ctx.drawImage(logoImg, logoCenterX - imgSize / 2, logoCenterY - imgSize / 2, imgSize, imgSize);
  }

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '900 54px "Plus Jakarta Sans", "Inter", system-ui, -apple-system, sans-serif';
  ctx.fillText('HIZBUL WATHAN', CARD_WIDTH / 2, 348);

  ctx.fillStyle = '#A7F3D0';
  ctx.font = '800 32px "Plus Jakarta Sans", "Inter", system-ui, -apple-system, sans-serif';
  ctx.fillText('JAWA TENGAH', CARD_WIDTH / 2, 402);

  // Subtle horizontal divider under title
  ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
  ctx.fillRect(CARD_WIDTH / 2 - 140, 444, 280, 3);
}

/**
 * Clean black-and-white human silhouette placeholder drawn when a member has no profile photo.
 */
function drawMonochromePersonPlaceholder(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number
): void {
  // Neutral monochrome studio backdrop (white to soft light gray)
  const bg = ctx.createRadialGradient(x + w * 0.5, y + h * 0.36, 30, x + w * 0.5, y + h * 0.5, h * 0.72);
  bg.addColorStop(0, '#FFFFFF');
  bg.addColorStop(1, '#E4E4E7');
  ctx.fillStyle = bg;
  ctx.fillRect(x, y, w, h);

  const cx = x + w / 2;
  const headRadius = w * 0.195;
  const headCenterY = y + h * 0.355;

  // Classic crisp black-and-white human silhouette
  ctx.save();
  ctx.fillStyle = '#18181B';

  // Head
  ctx.beginPath();
  ctx.arc(cx, headCenterY, headRadius, 0, Math.PI * 2);
  ctx.fill();

  // Shoulders & upper body silhouette
  const shoulderTopY = headCenterY + headRadius + h * 0.055;
  const shoulderHalfW = w * 0.385;
  const bottomY = y + h + 18;

  ctx.beginPath();
  ctx.moveTo(cx - shoulderHalfW, bottomY);
  ctx.lineTo(cx - shoulderHalfW, shoulderTopY + h * 0.16);
  ctx.bezierCurveTo(
    cx - shoulderHalfW,
    shoulderTopY + h * 0.02,
    cx - shoulderHalfW * 0.56,
    shoulderTopY,
    cx,
    shoulderTopY
  );
  ctx.bezierCurveTo(
    cx + shoulderHalfW * 0.56,
    shoulderTopY,
    cx + shoulderHalfW,
    shoulderTopY + h * 0.02,
    cx + shoulderHalfW,
    shoulderTopY + h * 0.16
  );
  ctx.lineTo(cx + shoulderHalfW, bottomY);
  ctx.closePath();
  ctx.fill();

  // Subtle monochrome neck collar cutout accent for clean definition
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.18)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(cx, headCenterY, headRadius - 2, 0, Math.PI * 2);
  ctx.stroke();

  ctx.restore();
}

/**
 * FRONT SIDE (Kartu Depan):
 * Logo HW, HIZBUL WATHAN JAWA TENGAH, Member Portrait Photo (or B&W human silhouette icon),
 * Full Name, Nomor KTA HW Jateng in gold-yellow capsule, and Asal Kwarda / Qabilah PTMA.
 */
export async function renderDigitalCardFrontCanvas(
  record: MemberQrRecord,
  photoUrl?: string | null
): Promise<HTMLCanvasElement> {
  const canvas = document.createElement('canvas');
  canvas.width = CARD_WIDTH;
  canvas.height = CARD_HEIGHT;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Browser tidak mendukung rendering kanvas Kartu Anggota Digital.');
  }

  drawCardBase(ctx);
  await drawOfficialHeader(ctx);

  // 2. Centered Member Portrait Frame (matches reference proportions)
  const photoW = 656;
  const photoH = 852;
  const photoX = (CARD_WIDTH - photoW) / 2;
  const photoY = 520;
  const photoRadius = 56;

  // Crisp white portrait card with soft elevation shadow
  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.26)';
  ctx.shadowBlur = 42;
  ctx.shadowOffsetY = 16;
  drawRoundedRect(ctx, photoX, photoY, photoW, photoH, photoRadius);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.restore();

  // Load member portrait (CORS-safe) or render monochrome B&W human silhouette icon
  const memberPhoto = await loadMemberPhotoCorsSafe(photoUrl);

  ctx.save();
  drawRoundedRect(ctx, photoX, photoY, photoW, photoH, photoRadius);
  ctx.clip();

  if (memberPhoto) {
    // Fill clean white base in case image has transparent background (like studio cutout)
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(photoX, photoY, photoW, photoH);

    const imgW = memberPhoto.naturalWidth || memberPhoto.width;
    const imgH = memberPhoto.naturalHeight || memberPhoto.height;
    const scale = Math.max(photoW / imgW, photoH / imgH);
    const drawW = imgW * scale;
    const drawH = imgH * scale;
    const drawX = photoX + (photoW - drawW) / 2;
    // Slight upper bias (0.18) keeps head & beret framed cleanly
    const drawY = photoY + (photoH - drawH) * 0.18;

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(memberPhoto, drawX, drawY, drawW, drawH);
  } else {
    drawMonochromePersonPlaceholder(ctx, photoX, photoY, photoW, photoH);
  }
  ctx.restore();

  // Crisp subtle white rim around photo frame
  ctx.save();
  drawRoundedRect(ctx, photoX, photoY, photoW, photoH, photoRadius);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.restore();

  // 3. Identity Block Below Photo
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  // Full Name (bold white)
  const rawName = (record.memberName || 'Anggota Hizbul Wathan').trim();
  const maxNameWidth = CARD_WIDTH - 170;
  let nameFontSize = 58;
  ctx.font = `800 ${nameFontSize}px "Plus Jakarta Sans", "Inter", system-ui, -apple-system, sans-serif`;
  if (ctx.measureText(rawName).width > maxNameWidth) {
    nameFontSize = 50;
    ctx.font = `800 ${nameFontSize}px "Plus Jakarta Sans", "Inter", system-ui, -apple-system, sans-serif`;
  }
  const nameLines = wrapCanvasText(ctx, rawName, maxNameWidth, 2);
  ctx.fillStyle = '#FFFFFF';
  const nameStartY = nameLines.length === 1 ? 1492 : 1468;
  const nameLineStep = nameFontSize + 10;
  nameLines.forEach((line, i) => {
    ctx.fillText(line, CARD_WIDTH / 2, nameStartY + i * nameLineStep);
  });

  // Nomor KTA HW Jateng inside translucent dark-emerald rounded capsule with bright gold-yellow text
  const ktaText = (record.ktaNumber || '-').trim();
  const pillY = nameLines.length === 1 ? 1608 : 1622;
  const pillH = 92;
  ctx.font = '800 50px "Plus Jakarta Sans", "Inter", system-ui, -apple-system, sans-serif';
  const ktaMetrics = ctx.measureText(ktaText);
  const pillW = Math.min(820, Math.max(510, ktaMetrics.width + 184));

  ctx.save();
  drawRoundedRect(ctx, CARD_WIDTH / 2 - pillW / 2, pillY - pillH / 2, pillW, pillH, pillH / 2);
  ctx.fillStyle = 'rgba(18, 122, 86, 0.56)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(167, 243, 208, 0.18)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();

  ctx.fillStyle = '#FACC15';
  ctx.font = '800 50px "Plus Jakarta Sans", "Inter", system-ui, -apple-system, sans-serif';
  ctx.fillText(ktaText, CARD_WIDTH / 2, pillY + 2);

  // Asal Kwarda / Qabilah PTMA below KTA capsule
  const orgText = formatOrgOrigin(record);
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '700 36px "Plus Jakarta Sans", "Inter", system-ui, -apple-system, sans-serif';
  const orgLines = wrapCanvasText(ctx, orgText, CARD_WIDTH - 200, 2);
  const orgStartY = pillY + 98;
  orgLines.forEach((line, i) => {
    ctx.fillText(line, CARD_WIDTH / 2, orgStartY + i * 44);
  });

  // 4. Subtle bottom horizontal hairline (matches reference front card)
  ctx.fillStyle = 'rgba(255, 255, 255, 0.20)';
  ctx.fillRect(240, CARD_HEIGHT - 74, CARD_WIDTH - 480, 2);

  return canvas;
}

/**
 * BACK SIDE (Kartu Belakang):
 * Existing official Kartu Anggota Digital with Identity Panel & Presensi QR Code.
 */
export async function renderDigitalCardBackCanvas(record: MemberQrRecord): Promise<HTMLCanvasElement> {
  const canvas = document.createElement('canvas');
  canvas.width = CARD_WIDTH;
  canvas.height = CARD_HEIGHT;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Browser tidak mendukung rendering kanvas Kartu Anggota Digital.');
  }

  drawCardBase(ctx);
  await drawOfficialHeader(ctx);

  // Subtitle tag: KARTU ANGGOTA DIGITAL RESMI
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(255, 255, 255, 0.78)';
  ctx.font = '700 22px "Plus Jakarta Sans", "Inter", system-ui, -apple-system, sans-serif';
  ctx.fillText('KARTU ANGGOTA DIGITAL RESMI', CARD_WIDTH / 2, 484);

  // Member Identity Card Box (translucent glass panel)
  const idBoxX = 88;
  const idBoxY = 530;
  const idBoxW = CARD_WIDTH - 176;
  const idBoxH = 420;

  ctx.save();
  drawRoundedRect(ctx, idBoxX, idBoxY, idBoxW, idBoxH, 40);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.11)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.20)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();

  // Member Full Name
  ctx.fillStyle = '#FFFFFF';
  const rawName = (record.memberName || 'Anggota Hizbul Wathan').trim();
  ctx.font = '900 46px "Plus Jakarta Sans", "Inter", system-ui, -apple-system, sans-serif';
  const nameLines = wrapCanvasText(ctx, rawName, idBoxW - 72, 2);
  const nameStartY = nameLines.length === 1 ? idBoxY + 86 : idBoxY + 66;
  nameLines.forEach((line, i) => {
    ctx.fillText(line, CARD_WIDTH / 2, nameStartY + i * 54);
  });

  // Membership Type / Jenjang
  const roleY = idBoxY + 186;
  const roleText = (record.membershipType || 'Anggota Pandu HW').trim();
  ctx.font = '800 26px "Plus Jakarta Sans", "Inter", system-ui, -apple-system, sans-serif';
  const roleMetrics = ctx.measureText(roleText);
  const pillW = Math.min(idBoxW - 80, Math.max(280, roleMetrics.width + 68));
  const pillH = 54;
  drawRoundedRect(ctx, CARD_WIDTH / 2 - pillW / 2, roleY - pillH / 2, pillW, pillH, 27);
  ctx.fillStyle = 'rgba(16, 185, 129, 0.28)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(167, 243, 208, 0.50)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = '#ECFDF5';
  ctx.fillText(roleText, CARD_WIDTH / 2, roleY + 1);

  // Kwarda / Qabilah PTMA
  const orgText = formatOrgOrigin(record);
  ctx.fillStyle = 'rgba(224, 242, 254, 0.94)';
  ctx.font = '600 25px "Plus Jakarta Sans", "Inter", system-ui, -apple-system, sans-serif';
  const orgLines = wrapCanvasText(ctx, orgText, idBoxW - 76, 2);
  const orgStartY = orgLines.length === 1 ? idBoxY + 266 : idBoxY + 252;
  orgLines.forEach((line, i) => {
    ctx.fillText(line, CARD_WIDTH / 2, orgStartY + i * 32);
  });

  // Nomor KTA HW Jateng
  const ktaLabelY = idBoxY + 332;
  ctx.fillStyle = 'rgba(167, 243, 208, 0.85)';
  ctx.font = '700 20px "Plus Jakarta Sans", "Inter", system-ui, -apple-system, sans-serif';
  ctx.fillText('NOMOR KTA HW JAWA TENGAH', CARD_WIDTH / 2, ktaLabelY);

  ctx.fillStyle = '#FDE68A';
  ctx.font = '900 36px "JetBrains Mono", "Fira Code", ui-monospace, monospace';
  ctx.fillText(record.ktaNumber || '-', CARD_WIDTH / 2, ktaLabelY + 42);

  // Center QR Code inside crisp white rounded container
  const qrFrameSize = 656;
  const qrFrameX = (CARD_WIDTH - qrFrameSize) / 2;
  const qrFrameY = 1004;

  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.30)';
  ctx.shadowBlur = 42;
  ctx.shadowOffsetY = 16;
  drawRoundedRect(ctx, qrFrameX, qrFrameY, qrFrameSize, qrFrameSize, 52);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.restore();

  // Subtle inner emerald outline inside white frame
  drawRoundedRect(ctx, qrFrameX + 14, qrFrameY + 14, qrFrameSize - 28, qrFrameSize - 28, 40);
  ctx.strokeStyle = '#D1FAE5';
  ctx.lineWidth = 3;
  ctx.stroke();

  // Render crisp high-error-correction QR Code containing ONLY the opaque token
  const qrCanvas = document.createElement('canvas');
  await QRCode.toCanvas(qrCanvas, record.qrToken, {
    width: 560,
    margin: 2,
    errorCorrectionLevel: 'H',
    color: {
      dark: '#052E24',
      light: '#FFFFFF'
    }
  });

  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(qrCanvas, qrFrameX + (qrFrameSize - 560) / 2, qrFrameY + (qrFrameSize - 560) / 2, 560, 560);
  ctx.imageSmoothingEnabled = true;

  // Label below QR Code
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '900 34px "Plus Jakarta Sans", "Inter", system-ui, -apple-system, sans-serif';
  ctx.fillText('QR CODE HW DIGITAL', CARD_WIDTH / 2, qrFrameY + qrFrameSize + 74);

  ctx.fillStyle = 'rgba(167, 243, 208, 0.88)';
  ctx.font = '600 22px "Plus Jakarta Sans", "Inter", system-ui, -apple-system, sans-serif';
  ctx.fillText(
    'Tunjukkan kepada Panitia untuk Presensi Kegiatan Resmi HW',
    CARD_WIDTH / 2,
    qrFrameY + qrFrameSize + 120
  );

  // Footer: www.satuhw.com
  ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
  ctx.fillRect(260, CARD_HEIGHT - 134, CARD_WIDTH - 520, 2);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '800 30px "Plus Jakarta Sans", "Inter", system-ui, -apple-system, sans-serif';
  ctx.fillText('www.satuhw.com', CARD_WIDTH / 2, CARD_HEIGHT - 84);

  return canvas;
}

export async function renderDigitalCardCanvas(
  record: MemberQrRecord,
  side: DigitalCardSide = 'front',
  photoUrl?: string | null
): Promise<HTMLCanvasElement> {
  if (side === 'back') {
    return renderDigitalCardBackCanvas(record);
  }
  return renderDigitalCardFrontCanvas(record, photoUrl);
}

export async function renderDigitalCardDataUrl(
  record: MemberQrRecord,
  side: DigitalCardSide = 'front',
  photoUrl?: string | null
): Promise<string> {
  const canvas = await renderDigitalCardCanvas(record, side, photoUrl);
  return canvas.toDataURL('image/png', 1.0);
}

export async function renderDigitalCardPairDataUrls(
  record: MemberQrRecord,
  photoUrl?: string | null
): Promise<{ frontUrl: string; backUrl: string }> {
  const [frontCanvas, backCanvas] = await Promise.all([
    renderDigitalCardFrontCanvas(record, photoUrl),
    renderDigitalCardBackCanvas(record)
  ]);
  return {
    frontUrl: frontCanvas.toDataURL('image/png', 1.0),
    backUrl: backCanvas.toDataURL('image/png', 1.0)
  };
}

export async function downloadDigitalCardPng(
  record: MemberQrRecord,
  side: DigitalCardSide = 'front',
  photoUrl?: string | null
): Promise<string> {
  const dataUrl = await renderDigitalCardDataUrl(record, side, photoUrl);
  const suffix = side === 'front' ? 'DEPAN' : 'BELAKANG';
  const filename = `KTA-HW-${sanitizeKtaFilename(record.ktaNumber)}-${suffix}.png`;
  const link = document.createElement('a');
  link.href = dataUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  return filename;
}

export async function downloadDigitalCardPdf(
  record: MemberQrRecord,
  photoUrl?: string | null
): Promise<string> {
  const { frontUrl, backUrl } = await renderDigitalCardPairDataUrls(record, photoUrl);
  const filename = `KTA-HW-${sanitizeKtaFilename(record.ktaNumber)}-DEPAN-BELAKANG.pdf`;
  // Exact 3:5 proportional 2-page card PDF (90mm x 150mm at 338 DPI print-grade clarity)
  // Page 1: Kartu Depan (Foto & Identitas), Page 2: Kartu Belakang (QR Code)
  const pdf = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: [90, 150],
    compress: true
  });
  pdf.addImage(frontUrl, 'PNG', 0, 0, 90, 150, undefined, 'FAST');
  pdf.addPage([90, 150], 'portrait');
  pdf.addImage(backUrl, 'PNG', 0, 0, 90, 150, undefined, 'FAST');
  pdf.save(filename);
  return filename;
}
