import jsPDF from 'jspdf';
import QRCode from 'qrcode';
import { SktStlRecord } from '../types';
import { formatIndonesianDateLong, getSktJenjangLabel } from './sktUtils';

const HW_LOGO_URL = 'https://upload.wikimedia.org/wikipedia/id/b/ba/Logo_Hizbul_Wathan.png';

/**
 * Loads an image safely with CORS anonymous so canvas export never taints.
 * Falls back cleanly to null if external host blocks CORS.
 */
function loadImageSafe(url: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    const timer = window.setTimeout(() => resolve(null), 4000);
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

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const words = String(text || '').split(/\s+/).filter(Boolean);
  if (words.length === 0) return [''];
  const lines: string[] = [];
  let current = words[0];
  for (let i = 1; i < words.length; i++) {
    const test = `${current} ${words[i]}`;
    if (ctx.measureText(test).width <= maxWidth) {
      current = test;
    } else {
      lines.push(current);
      current = words[i];
    }
  }
  lines.push(current);
  return lines;
}

/**
 * Draws a crisp vector fallback HW sun emblem when external logo is unreachable.
 */
function drawFallbackHwEmblem(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number) {
  ctx.save();
  ctx.translate(cx, cy);
  // 12 sun rays
  ctx.fillStyle = '#065f46';
  for (let i = 0; i < 12; i++) {
    ctx.save();
    ctx.rotate((i * Math.PI) / 6);
    ctx.beginPath();
    ctx.moveTo(-r * 0.12, -r * 0.55);
    ctx.lineTo(0, -r);
    ctx.lineTo(r * 0.12, -r * 0.55);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
  // Inner green circle with gold ring
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.58, 0, Math.PI * 2);
  ctx.fillStyle = '#064e3b';
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = '#d97706';
  ctx.stroke();

  ctx.fillStyle = '#fef3c7';
  ctx.font = `bold ${Math.round(r * 0.44)}px Georgia, serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('HW', 0, 2);
  ctx.restore();
}

/**
 * Renders the formal A4 Portrait (1240 x 1754 px @ 150 DPI) Surat Tanda Lulus (STL)
 * strictly obeying all official SATU HW STL specifications:
 * - No pas foto area
 * - No NBM column -> uses "No. KTA HW Jateng"
 * - Consistent "Qabilah" spelling
 * - Dynamic official tingkat title (e.g. ATHFAL MELATI SATU, PENGENAL PURWA, etc.)
 * - Unique immutable STL number, QR authenticity code, and formal Pemimpin Qabilah signature block.
 */
export async function renderStlToCanvas(stl: SktStlRecord): Promise<HTMLCanvasElement> {
  const W = 1240;
  const H = 1754;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D tidak didukung browser.');

  // 1. Warm ivory parchment background
  ctx.fillStyle = '#fffdf7';
  ctx.fillRect(0, 0, W, H);

  // Subtle decorative emerald corner tint
  const topGrad = ctx.createLinearGradient(0, 0, W, 380);
  topGrad.addColorStop(0, 'rgba(6, 95, 70, 0.06)');
  topGrad.addColorStop(0.5, 'rgba(217, 119, 6, 0.04)');
  topGrad.addColorStop(1, 'rgba(6, 95, 70, 0.06)');
  ctx.fillStyle = topGrad;
  ctx.fillRect(46, 46, W - 92, H - 92);

  // 2. Formal ornate double border frame (Emerald + Gold)
  ctx.strokeStyle = '#065f46';
  ctx.lineWidth = 10;
  ctx.strokeRect(44, 44, W - 88, H - 88);

  ctx.strokeStyle = '#b45309';
  ctx.lineWidth = 3;
  ctx.strokeRect(62, 62, W - 124, H - 124);

  ctx.strokeStyle = '#047857';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(72, 72, W - 144, H - 144);

  // Corner gold ornaments
  const corners = [
    [62, 62, 1, 1],
    [W - 62, 62, -1, 1],
    [62, H - 62, 1, -1],
    [W - 62, H - 62, -1, -1],
  ];
  ctx.fillStyle = '#b45309';
  corners.forEach(([x, y, dx, dy]) => {
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + dx * 36, y);
    ctx.lineTo(x, y + dy * 36);
    ctx.closePath();
    ctx.fill();
  });

  // Subtle center watermark
  ctx.save();
  ctx.globalAlpha = 0.04;
  drawFallbackHwEmblem(ctx, W / 2, H / 2 + 40, 290);
  ctx.restore();

  // 3. Top Header: Official HW Logo & Organization Identity
  const logoImg = await loadImageSafe(HW_LOGO_URL);
  if (logoImg) {
    const logoH = 128;
    const logoW = (logoImg.width / logoImg.height) * logoH;
    ctx.drawImage(logoImg, (W - logoW) / 2, 106, logoW, logoH);
  } else {
    drawFallbackHwEmblem(ctx, W / 2, 170, 62);
  }

  ctx.textAlign = 'center';
  ctx.fillStyle = '#064e3b';
  ctx.font = 'bold 34px Georgia, "Times New Roman", serif';
  ctx.fillText('GERAKAN KEPANDUAN HIZBUL WATHAN', W / 2, 286);

  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 26px Georgia, "Times New Roman", serif';
  const qabilahHeaderLines = wrapCanvasText(
    ctx,
    `QABILAH ${String(stl.qabilahName || '').toUpperCase().replace(/^QABILAH\s+/i, '')}`,
    W - 220
  );
  let cursorY = 328;
  qabilahHeaderLines.forEach((line) => {
    ctx.fillText(line, W / 2, cursorY);
    cursorY += 34;
  });

  ctx.fillStyle = '#334155';
  ctx.font = '600 22px Georgia, "Times New Roman", serif';
  const orgSub =
    stl.orgType === 'Kwarda'
      ? `KWARTIR DAERAH ${String(stl.orgName || '').toUpperCase()} – JAWA TENGAH`
      : `${String(stl.orgName || '').toUpperCase()} – JAWA TENGAH`;
  ctx.fillText(orgSub, W / 2, cursorY + 4);
  cursorY += 28;

  // Header divider line
  ctx.strokeStyle = '#065f46';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(120, cursorY + 12);
  ctx.lineTo(W - 120, cursorY + 12);
  ctx.stroke();

  ctx.strokeStyle = '#d97706';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(160, cursorY + 20);
  ctx.lineTo(W - 160, cursorY + 20);
  ctx.stroke();

  // 4. Document Title: SURAT TANDA LULUS + Nomor Surat
  cursorY += 86;
  ctx.fillStyle = '#064e3b';
  ctx.font = 'bold 48px Georgia, "Times New Roman", serif';
  ctx.fillText('SURAT TANDA LULUS', W / 2, cursorY);

  // Underline title
  ctx.strokeStyle = '#b45309';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(W / 2 - 255, cursorY + 12);
  ctx.lineTo(W / 2 + 255, cursorY + 12);
  ctx.stroke();

  cursorY += 48;
  ctx.fillStyle = '#1e293b';
  ctx.font = '600 23px Georgia, "Times New Roman", serif';
  ctx.fillText(`Nomor : ${stl.stlNumber}`, W / 2, cursorY);

  // 5. Formal Opening Statement
  cursorY += 68;
  ctx.fillStyle = '#1e293b';
  ctx.font = 'italic 22px Georgia, "Times New Roman", serif';
  ctx.fillText('Bismillahirrahmanirrahim', W / 2, cursorY);

  cursorY += 50;
  ctx.font = '23px Georgia, "Times New Roman", serif';
  const introText =
    'Pimpinan Qabilah Gerakan Kepanduan Hizbul Wathan dengan ini menerangkan bahwa anggota pandu di bawah ini:';
  const introLines = wrapCanvasText(ctx, introText, W - 260);
  introLines.forEach((line) => {
    ctx.fillText(line, W / 2, cursorY);
    cursorY += 34;
  });

  // 6. Participant Identity Table (NO Pas Foto, NO NBM -> uses No. KTA HW Jateng)
  cursorY += 30;
  const boxX = 148;
  const boxW = W - 296;
  const rows: Array<[string, string]> = [
    ['Nama Lengkap', stl.namaLengkap || '-'],
    ['No. KTA HW Jateng', stl.noKta || '-'],
    ['Asal Qabilah', stl.qabilahName || '-'],
    ['Kwarda / PTMA', stl.orgName || '-'],
    ['Jenjang Kepanduan', getSktJenjangLabel(stl.jenjang)],
    ['Tanggal Pelantikan', formatIndonesianDateLong(stl.tanggalPelantikan)],
  ];

  const rowHeight = 52;
  const boxH = rows.length * rowHeight + 36;

  // Soft formal card behind identity
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 1.5;
  ctx.fillRect(boxX, cursorY, boxW, boxH);
  ctx.strokeRect(boxX, cursorY, boxW, boxH);

  ctx.textAlign = 'left';
  let rowY = cursorY + 46;
  rows.forEach(([label, val], idx) => {
    ctx.fillStyle = '#475569';
    ctx.font = '600 22px Georgia, "Times New Roman", serif';
    ctx.fillText(label, boxX + 34, rowY);

    ctx.fillStyle = '#475569';
    ctx.fillText(':', boxX + 306, rowY);

    ctx.fillStyle = idx === 0 ? '#064e3b' : '#0f172a';
    ctx.font = idx === 0 ? 'bold 25px Georgia, "Times New Roman", serif' : '600 22px Georgia, "Times New Roman", serif';
    const valLines = wrapCanvasText(ctx, val, boxW - 365);
    ctx.fillText(valLines[0] || '-', boxX + 332, rowY);

    if (idx < rows.length - 1) {
      ctx.strokeStyle = '#f1f5f9';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(boxX + 26, rowY + 16);
      ctx.lineTo(boxX + boxW - 26, rowY + 16);
      ctx.stroke();
    }
    rowY += rowHeight;
  });

  cursorY += boxH + 54;

  // 7. Official Declaration of Graduation & Dynamic Tingkatan Ribbon
  ctx.textAlign = 'center';
  ctx.fillStyle = '#1e293b';
  ctx.font = '23px Georgia, "Times New Roman", serif';
  const stmtLines = wrapCanvasText(
    ctx,
    'Telah mengikuti dan memenuhi seluruh Syarat Kenaikan Tingkat (SKT) Gerakan Kepanduan Hizbul Wathan serta dinyatakan:',
    W - 260
  );
  stmtLines.forEach((line) => {
    ctx.fillText(line, W / 2, cursorY);
    cursorY += 34;
  });

  cursorY += 20;
  ctx.fillStyle = '#065f46';
  ctx.font = 'bold 34px Georgia, "Times New Roman", serif';
  ctx.fillText('L U L U S', W / 2, cursorY);

  // Highlighted formal Tingkat banner
  cursorY += 26;
  const ribbonW = 760;
  const ribbonH = 74;
  const ribbonX = (W - ribbonW) / 2;
  ctx.fillStyle = '#065f46';
  ctx.fillRect(ribbonX, cursorY, ribbonW, ribbonH);
  ctx.strokeStyle = '#d97706';
  ctx.lineWidth = 3;
  ctx.strokeRect(ribbonX + 5, cursorY + 5, ribbonW - 10, ribbonH - 10);

  ctx.fillStyle = '#fef3c7';
  ctx.font = 'bold 30px Georgia, "Times New Roman", serif';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(stl.tingkatStlLabel || '').toUpperCase(), W / 2, cursorY + ribbonH / 2 + 2);
  ctx.textBaseline = 'alphabetic';

  cursorY += ribbonH + 46;
  ctx.fillStyle = '#334155';
  ctx.font = '21px Georgia, "Times New Roman", serif';
  const closingLines = wrapCanvasText(
    ctx,
    'Dengan demikian yang bersangkutan berhak mengenakan Tanda Kenaikan Tingkat sesuai ketentuan Gerakan Kepanduan Hizbul Wathan.',
    W - 260
  );
  closingLines.forEach((line) => {
    ctx.fillText(line, W / 2, cursorY);
    cursorY += 30;
  });

  // 8. Bottom Section: Authenticity QR (left) & Place/Date + Signature of Pemimpin Qabilah (right)
  const footerTop = Math.max(cursorY + 34, 1365);

  // Left: Verification QR Code
  try {
    const qrPayload = JSON.stringify({
      app: 'SATU-HW-SKT',
      stl: stl.stlNumber,
      nama: stl.namaLengkap,
      kta: stl.noKta,
      tingkat: stl.tingkatStlLabel,
      qabilah: stl.qabilahName,
    });
    const qrDataUrl = await QRCode.toDataURL(qrPayload, {
      width: 164,
      margin: 1,
      color: { dark: '#064e3b', light: '#ffffff' },
    });
    const qrImg = await loadImageSafe(qrDataUrl);
    if (qrImg) {
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 1.5;
      ctx.fillRect(148, footerTop + 8, 174, 174);
      ctx.strokeRect(148, footerTop + 8, 174, 174);
      ctx.drawImage(qrImg, 153, footerTop + 13, 164, 164);

      ctx.textAlign = 'left';
      ctx.fillStyle = '#475569';
      ctx.font = '600 15px sans-serif';
      ctx.fillText('Terverifikasi Digital SATU HW', 148, footerTop + 206);
      ctx.fillStyle = '#64748b';
      ctx.font = '14px monospace';
      ctx.fillText(stl.stlNumber, 148, footerTop + 226);
    }
  } catch {
    // Non-blocking QR fallback
  }

  // Right: Place, Date of Issuance & Pemimpin Qabilah Signature Block
  const sigCenterX = W - 340;
  ctx.textAlign = 'center';
  ctx.fillStyle = '#1e293b';
  ctx.font = '21px Georgia, "Times New Roman", serif';
  ctx.fillText(
    `${stl.tempatPenerbitan || stl.orgName}, ${formatIndonesianDateLong(stl.tanggalPenerbitan)}`,
    sigCenterX,
    footerTop + 26
  );

  ctx.font = 'bold 21px Georgia, "Times New Roman", serif';
  ctx.fillText(stl.jabatanPenandatangan || 'Pemimpin Qabilah', sigCenterX, footerTop + 60);

  ctx.fillStyle = '#64748b';
  ctx.font = 'italic 16px Georgia, "Times New Roman", serif';
  ctx.fillText('(Tanda Tangan & Stempel Qabilah)', sigCenterX, footerTop + 130);

  // Signature line & name
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(sigCenterX - 165, footerTop + 190);
  ctx.lineTo(sigCenterX + 165, footerTop + 190);
  ctx.stroke();

  ctx.fillStyle = '#064e3b';
  ctx.font = 'bold 23px Georgia, "Times New Roman", serif';
  ctx.fillText(stl.pemimpinQabilah || 'Pemimpin Qabilah', sigCenterX, footerTop + 222);

  // Bottom motto strip
  ctx.fillStyle = '#065f46';
  ctx.font = 'italic 17px Georgia, "Times New Roman", serif';
  ctx.textAlign = 'center';
  ctx.fillText('Fastabiqul Khairat — Sedikit Bicara Banyak Bekerja', W / 2, H - 88);

  return canvas;
}

function buildStlFilename(stl: SktStlRecord, ext: 'pdf' | 'png'): string {
  const safeName = String(stl.namaLengkap || 'Anggota')
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 40);
  const safeTingkat = String(stl.tingkat || 'SKT').replace(/[^a-zA-Z0-9]+/g, '_');
  return `STL_HW_${safeTingkat}_${safeName}.${ext}`;
}

export async function downloadStlPdf(stl: SktStlRecord): Promise<void> {
  const canvas = await renderStlToCanvas(stl);
  const imgData = canvas.toDataURL('image/jpeg', 0.95);
  const pdf = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });
  pdf.addImage(imgData, 'JPEG', 0, 0, 210, 297, undefined, 'FAST');
  pdf.save(buildStlFilename(stl, 'pdf'));
}

export async function downloadStlPng(stl: SktStlRecord): Promise<void> {
  const canvas = await renderStlToCanvas(stl);
  const pngUrl = canvas.toDataURL('image/png');
  const link = document.createElement('a');
  link.href = pngUrl;
  link.download = buildStlFilename(stl, 'png');
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}
