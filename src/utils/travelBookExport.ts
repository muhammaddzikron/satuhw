import * as XLSX from 'xlsx';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  TravelBookSummaryStats,
  TravelPermitRecord,
  formatDurationIndonesian,
  formatWibDate,
  formatWibDateTime,
  formatWibTime,
  getCurrentWibIso,
  getEffectiveTravelStatus,
  getLateMinutes,
  getLiveElapsedMinutes,
  getReturnVarianceMinutes,
  getTravelStatusMeta,
} from '../types/travelBook';

const safeFileSlug = (label: string): string =>
  String(label || 'Semua')
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 48) || 'Semua';

const getOfficerSummary = (p: TravelPermitRecord): string => {
  const parts: string[] = [];
  if (p.approved_by_name) parts.push(`Izin: ${p.approved_by_name}`);
  else if (p.created_by_name) parts.push(`Input: ${p.created_by_name}`);
  if (p.return_confirmed_by_name) parts.push(`Kembali: ${p.return_confirmed_by_name}`);
  return parts.join(' | ') || '-';
};

const getDurationLabelForExport = (p: TravelPermitRecord, nowMs: number): string => {
  const mins = getLiveElapsedMinutes(p, nowMs);
  if (mins === null) return '-';
  if (p.status === 'out') {
    const late = getLateMinutes(p, nowMs);
    return late > 0
      ? `${formatDurationIndonesian(mins)} (Telat ${formatDurationIndonesian(late)})`
      : `${formatDurationIndonesian(mins)} (Berjalan)`;
  }
  const variance = getReturnVarianceMinutes(p);
  if (variance !== null && variance > 0) {
    return `${formatDurationIndonesian(mins)} (+${formatDurationIndonesian(variance)})`;
  }
  return formatDurationIndonesian(mins);
};

