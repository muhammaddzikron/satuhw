import React, { useState } from 'react';
import {
  Building2,
  Check,
  Copy,
  HeartHandshake,
  Info,
  Landmark,
  MessageCircle,
  ShieldCheck,
  AlertCircle,
} from 'lucide-react';
import { formatRupiah } from '../../types/songRequest';

export interface DonationBankDisplayData {
  available: boolean;
  bank_name: string;
  account_number: string;
  account_holder: string;
  donation_amount: number | null;
  payment_instruction: string;
  order_number?: string;
}

interface DonationBankCardProps {
  data: DonationBankDisplayData;
  isPreview?: boolean;
  waConfirmationUrl?: string;
  onCopied?: () => void;
}

export const DonationBankCard: React.FC<DonationBankCardProps> = ({
  data,
  isPreview = false,
  waConfirmationUrl,
  onCopied,
}) => {
  const [copied, setCopied] = useState(false);

  const handleCopyAccount = async () => {
    const cleanNum = String(data.account_number || '').trim();
    if (!cleanNum) return;
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(cleanNum);
      } else {
        const temp = document.createElement('textarea');
        temp.value = cleanNum;
        temp.setAttribute('readonly', '');
        temp.style.position = 'absolute';
        temp.style.left = '-9999px';
        document.body.appendChild(temp);
        temp.select();
        document.execCommand('copy');
        document.body.removeChild(temp);
      }
      setCopied(true);
      onCopied?.();
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      // Ignore clipboard failure silently
    }
  };

  if (!data.available || !data.bank_name || !data.account_number || !data.account_holder) {
    return (
      <div className="rounded-2xl border border-amber-200 bg-amber-50/80 p-5 space-y-3.5">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
            <AlertCircle size={20} />
          </div>
          <div className="space-y-1 min-w-0">
            <h4 className="text-sm font-display font-bold text-amber-950">
              Informasi Rekening Donasi Belum Tersedia
            </h4>
            <p className="text-xs text-amber-900/90 leading-relaxed">
              Saat ini Admin belum mengaktifkan atau mengisi informasi rekening donasi untuk produksi lagu.
              Pesanan Anda tetap tercatat dan akan ditindaklanjuti oleh Admin / Medkom HW Jateng.
            </p>
          </div>
        </div>

        <div className="rounded-xl bg-white border border-amber-200/90 px-4 py-3 flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-semibold text-slate-600">Rekapan Jumlah Donasi Anda</span>
          <span className="text-sm sm:text-base font-display font-extrabold text-emerald-800">
            {formatRupiah(data.donation_amount)}
          </span>
        </div>

        <div className="rounded-xl bg-white/80 border border-amber-200/70 px-3.5 py-2.5 flex items-start gap-2 text-xs text-slate-600">
          <HeartHandshake size={15} className="text-emerald-700 shrink-0 mt-0.5" />
          <span>
            Donasi merupakan bentuk dukungan sukarela terhadap proses produksi lagu Hizbul Wathan.
            Silakan konfirmasi ke WhatsApp Medkom HW Jateng untuk informasi rekening tujuan &amp; verifikasi.
          </span>
        </div>

        {!isPreview && waConfirmationUrl && (
          <a
            href={waConfirmationUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="w-full min-h-[44px] px-5 py-2.5 rounded-xl bg-gradient-to-r from-emerald-600 to-green-600 hover:from-emerald-700 hover:to-green-700 text-white text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-2 shadow-sm transition-all"
          >
            <MessageCircle size={17} />
            <span>Konfirmasi ke WhatsApp Medkom HW Jateng</span>
          </a>
        )}
      </div>
    );
  }

  return (
    <div className="rounded-2xl border border-emerald-200 bg-gradient-to-br from-emerald-50/80 via-white to-teal-50/50 shadow-xs overflow-hidden">
      {/* Header */}
      <div className="px-5 py-4 bg-gradient-to-r from-emerald-800 via-teal-800 to-emerald-900 text-white flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-white/15 border border-white/20 flex items-center justify-center shrink-0">
            <Landmark size={19} className="text-amber-300" />
          </div>
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-emerald-200">
              {isPreview ? 'Pratinjau Tampilan Anggota' : 'Informasi Rekening Donasi'}
            </p>
            <h4 className="text-sm sm:text-base font-display font-bold text-white truncate">
              Dukungan Produksi Lagu Hizbul Wathan
            </h4>
          </div>
        </div>
        {data.order_number && (
          <div className="px-3 py-1 rounded-lg bg-white/10 border border-white/20 text-[11px] font-mono font-semibold text-amber-200">
            {data.order_number}
          </div>
        )}
      </div>

      {/* Body */}
      <div className="p-5 space-y-4">
        <div className="rounded-xl bg-emerald-50/90 border border-emerald-200/80 px-3.5 py-3 flex items-start gap-2.5 text-xs text-emerald-950 leading-relaxed">
          <HeartHandshake size={16} className="text-emerald-700 shrink-0 mt-0.5" />
          <p>
            Donasi yang Anda salurkan merupakan bentuk <strong>dukungan terhadap proses produksi lagu</strong>{' '}
            (aransemen, rekaman vokal, serta mixing &amp; mastering). Verifikasi donasi dilakukan secara manual oleh Admin.
          </p>
        </div>

        {/* Account Details Box */}
        <div className="rounded-2xl bg-white border border-slate-200/90 p-4 space-y-3.5 shadow-2xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="space-y-0.5">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 flex items-center gap-1.5">
                <Building2 size={12} className="text-emerald-600" /> Nama Bank
              </p>
              <p className="text-sm font-bold text-slate-900">{data.bank_name}</p>
            </div>
            <div className="space-y-0.5">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                Atas Nama Pemilik Rekening
              </p>
              <p className="text-sm font-bold text-slate-900">{data.account_holder}</p>
            </div>
          </div>

          <div className="pt-3 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-0.5 min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                Nomor Rekening
              </p>
              <p className="text-lg sm:text-xl font-mono tabular-nums font-extrabold tracking-wide text-emerald-950 break-all">
                {data.account_number}
              </p>
            </div>
            <button
              type="button"
              onClick={handleCopyAccount}
              className={`min-h-[40px] px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-2 transition-all cursor-pointer shrink-0 ${
                copied
                  ? 'bg-emerald-600 text-white shadow-xs'
                  : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-900 border border-emerald-200'
              }`}
            >
              {copied ? <Check size={15} /> : <Copy size={15} />}
              <span>{copied ? 'Nomor Rekening Tersalin' : 'Salin Nomor Rekening'}</span>
            </button>
          </div>

          <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-600">Nominal Donasi</span>
            <span className="text-sm font-display font-bold text-emerald-800">
              {formatRupiah(data.donation_amount)}
            </span>
          </div>
        </div>

        {/* Payment Instruction */}
        {data.payment_instruction && (
          <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-4 space-y-1.5">
            <p className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
              <Info size={14} className="text-teal-700" />
              Instruksi Pembayaran &amp; Konfirmasi
            </p>
            <p className="text-xs text-slate-700 leading-relaxed whitespace-pre-line">
              {data.payment_instruction}
            </p>
          </div>
        )}

        {!isPreview && waConfirmationUrl && (
          <a
            href={waConfirmationUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="w-full min-h-[44px] px-5 py-2.5 rounded-xl bg-gradient-to-r from-emerald-600 to-green-600 hover:from-emerald-700 hover:to-green-700 text-white text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-2 shadow-sm transition-all"
          >
            <MessageCircle size={17} />
            <span>Konfirmasi ke WhatsApp Medkom HW Jateng</span>
          </a>
        )}

        <div className="flex items-center gap-2 text-[11px] text-slate-500 pt-0.5">
          <ShieldCheck size={14} className="text-emerald-600 shrink-0" />
          <span>
            Informasi rekening ini tersimpan permanen sebagai arsip transaksi pada pesanan Anda.
          </span>
        </div>
      </div>
    </div>
  );
};
