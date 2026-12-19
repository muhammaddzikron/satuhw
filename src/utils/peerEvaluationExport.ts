import * as XLSX from 'xlsx';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  PEER_EVALUATION_INDICATORS,
  PeerAggregatedStats,
  PeerEvaluationRecord,
  PeerParticipantTarget,
  computeSinglePeerEvaluationAverage,
  formatPeerAverage,
  formatPeerPercent,
  getPeerAnswer,
} from '../types/peerEvaluation';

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

export interface PeerAdminExportParticipantRow {
  participantId: string;
  nama: string;
  noKta: string;
  asalDaerah: string;
  programPelatihan: string;
  requiredPeersCount: number;
  evaluatedPeersCount: number;
  remainingPeersCount: number;
  progressPct: number;
  progressStatusLabel: string;
  receivedCount: number;
  receivedAverage: number;
  receivedAchievementPct: number;
  receivedCategory: string;
}

/**
 * Exports 4-sheet official Excel report for Penilaian Antar Peserta:
 * 1. Rekap Peserta
 * 2. Rekap 5 Kelompok
 * 3. Rekap 23 Indikator
 * 4. Detail Penilaian Masuk (semua pasangan Penilai -> Dinilai)
 */
export const exportPeerEvaluationsExcel = (
  participantRows: PeerAdminExportParticipantRow[],
  stats: PeerAggregatedStats,
  evaluations: PeerEvaluationRecord[],
  scopeLabel = 'Semua Pelatihan'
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
    'Menilai (Selesai/Wajib)': `${row.evaluatedPeersCount} / ${row.requiredPeersCount}`,
    'Belum Dinilai': row.remainingPeersCount,
    'Progres Menilai': formatPeerPercent(row.progressPct),
    Status: row.progressStatusLabel,
    'Dinilai Oleh (Penilai)': row.receivedCount,
    'Rata-rata Diterima': row.receivedCount > 0 ? row.receivedAverage.toFixed(2) : '-',
    'Capaian (%)': row.receivedCount > 0 ? `${row.receivedAchievementPct}%` : '-',
    Kategori: row.receivedCount > 0 ? row.receivedCategory : 'Belum Ada Penilaian',
  }));
  const ws1 = XLSX.utils.json_to_sheet(
    sheet1Data.length > 0 ? sheet1Data : [{ Keterangan: 'Belum ada data peserta.' }]
  );
  ws1['!cols'] = [
    { wch: 5 },
    { wch: 28 },
    { wch: 18 },
    { wch: 22 },
    { wch: 30 },
    { wch: 22 },
    { wch: 14 },
    { wch: 15 },
    { wch: 18 },
    { wch: 20 },
    { wch: 18 },
    { wch: 14 },
    { wch: 20 },
  ];
  XLSX.utils.book_append_sheet(wb, ws1, 'Rekap Peserta');

  // Sheet 2: Rekap 5 Kelompok
  const sheet2Data = stats.groupStats.map((gs) => ({
    Kode: gs.group.code,
    'Kelompok Penilaian': gs.group.label,
    'A (Baik Sekali)': gs.countA,
    'B (Baik)': gs.countB,
    'C (Cukup)': gs.countC,
    'D (Kurang)': gs.countD,
    'Total Jawaban': gs.totalResponses,
    'Rata-rata (1-4)': gs.totalResponses > 0 ? gs.averageScore.toFixed(2) : '-',
    'Capaian (%)': gs.totalResponses > 0 ? `${gs.achievementPct}%` : '-',
    Kategori: gs.category,
  }));
  const ws2 = XLSX.utils.json_to_sheet(sheet2Data);
  ws2['!cols'] = [
    { wch: 8 },
    { wch: 30 },
    { wch: 15 },
    { wch: 12 },
    { wch: 12 },
    { wch: 12 },
    { wch: 15 },
    { wch: 16 },
    { wch: 14 },
    { wch: 16 },
  ];
  XLSX.utils.book_append_sheet(wb, ws2, 'Rekap 5 Kelompok');

  // Sheet 3: Rekap 23 Indikator
  const sheet3Data = stats.indicatorStats.map((st) => ({
    No: st.indicator.globalNum,
    Kelompok: `${st.indicator.groupCode}. ${st.indicator.groupLabel}`,
    Indikator: st.indicator.label,
    'A (Baik Sekali)': st.countA,
    'B (Baik)': st.countB,
    'C (Cukup)': st.countC,
    'D (Kurang)': st.countD,
    'Total Penilaian': st.totalResponses,
    'Rata-rata (1-4)': st.totalResponses > 0 ? st.averageScore.toFixed(2) : '-',
    'Capaian (%)': st.totalResponses > 0 ? `${st.achievementPct}%` : '-',
    Kategori: st.category,
  }));
  const ws3 = XLSX.utils.json_to_sheet(sheet3Data);
  ws3['!cols'] = [
    { wch: 5 },
    { wch: 28 },
    { wch: 54 },
    { wch: 15 },
    { wch: 11 },
    { wch: 11 },
    { wch: 11 },
    { wch: 15 },
    { wch: 15 },
    { wch: 13 },
    { wch: 16 },
  ];
  XLSX.utils.book_append_sheet(wb, ws3, 'Rekap 23 Indikator');

  // Sheet 4: Detail Penilaian Masuk (Admin only audit/export sheet)
  const sheet4Data = completedEvals.map((ev, idx) => {
    const avg = computeSinglePeerEvaluationAverage(ev.answers);
    const row: Record<string, any> = {
      No: idx + 1,
      Tanggal: formatDateId(ev.completedAt || ev.updatedAt),
      'Program Pelatihan': ev.trainingName,
      'Nama Penilai': ev.evaluatorName,
      'Nama Peserta Dinilai': ev.evaluatedParticipantName,
      'Rata-rata': avg.averageScore.toFixed(2),
      'Capaian (%)': `${avg.achievementPct}%`,
      Kategori: avg.category,
    };
    for (const ind of PEER_EVALUATION_INDICATORS) {
      row[`${ind.globalNum}. ${ind.label}`] = getPeerAnswer(ev.answers, ind) || '-';
    }
    return row;
  });
  const ws4 = XLSX.utils.json_to_sheet(
    sheet4Data.length > 0 ? sheet4Data : [{ Keterangan: 'Belum ada penilaian selesai.' }]
  );
  XLSX.utils.book_append_sheet(wb, ws4, 'Detail Penilaian Masuk');

  const safeSlug = scopeLabel.replace(/[^a-zA-Z0-9]+/g, '_').slice(0, 40);
  const stamp = new Date().toISOString().slice(0, 10);
  XLSX.writeFile(wb, `Rekap_Penilaian_Peserta_${safeSlug}_${stamp}.xlsx`);
};

