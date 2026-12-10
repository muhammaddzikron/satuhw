import * as XLSX from 'xlsx';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  ComputedBillSummary,
  FinanceBill,
  FinanceFeeType,
  FinancePayment,
  FinancePaymentStatus,
  OrgFinanceRecap,
} from '../types';
import { getKwardaPtmaMasterList } from './kwardaPtmaUtils';

/**
 * Safely converts any string or numeric input to a non-negative integer Rupiah amount.
 */
export function parseRupiahInput(raw: string | number | null | undefined): number {
  if (typeof raw === 'number') {
    if (!Number.isFinite(raw)) return 0;
    return Math.max(0, Math.round(raw));
  }
  const cleaned = String(raw || '').replace(/[^\d]/g, '');
  if (!cleaned) return 0;
  const parsed = parseInt(cleaned, 10);
  return Number.isNaN(parsed) ? 0 : Math.max(0, parsed);
}

/**
 * Formats integer Rupiah value with thousand dots, e.g. Rp250.000, Rp0.
 */
export function formatRupiah(amount: number | string | null | undefined): string {
  const num = parseRupiahInput(amount);
  return `Rp${num.toLocaleString('id-ID')}`;
}

/**
 * Formats numeric string for text input display (e.g. "250.000").
 */
export function formatNumberInput(
  amount: number | string | null | undefined,
  allowZero = false
): string {
  if (amount === null || amount === undefined) return '';
  if (typeof amount === 'string') {
    const cleaned = amount.replace(/[^\d]/g, '');
    if (!cleaned) return '';
    const parsed = parseInt(cleaned, 10);
    if (Number.isNaN(parsed)) return '';
    if (parsed === 0) return allowZero ? '0' : '';
    return parsed.toLocaleString('id-ID');
  }
  const num = parseRupiahInput(amount);
  if (num === 0) return allowZero ? '0' : '';
  return num.toLocaleString('id-ID');
}

/**
 * Formats YYYY-MM-DD or ISO date into readable Indonesian date.
 */
