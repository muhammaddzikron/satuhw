import * as XLSX from 'xlsx';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { QabilahOrgItem } from '../types';

export interface QabilahExcelErrorRow {
  rowNumber: number;
  message: string;
}

export interface ParsedQabilahExcelRow {
  rowNumber: number;
  namaQabilah: string;
  jumlahAnggota: number;
  existingId?: string;
  existingAnggota?: number;
}

export interface ParsedQabilahExcelResult {
  validRows: ParsedQabilahExcelRow[];
  errors: QabilahExcelErrorRow[];
  duplicatesInFile: QabilahExcelErrorRow[];
  totalDataRows: number;
}

const QABILAH_TEMPLATE_HEADERS = [
  'No',
  'Nama Qabilah / Sekolah',
  'Jumlah Anggota Pandu HW'
];

export const normalizeQabilahNameKey = (name: string): string =>
  String(name || '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();

const sanitizeFileSlug = (name?: string): string => {
  if (!name) return 'HW';
  const cleaned = name
    .replace(/[^a-zA-Z0-9\s-]/g, '')
    .trim()
    .replace(/\s+/g, '_');
  return cleaned || 'HW';
};

/**
 * Generates and downloads the Master Excel Template (.xlsx) for importing Data Qabilah.
 */
export const downloadQabilahTemplateExcel = (orgName?: string) => {
  const regionHint = orgName ? orgName.replace(/^(Kabupaten|Kota)\s+/i, '').trim() : 'Kwarda';

  const sampleRows = [
    {
      'No': 1,
      'Nama Qabilah / Sekolah': `Qabilah SD Muhammadiyah 1 ${regionHint}`,
      'Jumlah Anggota Pandu HW': 120
    },
    {
      'No': 2,
      'Nama Qabilah / Sekolah': `Qabilah SMP Muhammadiyah 1 ${regionHint}`,
      'Jumlah Anggota Pandu HW': 185
    },
    {
      'No': 3,
      'Nama Qabilah / Sekolah': `Qabilah SMA Muhammadiyah 1 ${regionHint}`,
      'Jumlah Anggota Pandu HW': 240
    }
  ];

  const panduanRows = [
    {
      Kolom: 'No',
      Wajib: 'Opsional',
      Keterangan: 'Nomor urut baris (1, 2, 3, ...). Boleh dikosongkan.'
    },
    {
      Kolom: 'Nama Qabilah / Sekolah',
      Wajib: 'Wajib',
      Keterangan:
        'Nama pangkalan Qabilah / Sekolah / Madrasah / Ponpes / Ranting (contoh: Qabilah SMA Muhammadiyah 1 Banjarnegara).'
    },
    {
      Kolom: 'Jumlah Anggota Pandu HW',
      Wajib: 'Wajib',
      Keterangan:
        'Angka bulat minimal 0 yang menunjukkan jumlah anggota Pandu HW aktif di qabilah tersebut (contoh: 120).'
    },
    {
      Kolom: 'Catatan Import',
      Wajib: '-',
      Keterangan:
        'Hapus baris contoh sebelum mengisi data asli, atau langsung timpa baris contoh. Simpan file dalam format .xlsx, .xls, atau .csv lalu unggah pada menu Import Excel.'
    }
  ];

  const wb = XLSX.utils.book_new();
  const wsData = XLSX.utils.json_to_sheet(sampleRows, { header: QABILAH_TEMPLATE_HEADERS });
  wsData['!cols'] = [{ wch: 8 }, { wch: 46 }, { wch: 28 }];

  const wsGuide = XLSX.utils.json_to_sheet(panduanRows, {
    header: ['Kolom', 'Wajib', 'Keterangan']
  });
  wsGuide['!cols'] = [{ wch: 28 }, { wch: 12 }, { wch: 76 }];

  XLSX.utils.book_append_sheet(wb, wsData, 'Data_Qabilah');
  XLSX.utils.book_append_sheet(wb, wsGuide, 'Panduan_Pengisian');

  const fileName = `Template_Import_Data_Qabilah_${sanitizeFileSlug(orgName)}.xlsx`;
  XLSX.writeFile(wb, fileName);
};

const normalizeHeaderKey = (key: string): string =>
  String(key || '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');

const NAME_HEADER_ALIASES = [
  'namaqabilahsekolah',
  'namaqabilah',
  'namasekolah',
  'qabilahsekolah',
  'namapangkalan',
  'qabilah',
  'sekolah',
  'pangkalan',
  'namasatuan',
  'nama'
];

const MEMBER_HEADER_ALIASES = [
  'jumlahanggotapanduhw',
  'jumlahanggotapandu',
  'jumlahanggotahw',
  'jumlahanggota',
  'totalanggota',
  'anggotapanduhw',
  'anggotahw',
  'jumlahpanduhw',
  'jumlahpandu',
  'anggota',
  'jumlah'
];

const pickRowValue = (row: Record<string, any>, aliases: string[]): any => {
  const keys = Object.keys(row);
  for (const alias of aliases) {
    const exact = keys.find((k) => normalizeHeaderKey(k) === alias);
    if (exact !== undefined && row[exact] !== undefined && row[exact] !== null) {
      return row[exact];
    }
  }
  for (const alias of aliases) {
    const partial = keys.find((k) => {
      const norm = normalizeHeaderKey(k);
      return norm.length >= 4 && (norm.includes(alias) || alias.includes(norm));
    });
    if (partial !== undefined && row[partial] !== undefined && row[partial] !== null) {
      return row[partial];
    }
  }
  return undefined;
};

/**
 * Parses numeric member counts cleanly (handles Excel numbers, "1.200", "1,200", "120 orang", etc.).
 */
const parseMemberCount = (rawVal: any): { valid: boolean; value: number } => {
  if (rawVal === undefined || rawVal === null || String(rawVal).trim() === '') {
    return { valid: true, value: 0 };
  }
  if (typeof rawVal === 'number') {
    if (!Number.isFinite(rawVal) || rawVal < 0) return { valid: false, value: 0 };
    return { valid: true, value: Math.round(rawVal) };
  }

  let str = String(rawVal).trim();
  // Strip trailing unit labels like "orang", "anggota", "pandu", "siswa"
  str = str.replace(/\s*(orang|anggota|pandu|siswa|peserta|org)\.?$/i, '').trim();

  if (!str) return { valid: true, value: 0 };
  if (str.startsWith('-')) return { valid: false, value: 0 };

  // Handle thousand separators like "1.250" or "1,250"
  if (/^\d{1,3}([.,]\d{3})+$/.test(str)) {
    const cleaned = str.replace(/[.,]/g, '');
    return { valid: true, value: parseInt(cleaned, 10) };
  }

  // Standard integer or decimal
  const normalized = str.replace(',', '.');
  if (/^\d+(\.\d+)?$/.test(normalized)) {
    const num = Number(normalized);
    if (Number.isFinite(num) && num >= 0) {
      return { valid: true, value: Math.round(num) };
    }
  }

  return { valid: false, value: 0 };
};

/**
 * Parses and validates an uploaded Excel (.xlsx / .xls / .csv) file containing Qabilah rows.
 */
export const parseAndValidateQabilahExcel = async (
  file: File,
  existingItems: QabilahOrgItem[] = []
): Promise<ParsedQabilahExcelResult> => {
  const buf = await file.arrayBuffer();
  const workbook = XLSX.read(buf, { type: 'array' });
  const firstSheetName = workbook.SheetNames[0];

  if (!firstSheetName) {
    return {
      validRows: [],
      errors: [{ rowNumber: 0, message: 'File Excel tidak memiliki worksheet yang dapat dibaca.' }],
      duplicatesInFile: [],
      totalDataRows: 0
    };
  }

  const sheet = workbook.Sheets[firstSheetName];
  const rawRows = XLSX.utils.sheet_to_json<Record<string, any>>(sheet, { defval: '' });

  if (!rawRows || rawRows.length === 0) {
    return {
      validRows: [],
      errors: [{ rowNumber: 0, message: 'Sheet pertama kosong. Pastikan data dimulai di bawah baris header.' }],
      duplicatesInFile: [],
      totalDataRows: 0
    };
  }

  // Verify required columns exist on the header row
  const headerKeys = Object.keys(rawRows[0] || {});
  const hasNameCol = headerKeys.some((k) => {
    const norm = normalizeHeaderKey(k);
    return NAME_HEADER_ALIASES.some((a) => norm === a || norm.includes('qabilah') || norm.includes('sekolah'));
  });
  if (!hasNameCol) {
    return {
      validRows: [],
      errors: [
        {
          rowNumber: 1,
          message:
            'Kolom "Nama Qabilah / Sekolah" tidak ditemukan. Gunakan Master Template Excel agar format kolom sesuai.'
        }
      ],
      duplicatesInFile: [],
      totalDataRows: 0
    };
  }

  const existingByName = new Map<string, QabilahOrgItem>();
  existingItems.forEach((item) => {
    const key = normalizeQabilahNameKey(item.namaQabilah);
    if (key) existingByName.set(key, item);
  });

  const seenInFile = new Set<string>();
  const validRows: ParsedQabilahExcelRow[] = [];
  const errors: QabilahExcelErrorRow[] = [];
  const duplicatesInFile: QabilahExcelErrorRow[] = [];
  let totalDataRows = 0;

  rawRows.forEach((row, index) => {
    const excelRowNumber = index + 2; // Row 1 is header
    const rawName = pickRowValue(row, NAME_HEADER_ALIASES);
    const rawAnggota = pickRowValue(row, MEMBER_HEADER_ALIASES);

    const namaQabilah = String(rawName ?? '').trim();
    const rawAnggotaStr = String(rawAnggota ?? '').trim();

    // Skip completely empty rows
    if (!namaQabilah && !rawAnggotaStr) {
      return;
    }

    totalDataRows += 1;

    if (!namaQabilah) {
      errors.push({
        rowNumber: excelRowNumber,
        message: 'Nama Qabilah / Sekolah kosong.'
      });
      return;
    }

    const parsedCount = parseMemberCount(rawAnggota);
    if (!parsedCount.valid) {
      errors.push({
        rowNumber: excelRowNumber,
        message: `Jumlah Anggota Pandu HW untuk "${namaQabilah}" tidak valid ("${rawAnggotaStr}"). Harus angka minimal 0.`
      });
      return;
    }

    const normKey = normalizeQabilahNameKey(namaQabilah);
    if (seenInFile.has(normKey)) {
      duplicatesInFile.push({
        rowNumber: excelRowNumber,
        message: `Duplikat di dalam file Excel: "${namaQabilah}" sudah muncul di baris sebelumnya.`
      });
      return;
    }
    seenInFile.add(normKey);

    const existingMatch = existingByName.get(normKey);
    validRows.push({
      rowNumber: excelRowNumber,
      namaQabilah,
      jumlahAnggota: parsedCount.value,
      existingId: existingMatch?.id,
      existingAnggota: existingMatch ? Number(existingMatch.jumlahAnggota || 0) : undefined
    });
  });

  if (totalDataRows === 0) {
    errors.push({
      rowNumber: 0,
      message: 'Tidak ada baris data yang terisi pada file Excel.'
    });
  }

  return {
    validRows,
    errors,
    duplicatesInFile,
    totalDataRows
  };
};

/**
 * Exports uploaded Qabilah list to an Excel (.xlsx) file.
 */
export const exportQabilahToExcel = (items: QabilahOrgItem[], orgName: string) => {
  if (!items || items.length === 0) return;

  const totalAnggota = items.reduce((sum, item) => sum + (Number(item.jumlahAnggota) || 0), 0);
  const rows: Array<Record<string, string | number>> = items.map((item, idx) => ({
    'No': idx + 1,
    'Nama Qabilah / Sekolah': item.namaQabilah || '-',
    'Jumlah Anggota Pandu HW': Number(item.jumlahAnggota) || 0
  }));

  rows.push({
    'No': '',
    'Nama Qabilah / Sekolah': `TOTAL (${items.length} Qabilah)`,
    'Jumlah Anggota Pandu HW': totalAnggota
  });

  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.json_to_sheet(rows, { header: QABILAH_TEMPLATE_HEADERS });
  ws['!cols'] = [{ wch: 8 }, { wch: 46 }, { wch: 28 }];

  XLSX.utils.book_append_sheet(wb, ws, 'Data_Qabilah');
  const dateStr = new Date().toISOString().split('T')[0];
  XLSX.writeFile(wb, `Data_Qabilah_${sanitizeFileSlug(orgName)}_${dateStr}.xlsx`);
};

/**
 * Exports uploaded Qabilah list to a formatted PDF (.pdf) report.
 */
export const exportQabilahToPdf = (items: QabilahOrgItem[], orgName: string) => {
  if (!items || items.length === 0) return;

  const doc = new jsPDF() as any;
  const totalAnggota = items.reduce((sum, item) => sum + (Number(item.jumlahAnggota) || 0), 0);

  doc.setFontSize(14);
  doc.setTextColor(26, 65, 61);
  doc.text('DAFTAR DATA QABILAH HIZBUL WATHAN', 14, 16);

  doc.setFontSize(10);
  doc.setTextColor(40, 40, 40);
  doc.text(`Kwartir Daerah: ${orgName}`, 14, 23);

  doc.setFontSize(9);
  doc.setTextColor(90, 90, 90);
  doc.text(
    `Kwartir Wilayah Hizbul Wathan Jawa Tengah - Dicetak: ${new Date().toLocaleString('id-ID')}`,
    14,
    28.5
  );
  doc.text(
    `Total Qabilah: ${items.length} Qabilah   |   Total Anggota Pandu HW: ${totalAnggota.toLocaleString('id-ID')} Orang`,
    14,
    34
  );

  const body = items.map((item, idx) => [
    idx + 1,
    item.namaQabilah || '-',
    `${(Number(item.jumlahAnggota) || 0).toLocaleString('id-ID')} Orang`
  ]);

  autoTable(doc, {
    head: [['No', 'Nama Qabilah / Sekolah', 'Jumlah Anggota Pandu HW']],
    body,
    foot: [['', `TOTAL (${items.length} Qabilah)`, `${totalAnggota.toLocaleString('id-ID')} Orang`]],
    startY: 39,
    theme: 'grid',
    styles: { fontSize: 9, cellPadding: 2.8, textColor: [30, 41, 59] },
    headStyles: { fillColor: [26, 65, 61], textColor: [255, 255, 255], fontStyle: 'bold' },
    footStyles: { fillColor: [236, 253, 245], textColor: [6, 95, 70], fontStyle: 'bold' },
    columnStyles: {
      0: { halign: 'center', cellWidth: 16 },
      1: { halign: 'left' },
      2: { halign: 'right', cellWidth: 48 }
    }
  });

  const dateStr = new Date().toISOString().split('T')[0];
  doc.save(`Data_Qabilah_${sanitizeFileSlug(orgName)}_${dateStr}.pdf`);
};