export const exportTravelBookExcel = (
  permits: TravelPermitRecord[],
  summary: TravelBookSummaryStats,
  scopeLabel: string
) => {
  const nowMs = Date.now();
  const wb = XLSX.utils.book_new();

  // Sheet 1: Buku Bepergian Peserta (Transaksi Lengkap)
  const mainRows = permits.map((p, idx) => {
    const eff = getEffectiveTravelStatus(p, nowMs);
    const meta = getTravelStatusMeta(eff);
    const variance = getReturnVarianceMinutes(p);
    const varianceLabel =
      p.status === 'returned' && variance !== null
        ? variance > 0
          ? `Terlambat ${formatDurationIndonesian(variance)}`
          : variance < 0
            ? `Lebih cepat ${formatDurationIndonesian(Math.abs(variance))}`
            : 'Tepat waktu'
        : eff === 'late'
          ? `Terlambat ${formatDurationIndonesian(getLateMinutes(p, nowMs))}`
          : '-';

    return {
      No: idx + 1,
      'Tanggal Izin': formatWibDate(p.travel_date),
      'Nama Peserta': p.participant_name_snapshot,
      'No. Registrasi / KTA': p.participant_registration_no || '-',
      'Asal Instansi / Qabilah': p.participant_origin || '-',
      'Program Pelatihan': p.training_program_name,
      'No. HP / WA': p.participant_phone || '-',
      Tujuan: p.destination,
      'Keperluan / Alasan': p.reason,
      'Rencana Keluar': formatWibTime(p.departure_time),
      'Jam Keluar Aktual': p.actual_departure_time
        ? formatWibDateTime(p.actual_departure_time)
        : '-',
      'Estimasi Kembali': formatWibDateTime(p.estimated_return_time),
      'Jam Kembali Aktual': p.actual_return_time
        ? formatWibDateTime(p.actual_return_time)
        : '-',
      'Durasi Meninggalkan Zona': getDurationLabelForExport(p, nowMs),
      'Selisih vs Estimasi': varianceLabel,
      Status: meta.label,
      'Petugas Pemberi Izin': p.approved_by_name || p.created_by_name || '-',
      'Petugas Konfirmasi Keluar': p.departure_confirmed_by_name || '-',
      'Petugas Konfirmasi Kembali': p.return_confirmed_by_name || '-',
      'Catatan / Tindak Lanjut': [p.notes, p.follow_up_note, p.rejection_or_cancel_reason]
        .filter(Boolean)
        .join(' | ') || '-',
    };
  });

  const wsMain = XLSX.utils.json_to_sheet(
    mainRows.length > 0
      ? mainRows
      : [
          {
            No: '',
            'Tanggal Izin': 'Belum ada data perizinan bepergian peserta.',
          },
        ]
  );
  wsMain['!cols'] = [
    { wch: 5 },
    { wch: 15 },
    { wch: 26 },
    { wch: 18 },
    { wch: 24 },
    { wch: 28 },
    { wch: 16 },
    { wch: 24 },
    { wch: 30 },
    { wch: 14 },
    { wch: 20 },
    { wch: 20 },
    { wch: 20 },
    { wch: 24 },
    { wch: 20 },
    { wch: 20 },
    { wch: 22 },
    { wch: 22 },
    { wch: 22 },
    { wch: 32 },
  ];
  XLSX.utils.book_append_sheet(wb, wsMain, 'Buku Bepergian Peserta');

  // Sheet 2: Rekap Statistik
  const statsRows = [
    { Keterangan: 'Dokumen', Nilai: 'BUKU BEPERGIAN PESERTA — SATU HW JATENG' },
    { Keterangan: 'Lingkup Filter', Nilai: scopeLabel || 'Semua Pelatihan' },
    { Keterangan: 'Waktu Ekspor (WIB)', Nilai: formatWibDateTime(getCurrentWibIso(nowMs)) },
    { Keterangan: 'Total Perizinan', Nilai: summary.total },
    { Keterangan: 'Sedang Bepergian (Di Luar Zona)', Nilai: summary.outNow },
    { Keterangan: 'Terlambat Kembali (Aktif)', Nilai: summary.lateNow },
    { Keterangan: 'Sudah Kembali', Nilai: summary.returned },
    { Keterangan: 'Menunggu Persetujuan', Nilai: summary.pending },
    { Keterangan: 'Disetujui (Belum Keluar)', Nilai: summary.approvedWaitingExit },
    { Keterangan: 'Ditolak / Dibatalkan', Nilai: summary.cancelledOrRejected },
  ];
  const wsStats = XLSX.utils.json_to_sheet(statsRows);
  wsStats['!cols'] = [{ wch: 34 }, { wch: 44 }];
  XLSX.utils.book_append_sheet(wb, wsStats, 'Rekap Statistik');

  // Sheet 3: Rekap Per Peserta
  const byParticipant = new Map<
    string,
    {
      nama: string;
      regNo: string;
      origin: string;
      program: string;
      totalCount: number;
      returnedCount: number;
      lateCount: number;
      totalDurationMinutes: number;
    }
  >();

  for (const p of permits) {
    const key = `${p.training_program_id}::${p.participant_id}`;
    const existing = byParticipant.get(key) || {
      nama: p.participant_name_snapshot,
      regNo: p.participant_registration_no || '-',
      origin: p.participant_origin || '-',
      program: p.training_program_name,
      totalCount: 0,
      returnedCount: 0,
      lateCount: 0,
      totalDurationMinutes: 0,
    };
    existing.totalCount += 1;
    if (p.status === 'returned') {
      existing.returnedCount += 1;
      existing.totalDurationMinutes += p.total_duration_minutes || 0;
      const variance = getReturnVarianceMinutes(p);
      if (variance !== null && variance > 0) existing.lateCount += 1;
    } else if (getEffectiveTravelStatus(p, nowMs) === 'late') {
      existing.lateCount += 1;
    }
    byParticipant.set(key, existing);
  }

  const participantRows = Array.from(byParticipant.values())
    .sort((a, b) => b.totalCount - a.totalCount || a.nama.localeCompare(b.nama, 'id'))
    .map((item, idx) => ({
      No: idx + 1,
      'Nama Peserta': item.nama,
      'No. Registrasi / KTA': item.regNo,
      'Asal Instansi / Qabilah': item.origin,
      'Program Pelatihan': item.program,
      'Total Frekuensi Izin': item.totalCount,
      'Selesai Kembali': item.returnedCount,
      'Riwayat Terlambat': item.lateCount,
      'Total Durasi Kumulatif': formatDurationIndonesian(item.totalDurationMinutes),
    }));

  const wsParticipant = XLSX.utils.json_to_sheet(
    participantRows.length > 0
      ? participantRows
      : [{ No: '', 'Nama Peserta': 'Belum ada riwayat peserta.' }]
  );
  wsParticipant['!cols'] = [
    { wch: 5 },
    { wch: 26 },
    { wch: 18 },
    { wch: 24 },
    { wch: 28 },
    { wch: 18 },
    { wch: 16 },
    { wch: 18 },
    { wch: 24 },
  ];
  XLSX.utils.book_append_sheet(wb, wsParticipant, 'Rekap Per Peserta');

  const dateTag = getCurrentWibIso(nowMs).slice(0, 10);
  XLSX.writeFile(wb, `Buku_Bepergian_Peserta_${safeFileSlug(scopeLabel)}_${dateTag}.xlsx`);
};