export function formatDateIndo(dateStr?: string): string {
  if (!dateStr) return '-';
  const trimmed = String(dateStr).trim();
  if (!trimmed) return '-';
  const d = new Date(trimmed.length === 10 ? `${trimmed}T00:00:00` : trimmed);
  if (Number.isNaN(d.getTime())) return trimmed;
  return d.toLocaleDateString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function formatDateTimeIndo(dateStr?: string): string {
  if (!dateStr) return '-';
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return dateStr;
  return d.toLocaleString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

/**
 * Computes consistent payment status:
 * - lunas: totalDibayar >= totalTagihan (and totalTagihan > 0)
 * - kurang: 0 < totalDibayar < totalTagihan
 * - belum_bayar: totalDibayar === 0
 */
export function computeBillStatus(totalTagihan: number, totalDibayar: number): FinancePaymentStatus {
  const bill = Math.max(0, Math.round(totalTagihan));
  const paid = Math.max(0, Math.round(totalDibayar));
  if (bill === 0) return 'lunas';
  if (paid <= 0) return 'belum_bayar';
  if (paid >= bill) return 'lunas';
  return 'kurang';
}

export function getPaymentStatusLabel(status: FinancePaymentStatus): string {
  if (status === 'lunas') return 'Lunas';
  if (status === 'kurang') return 'Kurang';
  return 'Belum Bayar';
}

/**
 * Computes detailed bill summaries with chronological payment histories.
 */
export function computeBillsWithPayments(
  bills: FinanceBill[],
  payments: FinancePayment[],
  feeTypes: FinanceFeeType[]
): ComputedBillSummary[] {
  const feeMap = new Map<string, FinanceFeeType>();
  feeTypes.forEach((ft) => feeMap.set(ft.id, ft));

  const paymentsByBill = new Map<string, FinancePayment[]>();
  payments.forEach((p) => {
    const arr = paymentsByBill.get(p.billId) || [];
    arr.push(p);
    paymentsByBill.set(p.billId, arr);
  });

  return bills.map((bill) => {
    const allBillPayments = (paymentsByBill.get(bill.id) || []).slice().sort((a, b) => {
      const da = new Date(a.tanggalBayar || a.createdAt || 0).getTime();
      const db = new Date(b.tanggalBayar || b.createdAt || 0).getTime();
      if (da !== db) return da - db;
      return new Date(a.createdAt || 0).getTime() - new Date(b.createdAt || 0).getTime();
    });

    const activePayments = allBillPayments.filter((p) => p.status !== 'dibatalkan');
    const totalTagihan = parseRupiahInput(bill.nominalTagihan);
    const totalDibayar = activePayments.reduce((sum, p) => sum + parseRupiahInput(p.nominal), 0);
    const kekurangan = Math.max(0, totalTagihan - totalDibayar);
    const kelebihanBayar = Math.max(0, totalDibayar - totalTagihan);
    const status = computeBillStatus(totalTagihan, totalDibayar);

    return {
      bill,
      feeType: feeMap.get(bill.feeTypeId),
      totalTagihan,
      totalDibayar,
      kekurangan,
      kelebihanBayar,
      status,
      payments: allBillPayments,
      activePayments,
    };
  });
}

export interface FinanceRecapFilterOptions {
  feeTypeId?: string; // 'all' or specific id
  periode?: string; // 'all' or specific periode
  status?: 'all' | FinancePaymentStatus;
  entityType?: 'all' | 'Kwarda' | 'Qabilah PTMA';
  searchQuery?: string;
  onlyWithBills?: boolean;
  sortBy?: 'order' | 'tagihan_desc' | 'tagihan_asc' | 'kekurangan_desc' | 'kekurangan_asc' | 'dibayar_desc';
}

export interface FinanceRecapSummaryStats {
  totalTagihan: number;
  totalDibayar: number;
  totalKekurangan: number;
  jumlahLunas: number;
  jumlahKurang: number;
  jumlahBelumBayar: number;
  totalEntitas: number;
}

/**
 * Computes per-organization financial recap using the existing KWARDA_QABILAH_JATENG master list
 * (no duplicate entities created).
 */
export function computeOrgFinanceRecaps(
  bills: FinanceBill[],
  payments: FinancePayment[],
  feeTypes: FinanceFeeType[],
  filters: FinanceRecapFilterOptions = {}
): { rows: OrgFinanceRecap[]; stats: FinanceRecapSummaryStats } {
  const masterList = getKwardaPtmaMasterList();

  // Filter bills by feeTypeId and periode first so entity aggregates reflect active filters
  const filteredBills = bills.filter((b) => {
    if (filters.feeTypeId && filters.feeTypeId !== 'all' && b.feeTypeId !== filters.feeTypeId) {
      return false;
    }
    if (filters.periode && filters.periode !== 'all' && b.periode !== filters.periode) {
      return false;
    }
    return true;
  });

  const computedBills = computeBillsWithPayments(filteredBills, payments, feeTypes);
  const billsByOrg = new Map<string, ComputedBillSummary[]>();
  computedBills.forEach((cb) => {
    const code = String(cb.bill.orgCode || '').trim().padStart(2, '0');
    const arr = billsByOrg.get(code) || [];
    arr.push(cb);
    billsByOrg.set(code, arr);
  });

  let rows: OrgFinanceRecap[] = masterList
    .filter((ent) => {
      if (filters.entityType && filters.entityType !== 'all' && ent.type !== filters.entityType) {
        return false;
      }
      if (filters.searchQuery && filters.searchQuery.trim()) {
        const q = filters.searchQuery.trim().toLowerCase();
        const hit =
          ent.name.toLowerCase().includes(q) ||
          ent.code.includes(q) ||
          ent.kodeWilayah.toLowerCase().includes(q) ||
          ent.type.toLowerCase().includes(q);
        if (!hit) return false;
      }
      return true;
    })
    .map((ent) => {
      const orgBills = billsByOrg.get(ent.code) || [];
      const totalTagihan = orgBills.reduce((s, b) => s + b.totalTagihan, 0);
      const totalDibayar = orgBills.reduce((s, b) => s + b.totalDibayar, 0);
      const totalKekurangan = orgBills.reduce((s, b) => s + b.kekurangan, 0);
      const jumlahLunas = orgBills.filter((b) => b.status === 'lunas').length;
      const jumlahKurang = orgBills.filter((b) => b.status === 'kurang').length;
      const jumlahBelumBayar = orgBills.filter((b) => b.status === 'belum_bayar').length;

      let status: FinancePaymentStatus;
      if (orgBills.length === 0) {
        status = 'belum_bayar';
      } else if (totalKekurangan === 0 && totalTagihan > 0) {
        status = 'lunas';
      } else if (totalDibayar > 0) {
        status = 'kurang';
      } else {
        status = 'belum_bayar';
      }

      return {
        orgCode: ent.code,
        orgName: ent.name,
        orgType: ent.type,
        kodeWilayah: ent.kodeWilayah,
        order: ent.order,
        totalTagihan,
        totalDibayar,
        totalKekurangan,
        jumlahTagihan: orgBills.length,
        jumlahLunas,
        jumlahKurang,
        jumlahBelumBayar,
        status,
        bills: orgBills,
      };
    });

  if (filters.onlyWithBills) {
    rows = rows.filter((r) => r.jumlahTagihan > 0);
  }

  if (filters.status && filters.status !== 'all') {
    rows = rows.filter((r) => r.jumlahTagihan > 0 && r.status === filters.status);
  }

  // Sorting
  const sortBy = filters.sortBy || 'order';
  rows.sort((a, b) => {
    if (sortBy === 'tagihan_desc') return b.totalTagihan - a.totalTagihan || a.order - b.order;
    if (sortBy === 'tagihan_asc') return a.totalTagihan - b.totalTagihan || a.order - b.order;
    if (sortBy === 'kekurangan_desc') return b.totalKekurangan - a.totalKekurangan || a.order - b.order;
    if (sortBy === 'kekurangan_asc') return a.totalKekurangan - b.totalKekurangan || a.order - b.order;
    if (sortBy === 'dibayar_desc') return b.totalDibayar - a.totalDibayar || a.order - b.order;
    return a.order - b.order;
  });

  const rowsWithBills = rows.filter((r) => r.jumlahTagihan > 0);
  const stats: FinanceRecapSummaryStats = {
    totalTagihan: rows.reduce((s, r) => s + r.totalTagihan, 0),
    totalDibayar: rows.reduce((s, r) => s + r.totalDibayar, 0),
    totalKekurangan: rows.reduce((s, r) => s + r.totalKekurangan, 0),
    jumlahLunas: rowsWithBills.filter((r) => r.status === 'lunas').length,
    jumlahKurang: rowsWithBills.filter((r) => r.status === 'kurang').length,
    jumlahBelumBayar: rowsWithBills.filter((r) => r.status === 'belum_bayar').length,
    totalEntitas: rows.length,
  };

  return { rows, stats };
}

/**
 * Normalizes WhatsApp numbers into international digits starting with 62 (no +, no leading 0).
 * Example: "0812-3456-7890" -> "6281234567890"
 */
export function normalizeWhatsappNumber(raw?: string): string {
  let digits = String(raw || '').replace(/[^\d]/g, '');
  if (!digits) return '';
  if (digits.startsWith('0062')) {
    digits = `62${digits.slice(4)}`;
  } else if (digits.startsWith('0')) {
    digits = `62${digits.slice(1)}`;
  } else if (digits.startsWith('8')) {
    digits = `62${digits}`;
  }
  return digits;
}

export function formatWhatsappDisplay(raw?: string): string {
  const digits = normalizeWhatsappNumber(raw);
  if (!digits) return '-';
  if (digits.startsWith('62') && digits.length >= 10) {
    const body = digits.slice(2);
    return `+62 ${body.slice(0, 3)}-${body.slice(3, 7)}-${body.slice(7)}`;
  }
  return `+${digits}`;
}

/**
 * Validates that a URL uses a safe http/https scheme (blocks javascript: or data: URLs in anchors).
 */
export function isSafeHttpUrl(url?: string | null): boolean {
  if (!url) return false;
  const trimmed = String(url).trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

/**
 * Builds WhatsApp Click-to-Chat URL for general inquiry from Kwarda / PTMA dashboard.
 */
export function buildBendaharaGeneralWaUrl(phone: string, orgName: string): string {
  const normalized = normalizeWhatsappNumber(phone);
  if (!normalized) return '';
  const message =
    `Assalamu'alaikum Wr. Wb.\n\n` +
    `Izin menghubungi Bendahara SATU HW Jateng.\n\n` +
    `Kami dari:\n` +
    `Nama Kwarda / PTMA: ${orgName}\n\n` +
    `Ingin melakukan konsultasi terkait administrasi keuangan Kwarda / PTMA.\n\n` +
    `Mohon bantuan dan arahannya.\n\n` +
    `Terima kasih.\n\n` +
    `Wassalamu'alaikum Wr. Wb.`;
  return `https://wa.me/${normalized}?text=${encodeURIComponent(message)}`;
}

/**
 * Builds WhatsApp Click-to-Chat URL pre-filled with specific bill details.
 */
export function buildBendaharaBillWaUrl(
  phone: string,
  orgName: string,
  summary: ComputedBillSummary
): string {
  const normalized = normalizeWhatsappNumber(phone);
  if (!normalized) return '';
  const statusLabel = getPaymentStatusLabel(summary.status);
  const message =
    `Assalamu'alaikum Wr. Wb.\n\n` +
    `Izin menghubungi Bendahara SATU HW Jateng.\n\n` +
    `Kami dari:\n` +
    `Nama Kwarda / PTMA: ${orgName}\n\n` +
    `Ingin melakukan konfirmasi terkait data keuangan berikut:\n\n` +
    `Jenis Iuran: ${summary.bill.namaIuran}\n` +
    `Periode: ${summary.bill.periode}\n` +
    `Total Tagihan: ${formatRupiah(summary.totalTagihan)}\n` +
    `Sudah Dibayar: ${formatRupiah(summary.totalDibayar)}\n` +
    `Kekurangan: ${formatRupiah(summary.kekurangan)}\n` +
    `Status: ${statusLabel}\n\n` +
    `Kami menemukan data yang perlu dikonfirmasi atau diperbaiki.\n\n` +
    `Mohon bantuan dan klarifikasinya.\n\n` +
    `Terima kasih.\n\n` +
    `Wassalamu'alaikum Wr. Wb.`;
  return `https://wa.me/${normalized}?text=${encodeURIComponent(message)}`;
}

/**
 * Exports Rekapitulasi Keuangan to Excel (.xlsx) with summary and detailed bill sheets.
 */
export function exportFinanceRecapToExcel(
  recaps: OrgFinanceRecap[],
  stats: FinanceRecapSummaryStats,
  filterLabel = 'Semua Periode & Jenis Iuran'
): void {
  const summaryRows = recaps.map((r, idx) => ({
    No: idx + 1,
    'Kode Wilayah': r.kodeWilayah,
    'Kwarda / PTMA': r.orgName,
    Jenis: r.orgType,
    'Jumlah Tagihan': r.jumlahTagihan,
    'Total Tagihan (Rp)': r.totalTagihan,
    'Sudah Dibayar (Rp)': r.totalDibayar,
    'Kekurangan (Rp)': r.totalKekurangan,
    Status: r.jumlahTagihan === 0 ? 'Belum Ada Tagihan' : getPaymentStatusLabel(r.status),
  }));

  summaryRows.push({
    No: recaps.length + 1,
    'Kode Wilayah': '',
    'Kwarda / PTMA': 'TOTAL KESELURUHAN',
    Jenis: '' as any,
    'Jumlah Tagihan': recaps.reduce((s, r) => s + r.jumlahTagihan, 0),
    'Total Tagihan (Rp)': stats.totalTagihan,
    'Sudah Dibayar (Rp)': stats.totalDibayar,
    'Kekurangan (Rp)': stats.totalKekurangan,
    Status: `Lunas: ${stats.jumlahLunas} | Kurang: ${stats.jumlahKurang} | Belum Bayar: ${stats.jumlahBelumBayar}`,
  });

  const detailRows: Record<string, any>[] = [];
  let detailNo = 1;
  recaps.forEach((r) => {
    r.bills.forEach((cb) => {
      detailRows.push({
        No: detailNo++,
        'Kode Wilayah': r.kodeWilayah,
        'Kwarda / PTMA': r.orgName,
        'Jenis Iuran': cb.bill.namaIuran,
        'Tahun / Periode': cb.bill.periode,
        'Total Tagihan (Rp)': cb.totalTagihan,
        'Sudah Dibayar (Rp)': cb.totalDibayar,
        'Kekurangan (Rp)': cb.kekurangan,
        Status: getPaymentStatusLabel(cb.status),
        'Batas Akhir': formatDateIndo(cb.bill.batasAkhir),
        'Jumlah Transaksi': cb.activePayments.length,
      });
    });
  });

  const wb = XLSX.utils.book_new();
  const wsSummary = XLSX.utils.json_to_sheet(summaryRows);
  wsSummary['!cols'] = [
    { wch: 5 },
    { wch: 13 },
    { wch: 36 },
    { wch: 14 },
    { wch: 15 },
    { wch: 20 },
    { wch: 20 },
    { wch: 20 },
    { wch: 24 },
  ];
  XLSX.utils.book_append_sheet(wb, wsSummary, 'Rekap Keuangan');

  if (detailRows.length > 0) {
    const wsDetail = XLSX.utils.json_to_sheet(detailRows);
    wsDetail['!cols'] = [
      { wch: 5 },
      { wch: 13 },
      { wch: 34 },
      { wch: 26 },
      { wch: 16 },
      { wch: 18 },
      { wch: 18 },
      { wch: 18 },
      { wch: 14 },
      { wch: 15 },
      { wch: 16 },
    ];
    XLSX.utils.book_append_sheet(wb, wsDetail, 'Rincian Tagihan');
  }

  const safeDate = new Date().toISOString().slice(0, 10);
  const safeLabel = filterLabel.replace(/[^a-zA-Z0-9_-]+/g, '_').slice(0, 30);
  XLSX.writeFile(wb, `Rekap_Keuangan_Kwarda_PTMA_${safeLabel}_${safeDate}.xlsx`);
}

/**
 * Generates and downloads a formal PDF report of Rekapitulasi Keuangan.
 */
export function exportFinanceRecapToPdf(
  recaps: OrgFinanceRecap[],
  stats: FinanceRecapSummaryStats,
  filterLabel = 'Semua Periode & Jenis Iuran'
): void {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });

  doc.setFontSize(14);
  doc.setFont('helvetica', 'bold');
  doc.text('REKAPITULASI KEUANGAN IURAN KWARDA / QABILAH PTMA', 14, 15);

  doc.setFontSize(9.5);
  doc.setFont('helvetica', 'normal');
  doc.text('Kwartir Wilayah Gerakan Kepanduan Hizbul Wathan Jawa Tengah (SATU HW Jateng)', 14, 21);
  doc.text(`Filter: ${filterLabel}  |  Dicetak: ${formatDateTimeIndo(new Date().toISOString())}`, 14, 26);

  // Summary bar
  doc.setFillColor(240, 253, 244);
  doc.roundedRect(14, 30, 269, 14, 2, 2, 'F');
  doc.setFontSize(8.5);
  doc.setFont('helvetica', 'bold');
  doc.text(`Total Tagihan: ${formatRupiah(stats.totalTagihan)}`, 18, 36);
  doc.text(`Sudah Dibayar: ${formatRupiah(stats.totalDibayar)}`, 86, 36);
  doc.text(`Total Kekurangan: ${formatRupiah(stats.totalKekurangan)}`, 154, 36);
  doc.setFont('helvetica', 'normal');
  doc.text(
    `Status Entitas: Lunas (${stats.jumlahLunas})  •  Kurang (${stats.jumlahKurang})  •  Belum Bayar (${stats.jumlahBelumBayar})`,
    18,
    41.5
  );

  const tableBody = recaps.map((r, idx) => [
    String(idx + 1),
    r.kodeWilayah,
    r.orgName,
    r.orgType,
    formatRupiah(r.totalTagihan),
    formatRupiah(r.totalDibayar),
    formatRupiah(r.totalKekurangan),
    r.jumlahTagihan === 0 ? 'Belum Ada Tagihan' : getPaymentStatusLabel(r.status),
  ]);

  autoTable(doc, {
    startY: 48,
    head: [['No', 'Kode', 'Kwarda / PTMA', 'Jenis', 'Total Tagihan', 'Sudah Dibayar', 'Kekurangan', 'Status']],
    body: tableBody,
    foot: [[
      '',
      '',
      'TOTAL KESELURUHAN',
      '',
      formatRupiah(stats.totalTagihan),
      formatRupiah(stats.totalDibayar),
      formatRupiah(stats.totalKekurangan),
      `${stats.jumlahLunas} Lunas`,
    ]],
    theme: 'grid',
    styles: { fontSize: 8, cellPadding: 2.2 },
    headStyles: { fillColor: [6, 95, 70], textColor: 255, fontStyle: 'bold' },
    footStyles: { fillColor: [241, 245, 249], textColor: [15, 23, 42], fontStyle: 'bold' },
    columnStyles: {
      0: { halign: 'center', cellWidth: 10 },
      1: { halign: 'center', cellWidth: 18 },
      2: { cellWidth: 78 },
      3: { halign: 'center', cellWidth: 28 },
      4: { halign: 'right', cellWidth: 34 },
      5: { halign: 'right', cellWidth: 34 },
      6: { halign: 'right', cellWidth: 34 },
      7: { halign: 'center', cellWidth: 33 },
    },
  });

  const safeDate = new Date().toISOString().slice(0, 10);
  doc.save(`Laporan_Keuangan_Kwarda_PTMA_${safeDate}.pdf`);
}
