import * as XLSX from 'xlsx';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { TestQuestion } from '../data/trainingQuestions';
import {
  AttendanceStatsResult,
  EVALUATION_WEIGHTS,
  PenugasanWajib2Extract,
  getAppPostTestScore,
  getAppPreTestScore
} from './trainingUtils';

export const PW2_REFLEKSI_LABELS = [
  '1. Kegiatan yang diikuti pada hari ini',
  '2. Hal yang paling berkesan dari kegiatan hari ini',
  '3. Kesulitan/kendala yang dialami & cara mengatasinya',
  '4. Pelajaran atau nilai yang dapat diambil hari ini',
  '5. Hal yang akan diperbaiki/ditingkatkan untuk kegiatan selanjutnya'
];

export const PW2_RTL_LABELS = [
  '1. Langkah yang akan dilakukan setelah mengikuti pelatihan ini',
  '2. Potensi dan dukungan yang mempermudah RTL',
  '3. Perkiraan hambatan yang menghadang RTL (Internal / Eksternal)',
  '4. Kegiatan kongkrit yang akan diadakan sebagai RTL'
];

const sanitizeFilePart = (raw: string, fallback: string = 'Data'): string => {
  const cleaned = String(raw || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 48);
  return cleaned || fallback;
};

const getTodayStamp = (): string => new Date().toISOString().split('T')[0];

const getNowLocaleString = (): string =>
  new Date().toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' });

const getParticipantKta = (app: any, memberLookupMap?: Map<string, any>): string => {
  if (app?.noKta || app?.nomorKta || app?.nbm) {
    return String(app.noKta || app.nomorKta || app.nbm);
  }
  if (memberLookupMap) {
    if (app?.userId && memberLookupMap.has(`id:${app.userId}`)) {
      const m = memberLookupMap.get(`id:${app.userId}`);
      if (m?.noKta || m?.nbm) return String(m.noKta || m.nbm);
    }
    if (app?.email && memberLookupMap.has(`email:${String(app.email).toLowerCase().trim()}`)) {
      const m = memberLookupMap.get(`email:${String(app.email).toLowerCase().trim()}`);
      if (m?.noKta || m?.nbm) return String(m.noKta || m.nbm);
    }
  }
  return '-';
};

const formatDateTimeCell = (raw: any): string => {
  if (!raw) return '-';
  const str = String(raw).trim();
  if (!str || str === 'Selesai') return str || '-';
  const ms = Date.parse(str);
  if (Number.isFinite(ms)) {
    return new Date(ms).toLocaleString('id-ID', { dateStyle: 'short', timeStyle: 'short' });
  }
  return str;
};

const extractTestSubmittedAt = (app: any, type: 'pre_test' | 'post_test'): string => {
  const direct =
    type === 'pre_test'
      ? app?.preTestSubmittedAt || app?.pretestsubmittedat || app?.pre_test_submitted_at
      : app?.postTestSubmittedAt || app?.posttestsubmittedat || app?.post_test_submitted_at;
  if (direct) return formatDateTimeCell(direct);

  const rawData =
    type === 'pre_test'
      ? app?.preTestData || app?.pretestdata || app?.pre_test_data
      : app?.postTestData || app?.posttestdata || app?.post_test_data;
  if (rawData) {
    try {
      const parsed = typeof rawData === 'string' ? JSON.parse(rawData) : rawData;
      if (parsed?.submittedAt) return formatDateTimeCell(parsed.submittedAt);
    } catch {}
  }
  return '-';
};