/**
 * Exports official Landscape A4 PDF summary report for Penilaian Antar Peserta.
 */
export const exportPeerEvaluationsPdf = (
  participantRows: PeerAdminExportParticipantRow[],
  stats: PeerAggregatedStats,
  scopeLabel = 'Semua Pelatihan'
): void => {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });

  // Banner
  doc.setFillColor(6, 78, 59);
  doc.rect(0, 0, 297, 24, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(14);
  doc.setFont('helvetica', 'bold');
  doc.text('LAPORAN RESMI PENILAIAN ANTAR PESERTA (PEER ASSESSMENT)', 14, 11);
  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');
  doc.text(
    `SATU HW JATENG  |  Program: ${scopeLabel}  |  Dicetak: ${formatDateId(new Date().toISOString())}`,
    14,
    18
  );

  // Summary strip
  const totalParticipants = participantRows.length;
  const completedEvaluators = participantRows.filter((r) => r.progressPct >= 100).length;
  const totalExpected = participantRows.reduce((s, r) => s + r.requiredPeersCount, 0);
  const totalSubmitted = participantRows.reduce((s, r) => s + r.evaluatedPeersCount, 0);
  const overallCompletionPct =
    totalExpected > 0 ? Math.round((totalSubmitted / totalExpected) * 10000) / 100 : 100;

  doc.setTextColor(15, 23, 42);
  doc.setFontSize(9.2);
  doc.setFont('helvetica', 'bold');
  doc.text(
    `Peserta: ${totalParticipants}  |  Selesai Menilai: ${completedEvaluators}/${totalParticipants}  |  Penilaian Masuk: ${totalSubmitted}/${totalExpected} (${formatPeerPercent(overallCompletionPct)})  |  Rata-rata Umum: ${formatPeerAverage(stats.overallAverageScore)} / 4,00 (${stats.overallCategory})`,
    14,
    31
  );

  // Section 1: Rekap Peserta
  doc.setFontSize(10.5);
  doc.text('1. Rekap Progres & Nilai Diterima Per Peserta', 14, 38);

  autoTable(doc, {
    startY: 41,
    head: [
      [
        'No',
        'Nama Peserta',
        'Program Pelatihan',
        'Menilai',
        'Dinilai Oleh',
        'Progres',
        'Status',
        'Rata-rata Diterima',
        'Kategori',
      ],
    ],
    body:
      participantRows.length > 0
        ? participantRows.map((r, idx) => [
            idx + 1,
            r.nama,
            r.programPelatihan,
            `${r.evaluatedPeersCount}/${r.requiredPeersCount}`,
            `${r.receivedCount}`,
            formatPeerPercent(r.progressPct),
            r.progressStatusLabel,
            r.receivedCount > 0 ? `${formatPeerAverage(r.receivedAverage)} (${r.receivedAchievementPct}%)` : '-',
            r.receivedCount > 0 ? r.receivedCategory : 'Belum Ada',
          ])
        : [['-', 'Belum ada peserta terdaftar', '-', '-', '-', '-', '-', '-', '-']],
    theme: 'striped',
    headStyles: { fillColor: [6, 95, 70], textColor: 255, fontSize: 8 },
    bodyStyles: { fontSize: 7.5, cellPadding: 1.8 },
    columnStyles: {
      0: { halign: 'center', cellWidth: 10 },
      1: { cellWidth: 52 },
      2: { cellWidth: 56 },
      3: { halign: 'center', cellWidth: 20 },
      4: { halign: 'center', cellWidth: 22 },
      5: { halign: 'center', cellWidth: 20 },
      6: { cellWidth: 28 },
      7: { halign: 'center', cellWidth: 32 },
      8: { cellWidth: 26 },
    },
  });

  // Page 2: 5 Groups + 23 Indicators
  doc.addPage();
  doc.setFontSize(10.5);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(15, 23, 42);
  doc.text('2. Rekap 5 Kelompok Penilaian Antar Peserta', 14, 15);

  autoTable(doc, {
    startY: 19,
    head: [['Kode', 'Kelompok Penilaian', 'A', 'B', 'C', 'D', 'Rata-rata', 'Capaian', 'Kategori']],
    body: stats.groupStats.map((gs) => [
      gs.group.code,
      gs.group.label,
      gs.countA,
      gs.countB,
      gs.countC,
      gs.countD,
      gs.totalResponses > 0 ? formatPeerAverage(gs.averageScore) : '-',
      gs.totalResponses > 0 ? `${gs.achievementPct}%` : '-',
      gs.category,
    ]),
    theme: 'grid',
    headStyles: { fillColor: [6, 95, 70], textColor: 255, fontSize: 8 },
    bodyStyles: { fontSize: 8, cellPadding: 2 },
  });

  const afterGroupY = ((doc as any).lastAutoTable?.finalY || 72) + 8;
  doc.setFontSize(10.5);
  doc.setFont('helvetica', 'bold');
  doc.text('3. Rekap 23 Indikator Penilaian Antar Peserta', 14, afterGroupY);

  autoTable(doc, {
    startY: afterGroupY + 3,
    head: [['No', 'Kelompok', 'Indikator Penilaian', 'A', 'B', 'C', 'D', 'Rata-rata', 'Capaian']],
    body: stats.indicatorStats.map((st) => [
      st.indicator.globalNum,
      `${st.indicator.groupCode}. ${st.indicator.groupLabel}`,
      st.indicator.label,
      st.countA,
      st.countB,
      st.countC,
      st.countD,
      st.totalResponses > 0 ? formatPeerAverage(st.averageScore) : '-',
      st.totalResponses > 0 ? `${st.achievementPct}%` : '-',
    ]),
    theme: 'striped',
    headStyles: { fillColor: [6, 95, 70], textColor: 255, fontSize: 7.5 },
    bodyStyles: { fontSize: 7, cellPadding: 1.5 },
    columnStyles: {
      0: { halign: 'center', cellWidth: 10 },
      1: { cellWidth: 46 },
      2: { cellWidth: 112 },
      3: { halign: 'center', cellWidth: 13 },
      4: { halign: 'center', cellWidth: 13 },
      5: { halign: 'center', cellWidth: 13 },
      6: { halign: 'center', cellWidth: 13 },
      7: { halign: 'center', cellWidth: 22 },
      8: { halign: 'center', cellWidth: 22 },
    },
  });

  const safeSlug = scopeLabel.replace(/[^a-zA-Z0-9]+/g, '_').slice(0, 40);
  const stamp = new Date().toISOString().slice(0, 10);
  doc.save(`Laporan_Penilaian_Peserta_${safeSlug}_${stamp}.pdf`);
};

