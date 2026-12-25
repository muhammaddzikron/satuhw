import * as XLSX from 'xlsx';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  ESURAT_JENIS_PENGAJUAN_LIST,
  ESURAT_KLASIFIKASI_LIST,
  ESURAT_KODE_KHUSUS_LIST,
  EsuratDistribusi,
  EsuratJenisPengajuan,
  EsuratKeluar,
  EsuratKeluarStatus,
  EsuratKlasifikasiCode,
  EsuratKodeKhusus,
  EsuratMasuk,
  EsuratPenerima,
  EsuratPengajuan,
  EsuratTargetScope,
  formatEsuratDate,
  getTodayIsoDate,
  normalizeEsuratOrgCode,
  parseEsuratOrgCodes,
} from '../types/esurat';
import { KwardaPtmaEntity } from '../types';
import { getKwardaPtmaMasterList } from './kwardaPtmaUtils';

export type EsuratExcelTemplateType = 'masuk' | 'keluar' | 'distribusi' | 'arsip' | 'pengajuan';

const MAX_IMPORT_FILE_BYTES = 5 * 1024 * 1024;
const MAX_IMPORT_ROWS = 500;

const VALID_KLASIFIKASI = new Set<string>(ESURAT_KLASIFIKASI_LIST.map((k) => k.code));
const VALID_KODE_KHUSUS = new Set<string>(ESURAT_KODE_KHUSUS_LIST.map((k) => k.code));

export function neutralizeSpreadsheetFormula(value: unknown): string {
  const str = String(value ?? '');
  if (!str) return '';
  const trimmedStart = str.replace(/^\s+/, '');
  if (/^[=+\-@\t\r]/.test(trimmedStart)) {
    return `'${str}`;
  }
  return str;
}

function sanitizeExportRow(row: Record<string, unknown>): Record<string, string | number> {
  const out: Record<string, string | number> = {};
  Object.entries(row).forEach(([k, v]) => {
    if (typeof v === 'number' && Number.isFinite(v)) {
      out[k] = v;
    } else {
      out[k] = neutralizeSpreadsheetFormula(v);
    }
  });
  return out;
}

export function exportEsuratExcel(params: {
  sheetName: string;
  filename: string;
  rows: Array<Record<string, unknown>>;
}): void {
  const safeRows = params.rows.map(sanitizeExportRow);
  const ws = XLSX.utils.json_to_sheet(safeRows);
  const headers = safeRows.length > 0 ? Object.keys(safeRows[0]) : [];
  ws['!cols'] = headers.map((h) => {
    const maxLen = Math.max(
      h.length,
      ...safeRows.map((r) => String(r[h] ?? '').length),
    );
    return { wch: Math.min(48, Math.max(12, maxLen + 3)) };
  });
  const wb = XLSX.utils.book_new();
  const cleanSheetName = params.sheetName.replace(/[\\/?*[\]:]/g, ' ').slice(0, 31) || 'Data_ESurat';
  XLSX.utils.book_append_sheet(wb, ws, cleanSheetName);
  const cleanFile = params.filename.endsWith('.xlsx') ? params.filename : `${params.filename}.xlsx`;
  XLSX.writeFile(wb, cleanFile);
}

export function exportEsuratPdf(params: {
  title: string;
  subtitle?: string;
  filename: string;
  headers: string[];
  bodyRows: Array<Array<string | number>>;
}): void {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();

  // Official Kwarwil HW Jawa Tengah emerald banner
  doc.setFillColor(4, 120, 87);
  doc.rect(0, 0, pageWidth, 20, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(13);
  doc.setFont('helvetica', 'bold');
  doc.text(params.title, 14, 10);
  doc.setFontSize(8.5);
  doc.setFont('helvetica', 'normal');
  const sub = params.subtitle
    ? `${params.subtitle}  |  Dicetak: ${new Date().toLocaleString('id-ID')}`
    : `Kwartir Wilayah Hizbul Wathan Jawa Tengah  |  Dicetak: ${new Date().toLocaleString('id-ID')}`;
  doc.text(sub, 14, 16);

  autoTable(doc, {
    startY: 25,
    head: [params.headers],
    body: params.bodyRows.map((row) => row.map((cell) => String(cell ?? '-'))),
    styles: {
      fontSize: 7.5,
      cellPadding: 2.2,
      textColor: [30, 41, 59],
      lineColor: [226, 232, 240],
      lineWidth: 0.1,
      overflow: 'linebreak',
    },
    headStyles: {
      fillColor: [6, 95, 70],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 7.5,
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252],
    },
    margin: { left: 10, right: 10, bottom: 14 },
    didDrawPage: (data) => {
      doc.setFontSize(7.5);
      doc.setTextColor(100, 116, 139);
      doc.text(
        `SATUHW.com — E-Surat Kwarwil HW Jawa Tengah  |  Halaman ${data.pageNumber}`,
        14,
        pageHeight - 6,
      );
    },
  });

  const cleanFile = params.filename.endsWith('.pdf') ? params.filename : `${params.filename}.pdf`;
  doc.save(cleanFile);
}

