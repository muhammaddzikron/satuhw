import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  Building2,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  Disc3,
  FileText,
  Guitar,
  Headphones,
  HeartHandshake,
  History,
  IdCard,
  Info,
  Loader2,
  LogIn,
  Mail,
  MessageCircle,
  MessageSquareText,
  Mic,
  Mic2,
  Music,
  Phone,
  Plus,
  RefreshCw,
  Send,
  Sparkles,
  User as UserIcon,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { useAuthStore } from '../store/useAuthStore';
import { sheetsService } from '../services/sheetsService';
import { DEFAULT_MEDKOM_WA } from '../utils/roleUpgradeConfig';
import {
  buildSongOrderMedkomWaUrl,
  formatRupiah,
  formatSongDateOnly,
  formatSongDateTime,
  SONG_DONATION_CUSTOM_MIN,
  SONG_DONATION_PRESETS,
  SONG_FIELD_LIMITS,
  SONG_GENRE_OPTIONS,
  SONG_ORDER_STATUS_META,
  SONG_PAYMENT_STATUS_META,
  SongGenre,
  SongRequestRecord,
  VOCALIST_TYPE_OPTIONS,
  VocalistType,
} from '../types/songRequest';
import {
  resolveMemberIdentity,
  SONG_REQUESTS_SYNC_CHANNEL,
  songRequestService,
} from '../services/songRequestService';
import { DonationBankCard } from '../components/songRequests/DonationBankCard';

const GENRE_ICONS: Record<SongGenre, React.ElementType> = {
  'Pop Rock': Guitar,
  'Pop Slow': Disc3,
  'Lagu Anak': Sparkles,
};

const VOCALIST_ICONS: Record<VocalistType, React.ElementType> = {
  Perempuan: Mic,
  'Laki-laki': Mic2,
  Duet: Users,
};