const applyWorksheetAutoWidths = (ws: XLSX.WorkSheet, rows: Record<string, any>[], maxWidth = 48) => {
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

const drawPdfHeader = (
  doc: jsPDF,
  title: string,
  subtitleLines: string[]
): number => {
  const pageWidth = doc.internal.pageSize.getWidth();
  doc.setFillColor(20, 83, 45);
  doc.rect(0, 0, pageWidth, 24, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text(title, 14, 11);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.text(`Kwartir Wilayah Hizbul Wathan Jawa Tengah  |  Dicetak: ${getNowLocaleString()}`, 14, 18.5);

  doc.setTextColor(51, 65, 85);
  doc.setFontSize(8.5);
  let y = 30;
  subtitleLines.forEach((line) => {
    doc.text(line, 14, y);
    y += 4.8;
  });
  return y + 2;
};

/* ============================================================================
 * 1. REKAP PRESENSI (SUMMARY + PER-PARTICIPANT DETAIL)
 * ========================================================================== */

export interface AttendanceExportRow {
  app: any;
  curriculum: {
    id: string;
    subtitle: string;
    minAttendancePercent: number;
    sessions: { id: string; title: string }[];
  };
  stats: AttendanceStatsResult;
  meetsMin: boolean;
}

export const exportAttendanceSummaryExcel = (
  rows: AttendanceExportRow[],
  levelLabel: string,
  memberLookupMap?: Map<string, any>
) => {
  const summaryRows = rows.map((r, idx) => ({
    No: idx + 1,
    'Nama Peserta': r.app.nama || r.app.namaLengkap || '-',
    'Nomor KTA HW Jateng': getParticipantKta(r.app, memberLookupMap),
    'Program Pelatihan': r.app.pelatihanAkanDiikuti || r.app.jenisPelatihan || '-',
    'Kurikulum': r.curriculum.subtitle || r.curriculum.id,
    'Asal Daerah / Kwarda': r.app.asalDaerah || '-',
    Qabilah: r.app.qabilah || '-',
    Hadir: r.stats.hadirCount,
    Izin: r.stats.izinCount,
    'Tidak Hadir': r.stats.absenCount,
    'Belum Isi': r.stats.unrecordedCount,
    'Total Sesi': r.stats.totalSessions,
    'Persentase (%)': `${r.stats.percentage}%`,
    'Syarat Min (%)': `${r.curriculum.minAttendancePercent}%`,
    'Status Syarat': r.meetsMin ? 'Memenuhi Syarat' : 'Belum Memenuhi'
  }));

  // Also include a matrix sheet of per-session statuses using the longest / primary curriculum
  const primarySessions = rows[0]?.curriculum?.sessions || [];
  const matrixRows = rows.map((r, idx) => {
    const rec: Record<string, any> = {
      No: idx + 1,
      'Nama Peserta': r.app.nama || r.app.namaLengkap || '-',
      'Nomor KTA HW Jateng': getParticipantKta(r.app, memberLookupMap),
      'Program Pelatihan': r.app.pelatihanAkanDiikuti || r.app.jenisPelatihan || '-'
    };
    const statusById = new Map(r.stats.sessionStatuses.map((s) => [s.sessionId, s.status]));
    const sessionsToUse = primarySessions.length > 0 ? primarySessions : r.curriculum.sessions;
    sessionsToUse.forEach((sesi) => {
      const st = statusById.get(sesi.id);
      const label = st === 'hadir' ? 'Hadir' : st === 'izin' ? 'Izin' : st === 'absen' ? 'Tidak Hadir' : 'Belum';
      rec[`${sesi.id} - ${sesi.title}`] = label;
    });
    rec['Hadir'] = r.stats.hadirCount;
    rec['Total Sesi'] = r.stats.totalSessions;
    rec['Persentase (%)'] = `${r.stats.percentage}%`;
    return rec;
  });

  const wb = XLSX.utils.book_new();
  const wsSummary = XLSX.utils.json_to_sheet(
    summaryRows.length > 0
      ? summaryRows
      : [{ Keterangan: 'Tidak ada data presensi peserta sesuai filter.' }]
  );
  applyWorksheetAutoWidths(wsSummary, summaryRows);
  XLSX.utils.book_append_sheet(wb, wsSummary, 'Rekap Presensi');

  if (matrixRows.length > 0 && primarySessions.length > 0) {
    const wsMatrix = XLSX.utils.json_to_sheet(matrixRows);
    applyWorksheetAutoWidths(wsMatrix, matrixRows, 28);
    XLSX.utils.book_append_sheet(wb, wsMatrix, 'Rincian Per Sesi');
  }

  XLSX.writeFile(wb, `Rekap_Presensi_${sanitizeFilePart(levelLabel, 'Pelatihan')}_${getTodayStamp()}.xlsx`);
};

export const exportAttendanceSummaryPdf = (
  rows: AttendanceExportRow[],
  levelLabel: string,
  memberLookupMap?: Map<string, any>
) => {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const meetingCount = rows.filter((r) => r.meetsMin).length;
  const avgPct = rows.length > 0
    ? Math.round(rows.reduce((sum, r) => sum + r.stats.percentage, 0) / rows.length)
    : 0;

  const startY = drawPdfHeader(
    doc,
    `REKAPITULASI PRESENSI PELATIHAN HW JATENG — ${String(levelLabel || 'Semua Jenjang').toUpperCase()}`,
    [
      `Total Peserta: ${rows.length} Orang  |  Rata-rata Kehadiran: ${avgPct}%  |  Memenuhi Syarat: ${meetingCount} Orang  |  Belum Memenuhi: ${Math.max(0, rows.length - meetingCount)} Orang`
    ]
  );

  const body = rows.map((r, idx) => [
    idx + 1,
    r.app.nama || r.app.namaLengkap || '-',
    getParticipantKta(r.app, memberLookupMap),
    r.app.pelatihanAkanDiikuti || r.app.jenisPelatihan || '-',
    r.app.asalDaerah || '-',
    `${r.stats.hadirCount}/${r.stats.totalSessions}`,
    r.stats.izinCount,
    r.stats.absenCount,
    r.stats.unrecordedCount,
    `${r.stats.percentage}%`,
    r.meetsMin ? 'Memenuhi Syarat' : 'Belum Memenuhi'
  ]);

  autoTable(doc, {
    head: [[
      'No', 'Nama Peserta', 'No KTA HW', 'Program Pelatihan', 'Asal Daerah',
      'Hadir/Sesi', 'Izin', 'Absen', 'Belum', '% Hadir', 'Status Syarat'
    ]],
    body: body.length > 0 ? body : [['-', 'Tidak ada data presensi peserta', '', '', '', '', '', '', '', '', '']],
    startY,
    theme: 'grid',
    styles: { fontSize: 8, cellPadding: 2.2, overflow: 'linebreak' },
    headStyles: { fillColor: [20, 83, 45], textColor: 255, fontStyle: 'bold', halign: 'center' },
    columnStyles: {
      0: { halign: 'center', cellWidth: 10 },
      5: { halign: 'center', cellWidth: 20 },
      6: { halign: 'center', cellWidth: 13 },
      7: { halign: 'center', cellWidth: 15 },
      8: { halign: 'center', cellWidth: 15 },
      9: { halign: 'center', cellWidth: 17, fontStyle: 'bold' },
      10: { halign: 'center', cellWidth: 28 }
    }
  });

  doc.save(`Rekap_Presensi_${sanitizeFilePart(levelLabel, 'Pelatihan')}_${getTodayStamp()}.pdf`);
};

export const exportParticipantAttendanceDetailExcel = (
  row: AttendanceExportRow,
  memberLookupMap?: Map<string, any>
) => {
  const nama = row.app.nama || row.app.namaLengkap || 'Peserta';
  const kta = getParticipantKta(row.app, memberLookupMap);

  const infoRows = [
    { Keterangan: 'Nama Peserta', Nilai: nama },
    { Keterangan: 'Nomor KTA HW Jateng', Nilai: kta },
    { Keterangan: 'Program Pelatihan', Nilai: row.app.pelatihanAkanDiikuti || row.app.jenisPelatihan || '-' },
    { Keterangan: 'Asal Daerah / Kwarda', Nilai: row.app.asalDaerah || '-' },
    { Keterangan: 'Kurikulum', Nilai: row.curriculum.subtitle || row.curriculum.id },
    { Keterangan: 'Hadir / Total Sesi', Nilai: `${row.stats.hadirCount} / ${row.stats.totalSessions} Sesi (${row.stats.percentage}%)` },
    { Keterangan: 'Izin / Tidak Hadir / Belum Isi', Nilai: `Izin: ${row.stats.izinCount} | Tidak Hadir: ${row.stats.absenCount} | Belum Isi: ${row.stats.unrecordedCount}` },
    { Keterangan: 'Status Syarat Kehadiran', Nilai: row.meetsMin ? `Memenuhi Syarat (>= ${row.curriculum.minAttendancePercent}%)` : `Belum Memenuhi (< ${row.curriculum.minAttendancePercent}%)` }
  ];

  const sessionRows = row.stats.sessionStatuses.map((s, idx) => {
    const entryObj = typeof s.entry === 'object' && s.entry !== null ? s.entry : null;
    const waktu = entryObj?.date
      ? `${entryObj.date}${entryObj.time ? ` ${entryObj.time}` : ''}`
      : entryObj?.timestamp
        ? formatDateTimeCell(entryObj.timestamp)
        : '-';
    const statusLabel =
      s.status === 'hadir' ? 'Hadir' : s.status === 'izin' ? 'Izin' : s.status === 'absen' ? 'Tidak Hadir' : 'Belum Isi';

    return {
      No: idx + 1,
      'Kode Sesi': s.sessionId,
      'Materi Kurikulum': s.title,
      'Status Kehadiran': statusLabel,
      'Waktu Tercatat': s.status ? waktu : '-'
    };
  });

  const wb = XLSX.utils.book_new();
  const wsInfo = XLSX.utils.json_to_sheet(infoRows);
  applyWorksheetAutoWidths(wsInfo, infoRows);
  XLSX.utils.book_append_sheet(wb, wsInfo, 'Ringkasan Peserta');

  const wsSessions = XLSX.utils.json_to_sheet(sessionRows);
  applyWorksheetAutoWidths(wsSessions, sessionRows, 56);
  XLSX.utils.book_append_sheet(wb, wsSessions, 'Presensi Per Materi');

  XLSX.writeFile(wb, `Presensi_Detail_${sanitizeFilePart(nama, 'Peserta')}_${getTodayStamp()}.xlsx`);
};

export const exportParticipantAttendanceDetailPdf = (
  row: AttendanceExportRow,
  memberLookupMap?: Map<string, any>
) => {
  const nama = row.app.nama || row.app.namaLengkap || 'Peserta';
  const kta = getParticipantKta(row.app, memberLookupMap);
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });

  const startY = drawPdfHeader(
    doc,
    `DETAIL PRESENSI PER MATERI — ${nama.toUpperCase()}`,
    [
      `Nomor KTA HW Jateng: ${kta}  |  Asal Daerah: ${row.app.asalDaerah || '-'}`,
      `Program: ${row.app.pelatihanAkanDiikuti || '-'}  |  Kurikulum: ${row.curriculum.subtitle}`,
      `Kehadiran: ${row.stats.hadirCount}/${row.stats.totalSessions} Sesi (${row.stats.percentage}%)  |  Izin: ${row.stats.izinCount}  |  Absen: ${row.stats.absenCount}  |  Status: ${row.meetsMin ? 'Memenuhi Syarat' : 'Belum Memenuhi'}`
    ]
  );

  const body = row.stats.sessionStatuses.map((s, idx) => {
    const entryObj = typeof s.entry === 'object' && s.entry !== null ? s.entry : null;
    const waktu = entryObj?.date
      ? `${entryObj.date}${entryObj.time ? ` ${entryObj.time}` : ''}`
      : entryObj?.timestamp
        ? formatDateTimeCell(entryObj.timestamp)
        : '-';
    const statusLabel =
      s.status === 'hadir' ? 'Hadir' : s.status === 'izin' ? 'Izin' : s.status === 'absen' ? 'Tidak Hadir' : 'Belum Isi';

    return [idx + 1, s.sessionId, s.title, statusLabel, s.status ? waktu : '-'];
  });

  autoTable(doc, {
    head: [['No', 'Sesi', 'Materi Kurikulum', 'Status', 'Waktu Tercatat']],
    body,
    startY,
    theme: 'grid',
    styles: { fontSize: 8, cellPadding: 2.2, overflow: 'linebreak' },
    headStyles: { fillColor: [20, 83, 45], textColor: 255, fontStyle: 'bold' },
    columnStyles: {
      0: { halign: 'center', cellWidth: 10 },
      1: { cellWidth: 18 },
      3: { halign: 'center', cellWidth: 24, fontStyle: 'bold' },
      4: { cellWidth: 34 }
    }
  });

  doc.save(`Presensi_Detail_${sanitizeFilePart(nama, 'Peserta')}_${getTodayStamp()}.pdf`);
};

