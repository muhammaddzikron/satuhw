import React, { useEffect, useMemo, useState, useCallback } from 'react';
import {
  Wallet,
  CheckCircle2,
  AlertCircle,
  FileSpreadsheet,
  RefreshCw,
  ChevronRight,
  Calendar,
  Filter,
} from 'lucide-react';
import {
  ComputedBillSummary,
  FinanceBundleData,
  FinancePaymentStatus,
  KwardaPtmaEntity,
} from '../../../types';
import { useAuthStore } from '../../../store/useAuthStore';
import { canManageKwardaFinance } from '../../../utils/authRoles';
import { kwardaKeuanganService } from '../../../services/kwardaKeuanganService';
import {
  computeBillsWithPayments,
  formatDateIndo,
  formatRupiah,
} from '../../../utils/keuanganUtils';
import { BendaharaContactCard, FinanceStatusBadge } from './FinanceStatusBadge';
import { BillDetailModal } from './BillDetailModal';

interface KwardaFinanceSectionProps {
  org: KwardaPtmaEntity;
  compact?: boolean;
  onOpenFullTab?: () => void;
}

export const KwardaFinanceSection: React.FC<KwardaFinanceSectionProps> = ({
  org,
  compact = false,
  onOpenFullTab,
}) => {
  const { user } = useAuthStore();
  const isFinanceAdmin = useMemo(() => canManageKwardaFinance(user), [user]);

  const [bundle, setBundle] = useState<FinanceBundleData>(() => {
    const snap = kwardaKeuanganService.getLocalSnapshot();
    const normCode = String(org.code).trim().padStart(2, '0');
    return {
      feeTypes: snap.feeTypes,
      bills: snap.bills.filter((b) => String(b.orgCode).trim().padStart(2, '0') === normCode),
      payments: snap.payments.filter((p) => String(p.orgCode).trim().padStart(2, '0') === normCode),
      treasurer: snap.treasurer,
      auditLogs: [],
    };
  });
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [periodeFilter, setPeriodeFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | FinancePaymentStatus>('all');
  const [selectedBillId, setSelectedBillId] = useState<string | null>(null);

  const loadFinance = useCallback(
    async (forceRefresh = false, silent = false) => {
      if (!silent) setLoading(true);
      if (forceRefresh) setRefreshing(true);
      try {
        const data = await kwardaKeuanganService.getBundle({
          forceRefresh,
          orgCode: org.code,
          actor: user,
        });
        setBundle(data);
      } catch (err) {
        console.warn('[KwardaFinanceSection] Load failed:', err);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [org.code, user]
  );

  useEffect(() => {
    setBundle(kwardaKeuanganService.getLocalSnapshot(org.code));
    loadFinance(false, false);
    return kwardaKeuanganService.subscribe(
      (info) => {
        if (
          !info?.forceRefresh &&
          (info?.source === 'firestore' || info?.source === 'sheets' || info?.source === 'local')
        ) {
          setBundle(kwardaKeuanganService.getLocalSnapshot(org.code));
          setLoading(false);
          return;
        }
        loadFinance(Boolean(info?.forceRefresh), true);
      },
      { orgCode: org.code }
    );
  }, [loadFinance, org.code]);

  const computedBills = useMemo(() => {
    const list = computeBillsWithPayments(bundle.bills, bundle.payments, bundle.feeTypes);
    return list.sort((a, b) => {
      const pCmp = String(b.bill.periode || '').localeCompare(String(a.bill.periode || ''));
      if (pCmp !== 0) return pCmp;
      return String(a.bill.namaIuran || '').localeCompare(String(b.bill.namaIuran || ''));
    });
  }, [bundle.bills, bundle.payments, bundle.feeTypes]);

  const availablePeriodes = useMemo(() => {
    const set = new Set<string>();
    computedBills.forEach((b) => {
      if (b.bill.periode) set.add(b.bill.periode);
    });
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [computedBills]);

  const filteredBills = useMemo(() => {
    return computedBills.filter((item) => {
      if (periodeFilter !== 'all' && item.bill.periode !== periodeFilter) return false;
      if (statusFilter !== 'all' && item.status !== statusFilter) return false;
      return true;
    });
  }, [computedBills, periodeFilter, statusFilter]);

  // 4 Core Statistics (always reflect current filter scope)
  const stats = useMemo(() => {
    const source = compact ? computedBills : filteredBills;
    const totalTagihan = source.reduce((s, b) => s + b.totalTagihan, 0);
    const totalDibayar = source.reduce((s, b) => s + b.totalDibayar, 0);
    const totalKekurangan = source.reduce((s, b) => s + b.kekurangan, 0);
    const tagihanBelumLunas = source.filter((b) => b.status !== 'lunas').length;
    return { totalTagihan, totalDibayar, totalKekurangan, tagihanBelumLunas };
  }, [computedBills, filteredBills, compact]);

  const selectedSummary: ComputedBillSummary | null = useMemo(() => {
    if (!selectedBillId) return null;
    return computedBills.find((b) => b.bill.id === selectedBillId) || null;
  }, [computedBills, selectedBillId]);

  const displayedRows = compact ? computedBills.slice(0, 6) : filteredBills;

  return (
    <div className="space-y-5">
      {/* Main Container: INFORMASI IURAN & TAGIHAN */}
      <div className="bg-white rounded-3xl border border-slate-200/80 shadow-xs overflow-hidden">
        {/* Section Header */}
        <div className="px-5 sm:px-6 py-4 sm:py-5 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <Wallet size={18} className="text-emerald-600 shrink-0" />
              <h3 className="text-base sm:text-lg font-display font-black text-slate-900 tracking-tight">
                INFORMASI IURAN &amp; TAGIHAN
              </h3>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Rincian kewajiban iuran, realisasi pembayaran, kekurangan, dan riwayat transaksi {org.name}.
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => loadFinance(true, true)}
              disabled={refreshing}
              className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
              title="Muat ulang data keuangan"
            >
              <RefreshCw size={13} className={refreshing ? 'animate-spin' : ''} />
              <span>Segarkan</span>
            </button>
            {compact && onOpenFullTab && (
              <button
                type="button"
                onClick={onOpenFullTab}
                className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap"
              >
                <span>Buka Tab Keuangan</span>
                <ChevronRight size={14} />
              </button>
            )}
          </div>
        </div>

        {/* 1. Ringkasan 4 Kartu Statistik Keuangan */}
        <div className="p-5 sm:p-6 bg-slate-50/50 border-b border-slate-100">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            <div className="bg-white p-4 rounded-2xl border border-slate-200/80">
              <div className="flex items-center justify-between text-slate-500 mb-1.5">
                <span className="text-xs font-semibold">Total Tagihan</span>
                <FileSpreadsheet size={16} className="text-slate-400" />
              </div>
              <p className="text-lg sm:text-xl font-black text-slate-900 font-mono tabular-nums">
                {formatRupiah(stats.totalTagihan)}
              </p>
              <span className="text-[11px] text-slate-500 mt-1 block">
                Akumulasi seluruh tagihan ditetapkan
              </span>
            </div>

            <div className="bg-white p-4 rounded-2xl border border-emerald-200/80">
              <div className="flex items-center justify-between text-emerald-700 mb-1.5">
                <span className="text-xs font-semibold">Total Sudah Dibayar</span>
                <CheckCircle2 size={16} className="text-emerald-600" />
              </div>
              <p className="text-lg sm:text-xl font-black text-emerald-700 font-mono tabular-nums">
                {formatRupiah(stats.totalDibayar)}
              </p>
              <span className="text-[11px] text-slate-500 mt-1 block">
                Total pembayaran yang telah tercatat
              </span>
            </div>

            <div className="bg-white p-4 rounded-2xl border border-orange-200/80">
              <div className="flex items-center justify-between text-orange-700 mb-1.5">
                <span className="text-xs font-semibold">Total Kekurangan</span>
                <AlertCircle size={16} className="text-orange-600" />
              </div>
              <p className="text-lg sm:text-xl font-black text-orange-700 font-mono tabular-nums">
                {formatRupiah(stats.totalKekurangan)}
              </p>
              <span className="text-[11px] text-slate-500 mt-1 block">
                Sisa kewajiban yang perlu diselesaikan
              </span>
            </div>

            <div className="bg-white p-4 rounded-2xl border border-yellow-200/90">
              <div className="flex items-center justify-between text-yellow-800 mb-1.5">
                <span className="text-xs font-semibold">Tagihan Belum Lunas</span>
                <Calendar size={16} className="text-yellow-600" />
              </div>
              <p className="text-lg sm:text-xl font-black text-slate-900 font-mono tabular-nums">
                {stats.tagihanBelumLunas}{' '}
                <span className="text-xs font-sans font-semibold text-slate-500">jenis</span>
              </p>
              <span className="text-[11px] text-slate-500 mt-1 block">
                Berstatus Kurang atau Belum Bayar
              </span>
            </div>
          </div>
        </div>

        {/* Filter bar (Full tab view) */}
        {!compact && computedBills.length > 0 && (
          <div className="px-5 sm:px-6 py-3.5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-1.5 p-1 bg-slate-100 rounded-xl">
              {(
                [
                  { id: 'all', label: `Semua (${computedBills.length})` },
                  { id: 'lunas', label: 'Lunas' },
                  { id: 'kurang', label: 'Kurang' },
                  { id: 'belum_bayar', label: 'Belum Bayar' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setStatusFilter(opt.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                    statusFilter === opt.id
                      ? 'bg-white text-slate-900 shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {availablePeriodes.length > 0 && (
              <div className="flex items-center gap-2">
                <Filter size={14} className="text-slate-400" />
                <select
                  value={periodeFilter}
                  onChange={(e) => setPeriodeFilter(e.target.value)}
                  className="px-3 py-1.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-700 focus:outline-none focus:border-emerald-500"
                >
                  <option value="all">Semua Periode</option>
                  {availablePeriodes.map((p) => (
                    <option key={p} value={p}>
                      Periode {p}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>
        )}

        {/* 2. Tabel Rincian Iuran */}
        {loading && computedBills.length === 0 ? (
          <div className="p-10 text-center space-y-2 text-slate-400">
            <div className="w-7 h-7 border-2 border-emerald-600 border-t-transparent rounded-full animate-spin mx-auto" />
            <p className="text-xs font-medium">Memuat data iuran &amp; tagihan...</p>
          </div>
        ) : displayedRows.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <Wallet size={28} className="mx-auto text-slate-300" />
            <p className="text-sm font-bold text-slate-700">
              {computedBills.length === 0
                ? 'Belum ada tagihan iuran yang ditetapkan'
                : 'Tidak ada tagihan yang sesuai dengan filter'}
            </p>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              {computedBills.length === 0
                ? `Tagihan iuran yang ditetapkan administrator untuk ${org.name} akan otomatis tampil di sini beserta status pembayarannya.`
                : 'Ubah filter periode atau status untuk melihat tagihan lainnya.'}
            </p>
          </div>
        ) : (
          <>
            {/* Wide Desktop Table (xl+ only, zero horizontal clipping) */}
            <div className="hidden xl:block">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50/90 border-b border-slate-100 text-[11px] font-bold text-slate-500">
                    <th className="py-3 px-3 text-center w-11">No</th>
                    <th className="py-3 px-3">Jenis Pembayaran</th>
                    <th className="py-3 px-3 text-right w-32">Total Pembayaran</th>
                    <th className="py-3 px-3 text-right w-32">Nominal Bayar</th>
                    <th className="py-3 px-3 text-right w-32">Kekurangan</th>
                    <th className="py-3 px-3 text-center w-28">Status</th>
                    <th className="py-3 px-3 text-right w-24">Detail</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {displayedRows.map((item, idx) => (
                    <tr
                      key={item.bill.id}
                      onClick={() => setSelectedBillId(item.bill.id)}
                      className="hover:bg-emerald-50/40 transition-colors cursor-pointer group"
                    >
                      <td className="py-3 px-3 text-center font-bold text-slate-400 tabular-nums">
                        {idx + 1}
                      </td>
                      <td className="py-3 px-3 min-w-0">
                        <div className="font-bold text-slate-900 group-hover:text-emerald-800 transition-colors">
                          {item.bill.namaIuran}
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5 flex flex-wrap items-center gap-1.5">
                          <span>Periode {item.bill.periode}</span>
                          {item.bill.batasAkhir && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span>Batas: {formatDateIndo(item.bill.batasAkhir)}</span>
                            </>
                          )}
                          {item.activePayments.length > 0 && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span>{item.activePayments.length}x transaksi</span>
                            </>
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums font-bold text-slate-800 whitespace-nowrap">
                        {formatRupiah(item.totalTagihan)}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums font-bold text-emerald-700 whitespace-nowrap">
                        {formatRupiah(item.totalDibayar)}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums font-bold text-orange-700 whitespace-nowrap">
                        {formatRupiah(item.kekurangan)}
                      </td>
                      <td className="py-3 px-3 text-center">
                        <FinanceStatusBadge status={item.status} />
                      </td>
                      <td className="py-3 px-3 text-right">
                        <span className="inline-flex items-center gap-1 text-emerald-700 font-bold text-[11px] group-hover:underline whitespace-nowrap">
                          <span>Detail</span>
                          <ChevronRight size={14} />
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Mobile & Tablet Responsive Boxy Card Grid (zero horizontal clipping) */}
            <div className="xl:hidden p-3 sm:p-4 bg-slate-50/40 grid grid-cols-1 md:grid-cols-2 gap-3">
              {displayedRows.map((item, idx) => (
                <button
                  key={item.bill.id}
                  type="button"
                  onClick={() => setSelectedBillId(item.bill.id)}
                  className="w-full text-left p-4 bg-white rounded-2xl border border-slate-200/85 shadow-2xs hover:border-emerald-300/90 hover:shadow-sm transition-all flex flex-col justify-between gap-3 cursor-pointer touch-manipulation active:scale-[0.99]"
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <span className="text-[11px] font-semibold text-slate-400">
                          #{idx + 1} · Periode {item.bill.periode}
                        </span>
                        <h4 className="font-display text-sm font-bold text-slate-900 mt-0.5 leading-snug">
                          {item.bill.namaIuran}
                        </h4>
                      </div>
                      <div className="shrink-0">
                        <FinanceStatusBadge status={item.status} />
                      </div>
                    </div>

                    <div className="grid grid-cols-3 gap-1.5 text-xs">
                      <div className="p-2 rounded-xl bg-slate-50 border border-slate-100 min-w-0">
                        <span className="text-[10px] font-semibold text-slate-500 block">Tagihan</span>
                        <span className="block text-[11px] sm:text-xs font-mono tabular-nums font-bold text-slate-900 mt-0.5 truncate">
                          {formatRupiah(item.totalTagihan)}
                        </span>
                      </div>
                      <div className="p-2 rounded-xl bg-emerald-50/70 border border-emerald-100 min-w-0">
                        <span className="text-[10px] font-semibold text-emerald-700 block">Dibayar</span>
                        <span className="block text-[11px] sm:text-xs font-mono tabular-nums font-bold text-emerald-800 mt-0.5 truncate">
                          {formatRupiah(item.totalDibayar)}
                        </span>
                      </div>
                      <div className="p-2 rounded-xl bg-orange-50/70 border border-orange-100 min-w-0">
                        <span className="text-[10px] font-semibold text-orange-700 block">Kurang</span>
                        <span className="block text-[11px] sm:text-xs font-mono tabular-nums font-bold text-orange-800 mt-0.5 truncate">
                          {formatRupiah(item.kekurangan)}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between text-[11px] text-slate-500 pt-2 border-t border-slate-100">
                    <span className="truncate pr-2">
                      {item.bill.batasAkhir ? `Batas: ${formatDateIndo(item.bill.batasAkhir)}` : 'Klik untuk detail & riwayat'}
                    </span>
                    <span className="font-bold text-emerald-700 inline-flex items-center gap-0.5 shrink-0">
                      Lihat Detail <ChevronRight size={13} />
                    </span>
                  </div>
                </button>
              ))}
            </div>

            {compact && computedBills.length > displayedRows.length && onOpenFullTab && (
              <div className="px-5 py-3 bg-slate-50/70 border-t border-slate-100 text-center">
                <button
                  type="button"
                  onClick={onOpenFullTab}
                  className="text-xs font-bold text-emerald-700 hover:underline cursor-pointer"
                >
                  Lihat semua {computedBills.length} rincian iuran &amp; tagihan →
                </button>
              </div>
            )}
          </>
        )}
      </div>

      {/* Card Khusus: BUTUH BANTUAN KEUANGAN? (Kontak Bendahara) */}
      <BendaharaContactCard treasurer={bundle.treasurer} orgName={org.name} compact={compact} />

      {/* Detail Tagihan Modal */}
      {selectedSummary && (
        <BillDetailModal
          summary={selectedSummary}
          orgName={org.name}
          treasurer={bundle.treasurer}
          isAdminMode={isFinanceAdmin}
          currentUser={user}
          onClose={() => setSelectedBillId(null)}
          onMutated={() => loadFinance(true, true)}
        />
      )}
    </div>
  );
};