export const exportTravelBookPdf = (
  permits: TravelPermitRecord[],
  summary: TravelBookSummaryStats,
  scopeLabel: string
) => {
  const nowMs = Date.now();
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();

  // Official Institutional Header
  doc.setFillColor(6, 78, 59); // Emerald-900 institutional band
  doc.rect(0, 0, pageWidth, 27, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text('BUKU BEPERGIAN PESERTA', pageWidth / 2, 10, { align: 'center' });

  doc.setFontSize(10);
  doc.text('SISTEM MANAJEMEN PELATIHAN', pageWidth / 2, 16, { align: 'center' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.text('GERAKAN KEPANDUAN HIZBUL WATHAN JAWA TENGAH', pageWidth / 2, 22, {
    align: 'center',
  });

  // Meta & Statistics Summary Strip
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.text(`Lingkup Pelatihan / Filter: ${scopeLabel || 'Semua Pelatihan'}`, 14, 34);
  doc.setFont('helvetica', 'normal');
  doc.text(
    `Tanggal Cetak: ${formatWibDateTime(getCurrentWibIso(nowMs))}`,
    pageWidth - 14,
    34,
    { align: 'right' }
  );

  // Compact Stats Bar
  const statItems = [
    `Total Perizinan: ${summary.total}`,
    `Sedang Bepergian: ${summary.outNow}`,
    `Terlambat Kembali: ${summary.lateNow}`,
    `Sudah Kembali: ${summary.returned}`,
    `Menunggu Persetujuan: ${summary.pending}`,
  ];
  doc.setFillColor(241, 245, 249);
  doc.setDrawColor(203, 213, 225);
  doc.roundedRect(14, 37, pageWidth - 28, 9, 1.5, 1.5, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(30, 41, 59);
  doc.text(statItems.join('   |   '), pageWidth / 2, 42.8, { align: 'center' });

  const tableBody =
    permits.length > 0
      ? permits.map((p, idx) => {
          const eff = getEffectiveTravelStatus(p, nowMs);
          const meta = getTravelStatusMeta(eff);
          return [
            String(idx + 1),
            `${p.participant_name_snapshot}\n${p.participant_registration_no || '-'}`,
            `${p.training_program_name}\n${p.participant_origin || '-'}`,
            formatWibDate(p.travel_date),
            `${p.destination}\n(${p.reason})`,
            p.actual_departure_time
              ? formatWibTime(p.actual_departure_time)
              : `Rnc: ${formatWibTime(p.departure_time)}`,
            formatWibTime(p.estimated_return_time),
            p.actual_return_time ? formatWibTime(p.actual_return_time) : '-',
            getDurationLabelForExport(p, nowMs),
            meta.label,
            getOfficerSummary(p),
          ];
        })
      : [
          [
            '-',
            'Belum ada data transaksi perizinan bepergian peserta.',
            '',
            '',
            '',
            '',
            '',
            '',
            '',
            '',
            '',
          ],
        ];

  autoTable(doc, {
    startY: 50,
    head: [
      [
        'No',
        'Peserta & No. Reg',
        'Pelatihan & Asal',
        'Tanggal',
        'Tujuan & Alasan',
        'Jam Keluar',
        'Est. Kembali',
        'Jam Kembali',
        'Durasi',
        'Status',
        'Petugas',
      ],
    ],
    body: tableBody,
    styles: {
      fontSize: 7.2,
      cellPadding: 2,
      valign: 'top',
      textColor: [15, 23, 42],
      lineColor: [226, 232, 240],
      lineWidth: 0.2,
    },
    headStyles: {
      fillColor: [6, 95, 70],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 7.4,
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252],
    },
    columnStyles: {
      0: { cellWidth: 8, halign: 'center' },
      1: { cellWidth: 32 },
      2: { cellWidth: 34 },
      3: { cellWidth: 18 },
      4: { cellWidth: 42 },
      5: { cellWidth: 19 },
      6: { cellWidth: 19 },
      7: { cellWidth: 19 },
      8: { cellWidth: 24 },
      9: { cellWidth: 22 },
      10: { cellWidth: 32 },
    },
    margin: { left: 14, right: 14, bottom: 16 },
    didDrawPage: (data) => {
      const pageCount = doc.getNumberOfPages();
      doc.setFontSize(7.5);
      doc.setTextColor(100, 116, 139);
      doc.text(
        'SATU HW JATENG (satuhw.com) · Buku Bepergian Peserta Pelatihan',
        14,
        doc.internal.pageSize.getHeight() - 7
      );
      doc.text(
        `Halaman ${data.pageNumber} dari ${pageCount}`,
        pageWidth - 14,
        doc.internal.pageSize.getHeight() - 7,
        { align: 'right' }
      );
    },
  });

  const dateTag = getCurrentWibIso(nowMs).slice(0, 10);
  doc.save(`Buku_Bepergian_Peserta_${safeFileSlug(scopeLabel)}_${dateTag}.pdf`);
};
