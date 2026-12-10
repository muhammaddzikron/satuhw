import React, { useState } from 'react';
import {
  X,
  Calendar,
  CreditCard,
  MessageCircle,
  ExternalLink,
  History,
  Edit3,
  RotateCcw,
  SlidersHorizontal,
  AlertCircle,
  CheckCircle2,
  Receipt,
  FileText,
} from 'lucide-react';
import {
  ComputedBillSummary,
  FinancePayment,
  FinanceTreasurerContact,
  User,
} from '../../../types';
import {
  buildBendaharaBillWaUrl,
  formatDateIndo,
  formatDateTimeIndo,
  formatNumberInput,
  formatRupiah,
  isSafeHttpUrl,
  parseRupiahInput,
} from '../../../utils/keuanganUtils';
import { kwardaKeuanganService } from '../../../services/kwardaKeuanganService';
import { FinanceStatusBadge } from './FinanceStatusBadge';

interface BillDetailModalProps {
  summary: ComputedBillSummary;
  orgName: string;
  treasurer: FinanceTreasurerContact | null;
  isAdminMode?: boolean;
  currentUser: User | null;
  onClose: () => void;
  onMutated?: () => void;
  onJumpToPayment?: (billId: string, orgCode: string) => void;
}

const PAYMENT_METHODS = ['Transfer Bank', 'Tunai', 'QRIS', 'Virtual Account', 'Lainnya'];