// ============================================================
// EXCEL BUILDERS PER MODULE
// ============================================================

export function buildMasukExportRows(items: EsuratMasuk[]): Array<Record<string, unknown>> {
  return items.map((m, i) => ({
    No: i + 1,
    'Nomor Surat': m.nomor_surat,
    'Tanggal Surat': formatEsuratDate(m.tanggal_surat),
    'Tanggal Diterima': formatEsuratDate(m.tanggal_diterima),
    Pengirim: m.pengirim,
    Perihal: m.perihal,
    'Jenis Surat': m.jenis_surat || '-',
    Klasifikasi: m.klasifikasi,
    'Kode Organisasi Terkait': m.org_code_terkait || '',
    'Organisasi Terkait': m.org_name_terkait || '-',
    Ringkasan: m.ringkasan || '',
    Catatan: m.catatan || '',
    'Link Drive': m.drive_url || '',
    'Nama File PDF': m.drive_file_name || '',
    'Status Arsip': m.status_arsip === 'arsip' ? 'Arsip' : 'Aktif',
  }));
}

export function buildKeluarExportRows(items: EsuratKeluar[]): Array<Record<string, unknown>> {
  return items.map((k, i) => ({
    No: i + 1,
    'Nomor Surat': k.nomor_surat || '(Draft)',
    'Tanggal Surat': formatEsuratDate(k.tanggal_surat),
    'Kode Surat': k.kode_surat,
    Klasifikasi: k.klasifikasi,
    Tujuan: k.tujuan,
    Perihal: k.perihal,
    'Jenis Surat': k.jenis_surat || '-',
    'Kode Organisasi Terkait': k.org_code_terkait || '',
    'Organisasi Terkait': k.org_name_terkait || '-',
    Ringkasan: k.ringkasan || '',
    Catatan: k.catatan || '',
    'Link Drive': k.drive_url || '',
    'Nama File PDF': k.drive_file_name || '',
    Status: k.status === 'terbit' ? 'Terbit' : k.status === 'arsip' ? 'Arsip' : 'Draft',
  }));
}

export function buildDistribusiExportRows(
  items: EsuratDistribusi[],
  penerima: EsuratPenerima[],
): Array<Record<string, unknown>> {
  return items.map((d, i) => {
    const rows = penerima.filter((p) => p.distribusi_id === d.id);
    const readCount = rows.filter((p) => p.is_read).length;
    const totalCount = rows.length || d.total_penerima;
    const scopeLabel =
      d.target_scope === 'all'
        ? 'Semua Kwarda & PTMA'
        : d.target_scope === 'kwarda'
        ? 'Seluruh Kwarda'
        : d.target_scope === 'ptma'
        ? 'Seluruh Qabilah PTMA'
        : d.target_org_names?.length
        ? d.target_org_names.join(', ')
        : d.target_org_codes?.join(', ') || 'Organisasi Terpilih';
    return {
      No: i + 1,
      'Nomor Surat': d.nomor_surat,
      'Judul Surat': d.judul_surat,
      Kategori: d.kategori || '-',
      Klasifikasi: d.klasifikasi,
      'Tanggal Surat': formatEsuratDate(d.tanggal_surat),
      'Tanggal Distribusi': formatEsuratDate(d.distributed_at, true),
      Sasaran: scopeLabel,
      'Kode Penerima': Array.isArray(d.target_org_codes) ? d.target_org_codes.join(', ') : '',
      'Total Penerima': totalCount,
      'Sudah Dibaca': readCount,
      'Belum Dibaca': Math.max(0, totalCount - readCount),
      Catatan: d.catatan || '',
      'Link Drive': d.drive_url || '',
    };
  });
}

export function buildArsipExportRows(
  rows: Array<{
    sumber: 'masuk' | 'keluar';
    nomor_surat: string;
    tanggal: string;
    tahun: number;
    klasifikasi: string;
    perihal: string;
    pihak: string;
    status: string;
    drive_url: string;
    drive_file_name: string;
  }>,
): Array<Record<string, unknown>> {
  return rows.map((r, i) => ({
    No: i + 1,
    Sumber: r.sumber === 'masuk' ? 'Surat Masuk' : 'Surat Keluar',
    'Nomor Surat': r.nomor_surat,
    Tanggal: formatEsuratDate(r.tanggal),
    Tahun: r.tahun,
    Klasifikasi: r.klasifikasi,
    Perihal: r.perihal,
    Pihak: r.pihak,
    Status: r.status,
    'Link Drive': r.drive_url || '',
    'Nama File PDF': r.drive_file_name || '',
  }));
}

