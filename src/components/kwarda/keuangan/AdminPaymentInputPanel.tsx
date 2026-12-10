import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CreditCard,
  Search,
  Upload,
  CheckCircle2,
  History,
  ExternalLink,
  AlertTriangle,
  Eye,
} from 'lucide-react';
import {
  ComputedBillSummary,
  FinanceBundleData,
  User,
} from '../../../types';
import { getKwardaPtmaMasterList } from '../../../utils/kwardaPtmaUtils';
import {
  computeBillsWithPayments,
  formatDateIndo,
  formatDateTimeIndo,
  formatNumberInput,
  formatRupiah,
  isSafeHttpUrl,
  parseRupiahInput,
} from '../../../utils/keuanganUtils';
import { uploadImageToDrive } from '../../../utils/imageUploadUtils';
import { kwardaKeuanganService } from '../../../services/kwardaKeuanganService';
import { FinanceStatusBadge } from './FinanceStatusBadge';
import { BillDetailModal } from './BillDetailModal';

interface AdminPaymentInputPanelProps {
  bundle: FinanceBundleData;
  currentUser: User | null;
  initialOrgCode?: string;
  initialBillId?: string;
  onChanged: () => void;
  onNotify: (type: 'success' | 'error', text: string) => void;
}

const PAYMENT_METHODS = ['Transfer Bank', 'Tunai', 'QRIS', 'Virtual Account', 'Lainnya'];

