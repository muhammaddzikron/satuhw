import * as XLSX from 'xlsx';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  TRAINING_EVALUATION_INDICATORS,
  TrainingAggregatedStats,
  TrainingEvaluationRecord,
  computeSingleParticipantTrainingAverage,
  computeTrainingEvaluationProgress,
  formatIndonesianPercent,
  getAnswerForIndicator,
} from '../types/trainingEvaluation';

const formatDateId = (iso?: string): string => {
  if (!iso) return '-';
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return iso;
  return new Date(ms).toLocaleDateString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
};

const formatStatusLabel = (status: string): string => {
  if (status === 'completed') return 'Selesai';
  if (status === 'in_progress') return 'Sedang Dikerjakan';
  return 'Belum Dimulai';
};

export interface TrainingParticipantExportRow {
  nama: string;
  noKta: string;
  asalDaerah: string;
  programPelatihan: string;
  answeredCount: number;
  percentage: number;
  status: string;
  evaluationDate: string;
  averageScore: number;
  achievementPct: number;
  evaluation: TrainingEvaluationRecord | null;
}

/**
 * Exports 5-sheet official Excel report for Penilaian Pelatihan:
 * 1. Rekap Peserta
 * 2. Detail Jawaban Peserta (38 indikator + keterangan)
 * 3. Rekap 38 Indikator
 * 4. Rekap Kelompok
 * 5. Saran Peserta
 */