export function buildPengajuanExportRows(items: EsuratPengajuan[]): Array<Record<string, unknown>> {
  return items.map((p, i) => ({
    No: i + 1,
    'No Pengajuan': p.nomor_pengajuan,
    'Kode Organisasi': p.org_code,
    Organisasi: `${p.org_type} ${p.org_name}`,
    Pemohon: p.pemohon_nama,
    Jabatan: p.pemohon_jabatan || '-',
    WhatsApp: p.pemohon_whatsapp || '-',
    'Jenis Surat': p.jenis_surat,
    Klasifikasi: p.klasifikasi,
    Perihal: p.perihal,
    Tujuan: p.tujuan,
    Status: p.status,
    'Nomor Resmi Terbit': p.nomor_surat_terbit || '-',
  }));
}

// ============================================================
// EXCEL TEMPLATES
// ============================================================

export function downloadEsuratTemplate(type: EsuratExcelTemplateType): void {
  const today = getTodayIsoDate();
  if (type === 'masuk') {
    exportEsuratExcel({
      sheetName: 'Template_Surat_Masuk',
      filename: 'Template_Import_Surat_Masuk.xlsx',
      rows: [
        {
          'Nomor Surat': '012/UND/Kwarda-02/C/XII/2026',
          'Tanggal Surat': today,
          'Tanggal Diterima': today,
          Pengirim: 'Kwarda HW Banyumas',
          Perihal: 'Undangan Musyawarah Daerah',
          'Jenis Surat': 'Surat Undangan',
          Klasifikasi: 'C',
          'Kode Organisasi Terkait': '02',
          Ringkasan: 'Contoh ringkasan surat masuk',
          Catatan: '',
          'Link Drive': 'https://drive.google.com/file/d/...',
          'Nama File PDF': 'Undangan_Musyda.pdf',
          'Status Arsip': 'aktif',
        },
      ],
    });
    return;
  }
  if (type === 'keluar') {
    exportEsuratExcel({
      sheetName: 'Template_Surat_Keluar',
      filename: 'Template_Import_Surat_Keluar.xlsx',
      rows: [
        {
          'Nomor Surat': '201/SK.Kwarwil-11/A/XII/2026',
          'Tanggal Surat': today,
          'Kode Surat': 'SK',
          Klasifikasi: 'A',
          Tujuan: 'Kwarda HW Temanggung',
          'Kode Organisasi Terkait': '27',
          Perihal: 'SK Pengesahan Pengurus Kwarda HW Temanggung',
          'Jenis Surat': 'Surat Keputusan',
          Ringkasan: 'Contoh ringkasan surat keluar (isi Kode Organisasi Terkait agar hanya dapat dilihat oleh organisasi tersebut)',
          Catatan: '',
          'Link Drive': 'https://drive.google.com/file/d/...',
          'Nama File PDF': 'SK_Kwarda_Temanggung.pdf',
          Status: 'terbit',
        },
      ],
    });
    return;
  }
  if (type === 'distribusi') {
    exportEsuratExcel({
      sheetName: 'Template_Distribusi',
      filename: 'Template_Import_Distribusi_Surat.xlsx',
      rows: [
        {
          'Nomor Surat': '151/SK.Kwarwil-11/A/VII/2024',
          Sasaran: 'selected',
          'Kode Penerima': '12',
          Catatan: 'Contoh: Sasaran dapat diisi all, kwarda, ptma, atau selected (pisahkan kode dengan koma)',
          'Link Drive': '',
        },
      ],
    });
    return;
  }
  if (type === 'arsip') {
    exportEsuratExcel({
      sheetName: 'Template_Arsip',
      filename: 'Template_Import_Arsip_ESurat.xlsx',
      rows: [
        {
          Sumber: 'masuk',
          'Nomor Surat': '015/PRM/Kwarda-10/H/XII/2026',
          Tanggal: today,
          'Kode Surat': 'PRM',
          Klasifikasi: 'H',
          Pihak: 'Kwarda HW Jepara',
          'Kode Organisasi Terkait': '10',
          Perihal: 'Permohonan Pelatih Jaya Melati',
          Status: 'arsip',
          'Link Drive': 'https://drive.google.com/file/d/...',
          'Nama File PDF': 'Permohonan_Pelatih.pdf',
        },
        {
          Sumber: 'keluar',
          'Nomor Surat': '205/EDR.Kwarwil-11/E/XII/2026',
          Tanggal: today,
          'Kode Surat': 'EDR',
          Klasifikasi: 'E',
          Pihak: 'Seluruh Kwarda & Qabilah PTMA se-Jawa Tengah',
          'Kode Organisasi Terkait': '',
          Perihal: 'Edaran Persiapan Milad HW',
          Status: 'terbit',
          'Link Drive': 'https://drive.google.com/file/d/...',
          'Nama File PDF': 'Edaran_Milad.pdf',
        },
      ],
    });
    return;
  }
  exportEsuratExcel({
    sheetName: 'Template_Pengajuan',
    filename: 'Template_Import_Pengajuan_Surat.xlsx',
    rows: [
      {
        'Kode Organisasi': '27',
        'Jenis Surat': 'Surat Keputusan',
        Klasifikasi: 'A',
        Perihal: 'Pengajuan SK Pengurus Kwarda',
        Tujuan: 'Kwarda HW Temanggung',
        Alasan: 'Hasil Musyawarah Daerah',
        'Tanggal Kebutuhan': today,
        Jabatan: 'Sekretaris',
        WhatsApp: '081234567890',
        Email: '',
        'Link Dokumen Pendukung': '',
      },
    ],
  });
}