export const AdminPaymentInputPanel: React.FC<AdminPaymentInputPanelProps> = ({
  bundle,
  currentUser,
  initialOrgCode,
  initialBillId,
  onChanged,
  onNotify,
}) => {
  const masterList = useMemo(() => getKwardaPtmaMasterList(), []);
  const computedBills = useMemo(
    () => computeBillsWithPayments(bundle.bills, bundle.payments, bundle.feeTypes),
    [bundle.bills, bundle.payments, bundle.feeTypes]
  );

  // Searchable Kwarda / PTMA selector
  const [orgSearch, setOrgSearch] = useState('');
  const [selectedOrgCode, setSelectedOrgCode] = useState<string>(initialOrgCode || '');
  const [dropdownOpen, setDropdownOpen] = useState(false);

  // Form fields
  const [selectedBillId, setSelectedBillId] = useState<string>(initialBillId || '');
  const [nominalText, setNominalText] = useState('');
  const [tanggalBayar, setTanggalBayar] = useState(() => new Date().toISOString().slice(0, 10));
  const [metodePembayaran, setMetodePembayaran] = useState('Transfer Bank');
  const [noReferensi, setNoReferensi] = useState('');
  const [buktiUrl, setBuktiUrl] = useState('');
  const [uploadingBukti, setUploadingBukti] = useState(false);
  const [keterangan, setKeterangan] = useState('');
  const [allowOverpayment, setAllowOverpayment] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Unique idempotency key per draft submission (regenerated on reset / successful save)
  const [clientRequestId, setClientRequestId] = useState(
    () => `REQ-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
  );

  // Recent payments search & detail modal
  const [txSearch, setTxSearch] = useState('');
  const [detailBillId, setDetailBillId] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Apply external jump pre-fill
  useEffect(() => {
    if (initialOrgCode) {
      setSelectedOrgCode(initialOrgCode);
      const ent = masterList.find((m) => m.code === initialOrgCode);
      if (ent) setOrgSearch(ent.name);
    }
    if (initialBillId) {
      setSelectedBillId(initialBillId);
    }
  }, [initialOrgCode, initialBillId, masterList]);

  const selectedOrg = useMemo(
    () => masterList.find((m) => m.code === selectedOrgCode) || null,
    [masterList, selectedOrgCode]
  );

  const filteredOrgs = useMemo(() => {
    const q = orgSearch.trim().toLowerCase();
    if (!q) return masterList;
    return masterList.filter(
      (m) =>
        m.name.toLowerCase().includes(q) ||
        m.code.includes(q) ||
        m.kodeWilayah.toLowerCase().includes(q) ||
        m.type.toLowerCase().includes(q)
    );
  }, [masterList, orgSearch]);

  const orgBills = useMemo(() => {
    if (!selectedOrgCode) return [];
    return computedBills
      .filter((cb) => cb.bill.orgCode === selectedOrgCode)
      .sort((a, b) => String(b.bill.periode || '').localeCompare(String(a.bill.periode || '')));
  }, [computedBills, selectedOrgCode]);

  const selectedBillSummary: ComputedBillSummary | null = useMemo(
    () => orgBills.find((b) => b.bill.id === selectedBillId) || null,
    [orgBills, selectedBillId]
  );

  // Auto-select first unpaid bill when org changes
  useEffect(() => {
    if (!selectedOrgCode) {
      setSelectedBillId('');
      return;
    }
    const stillExists = orgBills.some((b) => b.bill.id === selectedBillId);
    if (!stillExists) {
      const firstUnpaid = orgBills.find((b) => b.status !== 'lunas') || orgBills[0];
      setSelectedBillId(firstUnpaid ? firstUnpaid.bill.id : '');
    }
  }, [selectedOrgCode, orgBills, selectedBillId]);

  const parsedNominal = parseRupiahInput(nominalText);
  const exceedsRemaining = Boolean(
    selectedBillSummary && parsedNominal > selectedBillSummary.kekurangan
  );

  const handleUploadBukti = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingBukti(true);
    try {
      const result = await uploadImageToDrive(file, {
        prefix: 'Bukti_Iuran',
        nameHint: selectedOrg?.name || 'Kwarda',
        folder: 'Keuangan_Bukti',
        maxDim: 1200,
        quality: 0.84,
      });
      if (result.url) {
        setBuktiUrl(result.url);
        if (result.isDriveUrl) {
          onNotify('success', 'Bukti pembayaran berhasil diunggah ke Google Drive.');
        } else if (result.error) {
          onNotify('error', result.error);
        }
      }
    } catch (err: any) {
      onNotify('error', err?.message || 'Gagal mengunggah bukti pembayaran.');
    } finally {
      setUploadingBukti(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const resetFormFields = () => {
    setNominalText('');
    setNoReferensi('');
    setBuktiUrl('');
    setKeterangan('');
    setAllowOverpayment(false);
    setClientRequestId(`REQ-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    if (!selectedOrgCode) {
      onNotify('error', 'Pilih Kwarda / Qabilah PTMA terlebih dahulu.');
      return;
    }
    if (!selectedBillSummary) {
      onNotify('error', 'Pilih jenis iuran / tagihan yang akan dibayar.');
      return;
    }
    if (parsedNominal <= 0) {
      onNotify('error', 'Nominal pembayaran harus lebih dari Rp0.');
      return;
    }
    if (!tanggalBayar) {
      onNotify('error', 'Tanggal pembayaran wajib diisi.');
      return;
    }
    if (exceedsRemaining && !allowOverpayment) {
      onNotify(
        'error',
        `Nominal pembayaran melebihi sisa tagihan (${formatRupiah(selectedBillSummary.kekurangan)}). Centang izin pembayaran lebih jika disengaja.`
      );
      return;
    }

    setSubmitting(true);
    try {
      const saved = await kwardaKeuanganService.recordPayment(
        {
          billId: selectedBillSummary.bill.id,
          nominal: parsedNominal,
          tanggalBayar,
          metodePembayaran,
          noReferensi: noReferensi.trim(),
          buktiUrl: buktiUrl.trim(),
          keterangan: keterangan.trim(),
          allowOverpayment,
          clientRequestId,
        },
        currentUser
      );
      onNotify(
        'success',
        `Pembayaran ${formatRupiah(saved.nominal)} (${saved.id}) untuk ${saved.orgName} berhasil dicatat. Kekurangan dan status diperbarui otomatis.`
      );
      resetFormFields();
      onChanged();
    } catch (err: any) {
      onNotify('error', err?.message || 'Gagal mencatat pembayaran.');
    } finally {
      setSubmitting(false);
    }
  };

  const recentPayments = useMemo(() => {
    const q = txSearch.trim().toLowerCase();
    return bundle.payments
      .slice()
      .sort((a, b) => new Date(b.createdAt || b.tanggalBayar || 0).getTime() - new Date(a.createdAt || a.tanggalBayar || 0).getTime())
      .filter((p) => {
        if (!q) return true;
        return (
          p.orgName.toLowerCase().includes(q) ||
          p.namaIuran.toLowerCase().includes(q) ||
          p.id.toLowerCase().includes(q) ||
          (p.noReferensi || '').toLowerCase().includes(q) ||
          (p.periode || '').toLowerCase().includes(q)
        );
      })
      .slice(0, 25);
  }, [bundle.payments, txSearch]);

  const detailBillSummary = useMemo(() => {
    if (!detailBillId) return null;
    return computedBills.find((b) => b.bill.id === detailBillId) || null;
  }, [computedBills, detailBillId]);

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
      {/* Left 7 cols: Form Input Pembayaran */}
      <form
        onSubmit={handleSubmit}
        className="xl:col-span-7 bg-white p-5 sm:p-6 rounded-3xl border border-slate-200/80 shadow-xs space-y-5"
      >
        <div className="pb-3 border-b border-slate-100">
          <h3 className="text-base sm:text-lg font-display font-black text-slate-900 flex items-center gap-2">
            <CreditCard size={18} className="text-emerald-600" />
            <span>Input Pembayaran Kwarda / PTMA</span>
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Catat pembayaran penuh maupun bertahap. Setiap transaksi membuat ID unik dan mengakumulasi pembayaran tanpa menimpa riwayat sebelumnya.
          </p>
        </div>

        {/* 1. Pilih Kwarda / PTMA (Searchable) */}
        <div className="relative">
          <label className="block text-xs font-bold text-slate-700 mb-1.5">
            1. Pilih Kwarda / Qabilah PTMA <span className="text-rose-500">*</span>
          </label>
          <div className="relative">
            <Search size={15} className="absolute left-3.5 top-3 text-slate-400" />
            <input
              type="text"
              value={orgSearch}
              onFocus={() => setDropdownOpen(true)}
              onChange={(e) => {
                setOrgSearch(e.target.value);
                setDropdownOpen(true);
                if (selectedOrg && e.target.value !== selectedOrg.name) {
                  setSelectedOrgCode('');
                }
              }}
              placeholder="Ketik untuk mencari Kwarda atau Qabilah PTMA..."
              className="w-full pl-10 pr-4 py-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:border-emerald-500 focus:outline-none"
            />
          </div>

          {dropdownOpen && (
            <div className="absolute z-30 mt-1.5 w-full bg-white border border-slate-200 rounded-2xl shadow-xl max-h-60 overflow-y-auto divide-y divide-slate-100">
              {filteredOrgs.length === 0 ? (
                <div className="p-3.5 text-xs text-slate-400 text-center">
                  Tidak ada Kwarda / PTMA yang cocok.
                </div>
              ) : (
                filteredOrgs.map((ent) => {
                  const entBillCount = computedBills.filter((b) => b.bill.orgCode === ent.code).length;
                  return (
                    <button
                      key={ent.code}
                      type="button"
                      onClick={() => {
                        setSelectedOrgCode(ent.code);
                        setOrgSearch(ent.name);
                        setDropdownOpen(false);
                      }}
                      className={`w-full px-4 py-2.5 text-left text-xs flex items-center justify-between gap-2 hover:bg-emerald-50 transition-colors cursor-pointer ${
                        selectedOrgCode === ent.code ? 'bg-emerald-50 font-bold text-emerald-900' : 'text-slate-700'
                      }`}
                    >
                      <span className="truncate">{ent.name}</span>
                      <span className="text-[10px] text-slate-400 shrink-0 font-mono">
                        {ent.kodeWilayah} · {entBillCount} tagihan
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          )}
        </div>

        {/* 2. Pilih Jenis Iuran & 3. Tahun/Periode */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="sm:col-span-2">
            <label className="block text-xs font-bold text-slate-700 mb-1.5">
              2. Pilih Jenis Iuran / Tagihan <span className="text-rose-500">*</span>
            </label>
            <select
              value={selectedBillId}
              onChange={(e) => setSelectedBillId(e.target.value)}
              disabled={!selectedOrgCode || orgBills.length === 0}
              className="w-full px-3.5 py-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:border-emerald-500 focus:outline-none disabled:opacity-60"
              required
            >
              {!selectedOrgCode ? (
                <option value="">-- Pilih Kwarda / PTMA terlebih dahulu --</option>
              ) : orgBills.length === 0 ? (
                <option value="">Belum ada tagihan untuk entitas ini</option>
              ) : (
                orgBills.map((b) => (
                  <option key={b.bill.id} value={b.bill.id}>
                    {b.bill.namaIuran} ({b.bill.periode}) — Sisa {formatRupiah(b.kekurangan)}
                  </option>
                ))
              )}
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">
              3. Tahun / Periode
            </label>
            <input
              type="text"
              readOnly
              value={selectedBillSummary?.bill.periode || '-'}
              className="w-full px-3.5 py-2.5 text-xs bg-slate-100 border border-slate-200 rounded-xl text-slate-600 font-semibold"
            />
          </div>
        </div>

        {/* Live Selected Bill Breakdown */}
        {selectedBillSummary && (
          <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold text-slate-800">
                Ringkasan Tagihan: {selectedBillSummary.bill.namaIuran}
              </span>
              <FinanceStatusBadge status={selectedBillSummary.status} />
            </div>
            <div className="grid grid-cols-3 gap-2 text-xs">
              <div>
                <span className="text-[10px] text-slate-500 block">Total Tagihan</span>
                <span className="font-mono tabular-nums font-bold text-slate-900">
                  {formatRupiah(selectedBillSummary.totalTagihan)}
                </span>
              </div>
              <div>
                <span className="text-[10px] text-slate-500 block">Sudah Dibayar</span>
                <span className="font-mono tabular-nums font-bold text-emerald-700">
                  {formatRupiah(selectedBillSummary.totalDibayar)}
                </span>
              </div>
              <div>
                <span className="text-[10px] text-slate-500 block">Sisa Kekurangan</span>
                <span className="font-mono tabular-nums font-bold text-orange-700">
                  {formatRupiah(selectedBillSummary.kekurangan)}
                </span>
              </div>
            </div>
          </div>
        )}

        {/* 4. Nominal Pembayaran & 5. Tanggal Bayar */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-bold text-slate-700">
                4. Nominal Pembayaran (Rp) <span className="text-rose-500">*</span>
              </label>
              {selectedBillSummary && selectedBillSummary.kekurangan > 0 && (
                <button
                  type="button"
                  onClick={() => setNominalText(formatNumberInput(selectedBillSummary.kekurangan))}
                  className="text-[11px] font-bold text-emerald-700 hover:underline cursor-pointer"
                >
                  Isi Lunas ({formatRupiah(selectedBillSummary.kekurangan)})
                </button>
              )}
            </div>
            <div className="relative">
              <span className="absolute left-3.5 top-2.5 text-xs font-bold text-slate-400">Rp</span>
              <input
                type="text"
                inputMode="numeric"
                value={nominalText}
                onChange={(e) => setNominalText(formatNumberInput(e.target.value))}
                placeholder="100.000"
                className="w-full pl-9 pr-3.5 py-2.5 text-xs font-mono tabular-nums bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:border-emerald-500 focus:outline-none"
                required
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">
              5. Tanggal Pembayaran <span className="text-rose-500">*</span>
            </label>
            <input
              type="date"
              value={tanggalBayar}
              onChange={(e) => setTanggalBayar(e.target.value)}
              className="w-full px-3.5 py-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:border-emerald-500 focus:outline-none"
              required
            />
          </div>
        </div>

        {/* Overpayment warning & explicit opt-in */}
        {exceedsRemaining && selectedBillSummary && (
          <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 space-y-2">
            <div className="flex items-start gap-2 text-xs text-amber-900">
              <AlertTriangle size={15} className="shrink-0 mt-0.5 text-amber-600" />
              <span>
                Nominal <strong>{formatRupiah(parsedNominal)}</strong> melebihi sisa tagihan saat ini (
                <strong>{formatRupiah(selectedBillSummary.kekurangan)}</strong>).
              </span>
            </div>
            <label className="flex items-center gap-2 text-xs font-semibold text-amber-950 cursor-pointer">
              <input
                type="checkbox"
                checked={allowOverpayment}
                onChange={(e) => setAllowOverpayment(e.target.checked)}
                className="rounded border-amber-400"
              />
              <span>Saya sebagai administrator mengizinkan pembayaran melebihi sisa tagihan</span>
            </label>
          </div>
        )}

        {/* 6. Metode Pembayaran & 7. Nomor Referensi */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">
              6. Metode Pembayaran
            </label>
            <select
              value={metodePembayaran}
              onChange={(e) => setMetodePembayaran(e.target.value)}
              className="w-full px-3.5 py-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:border-emerald-500 focus:outline-none"
            >
              {PAYMENT_METHODS.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">
              7. Nomor Referensi / Bukti Transaksi (Opsional)
            </label>
            <input
              type="text"
              value={noReferensi}
              onChange={(e) => setNoReferensi(e.target.value)}
              placeholder="Contoh: TRF-20260412-001"
              className="w-full px-3.5 py-2.5 text-xs font-mono bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:border-emerald-500 focus:outline-none"
            />
          </div>
        </div>

        {/* 8. Upload Bukti Pembayaran */}
        <div className="space-y-2">
          <label className="block text-xs font-bold text-slate-700">
            8. Upload Bukti Pembayaran (Opsional)
          </label>
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="url"
              value={buktiUrl}
              onChange={(e) => setBuktiUrl(e.target.value)}
              placeholder="Tempel tautan Google Drive bukti transfer atau unggah file gambar..."
              className="flex-1 px-3.5 py-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:border-emerald-500 focus:outline-none"
            />
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handleUploadBukti}
              className="hidden"
            />
            <button
              type="button"
              disabled={uploadingBukti}
              onClick={() => fileInputRef.current?.click()}
              className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer shrink-0"
            >
              <Upload size={14} />
              <span>{uploadingBukti ? 'Mengunggah...' : 'Unggah Gambar'}</span>
            </button>
          </div>
          {isSafeHttpUrl(buktiUrl) && (
            <a
              href={buktiUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-[11px] font-bold text-blue-700 hover:underline"
            >
              <span>Pratinjau tautan bukti tersimpan</span>
              <ExternalLink size={11} />
            </a>
          )}
        </div>

        {/* 9. Keterangan Pembayaran */}
        <div>
          <label className="block text-xs font-bold text-slate-700 mb-1.5">
            9. Keterangan Pembayaran
          </label>
          <textarea
            rows={2}
            value={keterangan}
            onChange={(e) => setKeterangan(e.target.value)}
            placeholder="Contoh: Pembayaran tahap 1 via transfer BSI atas nama Bendahara Kwarda..."
            className="w-full px-3.5 py-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:border-emerald-500 focus:outline-none"
          />
        </div>

        {/* Action Buttons */}
        <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2 border-t border-slate-100">
          <button
            type="button"
            onClick={resetFormFields}
            className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold cursor-pointer"
          >
            Batal
          </button>
          <button
            type="submit"
            disabled={submitting || !selectedBillSummary}
            className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-bold inline-flex items-center gap-2 shadow-sm cursor-pointer"
          >
            <CheckCircle2 size={15} />
            <span>{submitting ? 'Menyimpan...' : 'Simpan Pembayaran'}</span>
          </button>
        </div>
      </form>

      {/* Right 5 cols: Riwayat Transaksi Terbaru */}
      <div className="xl:col-span-5 bg-white rounded-3xl border border-slate-200/80 shadow-xs overflow-hidden">
        <div className="p-5 border-b border-slate-100 space-y-3">
          <div className="flex items-center justify-between">
            <h4 className="text-sm font-black text-slate-900 flex items-center gap-2">
              <History size={16} className="text-emerald-600" />
              <span>Riwayat Transaksi Terbaru ({bundle.payments.length})</span>
            </h4>
          </div>
          <div className="relative">
            <Search size={14} className="absolute left-3 top-2.5 text-slate-400" />
            <input
              type="text"
              value={txSearch}
              onChange={(e) => setTxSearch(e.target.value)}
              placeholder="Cari Kwarda, jenis iuran, atau ID transaksi..."
              className="w-full pl-8 pr-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:border-emerald-500 focus:outline-none"
            />
          </div>
        </div>

        {recentPayments.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-400">
            Belum ada transaksi pembayaran yang tercatat.
          </div>
        ) : (
          <div className="divide-y divide-slate-100 max-h-[620px] overflow-y-auto">
            {recentPayments.map((tx) => {
              const isCancelled = tx.status === 'dibatalkan';
              return (
                <div
                  key={tx.id}
                  className={`p-4 hover:bg-slate-50 transition-colors ${isCancelled ? 'opacity-70 bg-rose-50/30' : ''}`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-slate-900 truncate">{tx.orgName}</p>
                      <p className="text-[11px] text-slate-500 truncate">
                        {tx.namaIuran} · Periode {tx.periode}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <p
                        className={`text-xs font-black font-mono tabular-nums ${
                          isCancelled ? 'text-rose-600 line-through' : 'text-emerald-700'
                        }`}
                      >
                        {formatRupiah(tx.nominal)}
                      </p>
                      <span className="text-[10px] text-slate-400">
                        {formatDateIndo(tx.tanggalBayar)}
                      </span>
                    </div>
                  </div>
                  <div className="mt-2 flex items-center justify-between gap-2 text-[10px] text-slate-500">
                    <span className="truncate">
                      {tx.metodePembayaran} · {tx.id} · {formatDateTimeIndo(tx.createdAt)}
                    </span>
                    <button
                      type="button"
                      onClick={() => setDetailBillId(tx.billId)}
                      className="inline-flex items-center gap-1 font-bold text-emerald-700 hover:underline shrink-0 cursor-pointer"
                    >
                      <Eye size={12} />
                      <span>Kelola</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Bill Detail / Edit / Reversal Modal */}
      {detailBillSummary && (
        <BillDetailModal
          summary={detailBillSummary}
          orgName={detailBillSummary.bill.orgName}
          treasurer={bundle.treasurer}
          isAdminMode={true}
          currentUser={currentUser}
          onClose={() => setDetailBillId(null)}
          onMutated={onChanged}
        />
      )}
    </div>
  );
};