/* ============================================================================
 * 2. PENUGASAN WAJIB 1 — REKAP PENGERJAAN UJIAN & BANK SOAL
 * ========================================================================== */

export const exportPw1ExamRecapExcel = (
  apps: any[],
  postKkm: number,
  targetLabel: string
) => {
  const rows = apps.map((app, idx) => {
    const pre = getAppPreTestScore(app);
    const post = getAppPostTestScore(app);
    const pw1Score = Math.round(
      ((pre ?? 0) * EVALUATION_WEIGHTS.preTest + (post ?? 0) * EVALUATION_WEIGHTS.postTest) /
        EVALUATION_WEIGHTS.pw1Total
    );
    const postStatus =
      post === null ? 'Belum Mengerjakan' : post >= postKkm ? `Lulus KKM (>= ${postKkm})` : `Di Bawah KKM (< ${postKkm})`;

    return {
      No: idx + 1,
      'Nama Peserta': app.nama || app.namaLengkap || '-',
      'Nomor KTA HW Jateng': getParticipantKta(app),
      'Program Pelatihan': app.pelatihanAkanDiikuti || app.jenisPelatihan || '-',
      'Asal Daerah / Kwarda': app.asalDaerah || '-',
      [`Nilai Pre Test (${EVALUATION_WEIGHTS.preTest}%)`]: pre !== null ? pre : 'Belum',
      'Status Pre Test': pre !== null ? 'Selesai' : 'Belum',
      'Waktu Submit Pre Test': pre !== null ? extractTestSubmittedAt(app, 'pre_test') : '-',
      [`Nilai Post Test (${EVALUATION_WEIGHTS.postTest}%)`]: post !== null ? post : 'Belum',
      'Status Post Test': postStatus,
      'Waktu Submit Post Test': post !== null ? extractTestSubmittedAt(app, 'post_test') : '-',
      'Skor PW1 (%)': `${pw1Score}%`
    };
  });

  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.json_to_sheet(
    rows.length > 0 ? rows : [{ Keterangan: 'Belum ada data pengerjaan ujian peserta.' }]
  );
  applyWorksheetAutoWidths(ws, rows);
  XLSX.utils.book_append_sheet(wb, ws, 'Rekap Ujian PW1');

  XLSX.writeFile(wb, `Rekap_Ujian_PW1_${sanitizeFilePart(targetLabel, 'Pelatihan')}_${getTodayStamp()}.xlsx`);
};

