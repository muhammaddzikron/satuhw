import * as XLSX from 'xlsx';
import { TestQuestion } from '../data/trainingQuestions';
import { QuestionType } from '../types';

export interface ExcelImportErrorRow {
  rowNumber: number;
  message: string;
}

export interface ParsedQuestionExcelResult {
  validQuestions: TestQuestion[];
  errors: ExcelImportErrorRow[];
  duplicates: ExcelImportErrorRow[];
  totalRows: number;
}

const QUESTION_HEADERS = [
  'Nomor soal',
  'Pertanyaan',
  'Tipe soal',
  'Pilihan A',
  'Pilihan B',
  'Pilihan C',
  'Pilihan D',
  'Kunci jawaban',
  'Bobot nilai',
  'Pembahasan'
];

export const downloadQuestionTemplateExcel = () => {
  const sampleRows = [
    {
      'Nomor soal': 1,
      'Pertanyaan': 'Siapakah pendiri Gerakan Kepanduan Hizbul Wathan pada tahun 1918?',
      'Tipe soal': 'Pilihan Ganda',
      'Pilihan A': 'K.H. Ahmad Dahlan',
      'Pilihan B': 'Jenderal Soedirman',
      'Pilihan C': 'K.H. Mas Mansur',
      'Pilihan D': 'Ki Hajar Dewantara',
      'Kunci jawaban': 'A',
      'Bobot nilai': 2,
      'Pembahasan': 'Hizbul Wathan didirikan oleh K.H. Ahmad Dahlan di Yogyakarta pada tahun 1918.'
    },
    {
      'Nomor soal': 2,
      'Pertanyaan': 'Kode kehormatan Pandu Hizbul Wathan terdiri atas Janji Pandu HW dan Undang-Undang Pandu HW.',
      'Tipe soal': 'Benar/Salah',
      'Pilihan A': 'Benar',
      'Pilihan B': 'Salah',
      'Pilihan C': '',
      'Pilihan D': '',
      'Kunci jawaban': 'Benar',
      'Bobot nilai': 1,
      'Pembahasan': 'Benar, Kode Kehormatan Pandu HW mencakup Janji Pandu HW dan 10 Undang-Undang HW.'
    }
  ];

  const panduanRows = [
    { Kolom: 'Nomor soal', Keterangan: 'Angka urut soal (1, 2, 3, ...)' },
    { Kolom: 'Pertanyaan', Keterangan: 'Wajib diisi. Teks pertanyaan lengkap' },
    { Kolom: 'Tipe soal', Keterangan: 'Isi "Pilihan Ganda" atau "Benar/Salah"' },
    { Kolom: 'Pilihan A - D', Keterangan: 'Untuk Pilihan Ganda wajib isi A, B, C, D. Untuk Benar/Salah boleh isi Benar/Salah pada A/B atau dikosongkan' },
    { Kolom: 'Kunci jawaban', Keterangan: 'Untuk Pilihan Ganda: A / B / C / D. Untuk Benar/Salah: Benar / Salah / A / B' },
    { Kolom: 'Bobot nilai', Keterangan: 'Angka positif (misal 1, 2, 5). Default 1 jika dikosongkan' },
    { Kolom: 'Pembahasan', Keterangan: 'Opsional. Penjelasan kunci jawaban untuk review pelatih' }
  ];

  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.json_to_sheet(sampleRows, { header: QUESTION_HEADERS });
  ws['!cols'] = [
    { wch: 12 },
    { wch: 48 },
    { wch: 16 },
    { wch: 24 },
    { wch: 24 },
    { wch: 24 },
    { wch: 24 },
    { wch: 16 },
    { wch: 12 },
    { wch: 42 }
  ];
  const wsGuide = XLSX.utils.json_to_sheet(panduanRows);
  wsGuide['!cols'] = [{ wch: 18 }, { wch: 70 }];

  XLSX.utils.book_append_sheet(wb, ws, 'Template_Soal');
  XLSX.utils.book_append_sheet(wb, wsGuide, 'Panduan_Pengisian');
  XLSX.writeFile(wb, 'Template_Import_Soal_Pelatihan_HW.xlsx');
};

