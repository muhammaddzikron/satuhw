import React, { useCallback, useEffect, useState } from 'react';
import {
  Wallet,
  CreditCard,
  BarChart3,
  Phone,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  X,
} from 'lucide-react';
import { FinanceBundleData } from '../../../types';
import { useAuthStore } from '../../../store/useAuthStore';
import { canManageKwardaFinance } from '../../../utils/authRoles';
import { kwardaKeuanganService } from '../../../services/kwardaKeuanganService';
import { AdminFeeTypesPanel } from './AdminFeeTypesPanel';
import { AdminPaymentInputPanel } from './AdminPaymentInputPanel';
import { AdminFinanceRecapPanel } from './AdminFinanceRecapPanel';
import { AdminBendaharaPanel } from './AdminBendaharaPanel';

type FinanceAdminSubMenu = 'jenis_iuran' | 'input_pembayaran' | 'rekapitulasi' | 'kontak_bendahara';

export const AdminFinanceWorkspace: React.FC = () => {
  const { user } = useAuthStore();
  const isAuthorized = canManageKwardaFinance(user);

  const [activeSubMenu, setActiveSubMenu] = useState<FinanceAdminSubMenu>('rekapitulasi');
  const [bundle, setBundle] = useState<FinanceBundleData>(() =>
    kwardaKeuanganService.getLocalSnapshot()
  );
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Pre-fill state when jumping from Rekapitulasi -> Input Pembayaran
  const [jumpOrgCode, setJumpOrgCode] = useState<string | undefined>(undefined);
  const [jumpBillId, setJumpBillId] = useState<string | undefined>(undefined);

  // Toast feedback
  const [toast, setToast] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const handleNotify = useCallback((type: 'success' | 'error', text: string) => {
    setToast({ type, text });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 5000);
    return () => clearTimeout(t);
  }, [toast]);

  const loadBundle = useCallback(
    async (forceRefresh = false, silent = false) => {
      if (!silent) setLoading(true);
      if (forceRefresh) setRefreshing(true);
      try {
        const data = await kwardaKeuanganService.getBundle({
          forceRefresh,
          actor: user,
        });
        setBundle(data);
      } catch (err: any) {
        console.warn('[AdminFinanceWorkspace] load error:', err);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [user]
  );

  const handleManualSync = useCallback(async () => {
    setRefreshing(true);
    try {
      const res = await kwardaKeuanganService.syncAllWithSpreadsheet(user);
      setBundle(res.bundle);
      if (!res.sheetsConfigured) {
        handleNotify(
          'error',
          res.sheetsMessage || 'URL Google Spreadsheet belum diatur di Pengaturan Admin.'
        );
      } else if (res.sheetsSynced) {
        const pushedInfo =
          res.pushedToSheetsCount + res.flushedQueueCount > 0
            ? `, ${res.pushedToSheetsCount + res.flushedQueueCount} data terkirim ke Spreadsheet`
            : '';
        handleNotify(
          'success',
          `Sinkronisasi Spreadsheet selesai (${res.bundle.feeTypes.length} jenis iuran, ${res.bundle.bills.length} tagihan, ${res.bundle.payments.length} transaksi${pushedInfo}).`
        );
      } else {
        handleNotify(
          'error',
          res.sheetsMessage ||
            'Data tersimpan di cloud, tetapi sinkronisasi ke Google Spreadsheet tertunda. Pastikan Code.gs terbaru sudah di-deploy.'
        );
      }
    } catch (err: any) {
      handleNotify('error', err?.message || 'Gagal menyinkronkan data ke Google Spreadsheet.');
    } finally {
      setRefreshing(false);
    }
  }, [user, handleNotify]);

  useEffect(() => {
    loadBundle(false, false);
    return kwardaKeuanganService.subscribe((info) => {
      if (
        !info?.forceRefresh &&
        (info?.source === 'firestore' || info?.source === 'sheets' || info?.source === 'local')
      ) {
        setBundle(kwardaKeuanganService.getLocalSnapshot());
        setLoading(false);
        return;
      }
      loadBundle(Boolean(info?.forceRefresh), true);
    });
  }, [loadBundle]);

  const handleJumpToPayment = (billId: string, orgCode: string) => {
    setJumpOrgCode(orgCode);
    setJumpBillId(billId);
    setActiveSubMenu('input_pembayaran');
  };

  if (!isAuthorized) {
    return (
      <div className="bg-white p-8 rounded-3xl border border-slate-200 text-center space-y-2">
        <AlertCircle size={28} className="mx-auto text-rose-500" />
        <h3 className="text-base font-display font-black text-slate-900">
          Akses Modul Keuangan Administrator Dibatasi
        </h3>
        <p className="text-xs text-slate-500 max-w-md mx-auto">
          Hanya Super Admin atau Admin berwenang yang dapat mengelola jenis iuran, input pembayaran, rekapitulasi, dan kontak Bendahara.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Submenu Navigation Bar */}
      <div className="bg-white p-2.5 rounded-3xl border border-slate-200/80 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: 'jenis_iuran', label: 'Kelola Jenis Iuran', icon: Wallet },
              { id: 'input_pembayaran', label: 'Input Pembayaran', icon: CreditCard },
              { id: 'rekapitulasi', label: 'Rekapitulasi Keuangan', icon: BarChart3 },
              { id: 'kontak_bendahara', label: 'Kontak Bendahara', icon: Phone },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = activeSubMenu === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveSubMenu(item.id)}
                className={`px-4 py-2.5 rounded-2xl text-xs font-bold inline-flex items-center gap-2 transition-all cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-emerald-700 text-white shadow-sm'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <Icon size={15} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          disabled={refreshing}
          onClick={handleManualSync}
          className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer self-end lg:self-auto whitespace-nowrap"
        >
          <RefreshCw size={13} className={refreshing ? 'animate-spin' : ''} />
          <span>Sinkron Data</span>
        </button>
      </div>

      {/* Inline Toast Banner */}
      {toast && (
        <div
          className={`px-4 py-3.5 rounded-2xl border text-xs font-semibold flex items-center justify-between gap-3 ${
            toast.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-rose-50 border-rose-200 text-rose-900'
          }`}
        >
          <div className="flex items-start gap-2.5">
            {toast.type === 'success' ? (
              <CheckCircle2 size={16} className="text-emerald-600 shrink-0 mt-0.5" />
            ) : (
              <AlertCircle size={16} className="text-rose-600 shrink-0 mt-0.5" />
            )}
            <span>{toast.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="p-1 rounded-lg hover:bg-black/5 cursor-pointer shrink-0"
          >
            <X size={14} />
          </button>
        </div>
      )}

      {loading && bundle.feeTypes.length === 0 && bundle.bills.length === 0 ? (
        <div className="bg-white p-12 rounded-3xl border border-slate-200/80 text-center space-y-2 text-slate-400">
          <div className="w-8 h-8 border-3 border-emerald-600 border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-xs font-medium">Memuat modul Keuangan Kwarda / PTMA...</p>
        </div>
      ) : (
        <>
          {activeSubMenu === 'jenis_iuran' && (
            <AdminFeeTypesPanel
              bundle={bundle}
              currentUser={user}
              onChanged={() => loadBundle(false, true)}
              onNotify={handleNotify}
            />
          )}

          {activeSubMenu === 'input_pembayaran' && (
            <AdminPaymentInputPanel
              bundle={bundle}
              currentUser={user}
              initialOrgCode={jumpOrgCode}
              initialBillId={jumpBillId}
              onChanged={() => loadBundle(false, true)}
              onNotify={handleNotify}
            />
          )}

          {activeSubMenu === 'rekapitulasi' && (
            <AdminFinanceRecapPanel
              bundle={bundle}
              currentUser={user}
              onChanged={() => loadBundle(false, true)}
              onJumpToPayment={handleJumpToPayment}
              onNotify={handleNotify}
            />
          )}

          {activeSubMenu === 'kontak_bendahara' && (
            <AdminBendaharaPanel
              treasurer={bundle.treasurer}
              currentUser={user}
              onChanged={() => loadBundle(false, true)}
              onNotify={handleNotify}
            />
          )}
        </>
      )}
    </div>
  );
};
