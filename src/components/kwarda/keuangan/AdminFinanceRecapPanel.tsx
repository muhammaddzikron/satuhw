import React, { useMemo, useState } from 'react';
import {
  Search,
  FileSpreadsheet,
  Download,
  ChevronRight,
  X,
  CreditCard,
  ShieldCheck,
  Clock,
  AlertTriangle,
  CheckCircle2,
  ClipboardList,
} from 'lucide-react';
import {
  ComputedBillSummary,
  FinanceBundleData,
  FinancePaymentStatus,
  OrgFinanceRecap,
  User,
} from '../../../types';
import {
  computeOrgFinanceRecaps,
  exportFinanceRecapToExcel,
  exportFinanceRecapToPdf,
  FinanceRecapFilterOptions,
  formatDateTimeIndo,
  formatRupiah,
} from '../../../utils/keuanganUtils';
import { FinanceStatusBadge } from './FinanceStatusBadge';
import { BillDetailModal } from './BillDetailModal';

interface AdminFinanceRecapPanelProps {
  bundle: FinanceBundleData;
  currentUser: User | null;
  onChanged: () => void;
  onJumpToPayment: (billId: string, orgCode: string) => void;
  onNotify: (type: 'success' | 'error', text: string) => void;
}

export const AdminFinanceRecapPanel: React.FC<AdminFinanceRecapPanelProps> = ({
  bundle,
  currentUser,
  onChanged,
  onJumpToPayment,
  onNotify,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [feeTypeId, setFeeTypeId] = useState<string>('all');
  const [periode, setPeriode] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | FinancePaymentStatus>('all');
  const [entityType, setEntityType] = useState<'all' | 'Kwarda' | 'Qabilah PTMA'>('all');
  const [sortBy, setSortBy] = useState<FinanceRecapFilterOptions['sortBy']>('order');

  // Detail modal states
  const [selectedOrgCode, setSelectedOrgCode] = useState<string | null>(null);
  const [selectedBillId, setSelectedBillId] = useState<string | null>(null);
  const [showAuditLogs, setShowAuditLogs] = useState(false);

  const periodes = useMemo(() => {
    const set = new Set<string>();
    bundle.feeTypes.forEach((f) => f.periode && set.add(f.periode));
    bundle.bills.forEach((b) => b.periode && set.add(b.periode));
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [bundle.feeTypes, bundle.bills]);

  const { rows, stats } = useMemo(
    () =>
      computeOrgFinanceRecaps(bundle.bills, bundle.payments, bundle.feeTypes, {
        feeTypeId,
        periode,
        status: statusFilter,
        entityType,
        searchQuery,
        sortBy,
      }),
    [bundle.bills, bundle.payments, bundle.feeTypes, feeTypeId, periode, statusFilter, entityType, searchQuery, sortBy]
  );

  const selectedOrgRecap: OrgFinanceRecap | null = useMemo(() => {
    if (!selectedOrgCode) return null;
    return rows.find((r) => r.orgCode === selectedOrgCode) || null;
  }, [rows, selectedOrgCode]);

  const selectedBillSummary: ComputedBillSummary | null = useMemo(() => {
    if (!selectedBillId || !selectedOrgRecap) return null;
    return selectedOrgRecap.bills.find((b) => b.bill.id === selectedBillId) || null;
  }, [selectedBillId, selectedOrgRecap]);

  const activeFilterLabel = useMemo(() => {
    const parts: string[] = [];
    if (feeTypeId !== 'all') {
      const ft = bundle.feeTypes.find((f) => f.id === feeTypeId);
      parts.push(ft ? ft.namaIuran : feeTypeId);
    }
    if (periode !== 'all') parts.push(`Periode ${periode}`);
    if (statusFilter !== 'all') parts.push(`Status ${statusFilter}`);
    if (entityType !== 'all') parts.push(entityType);
    return parts.length > 0 ? parts.join(' - ') : 'Semua Periode & Jenis Iuran';
  }, [feeTypeId, periode, statusFilter, entityType, bundle.feeTypes]);

  const handleExportExcel = () => {
    try {
      exportFinanceRecapToExcel(rows, stats, activeFilterLabel);
      onNotify('success', 'File Rekapitulasi Keuangan Excel (.xlsx) berhasil diunduh.');
    } catch (err: any) {
      onNotify('error', err?.message || 'Gagal mengekspor Excel.');
    }
  };

  const handleExportPdf = () => {
    try {
      exportFinanceRecapToPdf(rows, stats, activeFilterLabel);
      onNotify('success', 'Laporan Rekapitulasi Keuangan PDF berhasil dicetak / diunduh.');
    } catch (err: any) {
      onNotify('error', err?.message || 'Gagal membuat laporan PDF.');
    }
  };

  return (
    <div className="space-y-5">
      {/* Ringkasan 6 Statistik Rekapitulasi (mengikuti filter aktif) */}
      <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-2.5 sm:gap-3">
        <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-2xs">
          <span className="text-[11px] font-semibold text-slate-500 block">Total Seluruh Tagihan</span>
          <p className="text-base sm:text-lg font-black text-slate-900 font-mono tabular-nums mt-1">
            {formatRupiah(stats.totalTagihan)}
          </p>
          <span className="text-[10px] text-slate-400">{stats.totalEntitas} entitas tampil</span>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-emerald-200/80 shadow-2xs">
          <span className="text-[11px] font-semibold text-emerald-700 block">Total Pembayaran Diterima</span>
          <p className="text-base sm:text-lg font-black text-emerald-700 font-mono tabular-nums mt-1">
            {formatRupiah(stats.totalDibayar)}
          </p>
          <span className="text-[10px] text-slate-400">Akumulasi transaksi aktif</span>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-orange-200/80 shadow-2xs">
          <span className="text-[11px] font-semibold text-orange-700 block">Total Kekurangan</span>
          <p className="text-base sm:text-lg font-black text-orange-700 font-mono tabular-nums mt-1">
            {formatRupiah(stats.totalKekurangan)}
          </p>
          <span className="text-[10px] text-slate-400">Belum tertagih</span>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-emerald-200/70 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold text-emerald-700">Lunas</span>
            <CheckCircle2 size={14} className="text-emerald-600" />
          </div>
          <p className="text-xl font-black text-emerald-800 font-mono tabular-nums mt-1">
            {stats.jumlahLunas}
          </p>
          <span className="text-[10px] text-slate-400">Kwarda / PTMA</span>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-orange-200/70 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold text-orange-700">Masih Kurang</span>
            <Clock size={14} className="text-orange-600" />
          </div>
          <p className="text-xl font-black text-orange-800 font-mono tabular-nums mt-1">
            {stats.jumlahKurang}
          </p>
          <span className="text-[10px] text-slate-400">Bayar sebagian</span>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-yellow-300/80 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold text-yellow-800">Belum Bayar</span>
            <AlertTriangle size={14} className="text-yellow-600" />
          </div>
          <p className="text-xl font-black text-yellow-900 font-mono tabular-nums mt-1">
            {stats.jumlahBelumBayar}
          </p>
          <span className="text-[10px] text-slate-400">Belum ada pembayaran</span>
        </div>
      </div>

      {/* Filters, Sorting & Export Bar */}
      <div className="bg-white p-4 sm:p-5 rounded-3xl border border-slate-200/80 shadow-xs space-y-3.5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search size={15} className="absolute left-3.5 top-3 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari nama Kwarda / Qabilah PTMA atau kode wilayah..."
              className="w-full pl-9 pr-4 py-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:border-emerald-500 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:flex lg:flex-wrap lg:items-center gap-2">
            <button
              type="button"
              onClick={handleExportExcel}
              className="min-h-[44px] lg:min-h-0 px-3.5 py-2.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap touch-manipulation"
            >
              <FileSpreadsheet size={14} className="shrink-0" />
              <span>Export Excel</span>
            </button>
            <button
              type="button"
              onClick={handleExportPdf}
              className="min-h-[44px] lg:min-h-0 px-3.5 py-2.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap touch-manipulation"
            >
              <Download size={14} className="shrink-0" />
              <span>Cetak PDF</span>
            </button>
            <button
              type="button"
              onClick={() => setShowAuditLogs((v) => !v)}
              className={`col-span-2 sm:col-span-1 min-h-[44px] lg:min-h-0 px-3.5 py-2.5 rounded-xl border text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap touch-manipulation ${
                showAuditLogs
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200'
              }`}
            >
              <ClipboardList size={14} className="shrink-0" />
              <span>Audit Log ({bundle.auditLogs.length})</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 pt-2 border-t border-slate-100">
          <select
            value={feeTypeId}
            onChange={(e) => setFeeTypeId(e.target.value)}
            className="px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl font-medium text-slate-700 focus:outline-none focus:border-emerald-500"
          >
            <option value="all">Semua Jenis Iuran</option>
            {bundle.feeTypes.map((ft) => (
              <option key={ft.id} value={ft.id}>
                {ft.namaIuran} ({ft.periode})
              </option>
            ))}
          </select>

          <select
            value={periode}
            onChange={(e) => setPeriode(e.target.value)}
            className="px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl font-medium text-slate-700 focus:outline-none focus:border-emerald-500"
          >
            <option value="all">Semua Tahun / Periode</option>
            {periodes.map((p) => (
              <option key={p} value={p}>
                Periode {p}
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | FinancePaymentStatus)}
            className="px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl font-medium text-slate-700 focus:outline-none focus:border-emerald-500"
          >
            <option value="all">Semua Status Pembayaran</option>
            <option value="lunas">Lunas</option>
            <option value="kurang">Kurang</option>
            <option value="belum_bayar">Belum Bayar</option>
          </select>

          <select
            value={entityType}
            onChange={(e) => setEntityType(e.target.value as 'all' | 'Kwarda' | 'Qabilah PTMA')}
            className="px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl font-medium text-slate-700 focus:outline-none focus:border-emerald-500"
          >
            <option value="all">Kwarda &amp; Qabilah PTMA</option>
            <option value="Kwarda">Hanya Kwarda (Kab/Kota)</option>
            <option value="Qabilah PTMA">Hanya Qabilah PTMA</option>
          </select>

          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as FinanceRecapFilterOptions['sortBy'])}
            className="px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl font-medium text-slate-700 focus:outline-none focus:border-emerald-500"
          >
            <option value="order">Urut: Kode Wilayah (01–58)</option>
            <option value="tagihan_desc">Urut: Tagihan Tertinggi</option>
            <option value="tagihan_asc">Urut: Tagihan Terendah</option>
            <option value="kekurangan_desc">Urut: Kekurangan Tertinggi</option>
            <option value="kekurangan_asc">Urut: Kekurangan Terendah</option>
            <option value="dibayar_desc">Urut: Pembayaran Tertinggi</option>
          </select>
        </div>
      </div>

      {/* Audit Log Panel (Collapsible) */}
      {showAuditLogs && (
        <div className="bg-white rounded-3xl border border-slate-200/80 shadow-xs overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <ShieldCheck size={16} className="text-emerald-600" />
              <h4 className="text-sm font-black text-slate-900">
                Audit Log Keuangan ({bundle.auditLogs.length})
              </h4>
            </div>
            <button
              type="button"
              onClick={() => setShowAuditLogs(false)}
              className="text-xs font-bold text-slate-500 hover:text-slate-800 cursor-pointer"
            >
              Tutup
            </button>
          </div>
          {bundle.auditLogs.length === 0 ? (
            <div className="p-6 text-center text-xs text-slate-400">
              Belum ada catatan audit log keuangan.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 max-h-72 overflow-y-auto">
              {bundle.auditLogs.slice(0, 100).map((log) => (
                <div key={log.id} className="px-5 py-3 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-1.5">
                  <div className="min-w-0">
                    <span className="font-mono text-[10px] font-bold text-slate-500 mr-2">
                      {log.action}
                    </span>
                    <span className="font-semibold text-slate-800">{log.summary}</span>
                    {log.reason && (
                      <span className="text-slate-500"> · Alasan: {log.reason}</span>
                    )}
                  </div>
                  <div className="text-[11px] text-slate-400 shrink-0">
                    {log.actorName} · {formatDateTimeIndo(log.createdAt)}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Rekapitulasi Mobile & Tablet Responsive Boxy Card Grid (Zero Horizontal Overflow) */}
      <div className="xl:hidden">
        {rows.length === 0 ? (
          <div className="bg-white rounded-3xl border border-slate-200/80 p-10 text-center text-xs text-slate-400">
            Tidak ada data Kwarda / PTMA yang sesuai dengan filter.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 sm:gap-3.5">
            {rows.map((recap, idx) => (
              <button
                key={recap.orgCode}
                type="button"
                onClick={() => setSelectedOrgCode(recap.orgCode)}
                className="w-full text-left bg-white rounded-2xl border border-slate-200/85 shadow-2xs p-4 flex flex-col justify-between gap-3 hover:border-emerald-300/90 hover:shadow-sm transition-all cursor-pointer touch-manipulation active:scale-[0.99]"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5 mb-1">
                        <span className="text-[10px] font-mono font-bold text-slate-500 bg-slate-100 px-2 py-0.5 rounded-md tabular-nums">
                          #{idx + 1}
                        </span>
                        <span className="text-[10px] font-mono font-semibold text-slate-600 bg-slate-100 px-2 py-0.5 rounded-md">
                          {recap.kodeWilayah}
                        </span>
                        <span className="text-[10px] text-slate-500 font-medium">
                          {recap.jumlahTagihan} jenis iuran
                        </span>
                      </div>
                      <p className="font-display text-sm font-bold text-slate-900 leading-snug">
                        {recap.orgName}
                      </p>
                    </div>
                    <div className="shrink-0">
                      <FinanceStatusBadge status={recap.status} hasBills={recap.jumlahTagihan > 0} />
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-1.5">
                    <div className="p-2 rounded-xl bg-slate-50 border border-slate-100 min-w-0">
                      <span className="block text-[10px] font-semibold text-slate-500">Tagihan</span>
                      <span className="block text-[11px] sm:text-xs font-mono font-bold tabular-nums text-slate-800 mt-0.5 truncate">
                        {formatRupiah(recap.totalTagihan)}
                      </span>
                    </div>
                    <div className="p-2 rounded-xl bg-emerald-50/70 border border-emerald-100 min-w-0">
                      <span className="block text-[10px] font-semibold text-emerald-700">Dibayar</span>
                      <span className="block text-[11px] sm:text-xs font-mono font-bold tabular-nums text-emerald-800 mt-0.5 truncate">
                        {formatRupiah(recap.totalDibayar)}
                      </span>
                    </div>
                    <div className="p-2 rounded-xl bg-orange-50/70 border border-orange-100 min-w-0">
                      <span className="block text-[10px] font-semibold text-orange-700">Kurang</span>
                      <span className="block text-[11px] sm:text-xs font-mono font-bold tabular-nums text-orange-800 mt-0.5 truncate">
                        {formatRupiah(recap.totalKekurangan)}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between pt-2.5 border-t border-slate-100 text-xs font-bold text-emerald-700">
                  <span>Lihat Rincian Tagihan</span>
                  <ChevronRight size={15} />
                </div>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Rekapitulasi Wide Desktop Table (xl+ only, fits cleanly inside 100% width with ZERO overflow) */}
      <div className="hidden xl:block bg-white rounded-3xl border border-slate-200/80 shadow-xs overflow-hidden">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-slate-50/90 border-b border-slate-100 text-[11px] font-bold text-slate-500">
              <th className="py-3.5 px-3 text-center w-11">No</th>
              <th className="py-3.5 px-3">Kwarda / PTMA</th>
              <th className="py-3.5 px-3 text-right w-32">Total Tagihan</th>
              <th className="py-3.5 px-3 text-right w-32">Sudah Dibayar</th>
              <th className="py-3.5 px-3 text-right w-32">Kekurangan</th>
              <th className="py-3.5 px-3 text-center w-32">Status</th>
              <th className="py-3.5 px-3 text-right w-28">Aksi</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-xs">
            {rows.length === 0 ? (
              <tr>
                <td colSpan={7} className="py-12 text-center text-slate-400">
                  Tidak ada data Kwarda / PTMA yang sesuai dengan filter.
                </td>
              </tr>
            ) : (
              rows.map((recap, idx) => (
                <tr
                  key={recap.orgCode}
                  onClick={() => setSelectedOrgCode(recap.orgCode)}
                  className="hover:bg-emerald-50/35 transition-colors cursor-pointer group"
                >
                  <td className="py-3 px-3 text-center font-bold text-slate-400 tabular-nums">
                    {idx + 1}
                  </td>
                  <td className="py-3 px-3 min-w-0">
                    <div className="font-bold text-slate-900 group-hover:text-emerald-800 transition-colors leading-snug">
                      {recap.orgName}
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      {recap.orgType} · Kode {recap.kodeWilayah} · {recap.jumlahTagihan} jenis iuran
                    </div>
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums font-bold text-slate-800 whitespace-nowrap">
                    {formatRupiah(recap.totalTagihan)}
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums font-bold text-emerald-700 whitespace-nowrap">
                    {formatRupiah(recap.totalDibayar)}
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums font-bold text-orange-700 whitespace-nowrap">
                    {formatRupiah(recap.totalKekurangan)}
                  </td>
                  <td className="py-3 px-3 text-center">
                    <FinanceStatusBadge status={recap.status} hasBills={recap.jumlahTagihan > 0} />
                  </td>
                  <td className="py-3 px-3 text-right">
                    <span className="inline-flex items-center gap-1 text-emerald-700 font-bold text-[11px] group-hover:underline whitespace-nowrap">
                      <span>Lihat Detail</span>
                      <ChevronRight size={14} />
                    </span>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Modal: Detail Keuangan per Kwarda / PTMA */}
      {selectedOrgRecap && (
        <div
          className="fixed inset-0 z-40 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4"
          onClick={() => setSelectedOrgCode(null)}
        >
          <div
            className="bg-white w-full max-w-3xl rounded-3xl shadow-2xl border border-slate-200 overflow-hidden max-h-[90vh] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 sm:px-6 py-4 bg-slate-900 text-white flex items-start justify-between gap-3">
              <div>
                <p className="text-xs text-emerald-300 font-semibold">
                  {selectedOrgRecap.orgType} · Kode {selectedOrgRecap.kodeWilayah}
                </p>
                <h4 className="text-lg font-display font-black">{selectedOrgRecap.orgName}</h4>
              </div>
              <button
                type="button"
                onClick={() => setSelectedOrgCode(null)}
                className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <div className="p-5 sm:p-6 overflow-y-auto space-y-4 flex-1">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200">
                  <span className="text-[11px] text-slate-500 block">Total Tagihan</span>
                  <span className="text-base font-black font-mono tabular-nums text-slate-900">
                    {formatRupiah(selectedOrgRecap.totalTagihan)}
                  </span>
                </div>
                <div className="p-3.5 rounded-2xl bg-emerald-50/70 border border-emerald-200">
                  <span className="text-[11px] text-emerald-700 block">Sudah Dibayar</span>
                  <span className="text-base font-black font-mono tabular-nums text-emerald-800">
                    {formatRupiah(selectedOrgRecap.totalDibayar)}
                  </span>
                </div>
                <div className="p-3.5 rounded-2xl bg-orange-50/70 border border-orange-200">
                  <span className="text-[11px] text-orange-700 block">Kekurangan</span>
                  <span className="text-base font-black font-mono tabular-nums text-orange-800">
                    {formatRupiah(selectedOrgRecap.totalKekurangan)}
                  </span>
                </div>
              </div>

              {selectedOrgRecap.bills.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-400 bg-slate-50 rounded-2xl border border-dashed border-slate-200">
                  Belum ada tagihan iuran untuk {selectedOrgRecap.orgName} pada filter ini.
                </div>
              ) : (
                <div className="divide-y divide-slate-100 border border-slate-200 rounded-2xl overflow-hidden">
                  {selectedOrgRecap.bills.map((cb) => (
                    <div
                      key={cb.bill.id}
                      className="p-4 bg-white hover:bg-slate-50 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-bold text-slate-900">{cb.bill.namaIuran}</span>
                          <FinanceStatusBadge status={cb.status} />
                        </div>
                        <p className="text-xs text-slate-500 mt-0.5">
                          Periode {cb.bill.periode} · Tagihan{' '}
                          <strong className="font-mono tabular-nums text-slate-800">
                            {formatRupiah(cb.totalTagihan)}
                          </strong>{' '}
                          · Dibayar{' '}
                          <strong className="font-mono tabular-nums text-emerald-700">
                            {formatRupiah(cb.totalDibayar)}
                          </strong>{' '}
                          · Kurang{' '}
                          <strong className="font-mono tabular-nums text-orange-700">
                            {formatRupiah(cb.kekurangan)}
                          </strong>
                        </p>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedOrgCode(null);
                            onJumpToPayment(cb.bill.id, cb.bill.orgCode);
                          }}
                          className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <CreditCard size={13} />
                          <span>Bayar</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setSelectedBillId(cb.bill.id)}
                          className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold cursor-pointer"
                        >
                          Detail &amp; Audit
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Individual Bill Detail Modal */}
      {selectedBillSummary && selectedOrgRecap && (
        <BillDetailModal
          summary={selectedBillSummary}
          orgName={selectedOrgRecap.orgName}
          treasurer={bundle.treasurer}
          isAdminMode={true}
          currentUser={currentUser}
          onClose={() => setSelectedBillId(null)}
          onMutated={onChanged}
          onJumpToPayment={(bId, oCode) => {
            setSelectedBillId(null);
            setSelectedOrgCode(null);
            onJumpToPayment(bId, oCode);
          }}
        />
      )}
    </div>
  );
};