export const exportPw1ExamRecapPdf = (
  apps: any[],
  postKkm: number,
  targetLabel: string
) => {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const preDone = apps.filter((a) => getAppPreTestScore(a) !== null).length;
  const postDone = apps.filter((a) => getAppPostTestScore(a) !== null).length;
  const postPassed = apps.filter((a) => {
    const s = getAppPostTestScore(a);
    return s !== null && s >= postKkm;
  }).length;

  const startY = drawPdfHeader(
    doc,
    `PENUGASAN WAJIB 1 — REKAP PENGERJAAN UJIAN PRE TEST & POST TEST`,
    [
      `Cakupan: ${targetLabel}  |  KKM Post Test: ${postKkm}  |  Bobot Piagam: Pre ${EVALUATION_WEIGHTS.preTest}% + Post ${EVALUATION_WEIGHTS.postTest}% = ${EVALUATION_WEIGHTS.pw1Total}%`,
      `Total Peserta: ${apps.length}  |  Selesai Pre Test: ${preDone}  |  Selesai Post Test: ${postDone}  |  Lulus KKM Post Test: ${postPassed}`
    ]
  );

  const body = apps.map((app, idx) => {
    const pre = getAppPreTestScore(app);
    const post = getAppPostTestScore(app);
    const pw1Score = Math.round(
      ((pre ?? 0) * EVALUATION_WEIGHTS.preTest + (post ?? 0) * EVALUATION_WEIGHTS.postTest) /
        EVALUATION_WEIGHTS.pw1Total
    );
    const postStatus =
      post === null ? 'Belum' : post >= postKkm ? 'Lulus KKM' : 'Belum KKM';

    return [
      idx + 1,
      app.nama || app.namaLengkap || '-',
      getParticipantKta(app),
      app.pelatihanAkanDiikuti || app.jenisPelatihan || '-',
      app.asalDaerah || '-',
      pre !== null ? String(pre) : 'Belum',
      post !== null ? String(post) : 'Belum',
      postStatus,
      `${pw1Score}%`
    ];
  });

  autoTable(doc, {
    head: [[
      'No', 'Nama Peserta', 'No KTA HW', 'Program Pelatihan', 'Asal Daerah',
      `Pre Test (${EVALUATION_WEIGHTS.preTest}%)`, `Post Test (${EVALUATION_WEIGHTS.postTest}%)`, 'Status KKM', 'Skor PW1'
    ]],
    body: body.length > 0 ? body : [['-', 'Tidak ada data ujian peserta', '', '', '', '', '', '', '']],
    startY,
    theme: 'grid',
    styles: { fontSize: 8, cellPadding: 2.3, overflow: 'linebreak' },
    headStyles: { fillColor: [20, 83, 45], textColor: 255, fontStyle: 'bold', halign: 'center' },
    columnStyles: {
      0: { halign: 'center', cellWidth: 10 },
      5: { halign: 'center', cellWidth: 22, fontStyle: 'bold' },
      6: { halign: 'center', cellWidth: 24, fontStyle: 'bold' },
      7: { halign: 'center', cellWidth: 24 },
      8: { halign: 'center', cellWidth: 20, fontStyle: 'bold' }
    }
  });

  doc.save(`Rekap_Ujian_PW1_${sanitizeFilePart(targetLabel, 'Pelatihan')}_${getTodayStamp()}.pdf`);
};