const pickCol = (row: Record<string, any>, aliases: string[]): string => {
  const keys = Object.keys(row);
  for (const alias of aliases) {
    const found = keys.find(
      (k) => k.toLowerCase().replace(/[^a-z0-9]/g, '') === alias.toLowerCase().replace(/[^a-z0-9]/g, '')
    );
    if (found !== undefined && row[found] !== undefined && row[found] !== null) {
      return String(row[found]).trim();
    }
  }
  return '';
};

const normalizePromptForDupCheck = (text: string): string =>
  text.toLowerCase().replace(/[^a-z0-9]/g, '').trim();

export const parseAndValidateQuestionExcel = async (
  file: File,
  existingQuestions: TestQuestion[] = []
): Promise<ParsedQuestionExcelResult> => {
  const buf = await file.arrayBuffer();
  const workbook = XLSX.read(buf, { type: 'array' });
  const firstSheetName = workbook.SheetNames[0];
  if (!firstSheetName) {
    return {
      validQuestions: [],
      errors: [{ rowNumber: 0, message: 'File Excel tidak memiliki worksheet yang dapat dibaca.' }],
      duplicates: [],
      totalRows: 0
    };
  }

  const sheet = workbook.Sheets[firstSheetName];
  const rows = XLSX.utils.sheet_to_json<Record<string, any>>(sheet, { defval: '' });

  if (!Array.isArray(rows) || rows.length === 0) {
    return {
      validQuestions: [],
      errors: [{ rowNumber: 0, message: 'File Excel kosong atau tidak memiliki baris data soal.' }],
      duplicates: [],
      totalRows: 0
    };
  }

  // Verify header columns on first row
  const headerKeys = Object.keys(rows[0]).map((k) => k.toLowerCase().replace(/[^a-z0-9]/g, ''));
  const hasPertanyaanHeader = headerKeys.some((h) => h.includes('pertanyaan') || h === 'soal');
  const hasKunciHeader = headerKeys.some((h) => h.includes('kuncijawaban') || h === 'kunci');
  if (!hasPertanyaanHeader || !hasKunciHeader) {
    return {
      validQuestions: [],
      errors: [
        {
          rowNumber: 1,
          message:
            'Format kolom tidak sesuai template. Pastikan tersedia kolom "Pertanyaan", "Tipe soal", "Pilihan A"-"Pilihan D", dan "Kunci jawaban".'
        }
      ],
      duplicates: [],
      totalRows: rows.length
    };
  }

  const existingNormalizedSet = new Set(existingQuestions.map((q) => normalizePromptForDupCheck(q.question)));
  const seenInFileSet = new Set<string>();

  const validQuestions: TestQuestion[] = [];
  const errors: ExcelImportErrorRow[] = [];
  const duplicates: ExcelImportErrorRow[] = [];

  const usedIds = new Set<number>(
    existingQuestions.map((q) => Number(q.id)).filter((n) => !isNaN(n) && n > 0)
  );
  let nextId = existingQuestions.reduce((max, q) => Math.max(max, Number(q.id) || 0), 0) + 1;

  rows.forEach((row, index) => {
    const excelRowNum = index + 2; // +1 for 0-index, +1 for header row
    const rawNum = pickCol(row, ['Nomor soal', 'No', 'Nomor']);
    const pertanyaan = pickCol(row, ['Pertanyaan', 'Soal']);
    const tipeRaw = pickCol(row, ['Tipe soal', 'Tipe', 'Jenis soal']) || 'Pilihan Ganda';
    const pilA = pickCol(row, ['Pilihan A', 'Opsi A', 'A']);
    const pilB = pickCol(row, ['Pilihan B', 'Opsi B', 'B']);
    const pilC = pickCol(row, ['Pilihan C', 'Opsi C', 'C']);
    const pilD = pickCol(row, ['Pilihan D', 'Opsi D', 'D']);
    const kunciRaw = pickCol(row, ['Kunci jawaban', 'Kunci', 'Jawaban']);
    const bobotRaw = pickCol(row, ['Bobot nilai', 'Bobot', 'Skor']);
    const pembahasan = pickCol(row, ['Pembahasan', 'Penjelasan']);

    if (!pertanyaan) {
      errors.push({ rowNumber: excelRowNum, message: 'Kolom Pertanyaan kosong.' });
      return;
    }

    const tipeNorm = tipeRaw.toLowerCase().replace(/[^a-z]/g, '');
    let qType: QuestionType | null = null;
    if (['pilihanganda', 'pg', 'multiplechoice'].includes(tipeNorm)) {
      qType = 'multiple_choice';
    } else if (['benarsalah', 'bs', 'truefalse'].includes(tipeNorm)) {
      qType = 'true_false';
    }

    if (!qType) {
      errors.push({
        rowNumber: excelRowNum,
        message: `Tipe soal "${tipeRaw}" tidak dikenali. Gunakan "Pilihan Ganda" atau "Benar/Salah".`
      });
      return;
    }

    let weight = 1;
    if (bobotRaw !== '') {
      const parsedW = Number(bobotRaw.replace(',', '.'));
      if (isNaN(parsedW) || parsedW <= 0) {
        errors.push({
          rowNumber: excelRowNum,
          message: `Bobot nilai "${bobotRaw}" harus berupa angka lebih dari 0.`
        });
        return;
      }
      weight = parsedW;
    }

    const kunciNorm = kunciRaw.toLowerCase().trim();
    let correctAnswer: 'a' | 'b' | 'c' | 'd' | null = null;

    if (qType === 'multiple_choice') {
      if (!pilA || !pilB || !pilC || !pilD) {
        errors.push({
          rowNumber: excelRowNum,
          message: 'Soal Pilihan Ganda wajib mengisi Pilihan A, Pilihan B, Pilihan C, dan Pilihan D.'
        });
        return;
      }
      if (kunciNorm === 'a' || kunciNorm === 'b' || kunciNorm === 'c' || kunciNorm === 'd') {
        correctAnswer = kunciNorm;
      } else {
        errors.push({
          rowNumber: excelRowNum,
          message: `Kunci jawaban "${kunciRaw}" tidak valid untuk Pilihan Ganda (harus A, B, C, atau D).`
        });
        return;
      }
    } else {
      if (['a', 'benar', 'true', 'bener'].includes(kunciNorm)) {
        correctAnswer = 'a';
      } else if (['b', 'salah', 'false'].includes(kunciNorm)) {
        correctAnswer = 'b';
      } else {
        errors.push({
          rowNumber: excelRowNum,
          message: `Kunci jawaban "${kunciRaw}" tidak valid untuk Benar/Salah (harus Benar/Salah atau A/B).`
        });
        return;
      }
    }

    const normPrompt = normalizePromptForDupCheck(pertanyaan);
    if (seenInFileSet.has(normPrompt)) {
      duplicates.push({
        rowNumber: excelRowNum,
        message: `Soal duplikat di dalam file Excel: "${pertanyaan.slice(0, 65)}..."`
      });
      return;
    }
    if (existingNormalizedSet.has(normPrompt)) {
      duplicates.push({
        rowNumber: excelRowNum,
        message: `Soal sudah ada di bank soal aktif: "${pertanyaan.slice(0, 65)}..."`
      });
      return;
    }

    seenInFileSet.add(normPrompt);
    const parsedId = Math.floor(Number(rawNum));
    let finalId: number;
    if (!isNaN(parsedId) && parsedId > 0 && !usedIds.has(parsedId)) {
      finalId = parsedId;
    } else {
      while (usedIds.has(nextId)) {
        nextId += 1;
      }
      finalId = nextId++;
    }
    usedIds.add(finalId);

    validQuestions.push({
      id: finalId,
      type: qType,
      question: pertanyaan,
      options:
        qType === 'true_false'
          ? { a: pilA || 'Benar', b: pilB || 'Salah', c: '', d: '' }
          : { a: pilA, b: pilB, c: pilC, d: pilD },
      correctAnswer,
      weight,
      explanation: pembahasan || undefined
    });
  });

  return {
    validQuestions,
    errors,
    duplicates,
    totalRows: rows.length
  };
};

export const exportRowsToXlsx = (
  rows: Record<string, any>[],
  sheetName: string,
  fileName: string,
  colWidths?: number[]
) => {
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.json_to_sheet(rows);
  if (colWidths && colWidths.length > 0) {
    ws['!cols'] = colWidths.map((wch) => ({ wch }));
  }
  XLSX.utils.book_append_sheet(wb, ws, sheetName.slice(0, 31));
  XLSX.writeFile(wb, fileName.endsWith('.xlsx') ? fileName : `${fileName}.xlsx`);
};