export const exportTrainingEvaluationsExcel = (
  participantRows: TrainingParticipantExportRow[],
  evaluations: TrainingEvaluationRecord[],
  stats: TrainingAggregatedStats,
  programLabel = 'Semua Pelatihan'
): void => {
  const wb = XLSX.utils.book_new();
  const completedEvals = evaluations.filter((ev) => ev.completionStatus === 'completed');

  // Sheet 1: Rekap Peserta
  const sheet1Data = participantRows.map((row, idx) => ({
    No: idx + 1,
    'Nama Peserta': row.nama,
    'No. KTA': row.noKta || '-',
    'Asal Kwarda/Daerah': row.asalDaerah || '-',
    'Program Pelatihan': row.programPelatihan,
    'Indikator Dijawab': `${row.answeredCount} / 38`,
    Progres: formatIndonesianPercent(row.percentage),
    Status: formatStatusLabel(row.status),
    'Rata-rata Skor': row.averageScore > 0 ? row.averageScore.toFixed(2) : '-',
    'Capaian (%)': row.achievementPct > 0 ? `${row.achievementPct}%` : '-',
    'Tanggal Penilaian': row.evaluationDate ? formatDateId(row.evaluationDate) : '-',
  }));
  const ws1 = XLSX.utils.json_to_sheet(
    sheet1Data.length > 0 ? sheet1Data : [{ Keterangan: 'Belum ada data peserta.' }]
  );
  ws1['!cols'] = [
    { wch: 5 },
    { wch: 28 },
    { wch: 18 },
    { wch: 22 },
    { wch: 32 },
    { wch: 16 },
    { wch: 12 },
    { wch: 18 },
    { wch: 14 },
    { wch: 12 },
    { wch: 18 },
  ];
  XLSX.utils.book_append_sheet(wb, ws1, 'Rekap Peserta');

  // Sheet 2: Detail Jawaban Setiap Peserta (38 indikator + keterangan)
  const sheet2Data = completedEvals.map((ev, idx) => {
    const avg = computeSingleParticipantTrainingAverage(ev.answers);
    const row: Record<string, any> = {
      No: idx + 1,
      'Tanggal Pengisian': formatDateId(ev.completedAt || ev.evaluationDate),
      'Nama Peserta': ev.participantName,
      'No. KTA': ev.participantNoKta || '-',
      'Program Pelatihan': ev.trainingName,
      'Rata-rata': avg.averageScore.toFixed(2),
      'Capaian (%)': `${avg.achievementPct}%`,
    };
    for (const ind of TRAINING_EVALUATION_INDICATORS) {
      const grade = getAnswerForIndicator(ev.answers, ind) || '-';
      const remark = ev.remarks?.[ind.key];
      row[`${ind.globalNum}. ${ind.label}`] = remark ? `${grade} (${remark})` : grade;
    }
    row['Saran Penyelenggaraan'] = ev.suggestions || '-';
    return row;
  });
  const ws2 = XLSX.utils.json_to_sheet(
    sheet2Data.length > 0 ? sheet2Data : [{ Keterangan: 'Belum ada penilaian selesai.' }]
  );
  XLSX.utils.book_append_sheet(wb, ws2, 'Detail Jawaban Peserta');

  // Sheet 3: Rekap 38 Indikator
  const sheet3Data = stats.indicatorStats.map((st) => ({
    No: st.indicator.globalNum,
    Kelompok: `${st.indicator.mainGroupCode}. ${st.indicator.mainGroupLabel}`,
    Subbagian: `${st.indicator.subGroupCode}. ${st.indicator.subGroupLabel}`,
    Indikator: st.indicator.label,
    'A (Baik Sekali)': st.countA,
    'B (Baik)': st.countB,
    'C (Cukup)': st.countC,
    'D (Kurang)': st.countD,
    'Total Penilai': st.totalResponses,
    'Rata-rata (1-4)': st.totalResponses > 0 ? st.averageScore.toFixed(2) : '-',
    'Capaian (%)': st.totalResponses > 0 ? `${st.achievementPct}%` : '-',
    Predikat: st.predicate,
  }));
  const ws3 = XLSX.utils.json_to_sheet(sheet3Data);
  ws3['!cols'] = [
    { wch: 5 },
    { wch: 26 },
    { wch: 24 },
    { wch: 36 },
    { wch: 15 },
    { wch: 10 },
    { wch: 11 },
    { wch: 12 },
    { wch: 13 },
    { wch: 15 },
    { wch: 13 },
    { wch: 18 },
  ];
  XLSX.utils.book_append_sheet(wb, ws3, 'Rekap 38 Indikator');

  // Sheet 4: Rekap Kelompok (Utama & Subbagian)
  const sheet4Data: Record<string, any>[] = [];
  for (const main of stats.mainGroupStats) {
    sheet4Data.push({
      Tingkat: 'KELOMPOK UTAMA',
      Kode: main.mainGroup.code,
      'Nama Kelompok / Subbagian': main.mainGroup.label,
      'A (Baik Sekali)': main.countA,
      'B (Baik)': main.countB,
      'C (Cukup)': main.countC,
      'D (Kurang)': main.countD,
      'Total Jawaban': main.totalResponses,
      'Rata-rata (1-4)': main.totalResponses > 0 ? main.averageScore.toFixed(2) : '-',
      'Capaian (%)': main.totalResponses > 0 ? `${main.achievementPct}%` : '-',
      Predikat: main.predicate,
    });
    const childSubs = stats.subGroupStats.filter((s) => s.subGroup.mainGroupKey === main.mainGroup.key);
    for (const sub of childSubs) {
      sheet4Data.push({
        Tingkat: 'Subbagian',
        Kode: `${sub.subGroup.mainGroupCode}.${sub.subGroup.code}`,
        'Nama Kelompok / Subbagian': sub.subGroup.label,
        'A (Baik Sekali)': sub.countA,
        'B (Baik)': sub.countB,
        'C (Cukup)': sub.countC,
        'D (Kurang)': sub.countD,
        'Total Jawaban': sub.totalResponses,
        'Rata-rata (1-4)': sub.totalResponses > 0 ? sub.averageScore.toFixed(2) : '-',
        'Capaian (%)': sub.totalResponses > 0 ? `${sub.achievementPct}%` : '-',
        Predikat: sub.predicate,
      });
    }
  }
  const ws4 = XLSX.utils.json_to_sheet(sheet4Data);
  ws4['!cols'] = [
    { wch: 16 },
    { wch: 8 },
    { wch: 30 },
    { wch: 15 },
    { wch: 10 },
    { wch: 11 },
    { wch: 12 },
    { wch: 14 },
    { wch: 15 },
    { wch: 13 },
    { wch: 18 },
  ];
  XLSX.utils.book_append_sheet(wb, ws4, 'Rekap Kelompok');

  // Sheet 5: Saran Peserta
  const sheet5Data = completedEvals
    .filter((ev) => ev.suggestions && ev.suggestions.trim().length > 0)
    .map((ev, idx) => ({
      No: idx + 1,
      Tanggal: formatDateId(ev.completedAt || ev.evaluationDate),
      'Nama Peserta': ev.participantName,
      'No. KTA': ev.participantNoKta || '-',
      'Program Pelatihan': ev.trainingName,
      'Saran untuk Penyelenggaraan Pelatihan': ev.suggestions,
    }));
  const ws5 = XLSX.utils.json_to_sheet(
    sheet5Data.length > 0 ? sheet5Data : [{ Keterangan: 'Belum ada saran tertulis dari peserta.' }]
  );
  ws5['!cols'] = [
    { wch: 5 },
    { wch: 16 },
    { wch: 28 },
    { wch: 18 },
    { wch: 32 },
    { wch: 65 },
  ];
  XLSX.utils.book_append_sheet(wb, ws5, 'Saran Peserta');

  const safeSlug = programLabel.replace(/[^a-zA-Z0-9]+/g, '_').slice(0, 40);
  const stamp = new Date().toISOString().slice(0, 10);
  XLSX.writeFile(wb, `Rekap_Penilaian_Pelatihan_${safeSlug}_${stamp}.xlsx`);
};