export const exportPw1QuestionBankExcel = (
  questions: TestQuestion[],
  testType: 'pre_test' | 'post_test',
  targetLabel: string
) => {
  const label = testType === 'post_test' ? 'Post Test' : 'Pre Test';
  const rows = questions.map((q, idx) => {
    const isTf = q.type === 'true_false';
    return {
      No: idx + 1,
      'ID Soal': q.id,
      'Tipe Soal': isTf ? 'Benar/Salah' : 'Pilihan Ganda',
      Pertanyaan: q.question || '',
      'Pilihan A': q.options?.a || '',
      'Pilihan B': q.options?.b || '',
      'Pilihan C': isTf ? '-' : q.options?.c || '',
      'Pilihan D': isTf ? '-' : q.options?.d || '',
      'Kunci Jawaban': isTf ? (q.correctAnswer === 'b' ? 'SALAH' : 'BENAR') : String(q.correctAnswer || 'a').toUpperCase(),
      Bobot: q.weight || 1,
      Pembahasan: q.explanation || ''
    };
  });

  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.json_to_sheet(
    rows.length > 0 ? rows : [{ Keterangan: `Belum ada soal pada bank soal ${label}.` }]
  );
  applyWorksheetAutoWidths(ws, rows, 50);
  XLSX.utils.book_append_sheet(wb, ws, `Bank Soal ${label}`);

  XLSX.writeFile(wb, `Bank_Soal_${sanitizeFilePart(label)}_${sanitizeFilePart(targetLabel)}_${getTodayStamp()}.xlsx`);
};

export const exportPw1QuestionBankPdf = (
  questions: TestQuestion[],
  testType: 'pre_test' | 'post_test',
  targetLabel: string
) => {
  const label = testType === 'post_test' ? 'Post Test' : 'Pre Test';
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const startY = drawPdfHeader(
    doc,
    `BANK SOAL PENUGASAN WAJIB 1 — ${label.toUpperCase()}`,
    [`Cakupan: ${targetLabel}  |  Total Butir Soal: ${questions.length} Butir`]
  );

  const body = questions.map((q, idx) => {
    const isTf = q.type === 'true_false';
    const optionsText = isTf
      ? `A. ${q.options?.a || 'Benar'}\nB. ${q.options?.b || 'Salah'}`
      : [
          `A. ${q.options?.a || '-'}`,
          `B. ${q.options?.b || '-'}`,
          `C. ${q.options?.c || '-'}`,
          `D. ${q.options?.d || '-'}`
        ].join('\n');
    const keyLabel = isTf
      ? (q.correctAnswer === 'b' ? 'SALAH' : 'BENAR')
      : String(q.correctAnswer || 'a').toUpperCase();

    return [idx + 1, q.question || '-', optionsText, keyLabel, q.weight || 1];
  });

  autoTable(doc, {
    head: [['No', 'Pertanyaan', 'Pilihan Jawaban', 'Kunci', 'Bobot']],
    body: body.length > 0 ? body : [['-', `Belum ada bank soal ${label}`, '', '', '']],
    startY,
    theme: 'grid',
    styles: { fontSize: 7.8, cellPadding: 2.2, overflow: 'linebreak' },
    headStyles: { fillColor: [20, 83, 45], textColor: 255, fontStyle: 'bold' },
    columnStyles: {
      0: { halign: 'center', cellWidth: 10 },
      1: { cellWidth: 70 },
      2: { cellWidth: 74 },
      3: { halign: 'center', cellWidth: 16, fontStyle: 'bold' },
      4: { halign: 'center', cellWidth: 14 }
    }
  });

  doc.save(`Bank_Soal_${sanitizeFilePart(label)}_${sanitizeFilePart(targetLabel)}_${getTodayStamp()}.pdf`);
};

/* ============================================================================
 * 3. PENUGASAN WAJIB 2 — REKAP KESELURUHAN & DETAIL PER PESERTA
 * ========================================================================== */

export interface Pw2ExportRow {
  app: any;
  pw2: PenugasanWajib2Extract;
}

const formatSyiarSummary = (pw2: PenugasanWajib2Extract): string => {
  const d = pw2.syiar?.data || {};
  const list = [
    d.instagram ? 'IG' : '',
    d.tiktok ? 'TT' : '',
    d.youtube ? 'YT' : ''
  ].filter(Boolean);
  return list.length > 0 ? list.join(', ') : 'Belum';
};