// ============================================================
// EXCEL PARSING & NORMALIZATION
// ============================================================

function normalizeHeaderKey(raw: string): string {
  return String(raw || '')
    .toLowerCase()
    .replace(/['"`]/g, '')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

function getRowField(row: Record<string, string>, candidates: string[]): string {
  for (const key of candidates) {
    const val = row[key];
    if (val !== undefined && String(val).trim() !== '') {
      return String(val).trim();
    }
  }
  return '';
}

function normalizeExcelDate(raw: unknown): string {
  if (raw === undefined || raw === null || raw === '') return '';
  if (raw instanceof Date && !Number.isNaN(raw.getTime())) {
    const y = raw.getFullYear();
    const m = String(raw.getMonth() + 1).padStart(2, '0');
    const d = String(raw.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
  if (typeof raw === 'number' && Number.isFinite(raw) && raw > 20000 && raw < 80000) {
    // Excel serial date
    const parsed = XLSX.SSF.parse_date_code(raw);
    if (parsed) {
      return `${parsed.y}-${String(parsed.m).padStart(2, '0')}-${String(parsed.d).padStart(2, '0')}`;
    }
  }
  const s = String(raw).trim();
  if (!s) return '';
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
  const dmy = s.match(/^(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{4})$/);
  if (dmy) {
    return `${dmy[3]}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}`;
  }
  const monthMap: Record<string, string> = {
    jan: '01', feb: '02', mar: '03', apr: '04', mei: '05', may: '05',
    jun: '06', jul: '07', agu: '08', ags: '08', aug: '08', sep: '09',
    okt: '10', oct: '10', nov: '11', des: '12', dec: '12',
  };
  const indo = s.match(/^(\d{1,2})\s+([a-zA-Z]{3,})\s+(\d{4})$/);
  if (indo) {
    const mm = monthMap[indo[2].toLowerCase().slice(0, 3)];
    if (mm) return `${indo[3]}-${mm}-${indo[1].padStart(2, '0')}`;
  }
  const ts = Date.parse(s);
  if (!Number.isNaN(ts)) {
    const d = new Date(ts);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }
  return '';
}

function sanitizeSafeUrl(raw: string): string {
  const clean = raw.trim();
  if (!clean) return '';
  if (/^https?:\/\//i.test(clean)) return clean;
  return '';
}

function resolveOrgFromRaw(
  rawCodeOrName: string,
  masterOrgs: KwardaPtmaEntity[],
): { code: string; name: string; entity?: KwardaPtmaEntity } {
  const clean = String(rawCodeOrName || '').trim();
  if (!clean) return { code: '', name: '' };
  const bracketMatch = clean.match(/^\[(\d+)\]\s*(.*)$/);
  const candidateCode = bracketMatch ? normalizeEsuratOrgCode(bracketMatch[1]) : normalizeEsuratOrgCode(clean);
  if (candidateCode && /^\d+$/.test(candidateCode)) {
    const byCode = masterOrgs.find((o) => normalizeEsuratOrgCode(o.code) === candidateCode);
    if (byCode) return { code: byCode.code, name: byCode.name, entity: byCode };
  }
  const lower = clean.toLowerCase();
  const byName = masterOrgs.find(
    (o) =>
      o.name.toLowerCase() === lower ||
      o.name.toLowerCase().includes(lower) ||
      lower.includes(o.name.toLowerCase()),
  );
  if (byName) return { code: byName.code, name: byName.name, entity: byName };
  return { code: /^\d+$/.test(candidateCode) ? candidateCode : '', name: clean };
}

function parseKlasifikasi(raw: string, fallback: EsuratKlasifikasiCode = 'K'): EsuratKlasifikasiCode {
  const clean = raw.trim().toUpperCase();
  const first = clean.match(/^([A-IK])\b/)?.[1];
  if (first && VALID_KLASIFIKASI.has(first)) return first as EsuratKlasifikasiCode;
  return fallback;
}

function parseKodeKhusus(raw: string, fallback: EsuratKodeKhusus = 'UMUM'): EsuratKodeKhusus {
  const clean = raw.trim().toUpperCase();
  if (VALID_KODE_KHUSUS.has(clean)) return clean as EsuratKodeKhusus;
  const prefix = clean.split(/[\s–—-]/)[0];
  if (VALID_KODE_KHUSUS.has(prefix)) return prefix as EsuratKodeKhusus;
  return fallback;
}

export async function parseExcelFileRows(file: File): Promise<Array<Record<string, string>>> {
  if (!file) throw new Error('File Excel belum dipilih.');
  if (file.size > MAX_IMPORT_FILE_BYTES) {
    throw new Error('Ukuran file maksimal 5 MB.');
  }
  const ext = file.name.split('.').pop()?.toLowerCase() || '';
  if (!['xlsx', 'xls', 'csv'].includes(ext)) {
    throw new Error('Format file harus .xlsx, .xls, atau .csv.');
  }

  const buffer = await file.arrayBuffer();
  const wb = XLSX.read(buffer, { type: 'array', cellDates: true });
  const firstSheet = wb.SheetNames[0];
  if (!firstSheet) throw new Error('File Excel tidak memiliki lembar kerja.');
  const ws = wb.Sheets[firstSheet];
  const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(ws, { defval: '' });
  if (rawRows.length === 0) throw new Error('File Excel kosong atau tidak memiliki baris data.');
  if (rawRows.length > MAX_IMPORT_ROWS) {
    throw new Error(`Maksimal ${MAX_IMPORT_ROWS} baris per sekali import.`);
  }

  return rawRows
    .map((raw) => {
      const normalized: Record<string, string> = {};
      Object.entries(raw).forEach(([k, v]) => {
        const nk = normalizeHeaderKey(k);
        if (!nk) return;
        if (v instanceof Date) {
          normalized[nk] = normalizeExcelDate(v);
        } else if (typeof v === 'number' && nk.includes('tanggal')) {
          normalized[nk] = normalizeExcelDate(v);
        } else {
          normalized[nk] = String(v ?? '').trim();
        }
      });
      return normalized;
    })
    .filter((row) => Object.values(row).some((v) => v !== ''));
}

export interface ParsedImportRow<T> {
  rowNumber: number;
  summary: string;
  valid: boolean;
  error?: string;
  payload?: T;
}

export function mapRowsToMasukImports(
  rows: Array<Record<string, string>>,
): Array<ParsedImportRow<{
  nomor_surat: string;
  tanggal_surat: string;
  tanggal_diterima: string;
  pengirim: string;
  perihal: string;
  jenis_surat: string;
  klasifikasi: EsuratKlasifikasiCode;
  org_code_terkait: string;
  org_name_terkait: string;
  ringkasan: string;
  catatan: string;
  drive_url: string;
  drive_file_name: string;
  status_arsip: 'aktif' | 'arsip';
}>> {
  const masterOrgs = getKwardaPtmaMasterList();
  const today = getTodayIsoDate();
  return rows.map((row, idx) => {
    const nomor_surat = getRowField(row, ['nomor_surat', 'no_surat', 'nomor']);
    const pengirim = getRowField(row, ['pengirim', 'asal_surat', 'asal', 'dari', 'pihak']);
    const perihal = getRowField(row, ['perihal', 'judul', 'judul_surat']);
    const summary = `${nomor_surat || '(Tanpa Nomor)'} — ${perihal || pengirim || 'Baris kosong'}`;
    if (!nomor_surat || !pengirim || !perihal) {
      return {
        rowNumber: idx + 2,
        summary,
        valid: false,
        error: 'Nomor Surat, Pengirim, dan Perihal wajib diisi.',
      };
    }
    const orgRaw = getRowField(row, ['kode_organisasi_terkait', 'org_code_terkait', 'organisasi_terkait', 'kode_org', 'kwarda_ptma']);
    const resolvedOrg = resolveOrgFromRaw(orgRaw, masterOrgs);
    const tglSurat = normalizeExcelDate(getRowField(row, ['tanggal_surat', 'tanggal', 'tgl_surat'])) || today;
    const tglTerima = normalizeExcelDate(getRowField(row, ['tanggal_diterima', 'tgl_diterima', 'tanggal_terima'])) || tglSurat;
    const statusRaw = getRowField(row, ['status_arsip', 'status']).toLowerCase();
    const status_arsip: 'aktif' | 'arsip' = statusRaw.includes('arsip') ? 'arsip' : 'aktif';
    return {
      rowNumber: idx + 2,
      summary,
      valid: true,
      payload: {
        nomor_surat,
        tanggal_surat: tglSurat,
        tanggal_diterima: tglTerima,
        pengirim,
        perihal,
        jenis_surat: getRowField(row, ['jenis_surat', 'jenis']) || 'Surat Umum',
        klasifikasi: parseKlasifikasi(getRowField(row, ['klasifikasi', 'klas']), 'K'),
        org_code_terkait: resolvedOrg.code,
        org_name_terkait: resolvedOrg.name,
        ringkasan: getRowField(row, ['ringkasan', 'isi_pokok']),
        catatan: getRowField(row, ['catatan']),
        drive_url: sanitizeSafeUrl(getRowField(row, ['link_drive', 'drive_url', 'tautan_drive', 'url', 'dokumen'])),
        drive_file_name: getRowField(row, ['nama_file_pdf', 'drive_file_name', 'nama_file']),
        status_arsip,
      },
    };
  });
}

export function mapRowsToKeluarImports(
  rows: Array<Record<string, string>>,
): Array<ParsedImportRow<{
  nomor_surat: string;
  kode_surat: EsuratKodeKhusus;
  klasifikasi: EsuratKlasifikasiCode;
  tanggal_surat: string;
  tujuan: string;
  org_code_terkait: string;
  org_name_terkait: string;
  perihal: string;
  jenis_surat: string;
  ringkasan: string;
  catatan: string;
  drive_url: string;
  drive_file_name: string;
  status: EsuratKeluarStatus;
  publish: boolean;
  manual_nomor: boolean;
}>> {
  const masterOrgs = getKwardaPtmaMasterList();
  const today = getTodayIsoDate();
  return rows.map((row, idx) => {
    const rawNomor = getRowField(row, ['nomor_surat', 'no_surat', 'nomor']);
    const nomor_surat = rawNomor === '(Draft)' ? '' : rawNomor;
    const tujuan = getRowField(row, ['tujuan', 'tujuan_surat', 'kepada', 'pihak']);
    const perihal = getRowField(row, ['perihal', 'judul', 'judul_surat']);
    const summary = `${nomor_surat || '(Draft)'} — ${perihal || tujuan || 'Baris kosong'}`;
    if (!tujuan || !perihal) {
      return {
        rowNumber: idx + 2,
        summary,
        valid: false,
        error: 'Tujuan dan Perihal wajib diisi.',
      };
    }
    const statusRaw = getRowField(row, ['status']).toLowerCase();
    let status: EsuratKeluarStatus = 'draft';
    if (statusRaw.includes('arsip')) status = 'arsip';
    else if (statusRaw.includes('terbit') || statusRaw.includes('publish') || statusRaw.includes('resmi')) status = 'terbit';
    if ((status === 'terbit' || status === 'arsip') && !nomor_surat) {
      status = 'draft';
    }
    const orgRaw = getRowField(row, ['kode_organisasi_terkait', 'org_code_terkait', 'organisasi_terkait', 'kode_org']);
    const resolvedOrgList = orgRaw
      ? orgRaw
          .split(/[,;|]+/)
          .map((token) => resolveOrgFromRaw(token, masterOrgs))
          .filter((item) => Boolean(item.code))
      : [];
    const uniqueOrgCodes: string[] = [];
    const uniqueOrgNames: string[] = [];
    const seenOrgCodes = new Set<string>();
    resolvedOrgList.forEach((item) => {
      const norm = normalizeEsuratOrgCode(item.code);
      if (norm && !seenOrgCodes.has(norm)) {
        seenOrgCodes.add(norm);
        uniqueOrgCodes.push(norm);
        uniqueOrgNames.push(item.name || `Organisasi [${norm}]`);
      }
    });
    const kode_surat = parseKodeKhusus(getRowField(row, ['kode_surat', 'kode']), 'SK');
    const kodeMeta = ESURAT_KODE_KHUSUS_LIST.find((k) => k.code === kode_surat);
    const klasifikasi = parseKlasifikasi(
      getRowField(row, ['klasifikasi', 'klas']),
      kodeMeta?.defaultKlasifikasi || 'A',
    );
    const tanggal_surat = normalizeExcelDate(getRowField(row, ['tanggal_surat', 'tanggal', 'tgl_surat'])) || today;
    return {
      rowNumber: idx + 2,
      summary,
      valid: true,
      payload: {
        nomor_surat,
        kode_surat,
        klasifikasi,
        tanggal_surat,
        tujuan,
        org_code_terkait: uniqueOrgCodes.join(','),
        org_name_terkait: uniqueOrgNames.join(', '),
        perihal,
        jenis_surat: getRowField(row, ['jenis_surat', 'jenis']),
        ringkasan: getRowField(row, ['ringkasan', 'isi_pokok']),
        catatan: getRowField(row, ['catatan']),
        drive_url: sanitizeSafeUrl(getRowField(row, ['link_drive', 'drive_url', 'tautan_drive', 'url', 'dokumen'])),
        drive_file_name: getRowField(row, ['nama_file_pdf', 'drive_file_name', 'nama_file']),
        status,
        publish: status === 'terbit' || status === 'arsip',
        manual_nomor: true,
      },
    };
  });
}

export function mapRowsToDistribusiImports(
  rows: Array<Record<string, string>>,
  keluarItems: EsuratKeluar[],
): Array<ParsedImportRow<{
  surat: EsuratKeluar;
  target_scope: EsuratTargetScope;
  selected_org_codes: string[];
  catatan: string;
  drive_url: string;
}>> {
  const masterOrgs = getKwardaPtmaMasterList();
  const publishable = keluarItems.filter((k) => k.status === 'terbit' || k.status === 'arsip');
  return rows.map((row, idx) => {
    const nomor = getRowField(row, ['nomor_surat', 'no_surat', 'nomor']);
    const keluarId = getRowField(row, ['surat_keluar_id', 'id_surat_keluar']);
    const matchedSurat =
      (keluarId ? publishable.find((k) => k.id === keluarId) : undefined) ||
      (nomor ? publishable.find((k) => k.nomor_surat.trim().toLowerCase() === nomor.toLowerCase()) : undefined);
    const summary = `${nomor || keluarId || '(Tanpa Nomor)'}${matchedSurat ? ` — ${matchedSurat.perihal}` : ''}`;
    if (!matchedSurat) {
      return {
        rowNumber: idx + 2,
        summary,
        valid: false,
        error: 'Surat Keluar resmi tidak ditemukan (pastikan Nomor Surat sama persis & berstatus Terbit).',
      };
    }

    const linkedOrgCodes = parseEsuratOrgCodes(matchedSurat.org_code_terkait);
    const rawSasaran = getRowField(row, ['sasaran', 'target_scope', 'cakupan']).toLowerCase();
    const rawCodes = getRowField(row, ['kode_penerima', 'target_org_codes', 'kode_organisasi']);
    let target_scope: EsuratTargetScope = 'all';
    let selected_org_codes: string[] = [];

    if (linkedOrgCodes.length > 0) {
      target_scope = 'selected';
      selected_org_codes = linkedOrgCodes;
    } else if (rawSasaran.includes('kwarda') && !rawSasaran.includes('ptma') && !rawSasaran.includes('semua') && !rawSasaran.includes('all')) {
      target_scope = 'kwarda';
    } else if (rawSasaran.includes('ptma') && !rawSasaran.includes('kwarda') && !rawSasaran.includes('semua') && !rawSasaran.includes('all')) {
      target_scope = 'ptma';
    } else if (rawSasaran.includes('selected') || rawSasaran.includes('terpilih') || rawCodes) {
      target_scope = 'selected';
      selected_org_codes = rawCodes
        .split(/[,;|]+/)
        .map((c) => resolveOrgFromRaw(c, masterOrgs).code)
        .filter(Boolean);
      if (selected_org_codes.length === 0) {
        return {
          rowNumber: idx + 2,
          summary,
          valid: false,
          error: 'Kode Penerima tidak valid untuk sasaran terpilih.',
        };
      }
    }

    return {
      rowNumber: idx + 2,
      summary,
      valid: true,
      payload: {
        surat: matchedSurat,
        target_scope,
        selected_org_codes,
        catatan: getRowField(row, ['catatan', 'instruksi']),
        drive_url: sanitizeSafeUrl(getRowField(row, ['link_drive', 'drive_url', 'tautan_drive'])),
      },
    };
  });
}

export function mapRowsToArsipImports(
  rows: Array<Record<string, string>>,
): Array<ParsedImportRow<
  | { kind: 'masuk'; data: ReturnType<typeof mapRowsToMasukImports>[number]['payload'] & {} }
  | { kind: 'keluar'; data: ReturnType<typeof mapRowsToKeluarImports>[number]['payload'] & {} }
>> {
  return rows.map((row, idx) => {
    const sumberRaw = getRowField(row, ['sumber', 'jenis', 'tipe']).toLowerCase();
    const isMasuk = sumberRaw.includes('masuk') || (row.pengirim && !row.tujuan);
    if (isMasuk) {
      const normalized = {
        ...row,
        pengirim: row.pengirim || (row.pihak || '').replace(/^dari:\s*/i, '').trim(),
      };
      const [mapped] = mapRowsToMasukImports([normalized]);
      return mapped.valid && mapped.payload
        ? { rowNumber: idx + 2, summary: `[Masuk] ${mapped.summary}`, valid: true, payload: { kind: 'masuk', data: mapped.payload } }
        : { rowNumber: idx + 2, summary: `[Masuk] ${mapped.summary}`, valid: false, error: mapped.error };
    }
    const normalized = {
      ...row,
      tujuan: row.tujuan || (row.pihak || '').replace(/^kepada:\s*/i, '').trim(),
    };
    const [mapped] = mapRowsToKeluarImports([normalized]);
    return mapped.valid && mapped.payload
      ? { rowNumber: idx + 2, summary: `[Keluar] ${mapped.summary}`, valid: true, payload: { kind: 'keluar', data: mapped.payload } }
      : { rowNumber: idx + 2, summary: `[Keluar] ${mapped.summary}`, valid: false, error: mapped.error };
  });
}

export function mapRowsToPengajuanImports(
  rows: Array<Record<string, string>>,
): Array<ParsedImportRow<{
  org: KwardaPtmaEntity;
  pemohon_jabatan: string;
  pemohon_whatsapp: string;
  pemohon_email: string;
  jenis_surat: EsuratJenisPengajuan;
  klasifikasi: EsuratKlasifikasiCode;
  perihal: string;
  tujuan: string;
  alasan: string;
  tanggal_kebutuhan: string;
  dokumen_pendukung_url: string;
}>> {
  const masterOrgs = getKwardaPtmaMasterList();
  const today = getTodayIsoDate();
  return rows.map((row, idx) => {
    const orgRaw = getRowField(row, ['kode_organisasi', 'organisasi', 'org_code', 'kwarda_ptma']);
    const resolvedOrg = resolveOrgFromRaw(orgRaw, masterOrgs);
    const perihal = getRowField(row, ['perihal', 'judul']);
    const tujuan = getRowField(row, ['tujuan', 'tujuan_surat']);
    const summary = `${resolvedOrg.name || orgRaw || '(Tanpa Org)'} — ${perihal || 'Tanpa Perihal'}`;
    if (!resolvedOrg.entity || !perihal || !tujuan) {
      return {
        rowNumber: idx + 2,
        summary,
        valid: false,
        error: 'Kode/Nama Organisasi (terdaftar), Perihal, dan Tujuan wajib diisi.',
      };
    }
    const jenisRaw = getRowField(row, ['jenis_surat', 'jenis']).toLowerCase();
    const matchedJenis = ESURAT_JENIS_PENGAJUAN_LIST.find((j) => j.toLowerCase() === jenisRaw || j.toLowerCase().includes(jenisRaw)) || 'Surat lainnya';
    return {
      rowNumber: idx + 2,
      summary,
      valid: true,
      payload: {
        org: resolvedOrg.entity,
        pemohon_jabatan: getRowField(row, ['jabatan', 'pemohon_jabatan']) || 'Pengurus',
        pemohon_whatsapp: getRowField(row, ['whatsapp', 'no_hp', 'pemohon_whatsapp']),
        pemohon_email: getRowField(row, ['email', 'pemohon_email']),
        jenis_surat: matchedJenis,
        klasifikasi: parseKlasifikasi(getRowField(row, ['klasifikasi', 'klas']), 'A'),
        perihal,
        tujuan,
        alasan: getRowField(row, ['alasan']) || perihal,
        tanggal_kebutuhan: normalizeExcelDate(getRowField(row, ['tanggal_kebutuhan', 'tanggal'])) || today,
        dokumen_pendukung_url: sanitizeSafeUrl(getRowField(row, ['link_dokumen_pendukung', 'link_drive', 'drive_url'])),
      },
    };
  });
}
