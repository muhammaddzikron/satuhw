import * as XLSX from 'xlsx';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  GRADE_LABEL_MAP,
  TRAINER_EVALUATION_INDICATORS,
  TrainerAggregatedSummary,
  TrainerEvaluationRecord,
  computeSingleEvaluationAverage,
} from '../types/trainerEvaluation';

const sanitizeFilePart = (raw: string, fallback = 'Data'): string => {
  const cleaned = String(raw || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 48);
  return cleaned || fallback;
};

const getTodayStamp = (): string => new Date().toISOString().split('T')[0];

const formatDateId = (iso?: string): string => {
  if (!iso) return '-';
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return iso;
  return new Date(ms).toLocaleString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
};

const applyWorksheetAutoWidths = (ws: XLSX.WorkSheet, rows: Record<string, any>[], maxWidth = 46) => {
  if (!rows.length) return;
  const keys = Object.keys(rows[0]);
  ws['!cols'] = keys.map((key) => {
    const longest = rows.reduce((maxLen, row) => {
      const val = row[key] !== undefined && row[key] !== null ? String(row[key]) : '';
      const firstLineLen = val.split('\n').reduce((m, line) => Math.max(m, line.length), 0);
      return Math.max(maxLen, firstLineLen);
    }, key.length);
    return { wch: Math.min(Math.max(longest + 3, 10), maxWidth) };
  });
};