export const exportPw2RecapExcel = (
  rows: Pw2ExportRow[],
  filterLabel: string,
  memberLookupMap?: Map<string, any>
) => {
  const summaryRows = rows.map(({ app, pw2 }, idx) => ({
    No: idx + 1,
    'Nama Peserta': app.nama || app.namaLengkap || '-',
    'Nomor KTA HW Jateng': getParticipantKta(app, memberLookupMap),
    'Asal Daerah / Kwarda': app.asalDaerah || '-',
    'Program Pelatihan': app.pelatihanAkanDiikuti || app.jenisPelatihan || '-',
    '1. Syiar (%)': `${pw2.scores.syiar}%`,
    'Medsos Syiar (IG/TT/YT)': formatSyiarSummary(pw2),
    '2. Refleksi 1 (%)': `${pw2.scores.refleksi1}%`,
    'Waktu Refleksi 1': pw2.refleksi1?.data?.tanggal
      ? `${pw2.refleksi1.data.tanggal}${pw2.refleksi1.data.jam ? ` ${pw2.refleksi1.data.jam}` : ''}`
      : '-',
    '3. Refleksi 2 (%)': `${pw2.scores.refleksi2}%`,
    'Waktu Refleksi 2': pw2.refleksi2?.data?.tanggal
      ? `${pw2.refleksi2.data.tanggal}${pw2.refleksi2.data.jam ? ` ${pw2.refleksi2.data.jam}` : ''}`
      : '-',
    '4. RTL (%)': `${pw2.scores.rtl}%`,
    'Pelatih Pemantau RTL': pw2.rtl?.data?.pelatihMonitoring || '-',
    'Kelengkapan Item': `${pw2.scores.completedCount}/4`,
    'Skor Total PW2 (%)': `${pw2.scores.overall}%`
  }));

  const detailAllRows = rows.map(({ app, pw2 }, idx) => {
    const r1 = pw2.refleksi1?.data || {};
    const r2 = pw2.refleksi2?.data || {};
    const rtl = pw2.rtl?.data || {};
    return {
      No: idx + 1,
      'Nama Peserta': app.nama || app.namaLengkap || '-',
      'Nomor KTA HW Jateng': getParticipantKta(app, memberLookupMap),
      'Program Pelatihan': app.pelatihanAkanDiikuti || '-',
      'Syiar IG': pw2.syiar?.data?.instagram ? 'Sudah' : 'Belum',
      'Syiar TikTok': pw2.syiar?.data?.tiktok ? 'Sudah' : 'Belum',
      'Syiar YouTube': pw2.syiar?.data?.youtube ? 'Sudah' : 'Belum',
      'Refleksi 1 - Q1': r1.q1 || '-',
      'Refleksi 1 - Q2': r1.q2 || '-',
      'Refleksi 1 - Q3': r1.q3 || '-',
      'Refleksi 1 - Q4': r1.q4 || '-',
      'Refleksi 1 - Q5': r1.q5 || '-',
      'Refleksi 2 - Q1': r2.q1 || '-',
      'Refleksi 2 - Q2': r2.q2 || '-',
      'Refleksi 2 - Q3': r2.q3 || '-',
      'Refleksi 2 - Q4': r2.q4 || '-',
      'Refleksi 2 - Q5': r2.q5 || '-',
      'RTL - Penyelenggara': rtl.penyelenggara || app.pelatihanAkanDiikuti || '-',
      'RTL - Pelatih Pemantau': rtl.pelatihMonitoring || '-',
      'RTL - Q1 (Langkah)': rtl.q1 || '-',
      'RTL - Q2 (Potensi/Dukungan)': rtl.q2 || '-',
      'RTL - Q3 (Hambatan)': rtl.q3 || '-',
      'RTL - Q4 (Kegiatan Kongkrit)': rtl.q4 || '-',
      'Skor Total PW2 (%)': `${pw2.scores.overall}%`
    };
  });

  const wb = XLSX.utils.book_new();
  const wsSummary = XLSX.utils.json_to_sheet(
    summaryRows.length > 0 ? summaryRows : [{ Keterangan: 'Belum ada data Penugasan Wajib 2.' }]
  );
  applyWorksheetAutoWidths(wsSummary, summaryRows);
  XLSX.utils.book_append_sheet(wb, wsSummary, 'Rekap PW2');

  if (detailAllRows.length > 0) {
    const wsDetail = XLSX.utils.json_to_sheet(detailAllRows);
    applyWorksheetAutoWidths(wsDetail, detailAllRows, 44);
    XLSX.utils.book_append_sheet(wb, wsDetail, 'Jawaban Lengkap PW2');
  }

  XLSX.writeFile(wb, `Rekap_Penugasan_Wajib_2_${sanitizeFilePart(filterLabel, 'Pelatihan')}_${getTodayStamp()}.xlsx`);
};

export const exportPw2RecapPdf = (
  rows: Pw2ExportRow[],
  filterLabel: string,
  memberLookupMap?: Map<string, any>
) => {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const fullDone = rows.filter((r) => r.pw2.scores.overall >= 100).length;
  const avgPct = rows.length > 0
    ? Math.round(rows.reduce((sum, r) => sum + r.pw2.scores.overall, 0) / rows.length)
    : 0;

  const startY = drawPdfHeader(
    doc,
    `REKAP PENUGASAN WAJIB 2 (SYIAR, REFLEKSI 1, REFLEKSI 2 & RTL)`,
    [
      `Filter Program: ${filterLabel}  |  Total Peserta: ${rows.length} Orang  |  Lengkap 100% (4/4): ${fullDone} Orang  |  Rata-rata Skor PW2: ${avgPct}%`
    ]
  );

  const body = rows.map(({ app, pw2 }, idx) => [
    idx + 1,
    app.nama || app.namaLengkap || '-',
    getParticipantKta(app, memberLookupMap),
    app.asalDaerah || '-',
    app.pelatihanAkanDiikuti || app.jenisPelatihan || '-',
    `${pw2.scores.syiar}%\n(${formatSyiarSummary(pw2)})`,
    `${pw2.scores.refleksi1}%`,
    `${pw2.scores.refleksi2}%`,
    `${pw2.scores.rtl}%`,
    pw2.rtl?.data?.pelatihMonitoring || '-',
    `${pw2.scores.completedCount}/4`,
    `${pw2.scores.overall}%`
  ]);

  autoTable(doc, {
    head: [[
      'No', 'Nama Peserta', 'No KTA HW', 'Asal Daerah', 'Program Pelatihan',
      '1. Syiar', '2. Refl. 1', '3. Refl. 2', '4. RTL', 'Pelatih Pemantau RTL', 'Item', 'Total PW2'
    ]],
    body: body.length > 0 ? body : [['-', 'Belum ada data Penugasan Wajib 2', '', '', '', '', '', '', '', '', '', '']],
    startY,
    theme: 'grid',
    styles: { fontSize: 7.5, cellPadding: 2, overflow: 'linebreak' },
    headStyles: { fillColor: [20, 83, 45], textColor: 255, fontStyle: 'bold', halign: 'center' },
    columnStyles: {
      0: { halign: 'center', cellWidth: 9 },
      5: { halign: 'center', cellWidth: 22 },
      6: { halign: 'center', cellWidth: 16 },
      7: { halign: 'center', cellWidth: 16 },
      8: { halign: 'center', cellWidth: 15 },
      10: { halign: 'center', cellWidth: 13 },
      11: { halign: 'center', cellWidth: 18, fontStyle: 'bold' }
    }
  });

  doc.save(`Rekap_Penugasan_Wajib_2_${sanitizeFilePart(filterLabel, 'Pelatihan')}_${getTodayStamp()}.pdf`);
};

