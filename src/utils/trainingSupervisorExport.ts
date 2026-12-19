import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import * as XLSX from 'xlsx';
import {
  SUPERVISOR_DOCUMENT_CHECKLIST_ITEMS,
  SUPERVISOR_STATUS_META,
  SupervisorDisplayStatus,
  TrainingSupervisorFormRecord,
} from '../types/trainingSupervisorForm';

/* ============================================================================
 * FORM SUPERVISOR PELATIHAN — OFFICIAL PDF & EXCEL EXPORTS
 * Preserves exact official numbering: 1-4, 5, 8, 13, 16-20 (a,b,c), 24-28, 29, 33, 36, 37
 * ========================================================================== */

export interface SupervisorProgramRecapRow {
  trainingId: string;
  trainingName: string;
  trainingLocation: string;
  trainingDateLabel: string;
  organizer: string;
  participantTotal: number;
  trainerTotal: number;
  displayStatus: SupervisorDisplayStatus;
  supervisorName: string;
  version: number;
  updatedAt: string;
}

const sanitizeFilename = (raw: string): string =>
  String(raw || 'form_supervisor')
    .trim()
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 80) || 'form_supervisor';

const formatChecklistLabel = (st: string): string => {
  if (st === 'ADA') return 'ADA';
  if (st === 'TIDAK_ADA') return 'TIDAK ADA';
  return 'BELUM DIISI';
};

const formatIndoDate = (raw?: string): string => {
  if (!raw) return '-';
  const dt = new Date(raw);
  if (Number.isNaN(dt.getTime())) return raw;
  try {
    return new Intl.DateTimeFormat('id-ID', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    }).format(dt);
  } catch {
    return raw;
  }
};