/**
 * Exports a single participant's peer assessment dossier as Portrait A4 PDF (Admin).
 */
export const exportSingleParticipantPeerPdf = (
  participantRow: PeerAdminExportParticipantRow,
  receivedStats: PeerAggregatedStats,
  receivedEvaluations: PeerEvaluationRecord[],
  givenEvaluations: PeerEvaluationRecord[],
  pendingPeers: PeerParticipantTarget[]
): void => {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });

  doc.setFillColor(6, 78, 59);
  doc.rect(0, 0, 210, 24, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(12.5);
  doc.setFont('helvetica', 'bold');
  doc.text('REKAP PENILAIAN ANTAR PESERTA (INDIVIDU)', 14, 11);
  doc.setFontSize(8.5);
  doc.setFont('helvetica', 'normal');
  doc.text(`${participantRow.programPelatihan}  |  SATU HW JATENG`, 14, 18);

  doc.setTextColor(15, 23, 42);
  doc.setFontSize(9);
  doc.setFont('helvetica', 'bold');
  doc.text(
    `Peserta: ${participantRow.nama}${participantRow.noKta && participantRow.noKta !== '-' ? ` (${participantRow.noKta})` : ''}`,
    14,
    31
  );
  doc.setFont('helvetica', 'normal');
  doc.text(
    `Progres Menilai Rekan: ${participantRow.evaluatedPeersCount}/${participantRow.requiredPeersCount} (${formatPeerPercent(participantRow.progressPct)} — ${participantRow.progressStatusLabel})`,
    14,
    36.5
  );
  doc.text(
    `Penilaian Diterima: ${receivedStats.respondentCount} Penilai  |  Rata-rata: ${
      receivedStats.respondentCount > 0
        ? `${formatPeerAverage(receivedStats.overallAverageScore)} / 4,00 (${receivedStats.overallAchievementPct}% — ${receivedStats.overallCategory})`
        : 'Belum ada penilaian yang diterima'
    }`,
    14,
    42
  );

  // 5-Group Summary
  autoTable(doc, {
    startY: 47,
    head: [['Kode', 'Kelompok Penilaian', 'A', 'B', 'C', 'D', 'Rata-rata', 'Capaian', 'Kategori']],
    body: receivedStats.groupStats.map((gs) => [
      gs.group.code,
      gs.group.label,
      gs.countA,
      gs.countB,
      gs.countC,
      gs.countD,
      gs.totalResponses > 0 ? formatPeerAverage(gs.averageScore) : '-',
      gs.totalResponses > 0 ? `${gs.achievementPct}%` : '-',
      gs.category,
    ]),
    theme: 'grid',
    headStyles: { fillColor: [6, 95, 70], textColor: 255, fontSize: 7.5 },
    bodyStyles: { fontSize: 7.5, cellPadding: 1.6 },
  });

  // 23 Indicators Table
  const yAfterGroups = ((doc as any).lastAutoTable?.finalY || 95) + 6;
  autoTable(doc, {
    startY: yAfterGroups,
    head: [['No', 'Indikator Penilaian', 'A', 'B', 'C', 'D', 'Rata-rata']],
    body: receivedStats.indicatorStats.map((st) => [
      st.indicator.globalNum,
      `[${st.indicator.groupCode}.${st.indicator.sectionNum}] ${st.indicator.label}`,
      st.countA,
      st.countB,
      st.countC,
      st.countD,
      st.totalResponses > 0 ? formatPeerAverage(st.averageScore) : '-',
    ]),
    theme: 'striped',
    headStyles: { fillColor: [6, 95, 70], textColor: 255, fontSize: 7.2 },
    bodyStyles: { fontSize: 6.8, cellPadding: 1.3 },
    columnStyles: {
      0: { halign: 'center', cellWidth: 9 },
      1: { cellWidth: 115 },
      2: { halign: 'center', cellWidth: 10 },
      3: { halign: 'center', cellWidth: 10 },
      4: { halign: 'center', cellWidth: 10 },
      5: { halign: 'center', cellWidth: 10 },
      6: { halign: 'center', cellWidth: 18 },
    },
  });

  // Page 2: Evaluators & Activity Log
  doc.addPage();
  doc.setFontSize(10);
  doc.setFont('helvetica', 'bold');
  doc.text(`Penilaian Diterima (${receivedEvaluations.length}) & Status Menilai Rekan`, 14, 15);

  autoTable(doc, {
    startY: 19,
    head: [['No', 'Nama Penilai', 'Tanggal', 'Rata-rata', 'Kategori']],
    body:
      receivedEvaluations.length > 0
        ? receivedEvaluations.map((ev, idx) => {
            const avg = computeSinglePeerEvaluationAverage(ev.answers);
            return [
              idx + 1,
              ev.evaluatorName,
              formatDateId(ev.completedAt || ev.updatedAt),
              formatPeerAverage(avg.averageScore),
              avg.category,
            ];
          })
        : [['-', 'Belum ada penilaian masuk untuk peserta ini.', '-', '-', '-']],
    theme: 'grid',
    headStyles: { fillColor: [15, 118, 110], textColor: 255, fontSize: 8 },
    bodyStyles: { fontSize: 8, cellPadding: 2 },
  });

  const yAfterRec = ((doc as any).lastAutoTable?.finalY || 80) + 8;
  doc.setFontSize(9);
  doc.setFont('helvetica', 'bold');
  doc.text(
    `Rekan yang Sudah Dinilai (${givenEvaluations.filter((e) => e.completionStatus === 'completed').length}):`,
    14,
    yAfterRec
  );
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  const doneNames = givenEvaluations
    .filter((e) => e.completionStatus === 'completed')
    .map((e) => e.evaluatedParticipantName)
    .join(', ');
  const doneLines = doc.splitTextToSize(doneNames || '(Belum ada)', 182);
  doc.text(doneLines, 14, yAfterRec + 5);

  const yPending = yAfterRec + 8 + doneLines.length * 4;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.text(`Rekan yang Belum Dinilai (${pendingPeers.length}):`, 14, yPending);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  const pendNames = pendingPeers.map((p) => p.name).join(', ');
  const pendLines = doc.splitTextToSize(pendNames || '(Semua rekan sudah dinilai)', 182);
  doc.text(pendLines, 14, yPending + 5);

  const safeName = participantRow.nama.replace(/[^a-zA-Z0-9]+/g, '_').slice(0, 32);
  doc.save(`Rekap_Penilaian_Peserta_${safeName}.pdf`);
};
