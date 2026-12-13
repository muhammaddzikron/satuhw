import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Download,
  FileText,
  IdCard,
  Loader2,
  QrCode,
  RefreshCw,
  RotateCw,
  ShieldAlert,
  ShieldCheck,
  X
} from 'lucide-react';
import type { MemberQrRecord, QrCardStatus, User } from '../../types';
import { qrAttendanceService } from '../../services/qrAttendanceService';
import {
  downloadDigitalCardPdf,
  downloadDigitalCardPng,
  renderDigitalCardPairDataUrls,
  type DigitalCardSide
} from '../../utils/memberCardExporter';

interface DigitalMemberCardModalProps {
  isOpen: boolean;
  onClose: () => void;
  user: User | null;
  onRequestEditKta?: () => void;
}

export const DigitalMemberCardModal: React.FC<DigitalMemberCardModalProps> = ({
  isOpen,
  onClose,
  user,
  onRequestEditKta
}) => {
  const [loading, setLoading] = useState(false);
  const [cardStatus, setCardStatus] = useState<QrCardStatus>('BELUM_AKTIF');
  const [statusMessage, setStatusMessage] = useState('');
  const [record, setRecord] = useState<MemberQrRecord | null>(null);
  const [activeSide, setActiveSide] = useState<DigitalCardSide>('front');
  const [frontPreviewUrl, setFrontPreviewUrl] = useState<string>('');
  const [backPreviewUrl, setBackPreviewUrl] = useState<string>('');
  const [exporting, setExporting] = useState<'png-front' | 'png-back' | 'pdf' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const loadCard = async () => {
    if (!user) return;
    setLoading(true);
    setError(null);
    setFeedback(null);
    try {
      const res = await qrAttendanceService.getMyDigitalCard(user);
      setCardStatus(res.status);
      setStatusMessage(res.message);
      setRecord(res.record);
      if (res.status === 'AKTIF' && res.record) {
        const { frontUrl, backUrl } = await renderDigitalCardPairDataUrls(res.record, user.photo);
        setFrontPreviewUrl(frontUrl);
        setBackPreviewUrl(backUrl);
      } else {
        setFrontPreviewUrl('');
        setBackPreviewUrl('');
      }
    } catch (err: any) {
      setError(err?.message || 'Gagal memuat Kartu Anggota Digital.');
      setFrontPreviewUrl('');
      setBackPreviewUrl('');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!isOpen) return;
    setActiveSide('front');
    void loadCard();
  }, [isOpen, user?.id, user?.noKta, user?.namaLengkap, user?.asalKwarda, user?.qabilah, user?.photo]);

  const handleDownloadPng = async (side: DigitalCardSide) => {
    if (!record || cardStatus !== 'AKTIF') return;
    setExporting(side === 'front' ? 'png-front' : 'png-back');
    setFeedback(null);
    setError(null);
    try {
      const filename = await downloadDigitalCardPng(record, side, user?.photo);
      const label = side === 'front' ? 'Kartu Depan' : 'Kartu Belakang (QR)';
      setFeedback(`${label} PNG resolusi tinggi berhasil diunduh (${filename}).`);
    } catch (err: any) {
      setError(err?.message || 'Gagal mengunduh PNG.');
    } finally {
      setExporting(null);
    }
  };

  const handleDownloadPdf = async () => {
    if (!record || cardStatus !== 'AKTIF') return;
    setExporting('pdf');
    setFeedback(null);
    setError(null);
    try {
      const filename = await downloadDigitalCardPdf(record, user?.photo);
      setFeedback(`Kartu PDF 2 sisi (Depan & Belakang) berhasil diunduh (${filename}).`);
    } catch (err: any) {
      setError(err?.message || 'Gagal mengunduh PDF.');
    } finally {
      setExporting(null);
    }
  };

  if (!isOpen || typeof document === 'undefined') return null;

  const activePreviewUrl = activeSide === 'front' ? frontPreviewUrl : backPreviewUrl;

  const statusBadge =
    cardStatus === 'AKTIF'
      ? {
          label: 'AKTIF',
          className: 'bg-emerald-100 text-emerald-800 border-emerald-200',
          icon: <CheckCircle2 size={13} className="text-emerald-600" />
        }
      : cardStatus === 'NONAKTIF'
        ? {
            label: 'NONAKTIF',
            className: 'bg-rose-100 text-rose-800 border-rose-200',
            icon: <ShieldAlert size={13} className="text-rose-600" />
          }
        : {
            label: 'BELUM AKTIF',
            className: 'bg-amber-100 text-amber-800 border-amber-200',
            icon: <AlertCircle size={13} className="text-amber-600" />
          };

  const modal = (
    <div
      className="fixed inset-0 z-[9999] bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 overflow-y-auto"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Kartu Anggota Digital HW Jawa Tengah"
    >
      <div
        className="bg-white rounded-[2rem] max-w-3xl w-full shadow-2xl border border-slate-200/80 overflow-hidden my-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="px-5 sm:px-6 py-4 bg-gradient-to-r from-emerald-900 via-teal-800 to-sky-900 text-white flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-white/15 border border-white/25 flex items-center justify-center shrink-0">
              <IdCard size={20} className="text-emerald-200" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-sm sm:text-base font-display font-black tracking-tight truncate">
                  Kartu Anggota Digital HW Jateng
                </h3>
                <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-black border ${statusBadge.className}`}>
                  {statusBadge.icon}
                  {statusBadge.label}
                </span>
              </div>
              <p className="text-[11px] text-emerald-100/85 truncate">
                Tampilan Depan (Identitas &amp; Foto) &amp; Belakang (QR Code Presensi) SATU HW Jawa Tengah
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white transition-colors cursor-pointer shrink-0"
            aria-label="Tutup modal"
          >
            <X size={18} />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 sm:p-6 max-h-[82vh] overflow-y-auto space-y-5">
          {loading ? (
            <div className="py-16 flex flex-col items-center justify-center gap-3 text-slate-500">
              <Loader2 size={32} className="animate-spin text-emerald-600" />
              <p className="text-xs font-bold">Menyiapkan Kartu Anggota Digital (Depan &amp; Belakang)...</p>
            </div>
          ) : error ? (
            <div className="p-5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 space-y-3 text-center">
              <ShieldAlert size={32} className="mx-auto text-rose-600" />
              <p className="text-xs font-bold">{error}</p>
              <button
                type="button"
                onClick={loadCard}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-600 text-white text-xs font-bold hover:bg-rose-700 cursor-pointer"
              >
                <RefreshCw size={14} /> Muat Ulang
              </button>
            </div>
          ) : cardStatus === 'BELUM_AKTIF' ? (
            <div className="p-6 sm:p-8 rounded-3xl bg-amber-50/70 border border-amber-200/90 text-center space-y-4">
              <div className="w-16 h-16 rounded-2xl bg-amber-100 text-amber-700 flex items-center justify-center mx-auto">
                <AlertCircle size={32} />
              </div>
              <div className="space-y-1.5 max-w-md mx-auto">
                <h4 className="text-sm sm:text-base font-display font-black text-amber-950">
                  Kartu Anggota Digital Belum Aktif
                </h4>
                <p className="text-xs sm:text-sm font-semibold text-amber-900 leading-relaxed">
                  {statusMessage || 'Lengkapi Nomor KTA HW Jawa Tengah untuk mengaktifkan Kartu Anggota Digital Anda.'}
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
                {onRequestEditKta && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onRequestEditKta();
                    }}
                    className="px-5 py-3 rounded-2xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white text-xs font-black shadow-md shadow-emerald-600/20 transition-all cursor-pointer"
                  >
                    Lengkapi Nomor KTA di Profil
                  </button>
                )}
                <button
                  type="button"
                  onClick={onClose}
                  className="px-5 py-3 rounded-2xl bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-bold transition-all cursor-pointer inline-flex items-center gap-1.5"
                >
                  <ArrowLeft size={14} /> Kembali ke Profil
                </button>
              </div>
            </div>
          ) : cardStatus === 'NONAKTIF' ? (
            <div className="p-6 sm:p-8 rounded-3xl bg-rose-50/70 border border-rose-200 text-center space-y-4">
              <div className="w-16 h-16 rounded-2xl bg-rose-100 text-rose-700 flex items-center justify-center mx-auto">
                <ShieldAlert size={32} />
              </div>
              <div className="space-y-1.5 max-w-md mx-auto">
                <h4 className="text-sm sm:text-base font-display font-black text-rose-950">
                  Status Kartu Anggota Nonaktif
                </h4>
                <p className="text-xs sm:text-sm font-medium text-rose-800 leading-relaxed">
                  {statusMessage || 'Kartu Anggota Digital Anda sedang dinonaktifkan oleh Admin. Silakan hubungi Admin Kwarwil HW Jawa Tengah.'}
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="px-5 py-3 rounded-2xl bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-bold transition-all cursor-pointer inline-flex items-center gap-1.5"
              >
                <ArrowLeft size={14} /> Kembali ke Profil
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-start">
              {/* Live 3:5 High-Resolution Digital Card Preview with Front/Back Switcher */}
              <div className="md:col-span-7 flex flex-col items-center gap-3">
                {/* Front / Back Segmented Switcher */}
                <div
                  className="w-full max-w-[320px] grid grid-cols-2 p-1 rounded-2xl bg-slate-100 border border-slate-200/80"
                  role="tablist"
                  aria-label="Sisi Kartu Anggota Digital"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={activeSide === 'front'}
                    onClick={() => setActiveSide('front')}
                    className={`py-2 px-3 rounded-xl text-xs font-extrabold transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                      activeSide === 'front'
                        ? 'bg-emerald-700 text-white shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <IdCard size={14} />
                    <span>Kartu Depan</span>
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={activeSide === 'back'}
                    onClick={() => setActiveSide('back')}
                    className={`py-2 px-3 rounded-xl text-xs font-extrabold transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                      activeSide === 'back'
                        ? 'bg-emerald-700 text-white shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <QrCode size={14} />
                    <span>Kartu Belakang</span>
                  </button>
                </div>

                {/* Card Preview Container (click to flip side) */}
                <button
                  type="button"
                  onClick={() => setActiveSide((prev) => (prev === 'front' ? 'back' : 'front'))}
                  title="Klik untuk membalik kartu (Depan / Belakang)"
                  className="group relative w-full max-w-[320px] rounded-[1.75rem] overflow-hidden shadow-2xl ring-1 ring-slate-900/10 bg-emerald-950 cursor-pointer transition-transform duration-200 hover:scale-[1.01] focus:outline-none focus:ring-2 focus:ring-emerald-600"
                >
                  {activePreviewUrl ? (
                    <img
                      src={activePreviewUrl}
                      alt={
                        activeSide === 'front'
                          ? `Kartu Anggota Digital Depan ${record?.memberName || ''}`
                          : `Kartu Anggota Digital Belakang QR ${record?.memberName || ''}`
                      }
                      className="w-full h-auto block select-none"
                    />
                  ) : (
                    <div className="aspect-[3/5] flex items-center justify-center text-white/70 text-xs font-bold">
                      Merender kartu...
                    </div>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => setActiveSide((prev) => (prev === 'front' ? 'back' : 'front'))}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-bold transition-colors cursor-pointer"
                >
                  <RotateCw size={13} />
                  <span>
                    {activeSide === 'front' ? 'Lihat Kartu Belakang (QR Code)' : 'Lihat Kartu Depan (Identitas & Foto)'}
                  </span>
                </button>
              </div>

              {/* Actions & Security Info */}
              <div className="md:col-span-5 space-y-4">
                <div className="p-4 rounded-2xl bg-emerald-50/70 border border-emerald-200/80 space-y-2">
                  <div className="flex items-center gap-2 text-emerald-900 font-black text-xs">
                    <ShieldCheck size={16} className="text-emerald-600 shrink-0" />
                    <span>Kartu Digital Terverifikasi</span>
                  </div>
                  <p className="text-[11px] text-emerald-800 leading-relaxed">
                    Nomor KTA <strong className="tabular-nums">{record?.ktaNumber}</strong> dilengkapi sisi depan (identitas &amp; foto resmi) dan sisi belakang (QR Code presensi kegiatan resmi HW Jawa Tengah).
                  </p>
                </div>

                {feedback && (
                  <div className="p-3 rounded-2xl bg-teal-50 border border-teal-200 text-teal-900 text-[11px] font-bold flex items-center gap-2">
                    <CheckCircle2 size={15} className="text-teal-600 shrink-0" />
                    <span>{feedback}</span>
                  </div>
                )}

                <div className="space-y-2.5">
                  <button
                    type="button"
                    disabled={exporting !== null || !record}
                    onClick={() => handleDownloadPng('front')}
                    className="w-full py-3.5 px-4 rounded-2xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 disabled:opacity-60 text-white text-xs font-black flex items-center justify-center gap-2 shadow-md shadow-emerald-600/20 transition-all cursor-pointer"
                  >
                    {exporting === 'png-front' ? <Loader2 size={16} className="animate-spin" /> : <Download size={16} />}
                    <span>Download PNG Kartu Depan</span>
                  </button>

                  <button
                    type="button"
                    disabled={exporting !== null || !record}
                    onClick={() => handleDownloadPng('back')}
                    className="w-full py-3.5 px-4 rounded-2xl bg-white hover:bg-emerald-50 border border-emerald-300 disabled:opacity-60 text-emerald-900 text-xs font-black flex items-center justify-center gap-2 transition-all cursor-pointer"
                  >
                    {exporting === 'png-back' ? <Loader2 size={16} className="animate-spin" /> : <QrCode size={16} className="text-emerald-700" />}
                    <span>Download PNG Kartu Belakang (QR)</span>
                  </button>

                  <button
                    type="button"
                    disabled={exporting !== null || !record}
                    onClick={handleDownloadPdf}
                    className="w-full py-3.5 px-4 rounded-2xl bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-xs font-black flex items-center justify-center gap-2 shadow-sm transition-all cursor-pointer"
                  >
                    {exporting === 'pdf' ? <Loader2 size={16} className="animate-spin" /> : <FileText size={16} />}
                    <span>Download PDF Siap Cetak (2 Sisi)</span>
                  </button>

                  <button
                    type="button"
                    onClick={onClose}
                    className="w-full py-3 px-4 rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold flex items-center justify-center gap-2 transition-all cursor-pointer"
                  >
                    <ArrowLeft size={15} />
                    <span>Kembali ke Profil</span>
                  </button>
                </div>

                <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/70 space-y-1">
                  <p className="text-[10px] font-black uppercase tracking-wider text-slate-400">Keamanan QR</p>
                  <p className="text-[11px] text-slate-600 leading-relaxed">
                    QR Code pada kartu belakang menggunakan token acak terenkripsi tanpa menyimpan password atau email pribadi. Jangan bagikan tangkapan layar QR ke pihak tidak berwenang.
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );

  return createPortal(modal, document.body);
};