export const exportSupervisorFormPdf = (
  form: TrainingSupervisorFormRecord
): void => {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const marginX = 14;

  // Official Header
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.text('FORM SUPERVISOR PELATIHAN', pageWidth / 2, 16, { align: 'center' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.text(
    'Gerakan Kepanduan Hizbul Wathan — Portal SATU HW JATENG',
    pageWidth / 2,
    21.5,
    { align: 'center' }
  );

  doc.setLineWidth(0.5);
  doc.line(marginX, 24.5, pageWidth - marginX, 24.5);

  const statusLabel = SUPERVISOR_STATUS_META[form.status]?.label || form.status;
  doc.setFontSize(8.5);
  doc.setTextColor(70, 70, 70);
  doc.text(
    `Status: ${statusLabel}   |   Versi: v${form.version} (${form.periodLabel || 'Periode Utama'})   |   Sinkron: ${formatIndoDate(form.lastSyncedAt)}`,
    marginX,
    29
  );
  doc.setTextColor(0, 0, 0);

  // Table 1: Identitas & Rekap Peserta/Pelatih (1-4, 5, 8, 13)
  const identityRows: any[][] = [
    ['1', 'Nama Pelatihan', form.trainingName || '-'],
    ['2', 'Tempat Pelatihan', form.trainingLocation || '-'],
    ['3', 'Tanggal Pelatihan', form.trainingDateLabel || '-'],
    ['4', 'Pelaksana', form.organizer || '-'],
    [
      '5',
      'Jumlah Peserta',
      `a. Laki-laki : ${form.participantSummary.male} Orang\nb. Perempuan : ${form.participantSummary.female} Orang${
        form.participantSummary.unknownGender > 0
          ? `\n(Belum terisi gender: ${form.participantSummary.unknownGender} Orang)`
          : ''
      }\nTotal Peserta Aktif : ${form.participantSummary.total} Orang`,
    ],
    [
      '8',
      'Penggolongan',
      `a. Athfal : ${form.participantSummary.golongan.athfal} Orang   |   b. Pengenal : ${form.participantSummary.golongan.pengenal} Orang\nc. Penghela : ${form.participantSummary.golongan.penghela} Orang   |   d. Penuntun : ${form.participantSummary.golongan.penuntun} Orang${
        form.participantSummary.golongan.unclassified > 0
          ? `\n(Belum terklasifikasi di profil: ${form.participantSummary.golongan.unclassified} Orang)`
          : ''
      }`,
    ],
    [
      '13',
      'Jumlah Pelatih',
      `a. Laki-laki : ${form.trainerSummary.male} Orang\nb. Perempuan : ${form.trainerSummary.female} Orang\nTotal Tim Pelatih : ${form.trainerSummary.total} Orang (${form.trainerSummary.pelatihCount} Pelatih, ${form.trainerSummary.asistenCount} Asisten Pelatih)`,
    ],
  ];

  autoTable(doc, {
    startY: 32,
    margin: { left: marginX, right: marginX },
    head: [['No', 'Uraian Identitas & Rekapitulasi', 'Data / Keterangan']],
    body: identityRows,
    theme: 'grid',
    styles: {
      fontSize: 8.5,
      cellPadding: 2.3,
      valign: 'top',
      textColor: [20, 20, 20],
      lineColor: [180, 185, 195],
      lineWidth: 0.2,
    },
    headStyles: {
      fillColor: [15, 76, 58],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 8.5,
    },
    columnStyles: {
      0: { cellWidth: 12, halign: 'center', fontStyle: 'bold' },
      1: { cellWidth: 54, fontStyle: 'bold' },
      2: { cellWidth: 'auto' },
    },
  });

  // Table 2: Pemeriksaan Administrasi (16-20a/b/c, 24-28)
  const checklistBody: any[][] = [];
  let inserted20Header = false;
  for (const item of SUPERVISOR_DOCUMENT_CHECKLIST_ITEMS) {
    if (item.sectionGroup === 'kelengkapan_peserta' && !inserted20Header) {
      inserted20Header = true;
      checklistBody.push([
        '20',
        'Kelengkapan Peserta',
        '',
        'Pemeriksaan fisik perlengkapan peserta',
      ]);
    }
    const val = form.documentChecklist[item.key] || { status: '', note: '' };
    checklistBody.push([
      item.indentLevel === 1 ? item.numberLabel.replace('20.', '') + '.' : item.numberLabel,
      item.indentLevel === 1 ? `   ${item.label}` : item.label,
      formatChecklistLabel(val.status),
      val.note || '-',
    ]);
  }

  autoTable(doc, {
    startY: (doc as any).lastAutoTable.finalY + 5,
    margin: { left: marginX, right: marginX },
    head: [['No', 'Pemeriksaan Administrasi Pelatihan', 'Status', 'Keterangan']],
    body: checklistBody,
    theme: 'grid',
    styles: {
      fontSize: 8.2,
      cellPadding: 2.1,
      valign: 'middle',
      textColor: [20, 20, 20],
      lineColor: [180, 185, 195],
      lineWidth: 0.2,
    },
    headStyles: {
      fillColor: [15, 76, 58],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
    },
    columnStyles: {
      0: { cellWidth: 12, halign: 'center', fontStyle: 'bold' },
      1: { cellWidth: 74 },
      2: { cellWidth: 26, halign: 'center', fontStyle: 'bold' },
      3: { cellWidth: 'auto' },
    },
    didParseCell: (data) => {
      if (data.section === 'body' && data.column.index === 2) {
        const text = String(data.cell.raw || '');
        if (text === 'ADA') {
          data.cell.styles.textColor = [6, 95, 70];
          data.cell.styles.fillColor = [236, 253, 245];
        } else if (text === 'TIDAK ADA') {
          data.cell.styles.textColor = [159, 18, 57];
          data.cell.styles.fillColor = [255, 241, 242];
        }
      }
    },
  });

  // Table 3: Keberhasilan (29) & Evaluasi (33, 36, 37)
  const successTotal =
    form.successSummary.passedUnconditional +
    form.successSummary.passedConditional +
    form.successSummary.failed;

  const evalRows: any[][] = [
    [
      '29',
      'Keberhasilan',
      `a. Berhasil tanpa syarat : ${form.successSummary.passedUnconditional} Orang\nb. Berhasil dengan syarat : ${form.successSummary.passedConditional} Orang\nc. Tidak berhasil : ${form.successSummary.failed} Orang\nTotal Terevaluasi : ${successTotal} Orang (dari ${form.participantSummary.total} peserta aktif)`,
    ],
    ['33', 'Masalah yang Ditemukan', form.problemsFound || '-'],
    ['36', 'Kesimpulan', form.conclusion || '-'],
    ['37', 'Saran', form.recommendations || '-'],
  ];

  autoTable(doc, {
    startY: (doc as any).lastAutoTable.finalY + 5,
    margin: { left: marginX, right: marginX },
    head: [['No', 'Keberhasilan & Catatan Evaluasi Supervisor', 'Uraian']],
    body: evalRows,
    theme: 'grid',
    styles: {
      fontSize: 8.4,
      cellPadding: 2.4,
      valign: 'top',
      textColor: [20, 20, 20],
      lineColor: [180, 185, 195],
      lineWidth: 0.2,
    },
    headStyles: {
      fillColor: [15, 76, 58],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
    },
    columnStyles: {
      0: { cellWidth: 12, halign: 'center', fontStyle: 'bold' },
      1: { cellWidth: 54, fontStyle: 'bold' },
      2: { cellWidth: 'auto' },
    },
  });

  // Dual Signature Block (Left: PANITIA PELAKSANA, Right: SUPERVISOR)
  let sigY = (doc as any).lastAutoTable.finalY + 12;
  const pageHeight = doc.internal.pageSize.getHeight();
  if (sigY + 42 > pageHeight - 10) {
    doc.addPage();
    sigY = 24;
  }

  const leftCenterX = marginX + 42;
  const rightCenterX = pageWidth - marginX - 42;

  doc.setFontSize(8.5);
  doc.setFont('helvetica', 'normal');
  const placeDate = `${form.trainingLocation || 'Tempat'}, ${
    form.supervisorApproval.signerDate || formatIndoDate(form.updatedAt)
  }`;
  doc.text(placeDate, rightCenterX, sigY - 4, { align: 'center' });

  doc.setFont('helvetica', 'bold');
  doc.text(form.organizerApproval.roleTitle || 'PANITIA PELAKSANA', leftCenterX, sigY + 2, {
    align: 'center',
  });
  doc.text(form.supervisorApproval.roleTitle || 'SUPERVISOR', rightCenterX, sigY + 2, {
    align: 'center',
  });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  if (form.organizerApproval.confirmed) {
    doc.setTextColor(6, 95, 70);
    doc.text('(Terkonfirmasi secara digital)', leftCenterX, sigY + 15, { align: 'center' });
  }
  if (form.supervisorApproval.confirmed) {
    doc.setTextColor(6, 95, 70);
    doc.text('(Terkonfirmasi secara digital)', rightCenterX, sigY + 15, { align: 'center' });
  }
  doc.setTextColor(0, 0, 0);

  // Manual wet signature lines
  doc.setLineWidth(0.3);
  doc.line(leftCenterX - 28, sigY + 26, leftCenterX + 28, sigY + 26);
  doc.line(rightCenterX - 28, sigY + 26, rightCenterX + 28, sigY + 26);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.text(
    `( ${form.organizerApproval.signerName || '........................................'} )`,
    leftCenterX,
    sigY + 31,
    { align: 'center' }
  );
  doc.text(
    `( ${form.supervisorApproval.signerName || form.supervisorName || '........................................'} )`,
    rightCenterX,
    sigY + 31,
    { align: 'center' }
  );

  const fileName = `Form_Supervisor_${sanitizeFilename(form.trainingName)}_v${form.version}.pdf`;
  doc.save(fileName);
};

export const exportSupervisorFormExcel = (
  form: TrainingSupervisorFormRecord
): void => {
  const wb = XLSX.utils.book_new();

  // Sheet 1: Form Supervisor Utama
  const successTotal =
    form.successSummary.passedUnconditional +
    form.successSummary.passedConditional +
    form.successSummary.failed;

  const mainRows = [
    ['FORM SUPERVISOR PELATIHAN — SATU HW JATENG'],
    ['Versi / Periode', `v${form.version} (${form.periodLabel})`],
    ['Status', SUPERVISOR_STATUS_META[form.status]?.label || form.status],
    ['Terakhir Sinkronisasi', form.lastSyncedAt],
    [],
    ['No', 'Komponen Formulir', 'Isi / Nilai', 'Satuan / Keterangan'],
    ['1', 'Nama Pelatihan', form.trainingName, ''],
    ['2', 'Tempat Pelatihan', form.trainingLocation, ''],
    ['3', 'Tanggal Pelatihan', form.trainingDateLabel, ''],
    ['4', 'Pelaksana', form.organizer, form.organizerIsManual ? 'Input Manual' : 'Auto DB'],
    ['5.a', 'Jumlah Peserta Laki-laki', form.participantSummary.male, 'Orang'],
    ['5.b', 'Jumlah Peserta Perempuan', form.participantSummary.female, 'Orang'],
    ['5.Total', 'Total Peserta Aktif', form.participantSummary.total, 'Orang'],
    ['8.a', 'Penggolongan — Athfal', form.participantSummary.golongan.athfal, 'Orang'],
    ['8.b', 'Penggolongan — Pengenal', form.participantSummary.golongan.pengenal, 'Orang'],
    ['8.c', 'Penggolongan — Penghela', form.participantSummary.golongan.penghela, 'Orang'],
    ['8.d', 'Penggolongan — Penuntun', form.participantSummary.golongan.penuntun, 'Orang'],
    [
      '8.Info',
      'Penggolongan — Belum Terklasifikasi',
      form.participantSummary.golongan.unclassified,
      'Orang',
    ],
    ['13.a', 'Jumlah Pelatih Laki-laki', form.trainerSummary.male, 'Orang'],
    ['13.b', 'Jumlah Pelatih Perempuan', form.trainerSummary.female, 'Orang'],
    [
      '13.Total',
      'Total Tim Pelatih',
      form.trainerSummary.total,
      `Orang (${form.trainerSummary.pelatihCount} Pelatih, ${form.trainerSummary.asistenCount} Asisten)`,
    ],
    ['29.a', 'Keberhasilan — Berhasil tanpa syarat', form.successSummary.passedUnconditional, 'Orang'],
    ['29.b', 'Keberhasilan — Berhasil dengan syarat', form.successSummary.passedConditional, 'Orang'],
    ['29.c', 'Keberhasilan — Tidak berhasil', form.successSummary.failed, 'Orang'],
    ['29.Total', 'Total Terevaluasi', successTotal, 'Orang'],
    ['33', 'Masalah yang Ditemukan', form.problemsFound, ''],
    ['36', 'Kesimpulan', form.conclusion, ''],
    ['37', 'Saran', form.recommendations, ''],
    [],
    ['Pengesahan — Panitia Pelaksana', form.organizerApproval.signerName || '-', form.organizerApproval.signerDate || '-', form.organizerApproval.confirmed ? 'Terkonfirmasi' : 'Belum Dikonfirmasi'],
    ['Pengesahan — Supervisor', form.supervisorApproval.signerName || form.supervisorName, form.supervisorApproval.signerDate || '-', form.supervisorApproval.confirmed ? 'Terkonfirmasi' : 'Belum Dikonfirmasi'],
  ];

  const wsMain = XLSX.utils.aoa_to_sheet(mainRows);
  wsMain['!cols'] = [{ wch: 12 }, { wch: 36 }, { wch: 48 }, { wch: 28 }];
  XLSX.utils.book_append_sheet(wb, wsMain, 'Form Supervisor');

  // Sheet 2: Checklist Administrasi
  const checklistRows = [
    ['No', 'Item Administrasi Pelatihan', 'Status (ADA / TIDAK ADA)', 'Keterangan'],
    ...SUPERVISOR_DOCUMENT_CHECKLIST_ITEMS.map((item) => {
      const val = form.documentChecklist[item.key] || { status: '', note: '' };
      return [
        item.numberLabel,
        item.indentLevel === 1 ? `Kelengkapan Peserta - ${item.label}` : item.label,
        formatChecklistLabel(val.status),
        val.note || '',
      ];
    }),
  ];
  const wsChecklist = XLSX.utils.aoa_to_sheet(checklistRows);
  wsChecklist['!cols'] = [{ wch: 10 }, { wch: 42 }, { wch: 24 }, { wch: 48 }];
  XLSX.utils.book_append_sheet(wb, wsChecklist, 'Checklist Administrasi');

  // Sheet 3: Riwayat Perubahan
  const historyRows = [
    ['Waktu', 'Aktor', 'Peran', 'Aksi', 'Ringkasan Perubahan'],
    ...(form.changeHistory || []).map((h) => [
      h.timestamp,
      h.actorName,
      h.actorRole,
      h.action,
      h.summary,
    ]),
  ];
  const wsHistory = XLSX.utils.aoa_to_sheet(historyRows);
  wsHistory['!cols'] = [{ wch: 24 }, { wch: 26 }, { wch: 18 }, { wch: 16 }, { wch: 52 }];
  XLSX.utils.book_append_sheet(wb, wsHistory, 'Riwayat Perubahan');

  const fileName = `Form_Supervisor_${sanitizeFilename(form.trainingName)}_v${form.version}.xlsx`;
  XLSX.writeFile(wb, fileName);
};

export const exportAllSupervisorFormsExcel = (
  rows: SupervisorProgramRecapRow[]
): void => {
  const wb = XLSX.utils.book_new();
  const data = [
    [
      'No',
      'Nama Pelatihan',
      'Tempat',
      'Tanggal Pelatihan',
      'Pelaksana',
      'Peserta Aktif',
      'Tim Pelatih',
      'Status Form Supervisor',
      'Supervisor',
      'Versi',
      'Terakhir Diperbarui',
    ],
    ...rows.map((r, idx) => [
      idx + 1,
      r.trainingName,
      r.trainingLocation || '-',
      r.trainingDateLabel || '-',
      r.organizer || '-',
      r.participantTotal,
      r.trainerTotal,
      SUPERVISOR_STATUS_META[r.displayStatus]?.label || r.displayStatus,
      r.supervisorName || '-',
      r.version > 0 ? `v${r.version}` : '-',
      r.updatedAt ? formatIndoDate(r.updatedAt) : '-',
    ]),
  ];

  const ws = XLSX.utils.aoa_to_sheet(data);
  ws['!cols'] = [
    { wch: 6 },
    { wch: 36 },
    { wch: 22 },
    { wch: 24 },
    { wch: 26 },
    { wch: 14 },
    { wch: 12 },
    { wch: 22 },
    { wch: 24 },
    { wch: 8 },
    { wch: 20 },
  ];
  XLSX.utils.book_append_sheet(wb, ws, 'Rekap Form Supervisor');
  XLSX.writeFile(wb, `Rekap_Form_Supervisor_Pelatihan_${new Date().toISOString().slice(0, 10)}.xlsx`);
};