const drawPdfHeader = (doc: jsPDF, title: string, subtitleLines: string[]): number => {
  const pageWidth = doc.internal.pageSize.getWidth();
  doc.setFillColor(20, 83, 45);
  doc.rect(0, 0, pageWidth, 24, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text(title, 14, 11);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  const nowStr = new Date().toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' });
  doc.text(`SATU HW JATENG · Kwartir Wilayah Hizbul Wathan Jawa Tengah  |  Dicetak: ${nowStr}`, 14, 18.5);

  doc.setTextColor(51, 65, 85);
  doc.setFontSize(8.5);
  let y = 30;
  subtitleLines.forEach((line) => {
    doc.text(line, 14, y);
    y += 4.8;
  });
  return y + 2;
};

/**
 * Export full Admin Rekap Penilaian Pelatih to multi-sheet Excel (.xlsx):
 * - Sheet 1: Rekap Per Pelatih
 * - Sheet 2: Distribusi Nilai A/B/C/D (10 Indikator)
 * - Sheet 3: Detail Penilaian Peserta
 * - Sheet 4: Saran untuk Pelatih
 */
export const exportTrainerEvaluationsExcel = (
  trainerSummaries: TrainerAggregatedSummary[],
  evaluations: TrainerEvaluationRecord[],
  filterLabel = 'Semua Program'
): void => {
  const wb = XLSX.utils.book_new();

  // Sheet 1: Rekap Per Pelatih
  const recapRows = trainerSummaries.map((s, idx) => ({
    No: idx + 1,
    'Nama Pelatih': s.trainerName,
    Peran: s.trainerRole,
    'Nama Pelatihan': s.trainingName,
    'Jumlah Penilai': s.evaluatorCount,
    'Target Peserta': s.targetParticipantCount,
    'Belum Menilai': s.notEvaluatedCount,
    'Persentase Penilai (%)': `${s.responseRatePct}%`,
    'Rata-rata Skor (1-4)': s.evaluatorCount > 0 ? s.averageScore.toFixed(2) : '-',
    'Capaian (%)': s.evaluatorCount > 0 ? `${s.achievementPct}%` : '-',
    Predikat: s.predicate,
    'Total A': s.gradeTotals.A,
    'Total B': s.gradeTotals.B,
    'Total C': s.gradeTotals.C,
    'Total D': s.gradeTotals.D,
    Status:
      s.evaluatorCount === 0
        ? 'Belum Dinilai'
        : s.targetParticipantCount > 0 && s.evaluatorCount >= s.targetParticipantCount
          ? 'Lengkap'
          : 'Berjalan',
  }));
  const wsRecap = XLSX.utils.json_to_sheet(
    recapRows.length > 0 ? recapRows : [{ Keterangan: 'Belum ada data rekap penilaian pelatih.' }]
  );
  applyWorksheetAutoWidths(wsRecap, recapRows);
  XLSX.utils.book_append_sheet(wb, wsRecap, 'Rekap Per Pelatih');

  // Sheet 2: Distribusi A/B/C/D per 10 Indikator
  const distRows: Record<string, any>[] = [];
  trainerSummaries.forEach((s) => {
    s.indicatorStats.forEach((ind) => {
      distRows.push({
        'Nama Pelatih': s.trainerName,
        'Nama Pelatihan': s.trainingName,
        'No Indikator': ind.num,
        'Aspek Penilaian': ind.label,
        'A (Baik Sekali)': ind.countA,
        'B (Baik)': ind.countB,
        'C (Cukup)': ind.countC,
        'D (Kurang)': ind.countD,
        'Jumlah Penilai': ind.totalResponses,
        'Skor Rata-rata': ind.totalResponses > 0 ? ind.averageScore.toFixed(2) : '-',
        'Capaian (%)': ind.totalResponses > 0 ? `${ind.achievementPct}%` : '-',
      });
    });
  });
  const wsDist = XLSX.utils.json_to_sheet(
    distRows.length > 0 ? distRows : [{ Keterangan: 'Belum ada data distribusi indikator.' }]
  );
  applyWorksheetAutoWidths(wsDist, distRows);
  XLSX.utils.book_append_sheet(wb, wsDist, 'Distribusi Indikator');

  // Sheet 3: Detail Penilaian Per Peserta
  const detailRows = evaluations.map((ev, idx) => {
    const avg = computeSingleEvaluationAverage(ev.answers);
    const row: Record<string, any> = {
      No: idx + 1,
      'Waktu Penilaian': formatDateId(ev.createdAt),
      'Nama Pelatihan': ev.trainingName,
      'Nama Pelatih': ev.trainerName,
      'Nama Peserta': ev.participantName,
      'No KTA': ev.participantNoKta || '-',
      'Asal Kwarda': ev.participantAsalDaerah || '-',
    };
    TRAINER_EVALUATION_INDICATORS.forEach((ind) => {
      const g = ev.answers[ind.key];
      row[`${ind.num}. ${ind.shortLabel}`] = g ? `${g} (${GRADE_LABEL_MAP[g]})` : '-';
    });
    row['Skor Rata-rata'] = avg.averageScore.toFixed(2);
    row['Capaian (%)'] = `${avg.achievementPct}%`;
    row['Saran untuk Pelatih'] = ev.suggestions || '-';
    return row;
  });
  const wsDetail = XLSX.utils.json_to_sheet(
    detailRows.length > 0 ? detailRows : [{ Keterangan: 'Belum ada data penilaian peserta.' }]
  );
  applyWorksheetAutoWidths(wsDetail, detailRows);
  XLSX.utils.book_append_sheet(wb, wsDetail, 'Detail Penilaian Peserta');

  // Sheet 4: Saran untuk Pelatih
  const suggestionRows = evaluations
    .filter((ev) => String(ev.suggestions || '').trim().length > 0)
    .map((ev, idx) => ({
      No: idx + 1,
      Tanggal: formatDateId(ev.createdAt),
      'Nama Pelatihan': ev.trainingName,
      'Nama Pelatih': ev.trainerName,
      'Nama Peserta': ev.participantName,
      'Saran untuk Pelatih': ev.suggestions,
    }));
  const wsSaran = XLSX.utils.json_to_sheet(
    suggestionRows.length > 0 ? suggestionRows : [{ Keterangan: 'Belum ada saran tertulis dari peserta.' }]
  );
  applyWorksheetAutoWidths(wsSaran, suggestionRows, 65);
  XLSX.utils.book_append_sheet(wb, wsSaran, 'Saran untuk Pelatih');

  const fileName = `Rekap_Penilaian_Pelatih_${sanitizeFilePart(filterLabel, 'Semua')}_${getTodayStamp()}.xlsx`;
  XLSX.writeFile(wb, fileName);
};

/**
 * Export full Admin Rekap Penilaian Pelatih to formatted PDF (.pdf).
 */
export const exportTrainerEvaluationsPdf = (
  trainerSummaries: TrainerAggregatedSummary[],
  evaluations: TrainerEvaluationRecord[],
  filterLabel = 'Semua Program'
): void => {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });

  const startY = drawPdfHeader(doc, 'REKAP PENILAIAN KINERJA PELATIH — SATU HW JATENG', [
    `Filter Program: ${filterLabel}`,
    `Total Pelatih Tercatat: ${trainerSummaries.length}   |   Total Penilaian Masuk: ${evaluations.length}`,
  ]);

  // Table 1: Rekap Per Pelatih
  autoTable(doc, {
    startY,
    head: [[
      'No',
      'Nama Pelatih',
      'Nama Pelatihan',
      'Penilai',
      'A',
      'B',
      'C',
      'D',
      'Skor (1-4)',
      'Capaian',
      'Status',
    ]],
    body:
      trainerSummaries.length > 0
        ? trainerSummaries.map((s, idx) => [
            String(idx + 1),
            `${s.trainerName}${s.trainerRole === 'Asisten Pelatih' ? ' (Asisten)' : ''}`,
            s.trainingName,
            `${s.evaluatorCount}/${s.targetParticipantCount || s.evaluatorCount}`,
            String(s.gradeTotals.A),
            String(s.gradeTotals.B),
            String(s.gradeTotals.C),
            String(s.gradeTotals.D),
            s.evaluatorCount > 0 ? s.averageScore.toFixed(2) : '-',
            s.evaluatorCount > 0 ? `${s.achievementPct}%` : '-',
            s.evaluatorCount === 0
              ? 'Belum Dinilai'
              : s.targetParticipantCount > 0 && s.evaluatorCount >= s.targetParticipantCount
                ? 'Lengkap'
                : 'Berjalan',
          ])
        : [['-', 'Belum ada data penilaian pelatih', '', '', '', '', '', '', '', '', '']],
    theme: 'grid',
    styles: { fontSize: 8, cellPadding: 2.2 },
    headStyles: { fillColor: [20, 83, 45], textColor: 255, fontStyle: 'bold' },
    alternateRowStyles: { fillColor: [248, 250, 252] },
  });

  // Page 2: Detail Penilaian Peserta & Saran
  if (evaluations.length > 0) {
    doc.addPage('a4', 'landscape');
    const detailY = drawPdfHeader(doc, 'DETAIL PENILAIAN PESERTA & SARAN UNTUK PELATIH', [
      `Filter Program: ${filterLabel}   |   Total Penilaian: ${evaluations.length}`,
      'Keterangan Skor Indikator: A = Baik Sekali (4), B = Baik (3), C = Cukup (2), D = Kurang (1)',
    ]);

    autoTable(doc, {
      startY: detailY,
      head: [[
        'No',
        'Peserta',
        'Pelatih',
        'Pelatihan',
        '1', '2', '3', '4', '5', '6', '7', '8', '9', '10',
        'Skor',
        'Saran untuk Pelatih',
      ]],
      body: evaluations.map((ev, idx) => {
        const avg = computeSingleEvaluationAverage(ev.answers);
        return [
          String(idx + 1),
          ev.participantName,
          ev.trainerName,
          ev.trainingName,
          ...TRAINER_EVALUATION_INDICATORS.map((ind) => ev.answers[ind.key] || '-'),
          avg.averageScore.toFixed(2),
          ev.suggestions || '-',
        ];
      }),
      theme: 'grid',
      styles: { fontSize: 7.2, cellPadding: 1.8, overflow: 'linebreak' },
      headStyles: { fillColor: [15, 118, 110], textColor: 255, fontStyle: 'bold' },
      columnStyles: {
        15: { cellWidth: 55 },
      },
    });
  }

  const fileName = `Rekap_Penilaian_Pelatih_${sanitizeFilePart(filterLabel, 'Semua')}_${getTodayStamp()}.pdf`;
  doc.save(fileName);
};