export default function PesanLaguPage() {
  const { user, isAuthenticated } = useAuthStore();
  const identity = useMemo(() => resolveMemberIdentity(user), [user]);

  const [activeTab, setActiveTab] = useState<'form' | 'history'>('form');
  const [selectedGenre, setSelectedGenre] = useState<SongGenre | ''>('');
  const [selectedVocalist, setSelectedVocalist] = useState<VocalistType | ''>('');
  const [songTitle, setSongTitle] = useState('');
  const [songDescription, setSongDescription] = useState('');
  const [additionalNotes, setAdditionalNotes] = useState('');
  const [donationOption, setDonationOption] = useState<'100000' | '200000' | 'custom'>('100000');
  const [customDonationStr, setCustomDonationStr] = useState('');
  const [medkomWaNumber, setMedkomWaNumber] = useState<string>(() => {
    try {
      const saved = window.localStorage.getItem('hw_settings');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed?.waConfirmation) return String(parsed.waConfirmation);
      }
    } catch {
      // ignore storage errors
    }
    return DEFAULT_MEDKOM_WA;
  });

  const [formError, setFormError] = useState<string | null>(null);
  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submittedOrder, setSubmittedOrder] = useState<SongRequestRecord | null>(null);

  const [historyList, setHistoryList] = useState<SongRequestRecord[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [detailOrder, setDetailOrder] = useState<SongRequestRecord | null>(null);

  const [toast, setToast] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const selectedDonationAmount = useMemo<number | null>(() => {
    if (donationOption === '100000') return 100_000;
    if (donationOption === '200000') return 200_000;
    const digits = customDonationStr.replace(/[^\d]/g, '');
    if (!digits) return null;
    const num = Math.round(Number(digits));
    return Number.isFinite(num) && num > 0 ? num : null;
  }, [donationOption, customDonationStr]);

  useEffect(() => {
    let active = true;
    sheetsService
      .getSettings()
      .then((res: any) => {
        if (!active) return;
        const wa = res?.waConfirmation || res?.settings?.waConfirmation;
        if (wa && String(wa).replace(/[^\d]/g, '').length >= 8) {
          setMedkomWaNumber(String(wa));
        }
      })
      .catch(() => {
        // keep default/cached Medkom WA
      });
    return () => {
      active = false;
    };
  }, []);

  const showToast = useCallback((type: 'success' | 'error', message: string) => {
    setToast({ type, message });
    window.setTimeout(() => {
      setToast((curr) => (curr?.message === message ? null : curr));
    }, 3500);
  }, []);

  const loadMyOrders = useCallback(async () => {
    if (!identity.userId) return;
    setLoadingHistory(true);
    setHistoryError(null);
    try {
      const records = await songRequestService.listMemberSongRequests(identity.userId);
      setHistoryList(records);
    } catch (err: any) {
      setHistoryError(err?.message || 'Gagal memuat riwayat pesanan lagu.');
    } finally {
      setLoadingHistory(false);
    }
  }, [identity.userId]);

  useEffect(() => {
    if (!isAuthenticated || !identity.userId) return;
    loadMyOrders();

    const handleSync = () => {
      loadMyOrders();
    };
    window.addEventListener(SONG_REQUESTS_SYNC_CHANNEL, handleSync);

    const intervalId = window.setInterval(() => {
      if (typeof document === 'undefined' || document.visibilityState === 'visible') {
        loadMyOrders();
      }
    }, 20000);

    return () => {
      window.removeEventListener(SONG_REQUESTS_SYNC_CHANNEL, handleSync);
      window.clearInterval(intervalId);
    };
  }, [isAuthenticated, identity.userId, loadMyOrders]);

  const handleOpenConfirmation = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!selectedGenre) {
      setFormError('Silakan pilih salah satu jenis lagu terlebih dahulu.');
      return;
    }
    if (!selectedVocalist) {
      setFormError('Silakan pilih salah satu jenis vokalis terlebih dahulu.');
      return;
    }
    if (
      !selectedDonationAmount ||
      selectedDonationAmount < SONG_DONATION_CUSTOM_MIN ||
      selectedDonationAmount > SONG_FIELD_LIMITS.DONATION_AMOUNT_MAX
    ) {
      setFormError(
        donationOption === 'custom'
          ? `Silakan isi nominal donasi custom minimal ${formatRupiah(SONG_DONATION_CUSTOM_MIN)}.`
          : 'Silakan tentukan jumlah donasi terlebih dahulu.'
      );
      return;
    }
    setShowConfirmModal(true);
  };

  const handleConfirmSubmit = async () => {
    if (!selectedGenre || !selectedVocalist || !selectedDonationAmount || submitting) return;
    setSubmitting(true);
    setFormError(null);

    try {
      const created = await songRequestService.createSongRequest(
        {
          song_genre: selectedGenre,
          vocalist_type: selectedVocalist,
          song_title: songTitle,
          song_description: songDescription,
          additional_notes: additionalNotes,
          donation_amount: selectedDonationAmount,
        },
        user
      );
      setSubmittedOrder(created);
      setHistoryList((prev) => [created, ...prev.filter((item) => item.id !== created.id)]);
      setShowConfirmModal(false);
      setSelectedGenre('');
      setSelectedVocalist('');
      setSongTitle('');
      setSongDescription('');
      setAdditionalNotes('');
      setDonationOption('100000');
      setCustomDonationStr('');
      showToast('success', `Pesanan lagu ${created.order_number} berhasil dikirim!`);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err: any) {
      setShowConfirmModal(false);
      setFormError(err?.message || 'Gagal mengirim pesanan lagu. Silakan coba kembali.');
      showToast('error', err?.message || 'Gagal mengirim pesanan lagu.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleStartNewOrder = () => {
    setSubmittedOrder(null);
    setFormError(null);
    setActiveTab('form');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  if (!isAuthenticated || !user) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-10 sm:py-14">
        <div className="bg-white rounded-3xl border border-emerald-200/80 shadow-sm p-6 sm:p-10 text-center space-y-5">
          <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-emerald-600 to-teal-700 text-white mx-auto flex items-center justify-center shadow-md">
            <Headphones size={30} />
          </div>
          <div className="space-y-2 max-w-md mx-auto">
            <h1 className="text-xl sm:text-2xl font-display font-bold text-slate-900">
              Layanan Pesan Lagu Hizbul Wathan
            </h1>
            <p className="text-sm text-slate-600 leading-relaxed">
              Silakan masuk menggunakan akun anggota SATU HW Anda terlebih dahulu untuk membuat
              pesanan lagu dan memantau riwayat pengerjaannya.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <Link
              to="/login"
              className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-2xl bg-gradient-to-r from-emerald-700 to-teal-700 hover:from-emerald-800 hover:to-teal-800 text-white text-sm font-bold shadow-sm transition-all"
            >
              <LogIn size={16} />
              <span>Masuk Akun Anggota</span>
            </Link>
            <Link
              to="/"
              className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-sm font-semibold transition-colors"
            >
              <ArrowLeft size={16} />
              <span>Kembali ke Beranda</span>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-5 sm:py-8 pb-24 space-y-6">
      {/* Toast Notification */}
      {toast && (
        <div
          className={`fixed bottom-20 sm:bottom-6 right-4 sm:right-6 z-50 max-w-sm rounded-2xl px-4 py-3 shadow-lg border text-xs sm:text-sm font-semibold flex items-center gap-2.5 ${
            toast.type === 'success'
              ? 'bg-emerald-900 text-white border-emerald-700'
              : 'bg-rose-900 text-white border-rose-700'
          }`}
        >
          {toast.type === 'success' ? (
            <CheckCircle2 size={17} className="text-emerald-300 shrink-0" />
          ) : (
            <Info size={17} className="text-rose-300 shrink-0" />
          )}
          <span>{toast.message}</span>
        </div>
      )}

      {/* Hero Header */}
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-slate-950 via-emerald-950 to-teal-950 border border-emerald-700/30 p-5 sm:p-7 text-white shadow-md">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-[1.5px] bg-gradient-to-r from-transparent via-amber-300/70 to-transparent"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-20 -right-14 w-64 h-64 rounded-full bg-amber-300/12 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-24 -left-12 w-64 h-64 rounded-full bg-emerald-400/18 blur-3xl"
        />

        <div className="relative flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-2.5 min-w-0">
            <Link
              to="/"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-200 hover:text-amber-200 transition-colors"
            >
              <ArrowLeft size={14} />
              <span>Kembali ke Dasbor Anggota</span>
            </Link>
            <div className="flex items-center gap-3.5">
              <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-amber-400 to-emerald-500 text-slate-950 flex items-center justify-center shadow-md shrink-0">
                <Headphones size={24} />
              </div>
              <div className="min-w-0">
                <h1 className="text-xl sm:text-2xl font-display font-extrabold tracking-tight text-white">
                  Pesan Lagu Hizbul Wathan
                </h1>
                <p className="text-xs sm:text-sm text-emerald-100/85 mt-0.5 leading-relaxed">
                  Ajukan pembuatan lagu khusus untuk Qabilah, Kwarda, atau kegiatan kepanduan Anda.
                </p>
              </div>
            </div>
          </div>

          {/* Tab Switcher */}
          <div className="flex items-center gap-2 bg-white/10 border border-white/15 p-1.5 rounded-2xl self-start sm:self-center shrink-0">
            <button
              type="button"
              onClick={() => setActiveTab('form')}
              className={`min-h-[38px] px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 transition-all cursor-pointer ${
                activeTab === 'form'
                  ? 'bg-white text-emerald-950 shadow-xs'
                  : 'text-emerald-100 hover:bg-white/10'
              }`}
            >
              <Music size={14} />
              <span>Pesan Lagu</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('history')}
              className={`min-h-[38px] px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 transition-all cursor-pointer ${
                activeTab === 'history'
                  ? 'bg-white text-emerald-950 shadow-xs'
                  : 'text-emerald-100 hover:bg-white/10'
              }`}
            >
              <History size={14} />
              <span>Riwayat Saya</span>
              {historyList.length > 0 && (
                <span
                  className={`px-1.5 py-0.5 rounded-md text-[10px] font-extrabold ${
                    activeTab === 'history'
                      ? 'bg-emerald-100 text-emerald-800'
                      : 'bg-amber-400/25 text-amber-200'
                  }`}
                >
                  {historyList.length}
                </span>
              )}
            </button>
          </div>
        </div>
      </section>

      {/* TAB 1: FORM OR POST-SUBMIT CONFIRMATION */}
      {activeTab === 'form' && (
        <>
          {submittedOrder ? (
            /* POST-SUBMIT CONFIRMATION + DYNAMIC DONATION BANK INFO */
            <section className="space-y-5">
              <div className="bg-white rounded-3xl border border-emerald-200 shadow-xs p-5 sm:p-7 space-y-6">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-slate-100">
                  <div className="flex items-start gap-3.5">
                    <div className="w-12 h-12 rounded-2xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                      <CheckCircle2 size={26} />
                    </div>
                    <div className="space-y-1">
                      <span className="inline-block text-[11px] font-bold uppercase tracking-wider text-emerald-700">
                        Pesanan Berhasil Dikirim
                      </span>
                      <h2 className="text-lg sm:text-xl font-display font-bold text-slate-900">
                        Terima Kasih, Pesanan Lagu Anda Telah Tercatat
                      </h2>
                      <p className="text-xs sm:text-sm text-slate-600">
                        Nomor Pesanan:{' '}
                        <span className="font-mono font-bold text-emerald-900">
                          {submittedOrder.order_number}
                        </span>{' '}
                        · {formatSongDateTime(submittedOrder.created_at)}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Rekapan Donasi & Pesanan */}
                <div className="rounded-2xl border border-emerald-200 bg-gradient-to-br from-emerald-50/90 via-white to-amber-50/40 p-4 sm:p-5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-emerald-100">
                    <div className="flex items-center gap-2">
                      <HeartHandshake size={18} className="text-emerald-700" />
                      <h3 className="text-sm font-display font-extrabold text-emerald-950">
                        Rekapan Donasi &amp; Pesanan Lagu
                      </h3>
                    </div>
                    <span className="font-mono text-xs font-bold text-emerald-900 bg-white border border-emerald-200 px-2.5 py-0.5 rounded-lg">
                      {submittedOrder.order_number}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                    <div className="rounded-xl bg-white border border-slate-200/80 p-3">
                      <p className="text-[11px] font-semibold text-slate-500">Jenis Lagu</p>
                      <p className="text-sm font-bold text-slate-900 mt-0.5">{submittedOrder.song_genre}</p>
                    </div>
                    <div className="rounded-xl bg-white border border-slate-200/80 p-3">
                      <p className="text-[11px] font-semibold text-slate-500">Pilihan Vokalis</p>
                      <p className="text-sm font-bold text-slate-900 mt-0.5">{submittedOrder.vocalist_type}</p>
                    </div>
                    <div className="rounded-xl bg-white border border-slate-200/80 p-3">
                      <p className="text-[11px] font-semibold text-slate-500">Judul / Tema</p>
                      <p className="text-sm font-bold text-slate-900 mt-0.5 truncate">
                        {submittedOrder.song_title || 'Belum ditentukan'}
                      </p>
                    </div>
                    <div className="rounded-xl bg-emerald-700 text-white p-3 shadow-2xs">
                      <p className="text-[11px] font-semibold text-emerald-100">Jumlah Donasi</p>
                      <p className="text-sm sm:text-base font-display font-extrabold text-amber-300 mt-0.5 tabular-nums">
                        {formatRupiah(submittedOrder.donation_amount)}
                      </p>
                    </div>
                  </div>

                  <a
                    href={buildSongOrderMedkomWaUrl(submittedOrder, medkomWaNumber)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full min-h-[46px] px-5 py-3 rounded-xl bg-gradient-to-r from-emerald-600 to-green-600 hover:from-emerald-700 hover:to-green-700 text-white text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-2 shadow-sm transition-all"
                  >
                    <MessageCircle size={18} />
                    <span>Konfirmasi ke WhatsApp Medkom HW Jateng</span>
                  </a>
                </div>

                {/* Dynamic Bank Account Snapshot (Only shown AFTER order submission) */}
                <DonationBankCard
                  data={{
                    available: submittedOrder.donation_available_snapshot,
                    bank_name: submittedOrder.bank_name_snapshot,
                    account_number: submittedOrder.account_number_snapshot,
                    account_holder: submittedOrder.account_holder_snapshot,
                    donation_amount: submittedOrder.donation_amount,
                    payment_instruction: submittedOrder.payment_instruction_snapshot,
                    order_number: submittedOrder.order_number,
                  }}
                  onCopied={() => showToast('success', 'Nomor rekening berhasil disalin!')}
                />

                {/* Post-Submit Actions */}
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-end gap-3 pt-2">
                  <button
                    type="button"
                    onClick={handleStartNewOrder}
                    className="min-h-[44px] px-5 py-2.5 rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                  >
                    <Plus size={16} />
                    <span>Buat Pesanan Lagu Baru</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab('history');
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                    className="min-h-[44px] px-6 py-2.5 rounded-2xl bg-gradient-to-r from-emerald-700 to-teal-700 hover:from-emerald-800 hover:to-teal-800 text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 shadow-sm transition-all cursor-pointer"
                  >
                    <History size={16} />
                    <span>Lihat Riwayat Pesanan Saya</span>
                  </button>
                </div>
              </div>
            </section>
          ) : (
            /* SONG ORDER FORM */
            <form onSubmit={handleOpenConfirmation} className="space-y-5">
              {formError && (
                <div className="rounded-2xl bg-rose-50 border border-rose-200 px-4 py-3 text-xs sm:text-sm font-semibold text-rose-800 flex items-center gap-2.5">
                  <Info size={16} className="shrink-0 text-rose-600" />
                  <span>{formError}</span>
                </div>
              )}

              {/* A. Informasi Pemesan (Auto-filled from Logged-In Profile) */}
              <div className="bg-white rounded-3xl border border-emerald-200/80 shadow-xs overflow-hidden">
                <div className="px-5 py-4 bg-gradient-to-r from-emerald-50 via-teal-50/70 to-white border-b border-emerald-100 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-xl bg-emerald-700 text-white flex items-center justify-center shrink-0">
                      <UserIcon size={17} />
                    </div>
                    <div>
                      <h2 className="text-sm sm:text-base font-display font-bold text-slate-900">
                        A. Informasi Pemesan
                      </h2>
                      <p className="text-xs text-slate-600">
                        Terisi otomatis dari profil akun anggota yang sedang aktif.
                      </p>
                    </div>
                  </div>
                  <Link
                    to="/profile"
                    className="text-xs font-semibold text-emerald-700 hover:text-emerald-900 hover:underline underline-offset-2"
                  >
                    Perbarui Profil
                  </Link>
                </div>

                <div className="p-5 grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div className="rounded-2xl bg-slate-50/90 border border-slate-200/80 p-3.5 flex items-start gap-3">
                    <UserIcon size={16} className="text-emerald-700 shrink-0 mt-0.5" />
                    <div className="min-w-0">
                      <p className="text-[11px] font-semibold text-slate-500">Nama Lengkap</p>
                      <p className="text-sm font-bold text-slate-900 truncate">{identity.memberName || '-'}</p>
                    </div>
                  </div>

                  <div className="rounded-2xl bg-slate-50/90 border border-slate-200/80 p-3.5 flex items-start gap-3">
                    <IdCard size={16} className="text-emerald-700 shrink-0 mt-0.5" />
                    <div className="min-w-0">
                      <p className="text-[11px] font-semibold text-slate-500">Nomor KTA HW</p>
                      <p className="text-sm font-mono font-bold text-slate-900 truncate">
                        {identity.memberNumber || 'Belum diisi'}
                      </p>
                    </div>
                  </div>

                  <div className="rounded-2xl bg-slate-50/90 border border-slate-200/80 p-3.5 flex items-start gap-3">
                    <Building2 size={16} className="text-emerald-700 shrink-0 mt-0.5" />
                    <div className="min-w-0">
                      <p className="text-[11px] font-semibold text-slate-500">Asal Kwarda / Qabilah</p>
                      <p className="text-sm font-bold text-slate-900 truncate">{identity.kwardaQabilah}</p>
                    </div>
                  </div>

                  <div className="rounded-2xl bg-slate-50/90 border border-slate-200/80 p-3.5 flex items-start gap-3">
                    <Mail size={16} className="text-emerald-700 shrink-0 mt-0.5" />
                    <div className="min-w-0 space-y-0.5">
                      <p className="text-[11px] font-semibold text-slate-500">Email &amp; Kontak</p>
                      <p className="text-xs sm:text-sm font-semibold text-slate-900 truncate">
                        {identity.memberEmail || '-'}
                      </p>
                      {identity.memberPhone && (
                        <p className="text-xs font-mono text-slate-600 flex items-center gap-1">
                          <Phone size={11} className="text-emerald-600" />
                          {identity.memberPhone}
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              {/* B. Pilihan Jenis Lagu */}
              <div className="bg-white rounded-3xl border border-slate-200/90 shadow-xs overflow-hidden">
                <div className="px-5 py-4 bg-gradient-to-r from-amber-50/70 via-white to-emerald-50/50 border-b border-slate-100 flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-amber-500 text-white flex items-center justify-center shrink-0">
                    <Music size={17} />
                  </div>
                  <div>
                    <h2 className="text-sm sm:text-base font-display font-bold text-slate-900">
                      B. Pilihan Jenis Lagu <span className="text-rose-600">*</span>
                    </h2>
                    <p className="text-xs text-slate-600">
                      Pilih satu genre lagu yang sesuai dengan kebutuhan kegiatan Anda.
                    </p>
                  </div>
                </div>

                <div className="p-5 grid grid-cols-1 md:grid-cols-3 gap-3.5" role="radiogroup" aria-label="Pilihan Jenis Lagu">
                  {SONG_GENRE_OPTIONS.map((opt) => {
                    const Icon = GENRE_ICONS[opt.value];
                    const isSelected = selectedGenre === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        role="radio"
                        aria-checked={isSelected}
                        onClick={() => {
                          setSelectedGenre(opt.value);
                          setFormError(null);
                        }}
                        className={`text-left rounded-2xl p-4 border-2 transition-all cursor-pointer flex flex-col justify-between gap-3 ${
                          isSelected
                            ? 'border-emerald-600 bg-emerald-50/80 shadow-sm ring-2 ring-emerald-500/15'
                            : 'border-slate-200 bg-white hover:border-emerald-300 hover:bg-slate-50/60'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div
                            className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 transition-colors ${
                              isSelected
                                ? 'bg-emerald-700 text-white'
                                : 'bg-slate-100 text-slate-600'
                            }`}
                          >
                            <Icon size={19} />
                          </div>
                          <div
                            className={`w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 ${
                              isSelected
                                ? 'border-emerald-600 bg-emerald-600 text-white'
                                : 'border-slate-300 bg-white'
                            }`}
                          >
                            {isSelected && <Check size={12} strokeWidth={3} />}
                          </div>
                        </div>
                        <div className="space-y-1">
                          <p className="text-sm font-display font-bold text-slate-900">{opt.title}</p>
                          <p className="text-xs font-semibold text-emerald-800">{opt.subtitle}</p>
                          <p className="text-[11px] text-slate-600 leading-relaxed pt-0.5">{opt.hint}</p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* C. Pilihan Vokalis */}
              <div className="bg-white rounded-3xl border border-slate-200/90 shadow-xs overflow-hidden">
                <div className="px-5 py-4 bg-gradient-to-r from-sky-50/70 via-white to-teal-50/50 border-b border-slate-100 flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-teal-700 text-white flex items-center justify-center shrink-0">
                    <Mic2 size={17} />
                  </div>
                  <div>
                    <h2 className="text-sm sm:text-base font-display font-bold text-slate-900">
                      C. Pilihan Vokalis <span className="text-rose-600">*</span>
                    </h2>
                    <p className="text-xs text-slate-600">
                      Pilih satu karakter vokalis untuk membawakan lagu pesanan Anda.
                    </p>
                  </div>
                </div>

                <div className="p-5 grid grid-cols-1 sm:grid-cols-3 gap-3.5" role="radiogroup" aria-label="Pilihan Vokalis">
                  {VOCALIST_TYPE_OPTIONS.map((opt) => {
                    const Icon = VOCALIST_ICONS[opt.value];
                    const isSelected = selectedVocalist === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        role="radio"
                        aria-checked={isSelected}
                        onClick={() => {
                          setSelectedVocalist(opt.value);
                          setFormError(null);
                        }}
                        className={`text-left rounded-2xl p-4 border-2 transition-all cursor-pointer flex items-start gap-3 ${
                          isSelected
                            ? 'border-teal-600 bg-teal-50/80 shadow-sm ring-2 ring-teal-500/15'
                            : 'border-slate-200 bg-white hover:border-teal-300 hover:bg-slate-50/60'
                        }`}
                      >
                        <div
                          className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                            isSelected ? 'bg-teal-700 text-white' : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          <Icon size={18} />
                        </div>
                        <div className="min-w-0 flex-1 space-y-0.5">
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-sm font-display font-bold text-slate-900">{opt.title}</p>
                            <div
                              className={`w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 ${
                                isSelected
                                  ? 'border-teal-600 bg-teal-600 text-white'
                                  : 'border-slate-300 bg-white'
                              }`}
                            >
                              {isSelected && <Check size={12} strokeWidth={3} />}
                            </div>
                          </div>
                          <p className="text-xs text-slate-600 leading-relaxed">{opt.subtitle}</p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* D. Detail Permintaan Lagu (Opsional) */}
              <div className="bg-white rounded-3xl border border-slate-200/90 shadow-xs overflow-hidden">
                <div className="px-5 py-4 bg-gradient-to-r from-slate-50 via-white to-emerald-50/40 border-b border-slate-100 flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-slate-800 text-white flex items-center justify-center shrink-0">
                    <FileText size={17} />
                  </div>
                  <div>
                    <h2 className="text-sm sm:text-base font-display font-bold text-slate-900">
                      D. Detail Permintaan Lagu <span className="text-xs font-medium text-slate-500">(Opsional)</span>
                    </h2>
                    <p className="text-xs text-slate-600">
                      Ceritakan singkat tema, suasana, pesan dakwah, atau nama Qabilah/Kwarda yang ingin dimasukkan ke lirik.
                    </p>
                  </div>
                </div>

                <div className="p-5 space-y-4">
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <label htmlFor="song-title" className="text-xs font-bold text-slate-800">
                        Judul atau Tema Lagu yang Diinginkan
                      </label>
                      <span className="text-[11px] text-slate-400 font-mono">
                        {songTitle.length}/{SONG_FIELD_LIMITS.TITLE_MAX}
                      </span>
                    </div>
                    <input
                      id="song-title"
                      type="text"
                      maxLength={SONG_FIELD_LIMITS.TITLE_MAX}
                      placeholder="Contoh: Mars Qabilah Ahmad Dahlan, Langkah Pandu Muda, atau Sahabat Sejati HW"
                      value={songTitle}
                      onChange={(e) => setSongTitle(e.target.value)}
                      className="w-full rounded-xl bg-slate-50/80 border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 outline-none transition-all"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <label htmlFor="song-description" className="text-xs font-bold text-slate-800">
                        Deskripsi Konsep Lagu
                      </label>
                      <span className="text-[11px] text-slate-400 font-mono">
                        {songDescription.length}/{SONG_FIELD_LIMITS.DESCRIPTION_MAX}
                      </span>
                    </div>
                    <textarea
                      id="song-description"
                      rows={4}
                      maxLength={SONG_FIELD_LIMITS.DESCRIPTION_MAX}
                      placeholder="Contoh: Lagu bertema semangat berkemah dan persaudaraan pandu HW di Kwarda kami, tempo sedang ke cepat, lirik ceria dan mudah dihafal peserta didik."
                      value={songDescription}
                      onChange={(e) => setSongDescription(e.target.value)}
                      className="w-full rounded-xl bg-slate-50/80 border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 outline-none transition-all resize-y"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <label htmlFor="song-notes" className="text-xs font-bold text-slate-800">
                        Pesan atau Catatan Tambahan
                      </label>
                      <span className="text-[11px] text-slate-400 font-mono">
                        {additionalNotes.length}/{SONG_FIELD_LIMITS.NOTES_MAX}
                      </span>
                    </div>
                    <textarea
                      id="song-notes"
                      rows={2}
                      maxLength={SONG_FIELD_LIMITS.NOTES_MAX}
                      placeholder="Contoh: Mohon sebutkan nama sekolah/Qabilah di bagian reff, atau target dipakai pada acara Milad HW bulan depan."
                      value={additionalNotes}
                      onChange={(e) => setAdditionalNotes(e.target.value)}
                      className="w-full rounded-xl bg-slate-50/80 border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 outline-none transition-all resize-y"
                    />
                  </div>
                </div>
              </div>

              {/* E. Pilihan Jumlah Donasi */}
              <div className="bg-white rounded-3xl border border-amber-200/90 shadow-xs overflow-hidden">
                <div className="px-5 py-4 bg-gradient-to-r from-amber-50 via-emerald-50/50 to-white border-b border-amber-100 flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-amber-500 to-emerald-700 text-white flex items-center justify-center shrink-0">
                    <Wallet size={17} />
                  </div>
                  <div>
                    <h2 className="text-sm sm:text-base font-display font-bold text-slate-900">
                      E. Pilihan Jumlah Donasi <span className="text-rose-600">*</span>
                    </h2>
                    <p className="text-xs text-slate-600">
                      Tentukan dukungan donasi produksi lagu sebelum mengirim pesanan. Saran mulai Rp 100.000, Rp 200.000, atau nominal custom.
                    </p>
                  </div>
                </div>

                <div className="p-5 space-y-4">
                  <div
                    className="grid grid-cols-1 sm:grid-cols-3 gap-3.5"
                    role="radiogroup"
                    aria-label="Pilihan Jumlah Donasi"
                  >
                    {SONG_DONATION_PRESETS.map((amount) => {
                      const val = String(amount) as '100000' | '200000';
                      const isSelected = donationOption === val;
                      const subtitle =
                        amount === 100_000
                          ? 'Saran mulai produksi lagu'
                          : 'Saran dukungan optimal produksi';
                      return (
                        <button
                          key={val}
                          type="button"
                          role="radio"
                          aria-checked={isSelected}
                          onClick={() => {
                            setDonationOption(val);
                            setFormError(null);
                          }}
                          className={`text-left rounded-2xl p-4 border-2 transition-all cursor-pointer flex flex-col justify-between gap-2 ${
                            isSelected
                              ? 'border-emerald-600 bg-emerald-50/90 shadow-sm ring-2 ring-emerald-500/15'
                              : 'border-slate-200 bg-white hover:border-emerald-300 hover:bg-slate-50/60'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[11px] font-bold uppercase tracking-wide text-amber-700">
                              {amount === 100_000 ? 'Saran Mulai' : 'Saran Dukungan'}
                            </span>
                            <div
                              className={`w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 ${
                                isSelected
                                  ? 'border-emerald-600 bg-emerald-600 text-white'
                                  : 'border-slate-300 bg-white'
                              }`}
                            >
                              {isSelected && <Check size={12} strokeWidth={3} />}
                            </div>
                          </div>
                          <div>
                            <p className="text-base sm:text-lg font-display font-extrabold text-emerald-950 tabular-nums">
                              {formatRupiah(amount)}
                            </p>
                            <p className="text-[11px] text-slate-600 mt-0.5">{subtitle}</p>
                          </div>
                        </button>
                      );
                    })}

                    <button
                      type="button"
                      role="radio"
                      aria-checked={donationOption === 'custom'}
                      onClick={() => {
                        setDonationOption('custom');
                        setFormError(null);
                      }}
                      className={`text-left rounded-2xl p-4 border-2 transition-all cursor-pointer flex flex-col justify-between gap-2 ${
                        donationOption === 'custom'
                          ? 'border-amber-500 bg-amber-50/80 shadow-sm ring-2 ring-amber-400/20'
                          : 'border-slate-200 bg-white hover:border-amber-300 hover:bg-slate-50/60'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-bold uppercase tracking-wide text-slate-600">
                          Nominal Bebas
                        </span>
                        <div
                          className={`w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 ${
                            donationOption === 'custom'
                              ? 'border-amber-500 bg-amber-500 text-white'
                              : 'border-slate-300 bg-white'
                          }`}
                        >
                          {donationOption === 'custom' && <Check size={12} strokeWidth={3} />}
                        </div>
                      </div>
                      <div>
                        <p className="text-base sm:text-lg font-display font-extrabold text-slate-900">
                          Custom
                        </p>
                        <p className="text-[11px] text-slate-600 mt-0.5">
                          Masukkan nominal donasi sesuai pilihan Anda
                        </p>
                      </div>
                    </button>
                  </div>

                  {donationOption === 'custom' && (
                    <div className="rounded-2xl bg-amber-50/60 border border-amber-200 p-4 space-y-2">
                      <label htmlFor="custom-donation" className="text-xs font-bold text-slate-800 block">
                        Masukkan Nominal Donasi Custom (Rp) <span className="text-rose-600">*</span>
                      </label>
                      <div className="relative">
                        <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-500">
                          Rp
                        </span>
                        <input
                          id="custom-donation"
                          type="text"
                          inputMode="numeric"
                          placeholder="Contoh: 150000"
                          value={customDonationStr}
                          onChange={(e) => {
                            setCustomDonationStr(e.target.value.replace(/[^\d]/g, '').slice(0, 10));
                            setFormError(null);
                          }}
                          className="w-full rounded-xl bg-white border border-amber-300 pl-10 pr-4 py-2.5 text-sm font-mono font-bold text-slate-900 focus:border-emerald-600 focus:ring-2 focus:ring-emerald-500/20 outline-none"
                        />
                      </div>
                      <p className="text-[11px] text-slate-600">
                        Minimal {formatRupiah(SONG_DONATION_CUSTOM_MIN)} · Terbaca:{' '}
                        <strong className="text-emerald-800">
                          {selectedDonationAmount ? formatRupiah(selectedDonationAmount) : '-'}
                        </strong>
                      </p>
                    </div>
                  )}

                  <div className="rounded-xl bg-emerald-50/80 border border-emerald-200/80 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="text-emerald-950 font-medium inline-flex items-center gap-1.5">
                      <HeartHandshake size={14} className="text-emerald-700 shrink-0" />
                      Jumlah donasi yang akan dicatat &amp; dikonfirmasi ke WhatsApp Medkom HW Jateng:
                    </span>
                    <span className="font-display font-extrabold text-emerald-900 tabular-nums">
                      {selectedDonationAmount ? formatRupiah(selectedDonationAmount) : 'Belum diisi'}
                    </span>
                  </div>
                </div>
              </div>

              {/* F. Submit Bar */}
              <div className="bg-white rounded-3xl border border-emerald-200/80 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-xs">
                <div className="text-xs text-slate-600 space-y-0.5">
                  <p className="font-bold text-slate-800">Siap melanjutkan pesanan lagu?</p>
                  <p>
                    Setelah kirim, rekapan donasi dan tombol konfirmasi ke WhatsApp Medkom HW Jateng akan langsung tampil.
                  </p>
                </div>
                <button
                  type="submit"
                  className="min-h-[48px] px-7 py-3 rounded-2xl bg-gradient-to-r from-emerald-700 via-teal-700 to-emerald-800 hover:from-emerald-800 hover:to-teal-800 text-white text-sm font-extrabold tracking-wide shadow-sm transition-all inline-flex items-center justify-center gap-2 cursor-pointer shrink-0"
                >
                  <Send size={16} />
                  <span>KIRIM PESANAN LAGU</span>
                </button>
              </div>
            </form>
          )}
        </>
      )}

      {/* TAB 2: RIWAYAT PESANAN SAYA */}
      {activeTab === 'history' && (
        <section className="space-y-4">
          <div className="bg-white rounded-3xl border border-slate-200/90 p-5 shadow-xs flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base sm:text-lg font-display font-bold text-slate-900">
                Riwayat Pesanan Lagu Saya
              </h2>
              <p className="text-xs text-slate-600">
                Pantau status donasi, progres produksi lagu, dan catatan dari Admin SATU HW.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={loadMyOrders}
                disabled={loadingHistory}
                className="min-h-[38px] px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
              >
                <RefreshCw size={14} className={loadingHistory ? 'animate-spin' : ''} />
                <span>Muat Ulang</span>
              </button>
              <button
                type="button"
                onClick={handleStartNewOrder}
                className="min-h-[38px] px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <Plus size={14} />
                <span>Pesan Baru</span>
              </button>
            </div>
          </div>

          {historyError && (
            <div className="rounded-2xl bg-rose-50 border border-rose-200 px-4 py-3 text-xs font-semibold text-rose-800">
              {historyError}
            </div>
          )}

          {loadingHistory && historyList.length === 0 ? (
            <div className="bg-white rounded-3xl border border-slate-200 p-10 text-center space-y-2">
              <Loader2 size={24} className="animate-spin text-emerald-700 mx-auto" />
              <p className="text-xs font-medium text-slate-500">Memuat riwayat pesanan lagu Anda...</p>
            </div>
          ) : historyList.length === 0 ? (
            <div className="bg-white rounded-3xl border border-slate-200 p-10 text-center space-y-4">
              <div className="w-14 h-14 rounded-2xl bg-emerald-50 text-emerald-700 mx-auto flex items-center justify-center">
                <Headphones size={26} />
              </div>
              <div className="space-y-1">
                <h3 className="text-sm sm:text-base font-display font-bold text-slate-900">
                  Belum Ada Pesanan Lagu
                </h3>
                <p className="text-xs text-slate-500 max-w-sm mx-auto">
                  Anda belum pernah mengajukan pesanan lagu. Buat pesanan pertama Anda sekarang!
                </p>
              </div>
              <button
                type="button"
                onClick={handleStartNewOrder}
                className="min-h-[42px] px-5 py-2.5 rounded-2xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold inline-flex items-center gap-2 cursor-pointer"
              >
                <Music size={15} />
                <span>Buat Pesanan Lagu</span>
              </button>
            </div>
          ) : (
            <div className="space-y-3.5">
              {historyList.map((order) => {
                const orderMeta = SONG_ORDER_STATUS_META[order.order_status];
                const paymentMeta = SONG_PAYMENT_STATUS_META[order.payment_status];
                return (
                  <div
                    key={order.id}
                    className="bg-white rounded-2xl border border-slate-200/90 hover:border-emerald-300 shadow-2xs p-4 sm:p-5 space-y-3.5 transition-all"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-xs font-extrabold text-emerald-900 bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded-lg">
                            {order.order_number}
                          </span>
                          <span className="text-xs text-slate-500 inline-flex items-center gap-1">
                            <Calendar size={12} />
                            {formatSongDateOnly(order.created_at)}
                          </span>
                        </div>
                        <h3 className="text-sm sm:text-base font-display font-bold text-slate-900">
                          {order.song_title || `Pesanan Lagu ${order.song_genre}`}
                        </h3>
                        <p className="text-xs text-slate-600">
                          Genre: <strong className="text-slate-800">{order.song_genre}</strong> · Vokalis:{' '}
                          <strong className="text-slate-800">{order.vocalist_type}</strong>
                          {order.donation_amount && order.donation_amount > 0 ? (
                            <>
                              {' '}· Donasi:{' '}
                              <strong className="text-emerald-800 tabular-nums">
                                {formatRupiah(order.donation_amount)}
                              </strong>
                            </>
                          ) : null}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-bold ${paymentMeta.badgeClass}`}
                        >
                          {paymentMeta.label}
                        </span>
                        <span
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-bold ${orderMeta.badgeClass}`}
                        >
                          <span className={`w-1.5 h-1.5 rounded-full ${orderMeta.dotClass}`} />
                          {orderMeta.label}
                        </span>
                      </div>
                    </div>

                    {order.admin_notes && (
                      <div className="rounded-xl bg-teal-50/70 border border-teal-200/80 px-3.5 py-2.5 flex items-start gap-2.5">
                        <MessageSquareText size={15} className="text-teal-700 shrink-0 mt-0.5" />
                        <div className="min-w-0 space-y-0.5">
                          <p className="text-[11px] font-bold text-teal-900">Catatan dari Admin</p>
                          <p className="text-xs text-teal-950/90 leading-relaxed whitespace-pre-line">
                            {order.admin_notes}
                          </p>
                        </div>
                      </div>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
                      <span className="text-[11px] text-slate-500 inline-flex items-center gap-1">
                        <Clock size={12} />
                        Diperbarui: {formatSongDateTime(order.updated_at)}
                      </span>
                      <button
                        type="button"
                        onClick={() => setDetailOrder(order)}
                        className="min-h-[36px] px-3.5 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-900 border border-emerald-200 text-xs font-bold transition-colors cursor-pointer"
                      >
                        Lihat Detail &amp; Info Donasi
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* PRE-SUBMIT CONFIRMATION SUMMARY MODAL */}
      {showConfirmModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl border border-slate-200 shadow-2xl w-full max-w-lg max-h-[90vh] overflow-y-auto">
            <div className="px-5 py-4 bg-gradient-to-r from-emerald-800 to-teal-800 text-white flex items-center justify-between sticky top-0 z-10">
              <div className="flex items-center gap-2.5">
                <Headphones size={18} className="text-amber-300" />
                <h3 className="text-sm sm:text-base font-display font-bold">
                  Konfirmasi Ringkasan Pesanan Lagu
                </h3>
              </div>
              <button
                type="button"
                onClick={() => !submitting && setShowConfirmModal(false)}
                className="p-1.5 rounded-lg hover:bg-white/15 transition-colors cursor-pointer"
                aria-label="Tutup"
              >
                <X size={18} />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <p className="text-xs text-slate-600 leading-relaxed">
                Mohon periksa kembali detail pesanan lagu Anda sebelum dikirim ke Admin SATU HW.
              </p>

              <div className="rounded-2xl bg-slate-50 border border-slate-200/90 divide-y divide-slate-200/70 text-xs">
                <div className="px-4 py-3 flex justify-between gap-3">
                  <span className="text-slate-500 font-medium">Pemesan</span>
                  <span className="font-bold text-slate-900 text-right">{identity.memberName}</span>
                </div>
                <div className="px-4 py-3 flex justify-between gap-3">
                  <span className="text-slate-500 font-medium">Nomor KTA HW</span>
                  <span className="font-mono font-bold text-slate-900 text-right">
                    {identity.memberNumber || '-'}
                  </span>
                </div>
                <div className="px-4 py-3 flex justify-between gap-3">
                  <span className="text-slate-500 font-medium">Kwarda / Qabilah</span>
                  <span className="font-semibold text-slate-900 text-right">{identity.kwardaQabilah}</span>
                </div>
                <div className="px-4 py-3 flex justify-between gap-3">
                  <span className="text-slate-500 font-medium">Jenis Lagu</span>
                  <span className="font-extrabold text-emerald-800 text-right">{selectedGenre}</span>
                </div>
                <div className="px-4 py-3 flex justify-between gap-3">
                  <span className="text-slate-500 font-medium">Pilihan Vokalis</span>
                  <span className="font-extrabold text-teal-800 text-right">{selectedVocalist}</span>
                </div>
                <div className="px-4 py-3 flex justify-between gap-3 bg-emerald-50/70">
                  <span className="text-emerald-900 font-bold">Jumlah Donasi</span>
                  <span className="font-display font-extrabold text-emerald-900 tabular-nums text-right">
                    {selectedDonationAmount ? formatRupiah(selectedDonationAmount) : '-'}
                  </span>
                </div>
                <div className="px-4 py-3 space-y-1">
                  <span className="text-slate-500 font-medium block">Tema / Judul Lagu</span>
                  <p className="font-semibold text-slate-900">
                    {songTitle.trim() || <span className="text-slate-400 italic">Tidak diisi</span>}
                  </p>
                </div>
                {songDescription.trim() && (
                  <div className="px-4 py-3 space-y-1">
                    <span className="text-slate-500 font-medium block">Deskripsi Konsep Lagu</span>
                    <p className="text-slate-800 whitespace-pre-line leading-relaxed">
                      {songDescription.trim()}
                    </p>
                  </div>
                )}
                <div className="px-4 py-3 space-y-1">
                  <span className="text-slate-500 font-medium block">Catatan Tambahan</span>
                  <p className="text-slate-800 whitespace-pre-line leading-relaxed">
                    {additionalNotes.trim() || <span className="text-slate-400 italic">Tidak ada catatan</span>}
                  </p>
                </div>
              </div>

              <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => setShowConfirmModal(false)}
                  className="min-h-[42px] px-5 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition-colors cursor-pointer"
                >
                  Ubah Pesanan
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={handleConfirmSubmit}
                  className="min-h-[42px] px-6 py-2.5 rounded-xl bg-gradient-to-r from-emerald-700 to-teal-700 hover:from-emerald-800 hover:to-teal-800 text-white text-xs font-extrabold inline-flex items-center justify-center gap-2 shadow-sm transition-all cursor-pointer disabled:opacity-60"
                >
                  {submitting ? (
                    <>
                      <Loader2 size={15} className="animate-spin" />
                      <span>Mengirim Pesanan...</span>
                    </>
                  ) : (
                    <>
                      <Check size={15} />
                      <span>Konfirmasi &amp; Kirim Pesanan</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MEMBER ORDER DETAIL MODAL */}
      {detailOrder && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl border border-slate-200 shadow-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto">
            <div className="px-5 py-4 bg-gradient-to-r from-slate-900 via-emerald-950 to-teal-900 text-white flex items-center justify-between sticky top-0 z-10">
              <div className="min-w-0">
                <p className="text-[11px] font-mono text-amber-300 font-bold">{detailOrder.order_number}</p>
                <h3 className="text-sm sm:text-base font-display font-bold truncate">
                  Detail Pesanan Lagu
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setDetailOrder(null)}
                className="p-1.5 rounded-lg hover:bg-white/15 transition-colors cursor-pointer"
                aria-label="Tutup"
              >
                <X size={18} />
              </button>
            </div>

            <div className="p-5 space-y-5">
              {/* Status Strip */}
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg border text-xs font-bold ${
                    SONG_ORDER_STATUS_META[detailOrder.order_status].badgeClass
                  }`}
                >
                  <span
                    className={`w-2 h-2 rounded-full ${
                      SONG_ORDER_STATUS_META[detailOrder.order_status].dotClass
                    }`}
                  />
                  Status Pesanan: {SONG_ORDER_STATUS_META[detailOrder.order_status].label}
                </span>
                <span
                  className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg border text-xs font-bold ${
                    SONG_PAYMENT_STATUS_META[detailOrder.payment_status].badgeClass
                  }`}
                >
                  Status Donasi: {SONG_PAYMENT_STATUS_META[detailOrder.payment_status].label}
                </span>
              </div>

              {/* Order Info */}
              <div className="rounded-2xl bg-slate-50 border border-slate-200/80 p-4 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div>
                  <p className="text-slate-500">Tanggal Pemesanan</p>
                  <p className="font-bold text-slate-900 mt-0.5">{formatSongDateTime(detailOrder.created_at)}</p>
                </div>
                <div>
                  <p className="text-slate-500">Genre &amp; Vokalis</p>
                  <p className="font-bold text-slate-900 mt-0.5">
                    {detailOrder.song_genre} · {detailOrder.vocalist_type}
                  </p>
                </div>
                <div className="sm:col-span-2">
                  <p className="text-slate-500">Judul / Tema Lagu</p>
                  <p className="font-bold text-slate-900 mt-0.5">{detailOrder.song_title || '-'}</p>
                </div>
                {detailOrder.song_description && (
                  <div className="sm:col-span-2">
                    <p className="text-slate-500">Deskripsi Konsep</p>
                    <p className="text-slate-800 mt-0.5 whitespace-pre-line leading-relaxed">
                      {detailOrder.song_description}
                    </p>
                  </div>
                )}
                {detailOrder.additional_notes && (
                  <div className="sm:col-span-2">
                    <p className="text-slate-500">Catatan Tambahan</p>
                    <p className="text-slate-800 mt-0.5 whitespace-pre-line leading-relaxed">
                      {detailOrder.additional_notes}
                    </p>
                  </div>
                )}
              </div>

              {detailOrder.admin_notes && (
                <div className="rounded-2xl bg-teal-50 border border-teal-200 p-4 space-y-1">
                  <p className="text-xs font-bold text-teal-900">Catatan Admin</p>
                  <p className="text-xs text-teal-950 whitespace-pre-line leading-relaxed">
                    {detailOrder.admin_notes}
                  </p>
                </div>
              )}

              {/* Snapshotted Donation Bank Info + Rekapan Donasi & WA Medkom */}
              <DonationBankCard
                data={{
                  available: detailOrder.donation_available_snapshot,
                  bank_name: detailOrder.bank_name_snapshot,
                  account_number: detailOrder.account_number_snapshot,
                  account_holder: detailOrder.account_holder_snapshot,
                  donation_amount: detailOrder.donation_amount,
                  payment_instruction: detailOrder.payment_instruction_snapshot,
                  order_number: detailOrder.order_number,
                }}
                waConfirmationUrl={buildSongOrderMedkomWaUrl(detailOrder, medkomWaNumber)}
                onCopied={() => showToast('success', 'Nomor rekening berhasil disalin!')}
              />

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => setDetailOrder(null)}
                  className="min-h-[40px] px-5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer"
                >
                  Tutup
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