export const exportPw2ParticipantDetailExcel = (
  app: any,
  pw2: PenugasanWajib2Extract,
  memberLookupMap?: Map<string, any>
) => {
  const nama = app?.nama || app?.namaLengkap || 'Peserta';
  const kta = getParticipantKta(app, memberLookupMap);
  const syiarData = pw2.syiar?.data || {};
  const r1Data = pw2.refleksi1?.data || null;
  const r2Data = pw2.refleksi2?.data || null;
  const rtlData = pw2.rtl?.data || null;

  const detailRows: { Bagian: string; Item_Pertanyaan: string; Jawaban_Status: string }[] = [
    { Bagian: 'IDENTITAS PESERTA', Item_Pertanyaan: 'Nama Lengkap', Jawaban_Status: nama },
    { Bagian: 'IDENTITAS PESERTA', Item_Pertanyaan: 'Nomor KTA HW Jateng', Jawaban_Status: kta },
    { Bagian: 'IDENTITAS PESERTA', Item_Pertanyaan: 'Asal Daerah / Kwarda', Jawaban_Status: app?.asalDaerah || '-' },
    { Bagian: 'IDENTITAS PESERTA', Item_Pertanyaan: 'Program Pelatihan', Jawaban_Status: app?.pelatihanAkanDiikuti || app?.jenisPelatihan || '-' },
    { Bagian: 'IDENTITAS PESERTA', Item_Pertanyaan: 'Skor Total Penugasan Wajib 2', Jawaban_Status: `${pw2.scores.overall}% (${pw2.scores.completedCount}/4 Lengkap)` },

    { Bagian: '1. SYIAR MEDSOS', Item_Pertanyaan: 'Skor Syiar', Jawaban_Status: `${pw2.scores.syiar}%` },
    { Bagian: '1. SYIAR MEDSOS', Item_Pertanyaan: 'Instagram (@hwjateng)', Jawaban_Status: syiarData.instagram ? 'Sudah' : 'Belum' },
    { Bagian: '1. SYIAR MEDSOS', Item_Pertanyaan: 'TikTok (@hwjateng)', Jawaban_Status: syiarData.tiktok ? 'Sudah' : 'Belum' },
    { Bagian: '1. SYIAR MEDSOS', Item_Pertanyaan: 'YouTube (@hwjateng)', Jawaban_Status: syiarData.youtube ? 'Sudah' : 'Belum' },

    { Bagian: '2. REFLEKSI 1', Item_Pertanyaan: 'Skor & Waktu Pengisian', Jawaban_Status: `${pw2.scores.refleksi1}%${r1Data?.tanggal ? ` (${r1Data.tanggal}${r1Data.jam ? ` ${r1Data.jam}` : ''})` : ''}` },
    ...PW2_REFLEKSI_LABELS.map((label, idx) => ({
      Bagian: '2. REFLEKSI 1',
      Item_Pertanyaan: label,
      Jawaban_Status: r1Data ? (String(r1Data[`q${idx + 1}`] || '').trim() || '-') : 'Belum diisi'
    })),

    { Bagian: '3. REFLEKSI 2', Item_Pertanyaan: 'Skor & Waktu Pengisian', Jawaban_Status: `${pw2.scores.refleksi2}%${r2Data?.tanggal ? ` (${r2Data.tanggal}${r2Data.jam ? ` ${r2Data.jam}` : ''})` : ''}` },
    ...PW2_REFLEKSI_LABELS.map((label, idx) => ({
      Bagian: '3. REFLEKSI 2',
      Item_Pertanyaan: label,
      Jawaban_Status: r2Data ? (String(r2Data[`q${idx + 1}`] || '').trim() || '-') : 'Belum diisi'
    })),

    { Bagian: '4. RTL', Item_Pertanyaan: 'Skor RTL', Jawaban_Status: `${pw2.scores.rtl}%` },
    { Bagian: '4. RTL', Item_Pertanyaan: 'Penyelenggara Pelatihan', Jawaban_Status: rtlData?.penyelenggara || app?.pelatihanAkanDiikuti || '-' },
    { Bagian: '4. RTL', Item_Pertanyaan: 'Pelatih Pemantau / Monitoring RTL', Jawaban_Status: rtlData?.pelatihMonitoring || '-' },
    ...PW2_RTL_LABELS.map((label, idx) => ({
      Bagian: '4. RTL',
      Item_Pertanyaan: label,
      Jawaban_Status: rtlData ? (String(rtlData[`q${idx + 1}`] || '').trim() || '-') : 'Belum diisi'
    }))
  ];

  const formattedRows = detailRows.map((r) => ({
    Bagian: r.Bagian,
    'Item / Pertanyaan': r.Item_Pertanyaan,
    'Jawaban / Status': r.Jawaban_Status
  }));

  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.json_to_sheet(formattedRows);
  applyWorksheetAutoWidths(ws, formattedRows, 70);
  XLSX.utils.book_append_sheet(wb, ws, 'Detail PW2 Peserta');

  XLSX.writeFile(wb, `Detail_PW2_${sanitizeFilePart(nama, 'Peserta')}_${getTodayStamp()}.xlsx`);
};

