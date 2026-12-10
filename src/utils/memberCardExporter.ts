import QRCode from 'qrcode';
import { jsPDF } from 'jspdf';
import type { MemberQrRecord } from '../types';

export const HW_OFFICIAL_LOGO_URL = 'https://upload.wikimedia.org/wikipedia/id/b/ba/Logo_Hizbul_Wathan.png';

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
        // Long single token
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

async function loadImageCorsSafe(url: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.referrerPolicy = 'no-referrer';
    const timer = window.setTimeout(() => resolve(null), 5000);
    img.onload = () => {
      window.clearTimeout(timer);
      resolve(img);
    };
    img.onerror = () => {
      window.clearTimeout(timer);
      resolve(null);
    };
    img.src = url;
  });
}

export async function renderDigitalCardCanvas(record: MemberQrRecord): Promise<HTMLCanvasElement> {
  const canvas = document.createElement('canvas');
  canvas.width = CARD_WIDTH;
  canvas.height = CARD_HEIGHT;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Browser tidak mendukung rendering kanvas Kartu Anggota Digital.');
  }

  // 1. Background: Deep Green to Teal Blue vertical-diagonal premium gradient
  const bgGrad = ctx.createLinearGradient(0, 0, CARD_WIDTH * 0.45, CARD_HEIGHT);
  bgGrad.addColorStop(0, '#043B2C');
  bgGrad.addColorStop(0.35, '#065F46');
  bgGrad.addColorStop(0.72, '#0B6E7D');
  bgGrad.addColorStop(1, '#0A4362');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, CARD_WIDTH, CARD_HEIGHT);

  // Subtle decorative atmospheric glows & clean architectural arcs
  ctx.save();
  const topGlow = ctx.createRadialGradient(CARD_WIDTH * 0.85, 160, 40, CARD_WIDTH * 0.85, 160, 560);
  topGlow.addColorStop(0, 'rgba(52, 211, 153, 0.22)');
  topGlow.addColorStop(1, 'rgba(52, 211, 153, 0)');
  ctx.fillStyle = topGlow;
  ctx.fillRect(0, 0, CARD_WIDTH, CARD_HEIGHT);

  const bottomGlow = ctx.createRadialGradient(CARD_WIDTH * 0.14, CARD_HEIGHT - 220, 40, CARD_WIDTH * 0.14, CARD_HEIGHT - 220, 540);
  bottomGlow.addColorStop(0, 'rgba(56, 189, 248, 0.22)');
  bottomGlow.addColorStop(1, 'rgba(56, 189, 248, 0)');
  ctx.fillStyle = bottomGlow;
  ctx.fillRect(0, 0, CARD_WIDTH, CARD_HEIGHT);

  // Subtle crisp inner border frame
  drawRoundedRect(ctx, 38, 38, CARD_WIDTH - 76, CARD_HEIGHT - 76, 56);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
  ctx.lineWidth = 3;
  ctx.stroke();

  // Top gold-emerald organizational accent strip
  const accentGrad = ctx.createLinearGradient(220, 0, CARD_WIDTH - 220, 0);
  accentGrad.addColorStop(0, 'rgba(251, 191, 36, 0)');
  accentGrad.addColorStop(0.5, 'rgba(251, 191, 36, 0.92)');
  accentGrad.addColorStop(1, 'rgba(251, 191, 36, 0)');
  ctx.fillStyle = accentGrad;
  ctx.fillRect(220, 40, CARD_WIDTH - 440, 6);
  ctx.restore();

  // 2. Top Header: Official Hizbul Wathan Logo + Organization Title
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

  // Title: HIZBUL WATHAN / JAWA TENGAH
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '900 54px "Plus Jakarta Sans", "Inter", system-ui, -apple-system, sans-serif';
  ctx.fillText('HIZBUL WATHAN', CARD_WIDTH / 2, 348);

  ctx.fillStyle = '#A7F3D0';
  ctx.font = '800 32px "Plus Jakarta Sans", "Inter", system-ui, -apple-system, sans-serif';
  ctx.fillText('JAWA TENGAH', CARD_WIDTH / 2, 402);

  // Clean subtle divider
  ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
  ctx.fillRect(CARD_WIDTH / 2 - 140, 444, 280, 3);

  // Subtitle tag: KARTU ANGGOTA DIGITAL
  ctx.fillStyle = 'rgba(255, 255, 255, 0.78)';
  ctx.font = '700 22px "Plus Jakarta Sans", "Inter", system-ui, -apple-system, sans-serif';
  ctx.fillText('KARTU ANGGOTA DIGITAL RESMI', CARD_WIDTH / 2, 484);

  // 3. Member Identity Card Box (translucent glass panel)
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
  const orgParts = [record.kwarda, record.qabilah]
    .map((s) => String(s || '').trim())
    .filter((s) => s && s !== '-');
  const orgText = orgParts.length > 0 ? orgParts.join(' · ') : 'Kwartir Wilayah Jawa Tengah';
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

  // 4. Center QR Code inside crisp white rounded container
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
  ctx.fillText('Tunjukkan kepada Panitia untuk Presensi Kegiatan Resmi HW', CARD_WIDTH / 2, qrFrameY + qrFrameSize + 120);

  // 5. Footer: www.satuhw.com
  ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
  ctx.fillRect(260, CARD_HEIGHT - 134, CARD_WIDTH - 520, 2);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '800 30px "Plus Jakarta Sans", "Inter", system-ui, -apple-system, sans-serif';
  ctx.fillText('www.satuhw.com', CARD_WIDTH / 2, CARD_HEIGHT - 84);

  return canvas;
}

export async function renderDigitalCardDataUrl(record: MemberQrRecord): Promise<string> {
  const canvas = await renderDigitalCardCanvas(record);
  return canvas.toDataURL('image/png', 1.0);
}

export async function downloadDigitalCardPng(record: MemberQrRecord): Promise<string> {
  const dataUrl = await renderDigitalCardDataUrl(record);
  const filename = `KTA-HW-${sanitizeKtaFilename(record.ktaNumber)}.png`;
  const link = document.createElement('a');
  link.href = dataUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  return filename;
}

export async function downloadDigitalCardPdf(record: MemberQrRecord): Promise<string> {
  const dataUrl = await renderDigitalCardDataUrl(record);
  const filename = `KTA-HW-${sanitizeKtaFilename(record.ktaNumber)}.pdf`;
  // Exact 3:5 proportional card PDF (90mm x 150mm at 338 DPI print-grade clarity)
  const pdf = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: [90, 150],
    compress: true
  });
  pdf.addImage(dataUrl, 'PNG', 0, 0, 90, 150, undefined, 'FAST');
  pdf.save(filename);
  return filename;
}