/**
 * Exports official landscape A4 PDF evaluation report for Penilaian Pelatihan.
 */
export const exportTrainingEvaluationsPdf = (
  participantRows: TrainingParticipantExportRow[],
  evaluations: TrainingEvaluationRecord[],
  stats: TrainingAggregatedStats,
  programLabel = 'Semua Pelatihan'
): void => {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const completedEvals = evaluations.filter((ev) => ev.completionStatus === 'completed');

  // Header
  doc.setFillColor(6, 78, 59);
  doc.rect(0, 0, 297, 24, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(14);
  doc.setFont('helvetica', 'bold');
  doc.text('LAPORAN RESMI PENILAIAN PENYELENGGARAAN PELATIHAN', 14, 11);
  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');
  doc.text(
    `SATU HW JATENG  |  Program: ${programLabel}  |  Dicetak: ${formatDateId(new Date().toISOString())}`,
    14,
    18
  );

  // Summary strip
  doc.setTextColor(15, 23, 42);
  doc.setFontSize(9.5);
  doc.setFont('helvetica', 'bold');
  const totalParticipants = participantRows.length;
  const doneCount = participantRows.filter((r) => r.status === 'completed').length;
  const completionPct = totalParticipants > 0 ? Math.round((doneCount / totalParticipants) * 100) : 0;
  doc.text(
    `Total Peserta: ${totalParticipants}   |   Sudah Menilai: ${doneCount} (${completionPct}%)   |   Penilaian Selesai: ${stats.totalCompletedEvaluations}   |   Rata-rata: ${stats.overallAverageScore.toFixed(2)} / 4.00 (${stats.overallAchievementPct}% — ${stats.overallPredicate})`,
    14,
    31
  );

  // Section 1: Group & Subgroup Summary Table
  doc.setFontSize(10.5);
  doc.setFont('helvetica', 'bold');
  doc.text('1. Rekap Penilaian Per Kelompok & Subbagian', 14, 38);

  const groupRows: any[] = [];
  for (const main of stats.mainGroupStats) {
    groupRows.push([
      main.mainGroup.code,
      main.mainGroup.label,
      main.countA,
      main.countB,
      main.countC,
      main.countD,
      main.totalResponses > 0 ? main.averageScore.toFixed(2) : '-',
      main.totalResponses > 0 ? `${main.achievementPct}%` : '-',
      main.predicate,
    ]);
    const subs = stats.subGroupStats.filter((s) => s.subGroup.mainGroupKey === main.mainGroup.key);
    for (const sub of subs) {
      groupRows.push([
        `  ${sub.subGroup.mainGroupCode}.${sub.subGroup.code}`,
        `  ${sub.subGroup.label}`,
        sub.countA,
        sub.countB,
        sub.countC,
        sub.countD,
        sub.totalResponses > 0 ? sub.averageScore.toFixed(2) : '-',
        sub.totalResponses > 0 ? `${sub.achievementPct}%` : '-',
        sub.predicate,
      ]);
    }
  }

  autoTable(doc, {
    startY: 41,
    head: [['Kode', 'Kelompok / Subbagian', 'A', 'B', 'C', 'D', 'Rata-rata', 'Capaian', 'Predikat']],
    body: groupRows,
    theme: 'grid',
    headStyles: { fillColor: [6, 95, 70], textColor: 255, fontSize: 8 },
    bodyStyles: { fontSize: 8, cellPadding: 2 },
    columnStyles: {
      0: { cellWidth: 16 },
      1: { cellWidth: 85 },
      2: { halign: 'center', cellWidth: 16 },
      3: { halign: 'center', cellWidth: 16 },
      4: { halign: 'center', cellWidth: 16 },
      5: { halign: 'center', cellWidth: 16 },
      6: { halign: 'center', cellWidth: 22 },
      7: { halign: 'center', cellWidth: 22 },
      8: { cellWidth: 38 },
    },
    didParseCell: (data) => {
      if (data.section === 'body') {
        const code = String(data.row.raw?.[0] || '');
        if (code === 'I' || code === 'II') {
          data.cell.styles.fillColor = [236, 253, 245];
          data.cell.styles.fontStyle = 'bold';
        }
      }
    },
  });

  // Page 2: All 38 Indicators
  doc.addPage();
  doc.setFontSize(10.5);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(15, 23, 42);
  doc.text('2. Rekap Distribusi 38 Indikator Penilaian Pelatihan', 14, 15);

  autoTable(doc, {
    startY: 19,
    head: [['No', 'Subbagian', 'Indikator Penilaian', 'A', 'B', 'C', 'D', 'Rata-rata', 'Capaian']],
    body: stats.indicatorStats.map((st) => [
      st.indicator.globalNum,
      `${st.indicator.mainGroupCode}.${st.indicator.subGroupCode} ${st.indicator.subGroupLabel}`,
      st.indicator.label,
      st.countA,
      st.countB,
      st.countC,
      st.countD,
      st.totalResponses > 0 ? st.averageScore.toFixed(2) : '-',
      st.totalResponses > 0 ? `${st.achievementPct}%` : '-',
    ]),
    theme: 'striped',
    headStyles: { fillColor: [6, 95, 70], textColor: 255, fontSize: 8 },
    bodyStyles: { fontSize: 7.5, cellPadding: 1.8 },
    columnStyles: {
      0: { halign: 'center', cellWidth: 10 },
      1: { cellWidth: 55 },
      2: { cellWidth: 100 },
      3: { halign: 'center', cellWidth: 14 },
      4: { halign: 'center', cellWidth: 14 },
      5: { halign: 'center', cellWidth: 14 },
      6: { halign: 'center', cellWidth: 14 },
      7: { halign: 'center', cellWidth: 22 },
      8: { halign: 'center', cellWidth: 22 },
    },
  });

  // Page 3: Suggestions & Participant Recap
  const withSuggestions = completedEvals.filter((ev) => ev.suggestions?.trim());
  doc.addPage();
  doc.setFontSize(10.5);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(15, 23, 42);
  doc.text(`3. Daftar Saran Peserta untuk Penyelenggaraan Pelatihan (${withSuggestions.length})`, 14, 15);

  autoTable(doc, {
    startY: 19,
    head: [['No', 'Tanggal', 'Nama Peserta', 'Program Pelatihan', 'Saran & Masukan']],
    body:
      withSuggestions.length > 0
        ? withSuggestions.map((ev, idx) => [
            idx + 1,
            formatDateId(ev.completedAt || ev.evaluationDate),
            ev.participantName,
            ev.trainingName,
            ev.suggestions,
          ])
        : [['-', '-', '-', '-', 'Belum ada saran tertulis dari peserta.']],
    theme: 'grid',
    headStyles: { fillColor: [15, 118, 110], textColor: 255, fontSize: 8 },
    bodyStyles: { fontSize: 8, cellPadding: 2.2 },
    columnStyles: {
      0: { halign: 'center', cellWidth: 10 },
      1: { cellWidth: 26 },
      2: { cellWidth: 46 },
      3: { cellWidth: 56 },
      4: { cellWidth: 130 },
    },
  });

  const safeSlug = programLabel.replace(/[^a-zA-Z0-9]+/g, '_').slice(0, 40);
  const stamp = new Date().toISOString().slice(0, 10);
  doc.save(`Laporan_Penilaian_Pelatihan_${safeSlug}_${stamp}.pdf`);
};

/**
 * Exports individual participant Penilaian Pelatihan detail as Portrait A4 PDF.
 */
export const exportSingleParticipantTrainingEvalPdf = (
  ev: TrainingEvaluationRecord
): void => {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const prog = computeTrainingEvaluationProgress(ev.answers, ev.completionStatus);
  const avg = computeSingleParticipantTrainingAverage(ev.answers);

  doc.setFillColor(6, 78, 59);
  doc.rect(0, 0, 210, 24, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(12.5);
  doc.setFont('helvetica', 'bold');
  doc.text('DETAIL PENILAIAN PENYELENGGARAAN PELATIHAN', 14, 11);
  doc.setFontSize(8.5);
  doc.setFont('helvetica', 'normal');
  doc.text(`${ev.trainingName}  |  SATU HW JATENG`, 14, 18);

  doc.setTextColor(15, 23, 42);
  doc.setFontSize(9);
  doc.setFont('helvetica', 'bold');
  doc.text(`Peserta: ${ev.participantName}${ev.participantNoKta ? ` (${ev.participantNoKta})` : ''}`, 14, 31);
  doc.setFont('helvetica', 'normal');
  doc.text(
    `Status: ${formatStatusLabel(prog.status)} (${prog.answeredCount}/38 · ${formatIndonesianPercent(prog.percentage)})  |  Tanggal: ${formatDateId(ev.completedAt || ev.evaluationDate)}`,
    14,
    36.5
  );
  doc.text(
    `Rata-rata Penilaian: ${avg.averageScore.toFixed(2)} / 4.00 (${avg.achievementPct}% — ${avg.predicate})`,
    14,
    42
  );

  autoTable(doc, {
    startY: 46,
    head: [['No', 'Subbagian', 'Indikator Penilaian', 'Nilai', 'Keterangan']],
    body: TRAINING_EVALUATION_INDICATORS.map((ind) => [
      ind.globalNum,
      `${ind.mainGroupCode}.${ind.subGroupCode} ${ind.subGroupLabel}`,
      ind.label,
      getAnswerForIndicator(ev.answers, ind) || '-',
      ev.remarks?.[ind.key] || '-',
    ]),
    theme: 'striped',
    headStyles: { fillColor: [6, 95, 70], textColor: 255, fontSize: 7.5 },
    bodyStyles: { fontSize: 7, cellPadding: 1.5 },
    columnStyles: {
      0: { halign: 'center', cellWidth: 8 },
      1: { cellWidth: 38 },
      2: { cellWidth: 68 },
      3: { halign: 'center', cellWidth: 12 },
      4: { cellWidth: 56 },
    },
  });

  const finalY = (doc as any).lastAutoTable?.finalY || 240;
  if (finalY < 265) {
    doc.setFontSize(9);
    doc.setFont('helvetica', 'bold');
    doc.text('Saran untuk Penyelenggaraan Pelatihan:', 14, finalY + 8);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    const lines = doc.splitTextToSize(ev.suggestions || '(Tidak ada saran tertulis)', 182);
    doc.text(lines, 14, finalY + 13.5);
  }

  const safeName = ev.participantName.replace(/[^a-zA-Z0-9]+/g, '_').slice(0, 32);
  doc.save(`Detail_Penilaian_Pelatihan_${safeName}.pdf`);
};