export const exportPw2ParticipantDetailPdf = (
  app: any,
  pw2: PenugasanWajib2Extract,
  memberLookupMap?: Map<string, any>
) => {
  const nama = app?.nama || app?.namaLengkap || 'Peserta';
  const kta = getParticipantKta(app, memberLookupMap);
  const syiarData = pw2.syiar?.data || {};
  const r1Data = pw2.refleksi1?.data || null;
  const r2Data = pw2.refleksi2?.data || null;
  const rtlData = pw2.rtl?.data || null;

  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  let curY = drawPdfHeader(
    doc,
    `DETAIL PENUGASAN WAJIB 2 — ${nama.toUpperCase()}`,
    [
      `Nomor KTA HW Jateng: ${kta}  |  Asal Daerah: ${app?.asalDaerah || '-'}`,
      `Program Pelatihan: ${app?.pelatihanAkanDiikuti || app?.jenisPelatihan || '-'}`,
      `Skor Total PW2: ${pw2.scores.overall}% (${pw2.scores.completedCount}/4 Lengkap)`
    ]
  );

  // Section 1: Syiar
  autoTable(doc, {
    head: [[`1. SYIAR MEDIA SOSIAL HW JATENG (Skor: ${pw2.scores.syiar}%)`, 'Status']],
    body: [
      ['Instagram (@hwjateng)', syiarData.instagram ? 'Sudah' : 'Belum'],
      ['TikTok (@hwjateng)', syiarData.tiktok ? 'Sudah' : 'Belum'],
      ['YouTube (@hwjateng)', syiarData.youtube ? 'Sudah' : 'Belum']
    ],
    startY: curY,
    theme: 'grid',
    styles: { fontSize: 8.2, cellPadding: 2.3, overflow: 'linebreak' },
    headStyles: { fillColor: [20, 83, 45], textColor: 255, fontStyle: 'bold' },
    columnStyles: {
      1: { halign: 'center', cellWidth: 32, fontStyle: 'bold' }
    }
  });
  curY = (doc as any).lastAutoTable.finalY + 5;

  // Section 2: Refleksi 1
  const r1Time = r1Data?.tanggal
    ? ` | ${r1Data.tanggal}${r1Data.jam ? ` ${r1Data.jam}` : ''}`
    : '';
  autoTable(doc, {
    head: [[`2. REFLEKSI 1 (Skor: ${pw2.scores.refleksi1}%${r1Time})`, 'Jawaban Peserta']],
    body: r1Data
      ? PW2_REFLEKSI_LABELS.map((label, idx) => [label, String(r1Data[`q${idx + 1}`] || '').trim() || '-'])
      : [['Status Pengisian', 'Peserta belum mengisi Refleksi 1.']],
    startY: curY,
    theme: 'grid',
    styles: { fontSize: 8.2, cellPadding: 2.4, overflow: 'linebreak' },
    headStyles: { fillColor: [15, 118, 110], textColor: 255, fontStyle: 'bold' },
    columnStyles: {
      0: { cellWidth: 68, fontStyle: 'bold' }
    }
  });
  curY = (doc as any).lastAutoTable.finalY + 5;

  // Section 3: Refleksi 2
  const r2Time = r2Data?.tanggal
    ? ` | ${r2Data.tanggal}${r2Data.jam ? ` ${r2Data.jam}` : ''}`
    : '';
  autoTable(doc, {
    head: [[`3. REFLEKSI 2 (Skor: ${pw2.scores.refleksi2}%${r2Time})`, 'Jawaban Peserta']],
    body: r2Data
      ? PW2_REFLEKSI_LABELS.map((label, idx) => [label, String(r2Data[`q${idx + 1}`] || '').trim() || '-'])
      : [['Status Pengisian', 'Peserta belum mengisi Refleksi 2.']],
    startY: curY,
    theme: 'grid',
    styles: { fontSize: 8.2, cellPadding: 2.4, overflow: 'linebreak' },
    headStyles: { fillColor: [14, 116, 144], textColor: 255, fontStyle: 'bold' },
    columnStyles: {
      0: { cellWidth: 68, fontStyle: 'bold' }
    }
  });
  curY = (doc as any).lastAutoTable.finalY + 5;

  // Section 4: RTL
  autoTable(doc, {
    head: [[`4. RENCANA TINDAK LANJUT / RTL (Skor: ${pw2.scores.rtl}%)`, 'Jawaban Peserta']],
    body: rtlData
      ? [
          ['Penyelenggara Pelatihan', rtlData.penyelenggara || app?.pelatihanAkanDiikuti || '-'],
          ['Pelatih Pemantau / Monitoring RTL', rtlData.pelatihMonitoring || '-'],
          ...PW2_RTL_LABELS.map((label, idx) => [label, String(rtlData[`q${idx + 1}`] || '').trim() || '-'])
        ]
      : [['Status Pengisian', 'Peserta belum mengisi Rencana Tindak Lanjut (RTL).']],
    startY: curY,
    theme: 'grid',
    styles: { fontSize: 8.2, cellPadding: 2.4, overflow: 'linebreak' },
    headStyles: { fillColor: [180, 83, 9], textColor: 255, fontStyle: 'bold' },
    columnStyles: {
      0: { cellWidth: 68, fontStyle: 'bold' }
    }
  });

  doc.save(`Detail_PW2_${sanitizeFilePart(nama, 'Peserta')}_${getTodayStamp()}.pdf`);
};