/**
 * Export Single Trainer Evaluation Detail to PDF (.pdf).
 */
export const exportSingleTrainerDetailPdf = (summary: TrainerAggregatedSummary): void => {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const startY = drawPdfHeader(doc, `LAPORAN EVALUASI PELATIH — ${summary.trainerName.toUpperCase()}`, [
    `Program Pelatihan: ${summary.trainingName}   |   Peran: ${summary.trainerRole}`,
    `Jumlah Penilai: ${summary.evaluatorCount} dari ${summary.targetParticipantCount} peserta (${summary.responseRatePct}%)   |   Skor Rata-rata: ${summary.averageScore.toFixed(2)} / 4.00 (${summary.achievementPct}% — ${summary.predicate})`,
  ]);

  autoTable(doc, {
    startY,
    head: [['No', 'Aspek Penilaian', 'A', 'B', 'C', 'D', 'Skor', 'Capaian']],
    body: summary.indicatorStats.map((ind) => [
      String(ind.num),
      ind.label,
      String(ind.countA),
      String(ind.countB),
      String(ind.countC),
      String(ind.countD),
      ind.totalResponses > 0 ? ind.averageScore.toFixed(2) : '-',
      ind.totalResponses > 0 ? `${ind.achievementPct}%` : '-',
    ]),
    theme: 'grid',
    styles: { fontSize: 8.5, cellPadding: 2.4 },
    headStyles: { fillColor: [20, 83, 45], textColor: 255, fontStyle: 'bold' },
    alternateRowStyles: { fillColor: [248, 250, 252] },
  });

  const afterTableY = (doc as any).lastAutoTable?.finalY ? (doc as any).lastAutoTable.finalY + 8 : startY + 80;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(15, 23, 42);
  doc.text('Daftar Penilai & Saran untuk Pelatih', 14, afterTableY);

  autoTable(doc, {
    startY: afterTableY + 3,
    head: [['No', 'Nama Peserta', 'Skor', 'Tanggal', 'Saran untuk Pelatih']],
    body:
      summary.evaluations.length > 0
        ? summary.evaluations.map((ev, idx) => {
            const avg = computeSingleEvaluationAverage(ev.answers);
            return [
              String(idx + 1),
              ev.participantName,
              `${avg.averageScore.toFixed(2)} (${avg.achievementPct}%)`,
              formatDateId(ev.createdAt),
              ev.suggestions || '-',
            ];
          })
        : [['-', 'Belum ada peserta yang memberikan penilaian.', '', '', '']],
    theme: 'grid',
    styles: { fontSize: 8, cellPadding: 2.2, overflow: 'linebreak' },
    headStyles: { fillColor: [15, 118, 110], textColor: 255, fontStyle: 'bold' },
    columnStyles: { 4: { cellWidth: 72 } },
  });

  const fileName = `Evaluasi_Pelatih_${sanitizeFilePart(summary.trainerName, 'Pelatih')}_${getTodayStamp()}.pdf`;
  doc.save(fileName);
};