export const BillDetailModal: React.FC<BillDetailModalProps> = ({
  summary,
  orgName,
  treasurer,
  isAdminMode = false,
  currentUser,
  onClose,
  onMutated,
  onJumpToPayment,
}) => {
  const { bill, totalTagihan, totalDibayar, kekurangan, kelebihanBayar, status, payments } = summary;

  const isTreasurerActive = Boolean(
    treasurer &&
      treasurer.status === 'aktif' &&
      treasurer.namaBendahara &&
      treasurer.noWhatsapp &&
      treasurer.noWhatsapp.length >= 9
  );
  const waBillUrl =
    isTreasurerActive && treasurer ? buildBendaharaBillWaUrl(treasurer.noWhatsapp, orgName, summary) : '';

  // Admin: Adjust Bill Nominal state
  const [showAdjustForm, setShowAdjustForm] = useState(false);
  const [adjustNominalText, setAdjustNominalText] = useState(formatNumberInput(bill.nominalTagihan, true));
  const [adjustReason, setAdjustReason] = useState('');
  const [savingAdjust, setSavingAdjust] = useState(false);

  // Admin: Edit Payment state
  const [editingPayment, setEditingPayment] = useState<FinancePayment | null>(null);
  const [editNominalText, setEditNominalText] = useState('');
  const [editDate, setEditDate] = useState('');
  const [editMethod, setEditMethod] = useState('Transfer Bank');
  const [editRef, setEditRef] = useState('');
  const [editNote, setEditNote] = useState('');
  const [editReason, setEditReason] = useState('');
  const [editAllowOver, setEditAllowOver] = useState(false);
  const [savingEdit, setSavingEdit] = useState(false);

  // Admin: Reverse/Cancel Payment state
  const [reversingPayment, setReversingPayment] = useState<FinancePayment | null>(null);
  const [reverseReason, setReverseReason] = useState('');
  const [savingReverse, setSavingReverse] = useState(false);

  // Inline feedback banner
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const openEditPayment = (p: FinancePayment) => {
    setReversingPayment(null);
    setEditingPayment(p);
    setEditNominalText(formatNumberInput(p.nominal));
    setEditDate(p.tanggalBayar || '');
    setEditMethod(p.metodePembayaran || 'Transfer Bank');
    setEditRef(p.noReferensi || '');
    setEditNote(p.keterangan || '');
    setEditReason('');
    setEditAllowOver(Boolean(p.allowOverpayment));
    setFeedback(null);
  };

  const handleSaveAdjust = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    if (!adjustNominalText.trim()) {
      setFeedback({ type: 'error', text: 'Nominal tagihan baru wajib diisi (dapat diisi 0).' });
      return;
    }
    const parsed = parseRupiahInput(adjustNominalText);
    if (parsed < 0) {
      setFeedback({ type: 'error', text: 'Nominal tagihan baru tidak boleh kurang dari Rp0.' });
      return;
    }
    if (!adjustReason.trim()) {
      setFeedback({ type: 'error', text: 'Alasan penyesuaian nominal wajib diisi.' });
      return;
    }
    setSavingAdjust(true);
    try {
      await kwardaKeuanganService.adjustBillNominal(bill.id, parsed, adjustReason.trim(), currentUser);
      setShowAdjustForm(false);
      setAdjustReason('');
      setFeedback({ type: 'success', text: 'Nominal tagihan berhasil diperbarui dan dicatat dalam audit log.' });
      onMutated?.();
    } catch (err: any) {
      setFeedback({ type: 'error', text: err?.message || 'Gagal menyesuaikan nominal tagihan.' });
    } finally {
      setSavingAdjust(false);
    }
  };

  const handleSaveEditPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingPayment) return;
    setFeedback(null);
    const parsed = parseRupiahInput(editNominalText);
    if (parsed <= 0) {
      setFeedback({ type: 'error', text: 'Nominal pembayaran harus lebih dari Rp0.' });
      return;
    }
    setSavingEdit(true);
    try {
      await kwardaKeuanganService.updatePayment(
        {
          id: editingPayment.id,
          nominal: parsed,
          tanggalBayar: editDate,
          metodePembayaran: editMethod,
          noReferensi: editRef,
          keterangan: editNote,
          allowOverpayment: editAllowOver,
          reason: editReason.trim() || 'Koreksi data transaksi oleh administrator',
        },
        currentUser
      );
      setEditingPayment(null);
      setFeedback({ type: 'success', text: 'Transaksi pembayaran berhasil diperbarui dan tercatat di audit log.' });
      onMutated?.();
    } catch (err: any) {
      setFeedback({ type: 'error', text: err?.message || 'Gagal memperbarui transaksi pembayaran.' });
    } finally {
      setSavingEdit(false);
    }
  };

  const handleConfirmReverse = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reversingPayment) return;
    setFeedback(null);
    if (!reverseReason.trim()) {
      setFeedback({ type: 'error', text: 'Alasan pembatalan transaksi wajib diisi.' });
      return;
    }
    setSavingReverse(true);
    try {
      await kwardaKeuanganService.reversePayment(reversingPayment.id, reverseReason.trim(), currentUser);
      setReversingPayment(null);
      setReverseReason('');
      setFeedback({
        type: 'success',
        text: 'Transaksi berhasil dibatalkan (reversal). Riwayat tetap tersimpan untuk audit.',
      });
      onMutated?.();
    } catch (err: any) {
      setFeedback({ type: 'error', text: err?.message || 'Gagal membatalkan transaksi.' });
    } finally {
      setSavingReverse(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="bg-white w-full max-w-3xl rounded-3xl shadow-2xl border border-slate-200 overflow-hidden my-auto max-h-[92vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 sm:px-6 py-4 sm:py-5 bg-slate-900 text-white flex items-start justify-between gap-4 shrink-0">
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-300">
              <span className="font-semibold text-emerald-300">{orgName}</span>
              <span aria-hidden="true">·</span>
              <span>Periode {bill.periode}</span>
              {bill.statusIuran === 'tidak_aktif' && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-amber-300 font-semibold">Iuran Dinonaktifkan</span>
                </>
              )}
            </div>
            <h3 className="text-lg sm:text-xl font-display font-black text-white leading-tight">
              {bill.namaIuran}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white transition-colors shrink-0 cursor-pointer"
            aria-label="Tutup detail tagihan"
          >
            <X size={18} />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 sm:p-6 overflow-y-auto space-y-5 flex-1">
          {feedback && (
            <div
              className={`p-3.5 rounded-2xl border text-xs font-semibold flex items-start gap-2.5 ${
                feedback.type === 'success'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : 'bg-rose-50 border-rose-200 text-rose-800'
              }`}
            >
              {feedback.type === 'success' ? (
                <CheckCircle2 size={16} className="shrink-0 mt-0.5 text-emerald-600" />
              ) : (
                <AlertCircle size={16} className="shrink-0 mt-0.5 text-rose-600" />
              )}
              <span>{feedback.text}</span>
            </div>
          )}

          {/* Status & Summary Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/80">
              <span className="text-[11px] font-semibold text-slate-500 block">Nominal Tagihan</span>
              <p className="text-lg font-black text-slate-900 font-mono tabular-nums mt-1">
                {formatRupiah(totalTagihan)}
              </p>
              {bill.isCustomNominal && (
                <span className="text-[10px] font-semibold text-indigo-600 mt-0.5 block">
                  Nominal khusus entitas
                </span>
              )}
            </div>

            <div className="p-4 rounded-2xl bg-emerald-50/60 border border-emerald-200/80">
              <span className="text-[11px] font-semibold text-emerald-700 block">Total Sudah Dibayar</span>
              <p className="text-lg font-black text-emerald-800 font-mono tabular-nums mt-1">
                {formatRupiah(totalDibayar)}
              </p>
              {kelebihanBayar > 0 && (
                <span className="text-[10px] font-semibold text-emerald-700 mt-0.5 block">
                  Kelebihan: {formatRupiah(kelebihanBayar)}
                </span>
              )}
            </div>

            <div className="p-4 rounded-2xl bg-orange-50/60 border border-orange-200/80">
              <span className="text-[11px] font-semibold text-orange-700 block">Kekurangan Pembayaran</span>
              <p className="text-lg font-black text-orange-800 font-mono tabular-nums mt-1">
                {formatRupiah(kekurangan)}
              </p>
              <div className="mt-1.5">
                <FinanceStatusBadge status={status} size="sm" />
              </div>
            </div>
          </div>

          {/* Metadata Row */}
          <div className="p-4 rounded-2xl bg-slate-50/80 border border-slate-200/70 grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <div>
              <span className="text-slate-500 block">Tahun / Periode</span>
              <span className="font-bold text-slate-800">{bill.periode || '-'}</span>
            </div>
            <div>
              <span className="text-slate-500 block">Mulai Pembayaran</span>
              <span className="font-bold text-slate-800">{formatDateIndo(bill.tanggalMulai)}</span>
            </div>
            <div>
              <span className="text-slate-500 block">Batas Akhir Pembayaran</span>
              <span className="font-bold text-slate-800">{formatDateIndo(bill.batasAkhir)}</span>
            </div>
            {bill.keterangan && (
              <div className="sm:col-span-3 pt-2 border-t border-slate-200/70">
                <span className="text-slate-500 block">Keterangan Tagihan</span>
                <p className="font-medium text-slate-700 mt-0.5">{bill.keterangan}</p>
              </div>
            )}
          </div>

          {/* Action Bar: WhatsApp Bendahara (always accessible even if Lunas) + Admin Controls */}
          <div className="flex flex-wrap items-center justify-between gap-2.5 pt-1">
            <div className="flex flex-wrap items-center gap-2">
              {isAdminMode && onJumpToPayment && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onJumpToPayment(bill.id, bill.orgCode);
                  }}
                  className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <CreditCard size={14} />
                  <span>Input Pembayaran</span>
                </button>
              )}

              {isAdminMode && (
                <button
                  type="button"
                  onClick={() => {
                    setShowAdjustForm((v) => !v);
                    setAdjustNominalText(formatNumberInput(bill.nominalTagihan, true));
                  }}
                  className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <SlidersHorizontal size={14} />
                  <span>Sesuaikan Nominal</span>
                </button>
              )}
            </div>

            {isTreasurerActive && waBillUrl ? (
              <a
                href={waBillUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-2 shadow-xs transition-colors whitespace-nowrap"
              >
                <MessageCircle size={15} />
                <span>HUBUNGI BENDAHARA</span>
              </a>
            ) : (
              <span className="text-[11px] font-medium text-slate-500">
                Kontak Bendahara belum tersedia — hubungi administrator
              </span>
            )}
          </div>

          {/* Admin: Adjust Bill Nominal Form */}
          {isAdminMode && showAdjustForm && (
            <form
              onSubmit={handleSaveAdjust}
              className="p-4 rounded-2xl bg-indigo-50/60 border border-indigo-200 space-y-3"
            >
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-black text-indigo-950">
                  Penyesuaian Nominal Tagihan ({orgName})
                </h4>
                <button
                  type="button"
                  onClick={() => setShowAdjustForm(false)}
                  className="text-xs font-bold text-indigo-700 hover:underline cursor-pointer"
                >
                  Batal
                </button>
              </div>
              <p className="text-[11px] text-indigo-800/80">
                Perubahan nominal akan menghitung ulang kekurangan secara otomatis tanpa menghapus riwayat pembayaran yang sudah tercatat.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Nominal Tagihan Baru (Rp)
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={adjustNominalText}
                    onChange={(e) => setAdjustNominalText(formatNumberInput(e.target.value, true))}
                    placeholder="0"
                    className="w-full px-3 py-2 text-xs font-mono tabular-nums bg-white border border-slate-300 rounded-xl focus:outline-none focus:border-indigo-500"
                    required
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Alasan Penyesuaian (Wajib)
                  </label>
                  <input
                    type="text"
                    value={adjustReason}
                    onChange={(e) => setAdjustReason(e.target.value)}
                    placeholder="Contoh: Penyesuaian hasil rapat / dispensasi"
                    className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-xl focus:outline-none focus:border-indigo-500"
                    required
                  />
                </div>
              </div>
              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={savingAdjust}
                  className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white text-xs font-bold cursor-pointer"
                >
                  {savingAdjust ? 'Menyimpan...' : 'Simpan Penyesuaian'}
                </button>
              </div>
            </form>
          )}

          {/* Adjustment History (if any) */}
          {Array.isArray(bill.adjustmentHistory) && bill.adjustmentHistory.length > 0 && (
            <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-2">
              <h4 className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                <FileText size={14} className="text-slate-500" />
                <span>Riwayat Penyesuaian Nominal Tagihan ({bill.adjustmentHistory.length})</span>
              </h4>
              <div className="space-y-1.5">
                {bill.adjustmentHistory.map((adj, idx) => (
                  <div
                    key={`${adj.adjustedAt}-${idx}`}
                    className="text-[11px] text-slate-600 flex flex-wrap items-center justify-between gap-2 py-1 border-t border-slate-200/60 first:border-t-0"
                  >
                    <div>
                      <span className="font-mono tabular-nums font-bold text-slate-800">
                        {formatRupiah(adj.oldNominal)} → {formatRupiah(adj.newNominal)}
                      </span>
                      <span className="text-slate-500"> · {adj.reason}</span>
                    </div>
                    <span className="text-slate-400">
                      {adj.adjustedBy} · {formatDateTimeIndo(adj.adjustedAt)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Admin: Edit Payment inline form */}
          {isAdminMode && editingPayment && (
            <form
              onSubmit={handleSaveEditPayment}
              className="p-4 rounded-2xl bg-amber-50/70 border border-amber-200 space-y-3"
            >
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-black text-amber-950">
                  Edit Transaksi Pembayaran ({editingPayment.id})
                </h4>
                <button
                  type="button"
                  onClick={() => setEditingPayment(null)}
                  className="text-xs font-bold text-amber-800 hover:underline cursor-pointer"
                >
                  Batal
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">Nominal (Rp)</label>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={editNominalText}
                    onChange={(e) => setEditNominalText(formatNumberInput(e.target.value))}
                    className="w-full px-3 py-2 text-xs font-mono tabular-nums bg-white border border-slate-300 rounded-xl"
                    required
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">Tanggal Bayar</label>
                  <input
                    type="date"
                    value={editDate}
                    onChange={(e) => setEditDate(e.target.value)}
                    className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-xl"
                    required
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">Metode</label>
                  <select
                    value={editMethod}
                    onChange={(e) => setEditMethod(e.target.value)}
                    className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-xl"
                  >
                    {PAYMENT_METHODS.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">No. Referensi</label>
                  <input
                    type="text"
                    value={editRef}
                    onChange={(e) => setEditRef(e.target.value)}
                    className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">Keterangan</label>
                  <input
                    type="text"
                    value={editNote}
                    onChange={(e) => setEditNote(e.target.value)}
                    className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">Alasan Koreksi (Audit)</label>
                  <input
                    type="text"
                    value={editReason}
                    onChange={(e) => setEditReason(e.target.value)}
                    placeholder="Contoh: Salah ketik nominal"
                    className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-xl"
                    required
                  />
                </div>
              </div>
              <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={editAllowOver}
                  onChange={(e) => setEditAllowOver(e.target.checked)}
                  className="rounded border-slate-300"
                />
                <span>Izinkan pembayaran melebihi nominal tagihan</span>
              </label>
              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={savingEdit}
                  className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 disabled:opacity-60 text-white text-xs font-bold cursor-pointer"
                >
                  {savingEdit ? 'Menyimpan...' : 'Simpan Koreksi'}
                </button>
              </div>
            </form>
          )}

          {/* Admin: Reverse Payment inline confirmation */}
          {isAdminMode && reversingPayment && (
            <form
              onSubmit={handleConfirmReverse}
              className="p-4 rounded-2xl bg-rose-50/80 border border-rose-200 space-y-3"
            >
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-black text-rose-950">
                  Konfirmasi Pembatalan / Reversal Transaksi ({reversingPayment.id})
                </h4>
                <button
                  type="button"
                  onClick={() => setReversingPayment(null)}
                  className="text-xs font-bold text-rose-700 hover:underline cursor-pointer"
                >
                  Batal
                </button>
              </div>
              <p className="text-[11px] text-rose-800">
                Transaksi senilai <strong className="font-mono">{formatRupiah(reversingPayment.nominal)}</strong> akan ditandai sebagai <strong>Dibatalkan</strong> (tidak dihapus permanen) dan kekurangan tagihan akan dihitung ulang otomatis.
              </p>
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  Alasan Pembatalan (Wajib untuk Audit)
                </label>
                <input
                  type="text"
                  value={reverseReason}
                  onChange={(e) => setReverseReason(e.target.value)}
                  placeholder="Contoh: Transaksi ganda / salah entitas Kwarda"
                  className="w-full px-3 py-2 text-xs bg-white border border-rose-300 rounded-xl"
                  required
                />
              </div>
              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={savingReverse}
                  className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white text-xs font-bold cursor-pointer"
                >
                  {savingReverse ? 'Memproses...' : 'Konfirmasi Batalkan Transaksi'}
                </button>
              </div>
            </form>
          )}

          {/* Chronological Payment History */}
          <div className="space-y-3 pt-2 border-t border-slate-100">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="text-sm font-black text-slate-900 flex items-center gap-2">
                <History size={16} className="text-emerald-600" />
                <span>Riwayat Transaksi Pembayaran ({payments.length})</span>
              </h4>
              {isTreasurerActive && waBillUrl && (
                <a
                  href={waBillUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-700 hover:text-emerald-800 hover:underline"
                >
                  <MessageCircle size={14} />
                  <span>Konfirmasi Riwayat ke Bendahara</span>
                </a>
              )}
            </div>

            {payments.length === 0 ? (
              <div className="p-6 rounded-2xl bg-slate-50 border border-dashed border-slate-200 text-center space-y-2">
                <Receipt size={24} className="mx-auto text-slate-400" />
                <p className="text-xs font-semibold text-slate-600">
                  Belum ada transaksi pembayaran yang tercatat untuk tagihan ini.
                </p>
                {isTreasurerActive && waBillUrl && (
                  <p className="text-[11px] text-slate-500">
                    Sudah melakukan transfer tetapi belum tercatat? Klik tombol{' '}
                    <a
                      href={waBillUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-bold text-emerald-700 underline"
                    >
                      Hubungi Bendahara
                    </a>{' '}
                    untuk konfirmasi.
                  </p>
                )}
              </div>
            ) : (
              <div className="space-y-2.5">
                {payments.map((tx, idx) => {
                  const isCancelled = tx.status === 'dibatalkan';
                  const hasValidBukti = isSafeHttpUrl(tx.buktiUrl);
                  return (
                    <div
                      key={tx.id}
                      className={`p-4 rounded-2xl border transition-colors ${
                        isCancelled
                          ? 'bg-rose-50/40 border-rose-200/70 opacity-80'
                          : 'bg-white border-slate-200/90 hover:border-emerald-200'
                      }`}
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div className="space-y-0.5 min-w-0">
                          <div className="flex flex-wrap items-center gap-2 text-xs">
                            <span className="font-mono text-[11px] font-bold text-slate-500">
                              #{idx + 1} · {tx.id}
                            </span>
                            {isCancelled ? (
                              <span className="text-[10px] font-bold text-rose-700 bg-rose-100 px-2 py-0.5 rounded-md">
                                Dibatalkan
                              </span>
                            ) : (
                              <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md">
                                Tercatat
                              </span>
                            )}
                          </div>
                          <p
                            className={`text-base font-black font-mono tabular-nums ${
                              isCancelled ? 'text-rose-600 line-through' : 'text-slate-900'
                            }`}
                          >
                            {formatRupiah(tx.nominal)}
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span className="inline-flex items-center gap-1 text-slate-600 font-medium">
                            <Calendar size={13} className="text-slate-400" />
                            {formatDateIndo(tx.tanggalBayar)}
                          </span>
                          <span aria-hidden="true" className="text-slate-300">
                            ·
                          </span>
                          <span className="font-semibold text-slate-700">{tx.metodePembayaran}</span>

                          {isAdminMode && !isCancelled && (
                            <div className="flex items-center gap-1 ml-1">
                              <button
                                type="button"
                                onClick={() => openEditPayment(tx)}
                                className="p-1.5 rounded-lg text-slate-500 hover:text-amber-700 hover:bg-amber-50 transition-colors cursor-pointer"
                                title="Edit Transaksi"
                              >
                                <Edit3 size={14} />
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingPayment(null);
                                  setReversingPayment(tx);
                                  setReverseReason('');
                                  setFeedback(null);
                                }}
                                className="p-1.5 rounded-lg text-slate-500 hover:text-rose-700 hover:bg-rose-50 transition-colors cursor-pointer"
                                title="Batalkan / Reversal Transaksi"
                              >
                                <RotateCcw size={14} />
                              </button>
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="mt-2.5 pt-2.5 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
                        <div className="space-y-0.5">
                          {tx.noReferensi && (
                            <p>
                              No. Referensi: <span className="font-mono font-semibold text-slate-700">{tx.noReferensi}</span>
                            </p>
                          )}
                          {tx.keterangan && (
                            <p className="text-slate-600">Keterangan: {tx.keterangan}</p>
                          )}
                          {isCancelled && tx.cancelReason && (
                            <p className="text-rose-700 font-medium">
                              Alasan pembatalan: {tx.cancelReason} ({tx.cancelledBy || 'Admin'})
                            </p>
                          )}
                          <p className="text-[10px] text-slate-400">
                            Dicatat oleh {tx.recordedBy || 'Administrator'} · {formatDateTimeIndo(tx.createdAt)}
                          </p>
                        </div>

                        {hasValidBukti && tx.buktiUrl && (
                          <a
                            href={tx.buktiUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold text-[11px] transition-colors shrink-0"
                          >
                            <span>Lihat Bukti</span>
                            <ExternalLink size={12} />
                          </a>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
