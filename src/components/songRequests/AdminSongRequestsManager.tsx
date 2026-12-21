import React, { useCallback, useEffect, useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  Building2,
  Calendar,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Edit2,
  Eye,
  FileSpreadsheet,
  FileText,
  Filter,
  Headphones,
  Landmark,
  Loader2,
  Music,
  Plus,
  Power,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  ShieldCheck,
  Trash2,
  User as UserIcon,
  X,
} from 'lucide-react';
import { User } from '../../types';
import { isAdminPortalUser } from '../../utils/authRoles';
import {
  formatRupiah,
  formatSongDateOnly,
  formatSongDateTime,
  SONG_FIELD_LIMITS,
  SONG_GENRE_OPTIONS,
  SONG_ORDER_STATUS_LIST,
  SONG_ORDER_STATUS_META,
  SONG_PAYMENT_STATUS_LIST,
  SONG_PAYMENT_STATUS_META,
  SongDonationSetting,
  SongOrderStatus,
  SongPaymentStatus,
  SongRequestRecord,
  VOCALIST_TYPE_OPTIONS,
} from '../../types/songRequest';
import {
  countUnreadNewSongRequests,
  getReadSongRequestIds,
  markSongRequestAsRead,
  SONG_DONATION_SYNC_CHANNEL,
  SONG_REQUESTS_READ_CHANNEL,
  SONG_REQUESTS_READ_IDS_KEY,
  SONG_REQUESTS_SYNC_CHANNEL,
  songRequestService,
} from '../../services/songRequestService';
import { DonationBankCard } from './DonationBankCard';

interface AdminSongRequestsManagerProps {
  currentUser: User | null | undefined;
  showToast: (type: 'success' | 'error' | 'info', message: string, duration?: number) => void;
  onNewOrdersCountChange?: (count: number) => void;
}

const PAGE_SIZE = 10;

export const AdminSongRequestsManager: React.FC<AdminSongRequestsManagerProps> = ({
  currentUser,
  showToast,
  onNewOrdersCountChange,
}) => {
  const isAuthorizedAdmin = isAdminPortalUser(currentUser);

  const [subTab, setSubTab] = useState<'orders' | 'donation-settings'>('orders');

  // Orders state
  const [orders, setOrders] = useState<SongRequestRecord[]>([]);
  const [readOrderIds, setReadOrderIds] = useState<Set<string>>(() => getReadSongRequestIds());
  const [loadingOrders, setLoadingOrders] = useState(false);
  const [syncingSpreadsheet, setSyncingSpreadsheet] = useState(false);

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [genreFilter, setGenreFilter] = useState<string>('all');
  const [vocalistFilter, setVocalistFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [dateFilter, setDateFilter] = useState<string>('');
  const [currentPage, setCurrentPage] = useState(1);

  // Order detail & status editing modal
  const [selectedOrder, setSelectedOrder] = useState<SongRequestRecord | null>(null);
  const [editOrderStatus, setEditOrderStatus] = useState<SongOrderStatus>('pesanan_baru');
  const [editPaymentStatus, setEditPaymentStatus] = useState<SongPaymentStatus>('menunggu_donasi');
  const [editAdminNotes, setEditAdminNotes] = useState('');
  const [savingOrderStatus, setSavingOrderStatus] = useState(false);

  // Donation settings state
  const [donationSettings, setDonationSettings] = useState<SongDonationSetting[]>([]);
  const [loadingSettings, setLoadingSettings] = useState(false);
  const [editingSettingId, setEditingSettingId] = useState<string | null>(null);
  const [bankName, setBankName] = useState('');
  const [accountNumber, setAccountNumber] = useState('');
  const [accountHolder, setAccountHolder] = useState('');
  const [donationAmountStr, setDonationAmountStr] = useState('');
  const [paymentInstruction, setPaymentInstruction] = useState('');
  const [settingIsActive, setSettingIsActive] = useState(true);
  const [savingSetting, setSavingSetting] = useState(false);
  const [showPreviewModal, setShowPreviewModal] = useState(false);
  const [deleteTargetSetting, setDeleteTargetSetting] = useState<SongDonationSetting | null>(null);
  const [deletingSetting, setDeletingSetting] = useState(false);

  const loadOrders = useCallback(async () => {
    if (!isAuthorizedAdmin) return;
    setLoadingOrders(true);
    try {
      const list = await songRequestService.listAllSongRequests(currentUser);
      setOrders(list);
      const currentReadIds = getReadSongRequestIds();
      setReadOrderIds(currentReadIds);
      onNewOrdersCountChange?.(countUnreadNewSongRequests(list, currentReadIds));
    } catch (err: any) {
      showToast('error', err?.message || 'Gagal memuat daftar pesanan lagu.');
    } finally {
      setLoadingOrders(false);
    }
  }, [currentUser, isAuthorizedAdmin, onNewOrdersCountChange, showToast]);

  const loadDonationSettings = useCallback(async () => {
    if (!isAuthorizedAdmin) return;
    setLoadingSettings(true);
    try {
      const list = await songRequestService.listDonationSettings();
      setDonationSettings(list);
    } catch (err: any) {
      showToast('error', err?.message || 'Gagal memuat pengaturan rekening donasi.');
    } finally {
      setLoadingSettings(false);
    }
  }, [isAuthorizedAdmin, showToast]);

  useEffect(() => {
    if (!isAuthorizedAdmin) return;
    loadOrders();
    loadDonationSettings();

    const handleRealtimeEvent = () => {
      loadOrders();
      loadDonationSettings();
    };
    const handleReadSync = () => {
      setReadOrderIds(getReadSongRequestIds());
    };
    const handleStorageSync = (e: StorageEvent) => {
      if (e.key === SONG_REQUESTS_READ_IDS_KEY) {
        setReadOrderIds(getReadSongRequestIds());
      }
    };
    window.addEventListener(SONG_REQUESTS_SYNC_CHANNEL, handleRealtimeEvent);
    window.addEventListener(SONG_DONATION_SYNC_CHANNEL, handleRealtimeEvent);
    window.addEventListener(SONG_REQUESTS_READ_CHANNEL, handleReadSync);
    window.addEventListener('storage', handleStorageSync);

    const intervalId = window.setInterval(() => {
      if (typeof document === 'undefined' || document.visibilityState === 'visible') {
        loadOrders();
      }
    }, 20000);

    return () => {
      window.removeEventListener(SONG_REQUESTS_SYNC_CHANNEL, handleRealtimeEvent);
      window.removeEventListener(SONG_DONATION_SYNC_CHANNEL, handleRealtimeEvent);
      window.removeEventListener(SONG_REQUESTS_READ_CHANNEL, handleReadSync);
      window.removeEventListener('storage', handleStorageSync);
      window.clearInterval(intervalId);
    };
  }, [isAuthorizedAdmin, loadOrders, loadDonationSettings]);

  const handleForceSyncSpreadsheet = async () => {
    if (syncingSpreadsheet) return;
    setSyncingSpreadsheet(true);
    try {
      const res = await songRequestService.forceSyncAllToSpreadsheet(currentUser);
      await Promise.all([loadOrders(), loadDonationSettings()]);
      if (res.queued > 0) {
        showToast(
          'info',
          `Disinkronkan: ${res.ordersSynced} pesanan & ${res.settingsSynced} rekening (${res.queued} masuk antrean otomatis).`
        );
      } else {
        showToast(
          'success',
          `Sinkronisasi Spreadsheet selesai: ${res.ordersSynced} pesanan & ${res.settingsSynced} rekening tersimpan.`
        );
      }
    } catch (err: any) {
      showToast('error', err?.message || 'Gagal menyinkronkan data ke Spreadsheet.');
    } finally {
      setSyncingSpreadsheet(false);
    }
  };

  const stats = useMemo(() => {
    return {
      total: orders.length,
      pesananBaru: orders.filter((o) => o.order_status === 'pesanan_baru').length,
      menungguDonasi: orders.filter(
        (o) => o.order_status === 'menunggu_donasi' || o.payment_status === 'menunggu_donasi'
      ).length,
      donasiDikonfirmasi: orders.filter(
        (o) => o.order_status === 'donasi_dikonfirmasi' || o.payment_status === 'donasi_dikonfirmasi'
      ).length,
      sedangDiproses: orders.filter((o) => o.order_status === 'sedang_diproses').length,
      selesai: orders.filter((o) => o.order_status === 'selesai').length,
    };
  }, [orders]);

  const unreadNewCount = useMemo(
    () => countUnreadNewSongRequests(orders, readOrderIds),
    [orders, readOrderIds]
  );

  useEffect(() => {
    onNewOrdersCountChange?.(unreadNewCount);
  }, [unreadNewCount, onNewOrdersCountChange]);

  const filteredOrders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return orders.filter((item) => {
      if (q) {
        const haystack = [
          item.member_name,
          item.member_number,
          item.order_number,
          item.kwarda_qabilah,
          item.song_title,
          item.member_email,
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      if (genreFilter !== 'all' && item.song_genre !== genreFilter) return false;
      if (vocalistFilter !== 'all' && item.vocalist_type !== vocalistFilter) return false;
      if (statusFilter !== 'all' && item.order_status !== statusFilter) return false;
      if (dateFilter) {
        const createdDate = (item.created_at || '').slice(0, 10);
        if (createdDate !== dateFilter) return false;
      }
      return true;
    });
  }, [orders, searchQuery, genreFilter, vocalistFilter, statusFilter, dateFilter]);

  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, genreFilter, vocalistFilter, statusFilter, dateFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredOrders.length / PAGE_SIZE));
  const paginatedOrders = useMemo(() => {
    const start = (currentPage - 1) * PAGE_SIZE;
    return filteredOrders.slice(start, start + PAGE_SIZE);
  }, [filteredOrders, currentPage]);

  const activeBankSetting = useMemo(
    () => donationSettings.find((s) => s.is_active) || null,
    [donationSettings]
  );

  const handleOpenDetail = (order: SongRequestRecord) => {
    setSelectedOrder(order);
    setEditOrderStatus(order.order_status);
    setEditPaymentStatus(order.payment_status);
    setEditAdminNotes(order.admin_notes || '');

    if (order.order_status === 'pesanan_baru' && !readOrderIds.has(order.id)) {
      const nextReadIds = markSongRequestAsRead(order.id);
      setReadOrderIds(nextReadIds);
      onNewOrdersCountChange?.(countUnreadNewSongRequests(orders, nextReadIds));
    }
  };

  const handleSaveOrderStatus = async () => {
    if (!selectedOrder || savingOrderStatus) return;
    setSavingOrderStatus(true);
    try {
      const updated = await songRequestService.updateSongRequestByAdmin(
        selectedOrder,
        {
          order_status: editOrderStatus,
          payment_status: editPaymentStatus,
          admin_notes: editAdminNotes,
        },
        currentUser
      );
      setOrders((prev) => {
        const next = prev.map((item) => (item.id === updated.id ? updated : item));
        onNewOrdersCountChange?.(countUnreadNewSongRequests(next, readOrderIds));
        return next;
      });
      setSelectedOrder(updated);
      showToast('success', `Status pesanan ${updated.order_number} berhasil diperbarui.`);
    } catch (err: any) {
      showToast('error', err?.message || 'Gagal memperbarui status pesanan.');
    } finally {
      setSavingOrderStatus(false);
    }
  };

  const handleResetFilters = () => {
    setSearchQuery('');
    setGenreFilter('all');
    setVocalistFilter('all');
    setStatusFilter('all');
    setDateFilter('');
  };

  const handleExportExcel = () => {
    if (filteredOrders.length === 0) {
      showToast('info', 'Tidak ada data pesanan lagu untuk diekspor.');
      return;
    }
    const rows = filteredOrders.map((o, idx) => ({
      No: idx + 1,
      'Nomor Pesanan': o.order_number,
      Tanggal: formatSongDateTime(o.created_at),
      'Nama Pemesan': o.member_name,
      'Nomor KTA': o.member_number || '-',
      'Kwarda / Qabilah': o.kwarda_qabilah,
      'Email / WA': [o.member_email, o.member_phone].filter(Boolean).join(' / ') || '-',
      Genre: o.song_genre,
      Vokalis: o.vocalist_type,
      'Judul / Tema': o.song_title || '-',
      'Deskripsi Konsep': o.song_description || '-',
      'Catatan Anggota': o.additional_notes || '-',
      'Status Donasi': SONG_PAYMENT_STATUS_META[o.payment_status].label,
      'Status Pesanan': SONG_ORDER_STATUS_META[o.order_status].label,
      'Rekening Donasi Snapshot': o.donation_available_snapshot
        ? `${o.bank_name_snapshot} - ${o.account_number_snapshot} a.n. ${o.account_holder_snapshot}`
        : 'Belum Tersedia',
      'Nominal Donasi': formatRupiah(o.donation_amount),
      'Catatan Admin': o.admin_notes || '-',
    }));

    const worksheet = XLSX.utils.json_to_sheet(rows);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Pesanan Lagu');
    const today = new Date().toISOString().slice(0, 10);
    XLSX.writeFile(workbook, `Manajemen_Pesanan_Lagu_HW_${today}.xlsx`);
    showToast('success', 'Laporan Excel pesanan lagu berhasil diunduh.');
  };

  const handleExportPdf = () => {
    if (filteredOrders.length === 0) {
      showToast('info', 'Tidak ada data pesanan lagu untuk diekspor.');
      return;
    }
    const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
    doc.setFontSize(14);
    doc.text('LAPORAN MANAJEMEN PESANAN LAGU - SATU HW', 14, 15);
    doc.setFontSize(9);
    doc.text(
      `Dicetak: ${formatSongDateTime(new Date().toISOString())} · Total Data: ${filteredOrders.length} pesanan`,
      14,
      21
    );

    autoTable(doc, {
      startY: 26,
      head: [['No', 'Nomor Pesanan', 'Tanggal', 'Nama Pemesan', 'Kwarda / Qabilah', 'Genre', 'Vokalis', 'Donasi', 'Status']],
      body: filteredOrders.map((o, idx) => [
        String(idx + 1),
        o.order_number,
        formatSongDateOnly(o.created_at),
        o.member_name,
        o.kwarda_qabilah,
        o.song_genre,
        o.vocalist_type,
        SONG_PAYMENT_STATUS_META[o.payment_status].label,
        SONG_ORDER_STATUS_META[o.order_status].label,
      ]),
      styles: { fontSize: 8, cellPadding: 2.5 },
      headStyles: { fillColor: [6, 95, 70] },
    });

    const today = new Date().toISOString().slice(0, 10);
    doc.save(`Laporan_Pesanan_Lagu_HW_${today}.pdf`);
    showToast('success', 'Laporan PDF pesanan lagu berhasil diunduh.');
  };

  // Donation settings form helpers
  const resetSettingForm = () => {
    setEditingSettingId(null);
    setBankName('');
    setAccountNumber('');
    setAccountHolder('');
    setDonationAmountStr('');
    setPaymentInstruction('');
    setSettingIsActive(true);
  };

  const handleEditSetting = (setting: SongDonationSetting) => {
    setEditingSettingId(setting.id);
    setBankName(setting.bank_name);
    setAccountNumber(setting.account_number);
    setAccountHolder(setting.account_holder);
    setDonationAmountStr(setting.donation_amount ? String(setting.donation_amount) : '');
    setPaymentInstruction(setting.payment_instruction || '');
    setSettingIsActive(setting.is_active);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const parsedDonationAmount = useMemo(() => {
    const clean = donationAmountStr.replace(/[^\d]/g, '');
    if (!clean) return null;
    const num = Number(clean);
    return Number.isFinite(num) && num > 0 ? num : null;
  }, [donationAmountStr]);

  const handleSaveDonationSetting = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingSetting) return;
    setSavingSetting(true);
    try {
      await songRequestService.saveDonationSetting(
        {
          id: editingSettingId || undefined,
          bank_name: bankName,
          account_number: accountNumber,
          account_holder: accountHolder,
          donation_amount: parsedDonationAmount,
          payment_instruction: paymentInstruction,
          is_active: settingIsActive,
        },
        currentUser
      );
      await loadDonationSettings();
      showToast(
        'success',
        editingSettingId
          ? 'Pengaturan rekening donasi berhasil diperbarui.'
          : 'Pengaturan rekening donasi baru berhasil disimpan.'
      );
      resetSettingForm();
    } catch (err: any) {
      showToast('error', err?.message || 'Gagal menyimpan pengaturan rekening donasi.');
    } finally {
      setSavingSetting(false);
    }
  };

  const handleToggleSettingActive = async (setting: SongDonationSetting) => {
    try {
      const next = await songRequestService.toggleDonationSettingStatus(
        setting.id,
        !setting.is_active,
        currentUser
      );
      setDonationSettings(next);
      showToast(
        'success',
        !setting.is_active
          ? `Rekening ${setting.bank_name} kini AKTIF sebagai rekening donasi utama.`
          : `Rekening ${setting.bank_name} dinonaktifkan.`
      );
    } catch (err: any) {
      showToast('error', err?.message || 'Gagal mengubah status rekening.');
    }
  };

  const handleConfirmDeleteSetting = async () => {
    if (!deleteTargetSetting || deletingSetting) return;
    setDeletingSetting(true);
    try {
      const next = await songRequestService.deleteInactiveDonationSetting(
        deleteTargetSetting.id,
        currentUser
      );
      setDonationSettings(next);
      if (editingSettingId === deleteTargetSetting.id) {
        resetSettingForm();
      }
      setDeleteTargetSetting(null);
      showToast('success', 'Rekening donasi nonaktif berhasil dihapus.');
    } catch (err: any) {
      showToast('error', err?.message || 'Gagal menghapus rekening donasi.');
    } finally {
      setDeletingSetting(false);
    }
  };

  if (!isAuthorizedAdmin) {
    return (
      <div className="bg-white rounded-3xl border border-rose-200 p-8 text-center space-y-2">
        <p className="text-sm font-bold text-rose-800">Akses Ditolak</p>
        <p className="text-xs text-slate-600">
          Menu Manajemen Pesanan Lagu hanya tersedia untuk Admin yang berwenang.
        </p>
      </div>
    );
  }

  const previewData = {
    available: Boolean(
      settingIsActive && bankName.trim() && accountNumber.trim() && accountHolder.trim()
    ),
    bank_name: bankName.trim(),
    account_number: accountNumber.trim(),
    account_holder: accountHolder.trim(),
    donation_amount: parsedDonationAmount,
    payment_instruction: paymentInstruction.trim(),
    order_number: 'HW-LAGU-PRATINJAU',
  };

  return (
    <div className="space-y-5">
      {/* Section Header & Subtab Switcher */}
      <div className="bg-white rounded-3xl border border-emerald-200/80 shadow-xs p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-start gap-3.5 min-w-0">
          <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-emerald-700 to-teal-800 text-white flex items-center justify-center shrink-0 shadow-xs">
            <Headphones size={22} />
          </div>
          <div className="min-w-0">
            <h2 className="text-base sm:text-lg font-display font-extrabold text-slate-900">
              Manajemen Pesanan Lagu
            </h2>
            <p className="text-xs text-slate-600 mt-0.5">
              Kelola permintaan lagu anggota, konfirmasi donasi produksi secara manual, dan atur rekening donasi dinamis.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 bg-slate-100/90 p-1.5 rounded-2xl border border-slate-200/80 self-start md:self-center">
          <button
            type="button"
            onClick={() => setSubTab('orders')}
            className={`min-h-[38px] px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-2 transition-all cursor-pointer ${
              subTab === 'orders'
                ? 'bg-emerald-700 text-white shadow-xs'
                : 'text-slate-700 hover:bg-white'
            }`}
          >
            <Music size={14} />
            <span>Daftar Pesanan</span>
            {unreadNewCount > 0 && (
              <span
                className={`px-1.5 py-0.5 rounded-md text-[10px] font-extrabold ${
                  subTab === 'orders' ? 'bg-amber-400 text-slate-950' : 'bg-sky-100 text-sky-800'
                }`}
              >
                {unreadNewCount} Baru
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => setSubTab('donation-settings')}
            className={`min-h-[38px] px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-2 transition-all cursor-pointer ${
              subTab === 'donation-settings'
                ? 'bg-emerald-700 text-white shadow-xs'
                : 'text-slate-700 hover:bg-white'
            }`}
          >
            <Landmark size={14} />
            <span>Pengaturan Rekening Donasi</span>
          </button>
        </div>
      </div>

      {/* SUBTAB 1: DAFTAR PESANAN LAGU */}
      {subTab === 'orders' && (
        <div className="space-y-5">
          {/* A. Dashboard Statistik (6 Cards) */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            <div className="bg-white rounded-2xl border border-emerald-200/80 p-4 shadow-2xs">
              <p className="text-[11px] font-semibold text-slate-500">Total Pesanan</p>
              <p className="text-2xl font-display font-extrabold text-slate-900 mt-1 tabular-nums">
                {stats.total}
              </p>
            </div>
            <div className="bg-sky-50/80 rounded-2xl border border-sky-200 p-4 shadow-2xs">
              <p className="text-[11px] font-semibold text-sky-800">Pesanan Baru</p>
              <p className="text-2xl font-display font-extrabold text-sky-950 mt-1 tabular-nums">
                {stats.pesananBaru}
              </p>
            </div>
            <div className="bg-amber-50/80 rounded-2xl border border-amber-200 p-4 shadow-2xs">
              <p className="text-[11px] font-semibold text-amber-800">Menunggu Donasi</p>
              <p className="text-2xl font-display font-extrabold text-amber-950 mt-1 tabular-nums">
                {stats.menungguDonasi}
              </p>
            </div>
            <div className="bg-teal-50/80 rounded-2xl border border-teal-200 p-4 shadow-2xs">
              <p className="text-[11px] font-semibold text-teal-800">Donasi Dikonfirmasi</p>
              <p className="text-2xl font-display font-extrabold text-teal-950 mt-1 tabular-nums">
                {stats.donasiDikonfirmasi}
              </p>
            </div>
            <div className="bg-indigo-50/80 rounded-2xl border border-indigo-200 p-4 shadow-2xs">
              <p className="text-[11px] font-semibold text-indigo-800">Sedang Diproses</p>
              <p className="text-2xl font-display font-extrabold text-indigo-950 mt-1 tabular-nums">
                {stats.sedangDiproses}
              </p>
            </div>
            <div className="bg-emerald-50/90 rounded-2xl border border-emerald-200 p-4 shadow-2xs">
              <p className="text-[11px] font-semibold text-emerald-800">Selesai</p>
              <p className="text-2xl font-display font-extrabold text-emerald-950 mt-1 tabular-nums">
                {stats.selesai}
              </p>
            </div>
          </div>

          {/* Active Bank Quick Indicator */}
          <div
            className={`rounded-2xl border px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs ${
              activeBankSetting
                ? 'bg-emerald-50/70 border-emerald-200 text-emerald-950'
                : 'bg-amber-50 border-amber-200 text-amber-950'
            }`}
          >
            <div className="flex items-center gap-2 min-w-0">
              <Landmark size={15} className={activeBankSetting ? 'text-emerald-700' : 'text-amber-700'} />
              {activeBankSetting ? (
                <span>
                  Rekening donasi aktif:{' '}
                  <strong>
                    {activeBankSetting.bank_name} · {activeBankSetting.account_number}
                  </strong>{' '}
                  (a.n. {activeBankSetting.account_holder})
                </span>
              ) : (
                <span>
                  Belum ada rekening donasi yang aktif. Anggota akan melihat pemberitahuan bahwa info donasi belum tersedia.
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={() => setSubTab('donation-settings')}
              className="font-bold text-emerald-800 hover:underline underline-offset-2 cursor-pointer shrink-0"
            >
              Kelola Rekening Donasi &rarr;
            </button>
          </div>

          {/* B. Search, Filters & Export Bar */}
          <div className="bg-white rounded-3xl border border-slate-200/90 p-4 sm:p-5 space-y-3.5 shadow-2xs">
            <div className="flex flex-col lg:flex-row gap-3">
              <div className="relative flex-1">
                <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Cari nama pemesan, KTA, nomor pesanan, Kwarda, atau judul lagu..."
                  className="w-full rounded-xl bg-slate-50 border border-slate-200 pl-10 pr-4 py-2.5 text-xs sm:text-sm text-slate-900 focus:bg-white focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 outline-none"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={loadOrders}
                  disabled={loadingOrders}
                  className="min-h-[40px] px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw size={14} className={loadingOrders ? 'animate-spin' : ''} />
                  <span>Refresh</span>
                </button>
                <button
                  type="button"
                  onClick={handleForceSyncSpreadsheet}
                  disabled={syncingSpreadsheet}
                  className="min-h-[40px] px-3.5 py-2 rounded-xl bg-teal-50 hover:bg-teal-100 text-teal-900 border border-teal-200 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw size={14} className={syncingSpreadsheet ? 'animate-spin' : ''} />
                  <span>{syncingSpreadsheet ? 'Menyinkronkan...' : 'Sinkron Spreadsheet'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleExportExcel}
                  className="min-h-[40px] px-3.5 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-900 border border-emerald-200 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <FileSpreadsheet size={14} />
                  <span>Export Excel</span>
                </button>
                <button
                  type="button"
                  onClick={handleExportPdf}
                  className="min-h-[40px] px-3.5 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-800 border border-rose-200 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <FileText size={14} />
                  <span>Export PDF</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 items-center">
              <select
                value={genreFilter}
                onChange={(e) => setGenreFilter(e.target.value)}
                aria-label="Filter Genre"
                className="rounded-xl bg-slate-50 border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-800 focus:bg-white focus:border-emerald-500 outline-none"
              >
                <option value="all">Semua Genre</option>
                {SONG_GENRE_OPTIONS.map((g) => (
                  <option key={g.value} value={g.value}>
                    {g.title}
                  </option>
                ))}
              </select>

              <select
                value={vocalistFilter}
                onChange={(e) => setVocalistFilter(e.target.value)}
                aria-label="Filter Vokalis"
                className="rounded-xl bg-slate-50 border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-800 focus:bg-white focus:border-emerald-500 outline-none"
              >
                <option value="all">Semua Vokalis</option>
                {VOCALIST_TYPE_OPTIONS.map((v) => (
                  <option key={v.value} value={v.value}>
                    {v.title}
                  </option>
                ))}
              </select>

              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                aria-label="Filter Status"
                className="rounded-xl bg-slate-50 border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-800 focus:bg-white focus:border-emerald-500 outline-none"
              >
                <option value="all">Semua Status Pesanan</option>
                {SONG_ORDER_STATUS_LIST.map((st) => (
                  <option key={st} value={st}>
                    {SONG_ORDER_STATUS_META[st].label}
                  </option>
                ))}
              </select>

              <input
                type="date"
                value={dateFilter}
                onChange={(e) => setDateFilter(e.target.value)}
                aria-label="Filter Tanggal"
                className="rounded-xl bg-slate-50 border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-800 focus:bg-white focus:border-emerald-500 outline-none"
              />

              <button
                type="button"
                onClick={handleResetFilters}
                className="min-h-[36px] px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <RotateCcw size={13} />
                <span>Reset Filter</span>
              </button>
            </div>
          </div>

          {/* C. Tabel Data Pesanan */}
          <div className="bg-white rounded-3xl border border-slate-200/90 shadow-2xs overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between text-xs text-slate-600">
              <span className="font-semibold inline-flex items-center gap-1.5">
                <Filter size={13} className="text-emerald-700" />
                Menampilkan <strong>{filteredOrders.length}</strong> dari <strong>{orders.length}</strong> pesanan lagu
              </span>
              <span className="text-[11px] text-slate-400">Urutan: Terbaru terlebih dahulu</span>
            </div>

            {loadingOrders && orders.length === 0 ? (
              <div className="p-12 text-center space-y-2">
                <Loader2 size={24} className="animate-spin text-emerald-700 mx-auto" />
                <p className="text-xs font-medium text-slate-500">Memuat data pesanan lagu...</p>
              </div>
            ) : filteredOrders.length === 0 ? (
              <div className="p-12 text-center space-y-2">
                <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-400 mx-auto flex items-center justify-center">
                  <Music size={22} />
                </div>
                <p className="text-sm font-bold text-slate-800">Belum Ada Data Pesanan Lagu</p>
                <p className="text-xs text-slate-500">
                  {orders.length === 0
                    ? 'Pesanan lagu yang dikirim oleh anggota akan otomatis tampil di sini.'
                    : 'Tidak ada pesanan yang cocok dengan filter pencarian saat ini.'}
                </p>
              </div>
            ) : (
              <>
                {/* Desktop Table */}
                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-slate-50/90 border-b border-slate-200/80 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                        <th className="py-3.5 px-4 w-12">No</th>
                        <th className="py-3.5 px-4">Tanggal</th>
                        <th className="py-3.5 px-4">Nama Pemesan</th>
                        <th className="py-3.5 px-4">Kwarda / Qabilah</th>
                        <th className="py-3.5 px-4">Genre</th>
                        <th className="py-3.5 px-4">Vokalis</th>
                        <th className="py-3.5 px-4">Status</th>
                        <th className="py-3.5 px-4 text-right">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-xs">
                      {paginatedOrders.map((order, idx) => {
                        const rowNumber = (currentPage - 1) * PAGE_SIZE + idx + 1;
                        const statusMeta = SONG_ORDER_STATUS_META[order.order_status];
                        const payMeta = SONG_PAYMENT_STATUS_META[order.payment_status];
                        const isUnread = order.order_status === 'pesanan_baru' && !readOrderIds.has(order.id);
                        return (
                          <tr key={order.id} className={isUnread ? 'bg-sky-50/40 hover:bg-emerald-50/40 transition-colors' : 'hover:bg-emerald-50/30 transition-colors'}>
                            <td className="py-3.5 px-4 font-mono font-semibold text-slate-500">
                              <span className="inline-flex items-center gap-1.5">
                                {isUnread && (
                                  <span className="w-2 h-2 rounded-full bg-rose-500 shrink-0" title="Belum dibuka" />
                                )}
                                {rowNumber}
                              </span>
                            </td>
                            <td className="py-3.5 px-4 whitespace-nowrap">
                              <p className="font-semibold text-slate-800">
                                {formatSongDateOnly(order.created_at)}
                              </p>
                              <p className="text-[11px] font-mono text-slate-400">{order.order_number}</p>
                            </td>
                            <td className="py-3.5 px-4">
                              <p className="font-bold text-slate-900">{order.member_name}</p>
                              <p className="text-[11px] text-slate-500 font-mono">
                                {order.member_number ? `KTA: ${order.member_number}` : order.member_email || '-'}
                              </p>
                            </td>
                            <td className="py-3.5 px-4 text-slate-700 max-w-[200px] truncate" title={order.kwarda_qabilah}>
                              {order.kwarda_qabilah}
                            </td>
                            <td className="py-3.5 px-4 whitespace-nowrap">
                              <p className="font-semibold text-emerald-900">{order.song_genre}</p>
                              <p className="text-[11px] font-bold text-amber-700 tabular-nums mt-0.5">
                                {formatRupiah(order.donation_amount)}
                              </p>
                            </td>
                            <td className="py-3.5 px-4 font-semibold text-slate-700 whitespace-nowrap">
                              {order.vocalist_type}
                            </td>
                            <td className="py-3.5 px-4 space-y-1">
                              <span
                                className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg border text-[11px] font-bold whitespace-nowrap ${statusMeta.badgeClass}`}
                              >
                                <span className={`w-1.5 h-1.5 rounded-full ${statusMeta.dotClass}`} />
                                {statusMeta.label}
                              </span>
                              <div>
                                <span
                                  className={`inline-block px-2 py-0.5 rounded-md border text-[10px] font-semibold whitespace-nowrap ${payMeta.badgeClass}`}
                                >
                                  {payMeta.label}
                                </span>
                              </div>
                            </td>
                            <td className="py-3.5 px-4 text-right whitespace-nowrap">
                              <button
                                type="button"
                                onClick={() => handleOpenDetail(order)}
                                className="min-h-[34px] px-3.5 py-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-2xs transition-colors cursor-pointer"
                              >
                                <Eye size={13} />
                                <span>Detail</span>
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* Mobile Cards */}
                <div className="md:hidden divide-y divide-slate-100">
                  {paginatedOrders.map((order, idx) => {
                    const rowNumber = (currentPage - 1) * PAGE_SIZE + idx + 1;
                    const statusMeta = SONG_ORDER_STATUS_META[order.order_status];
                    const isUnread = order.order_status === 'pesanan_baru' && !readOrderIds.has(order.id);
                    return (
                      <div key={order.id} className={isUnread ? 'p-4 space-y-2.5 bg-sky-50/40' : 'p-4 space-y-2.5'}>
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-[11px] font-mono text-slate-400 inline-flex items-center gap-1.5">
                              {isUnread && (
                                <span className="w-2 h-2 rounded-full bg-rose-500 shrink-0" title="Belum dibuka" />
                              )}
                              <span>#{rowNumber} · {order.order_number} · {formatSongDateOnly(order.created_at)}</span>
                            </p>
                            <p className="text-sm font-bold text-slate-900 truncate">{order.member_name}</p>
                            <p className="text-xs text-slate-500 truncate">{order.kwarda_qabilah}</p>
                          </div>
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg border text-[10px] font-bold shrink-0 ${statusMeta.badgeClass}`}
                          >
                            {statusMeta.label}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-2 pt-1">
                          <p className="text-xs text-slate-700">
                            <strong>{order.song_genre}</strong> · {order.vocalist_type}
                            <span className="block text-[11px] font-bold text-amber-700 tabular-nums mt-0.5">
                              Donasi: {formatRupiah(order.donation_amount)}
                            </span>
                          </p>
                          <button
                            type="button"
                            onClick={() => handleOpenDetail(order)}
                            className="min-h-[34px] px-3.5 py-1.5 rounded-xl bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            <Eye size={13} />
                            <span>Detail</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Pagination */}
                {totalPages > 1 && (
                  <div className="px-5 py-3.5 border-t border-slate-100 flex items-center justify-between gap-3 text-xs">
                    <span className="text-slate-500 font-medium">
                      Halaman <strong>{currentPage}</strong> dari <strong>{totalPages}</strong>
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={currentPage <= 1}
                        onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                        className="min-h-[34px] px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 disabled:opacity-40 text-slate-700 font-bold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <ChevronLeft size={14} /> Prev
                      </button>
                      <button
                        type="button"
                        disabled={currentPage >= totalPages}
                        onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                        className="min-h-[34px] px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 disabled:opacity-40 text-slate-700 font-bold inline-flex items-center gap-1 cursor-pointer"
                      >
                        Next <ChevronRight size={14} />
                      </button>
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      )}

      {/* SUBTAB 2: PENGATURAN REKENING DONASI */}
      {subTab === 'donation-settings' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Form Pengaturan Rekening */}
          <form
            onSubmit={handleSaveDonationSetting}
            className="lg:col-span-7 bg-white rounded-3xl border border-emerald-200/80 shadow-xs overflow-hidden"
          >
            <div className="px-5 py-4 bg-gradient-to-r from-emerald-50 via-teal-50/70 to-white border-b border-emerald-100 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-emerald-700 text-white flex items-center justify-center shrink-0">
                  <Landmark size={17} />
                </div>
                <div>
                  <h3 className="text-sm sm:text-base font-display font-bold text-slate-900">
                    {editingSettingId ? 'Ubah Pengaturan Rekening Donasi' : 'Tambah Pengaturan Rekening Donasi'}
                  </h3>
                  <p className="text-xs text-slate-600">
                    Perubahan rekening otomatis berlaku untuk pesanan lagu berikutnya tanpa mengubah arsip pesanan lama.
                  </p>
                </div>
              </div>
              {editingSettingId && (
                <button
                  type="button"
                  onClick={resetSettingForm}
                  className="text-xs font-bold text-slate-600 hover:text-slate-900 cursor-pointer"
                >
                  Batal Edit
                </button>
              )}
            </div>

            <div className="p-5 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label htmlFor="bank-name" className="text-xs font-bold text-slate-800 block">
                    Nama Bank <span className="text-rose-600">*</span>
                  </label>
                  <input
                    id="bank-name"
                    type="text"
                    required
                    maxLength={SONG_FIELD_LIMITS.BANK_NAME_MAX}
                    placeholder="Contoh: Bank Syariah Indonesia (BSI)"
                    value={bankName}
                    onChange={(e) => setBankName(e.target.value)}
                    className="w-full rounded-xl bg-slate-50 border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 focus:bg-white focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 outline-none"
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="account-number" className="text-xs font-bold text-slate-800 block">
                    Nomor Rekening <span className="text-rose-600">*</span>
                  </label>
                  <input
                    id="account-number"
                    type="text"
                    required
                    maxLength={SONG_FIELD_LIMITS.ACCOUNT_NUMBER_MAX}
                    placeholder="Contoh: 7123456789"
                    value={accountNumber}
                    onChange={(e) => setAccountNumber(e.target.value)}
                    className="w-full rounded-xl bg-slate-50 border border-slate-200 px-3.5 py-2.5 text-sm font-mono font-semibold text-slate-900 focus:bg-white focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label htmlFor="account-holder" className="text-xs font-bold text-slate-800 block">
                    Nama Pemilik Rekening <span className="text-rose-600">*</span>
                  </label>
                  <input
                    id="account-holder"
                    type="text"
                    required
                    maxLength={SONG_FIELD_LIMITS.ACCOUNT_HOLDER_MAX}
                    placeholder="Contoh: Kwartir Wilayah Hizbul Wathan Jateng"
                    value={accountHolder}
                    onChange={(e) => setAccountHolder(e.target.value)}
                    className="w-full rounded-xl bg-slate-50 border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 focus:bg-white focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 outline-none"
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="donation-amount" className="text-xs font-bold text-slate-800 block">
                    Nominal Donasi (Opsional)
                  </label>
                  <input
                    id="donation-amount"
                    type="text"
                    inputMode="numeric"
                    placeholder="Kosongkan jika sukarela, misal: 150000"
                    value={donationAmountStr}
                    onChange={(e) => setDonationAmountStr(e.target.value.replace(/[^\d]/g, ''))}
                    className="w-full rounded-xl bg-slate-50 border border-slate-200 px-3.5 py-2.5 text-sm font-mono text-slate-900 focus:bg-white focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 outline-none"
                  />
                  <p className="text-[11px] text-slate-500">
                    Pratinjau nominal: <strong className="text-emerald-800">{formatRupiah(parsedDonationAmount)}</strong>
                  </p>
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label htmlFor="payment-instruction" className="text-xs font-bold text-slate-800">
                    Instruksi Pembayaran / Konfirmasi
                  </label>
                  <span className="text-[11px] font-mono text-slate-400">
                    {paymentInstruction.length}/{SONG_FIELD_LIMITS.PAYMENT_INSTRUCTION_MAX}
                  </span>
                </div>
                <textarea
                  id="payment-instruction"
                  rows={4}
                  maxLength={SONG_FIELD_LIMITS.PAYMENT_INSTRUCTION_MAX}
                  placeholder="Contoh: Cantumkan Nomor Pesanan pada berita transfer, lalu kirimkan bukti transfer ke WhatsApp Admin SATU HW untuk verifikasi manual."
                  value={paymentInstruction}
                  onChange={(e) => setPaymentInstruction(e.target.value)}
                  className="w-full rounded-xl bg-slate-50 border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 focus:bg-white focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 outline-none resize-y"
                />
              </div>

              {/* Status Rekening Toggle */}
              <div className="rounded-2xl bg-slate-50 border border-slate-200/80 p-3.5 flex items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-bold text-slate-900">Status Rekening Donasi</p>
                  <p className="text-[11px] text-slate-600">
                    {settingIsActive
                      ? 'Aktif — Ditampilkan otomatis kepada anggota setelah mengirim pesanan lagu.'
                      : 'Nonaktif — Disimpan sebagai arsip/cadangan dan tidak ditampilkan ke anggota.'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSettingIsActive((v) => !v)}
                  className={`min-h-[36px] px-4 py-1.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer shrink-0 ${
                    settingIsActive
                      ? 'bg-emerald-700 text-white'
                      : 'bg-slate-200 text-slate-700 hover:bg-slate-300'
                  }`}
                >
                  <Power size={13} />
                  <span>{settingIsActive ? 'Aktif' : 'Nonaktif'}</span>
                </button>
              </div>

              {/* Action Buttons */}
              <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setShowPreviewModal(true)}
                  className="min-h-[42px] px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Eye size={14} />
                  <span>Pratinjau Tampilan Anggota</span>
                </button>
                <button
                  type="submit"
                  disabled={savingSetting}
                  className="min-h-[42px] px-6 py-2 rounded-xl bg-gradient-to-r from-emerald-700 to-teal-700 hover:from-emerald-800 hover:to-teal-800 text-white text-xs font-extrabold inline-flex items-center gap-2 shadow-sm cursor-pointer disabled:opacity-60"
                >
                  {savingSetting ? (
                    <Loader2 size={15} className="animate-spin" />
                  ) : (
                    <Save size={15} />
                  )}
                  <span>{editingSettingId ? 'Ubah Pengaturan' : 'Simpan Pengaturan'}</span>
                </button>
              </div>
            </div>
          </form>

          {/* Saved Bank Settings List */}
          <div className="lg:col-span-5 bg-white rounded-3xl border border-slate-200/90 shadow-xs overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-display font-bold text-slate-900">
                  Daftar Rekening Tersimpan ({donationSettings.length})
                </h3>
                <p className="text-[11px] text-slate-500">
                  Hanya 1 rekening utama yang aktif pada satu waktu.
                </p>
              </div>
              <button
                type="button"
                onClick={resetSettingForm}
                className="min-h-[32px] px-3 py-1 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
              >
                <Plus size={13} /> Baru
              </button>
            </div>

            <div className="p-4 space-y-3">
              {loadingSettings && donationSettings.length === 0 ? (
                <div className="py-8 text-center">
                  <Loader2 size={20} className="animate-spin text-emerald-700 mx-auto" />
                </div>
              ) : donationSettings.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-200 p-6 text-center space-y-1.5">
                  <Landmark size={22} className="text-slate-400 mx-auto" />
                  <p className="text-xs font-bold text-slate-700">Belum Ada Rekening Donasi</p>
                  <p className="text-[11px] text-slate-500">
                    Isi formulir di sebelah kiri untuk menambahkan rekening donasi resmi.
                  </p>
                </div>
              ) : (
                donationSettings.map((item) => (
                  <div
                    key={item.id}
                    className={`rounded-2xl border p-4 space-y-2.5 transition-all ${
                      item.is_active
                        ? 'bg-emerald-50/70 border-emerald-300 shadow-2xs'
                        : 'bg-slate-50/70 border-slate-200'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <p className="text-sm font-bold text-slate-900">{item.bank_name}</p>
                          <span
                            className={`px-2 py-0.5 rounded-md text-[10px] font-extrabold ${
                              item.is_active
                                ? 'bg-emerald-700 text-white'
                                : 'bg-slate-200 text-slate-700'
                            }`}
                          >
                            {item.is_active ? 'AKTIF UTAMA' : 'NONAKTIF'}
                          </span>
                        </div>
                        <p className="text-sm font-mono font-extrabold text-emerald-950 mt-0.5">
                          {item.account_number}
                        </p>
                        <p className="text-xs text-slate-700">a.n. {item.account_holder}</p>
                        <p className="text-[11px] text-slate-500 mt-1">
                          Nominal: <strong>{formatRupiah(item.donation_amount)}</strong>
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-200/70">
                      <button
                        type="button"
                        onClick={() => handleEditSetting(item)}
                        className="px-3 py-1.5 rounded-lg bg-white hover:bg-slate-100 border border-slate-200 text-[11px] font-bold text-slate-800 inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Edit2 size={12} /> Ubah
                      </button>
                      <button
                        type="button"
                        onClick={() => handleToggleSettingActive(item)}
                        className={`px-3 py-1.5 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer ${
                          item.is_active
                            ? 'bg-amber-100 hover:bg-amber-200 text-amber-900'
                            : 'bg-emerald-700 hover:bg-emerald-800 text-white'
                        }`}
                      >
                        <Power size={12} />
                        {item.is_active ? 'Nonaktifkan' : 'Aktifkan'}
                      </button>
                      {!item.is_active && (
                        <button
                          type="button"
                          onClick={() => setDeleteTargetSetting(item)}
                          className="px-3 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Trash2 size={12} /> Hapus
                        </button>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* MODAL DETAIL PESANAN & UPDATE STATUS (ADMIN) */}
      {selectedOrder && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl border border-slate-200 shadow-2xl w-full max-w-3xl max-h-[92vh] overflow-y-auto">
            <div className="px-5 py-4 bg-gradient-to-r from-slate-900 via-emerald-950 to-teal-900 text-white flex items-center justify-between sticky top-0 z-10">
              <div className="min-w-0">
                <p className="text-[11px] font-mono text-amber-300 font-bold">
                  {selectedOrder.order_number} · ID: {selectedOrder.id}
                </p>
                <h3 className="text-sm sm:text-base font-display font-bold truncate">
                  Detail &amp; Kelola Pesanan Lagu
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedOrder(null)}
                className="p-1.5 rounded-lg hover:bg-white/15 cursor-pointer"
                aria-label="Tutup"
              >
                <X size={18} />
              </button>
            </div>

            <div className="p-5 space-y-5">
              {/* Identitas & Detail Lagu */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="rounded-2xl bg-slate-50 border border-slate-200/80 p-4 space-y-2.5 text-xs">
                  <p className="text-xs font-extrabold text-emerald-900 flex items-center gap-1.5">
                    <UserIcon size={14} /> Identitas Anggota Pemesan
                  </p>
                  <div className="space-y-1.5">
                    <div className="flex justify-between gap-2">
                      <span className="text-slate-500">Nama Lengkap</span>
                      <span className="font-bold text-slate-900 text-right">{selectedOrder.member_name}</span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-slate-500">Nomor KTA HW</span>
                      <span className="font-mono font-bold text-slate-900 text-right">
                        {selectedOrder.member_number || '-'}
                      </span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-slate-500">Kwarda / Qabilah</span>
                      <span className="font-semibold text-slate-900 text-right">{selectedOrder.kwarda_qabilah}</span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-slate-500">Email</span>
                      <span className="font-medium text-slate-800 text-right break-all">
                        {selectedOrder.member_email || '-'}
                      </span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-slate-500">WhatsApp</span>
                      <span className="font-mono font-medium text-slate-800 text-right">
                        {selectedOrder.member_phone || '-'}
                      </span>
                    </div>
                    <div className="flex justify-between gap-2 pt-1 border-t border-slate-200/60">
                      <span className="text-slate-500 inline-flex items-center gap-1">
                        <Calendar size={12} /> Waktu Pesan
                      </span>
                      <span className="font-semibold text-slate-800 text-right">
                        {formatSongDateTime(selectedOrder.created_at)}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="rounded-2xl bg-slate-50 border border-slate-200/80 p-4 space-y-2.5 text-xs">
                  <p className="text-xs font-extrabold text-emerald-900 flex items-center gap-1.5">
                    <Music size={14} /> Spesifikasi Permintaan Lagu
                  </p>
                  <div className="space-y-2">
                    <div className="flex justify-between gap-2">
                      <span className="text-slate-500">Genre Lagu</span>
                      <span className="font-extrabold text-emerald-800">{selectedOrder.song_genre}</span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-slate-500">Pilihan Vokalis</span>
                      <span className="font-extrabold text-teal-800">{selectedOrder.vocalist_type}</span>
                    </div>
                    <div className="pt-1 border-t border-slate-200/60">
                      <span className="text-slate-500 block">Judul / Tema</span>
                      <p className="font-bold text-slate-900 mt-0.5">{selectedOrder.song_title || '-'}</p>
                    </div>
                    <div>
                      <span className="text-slate-500 block">Deskripsi Konsep</span>
                      <p className="text-slate-800 mt-0.5 whitespace-pre-line leading-relaxed">
                        {selectedOrder.song_description || '-'}
                      </p>
                    </div>
                    <div>
                      <span className="text-slate-500 block">Catatan Tambahan</span>
                      <p className="text-slate-800 mt-0.5 whitespace-pre-line leading-relaxed">
                        {selectedOrder.additional_notes || '-'}
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              {/* Arsip Rekening Donasi Snapshot & Jumlah Donasi saat Pemesanan */}
              <div className="rounded-2xl bg-emerald-50/50 border border-emerald-200/80 p-4 space-y-2.5 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-extrabold text-emerald-950 flex items-center gap-1.5">
                    <Building2 size={14} className="text-emerald-700" />
                    Rekapan Donasi &amp; Arsip Rekening Saat Pesanan Dibuat
                  </p>
                  <span className="px-2.5 py-1 rounded-lg bg-emerald-700 text-amber-300 font-display font-extrabold tabular-nums">
                    {formatRupiah(selectedOrder.donation_amount)}
                  </span>
                </div>
                {selectedOrder.donation_available_snapshot ? (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-slate-800">
                    <div>
                      <span className="text-slate-500 block">Bank</span>
                      <strong>{selectedOrder.bank_name_snapshot}</strong>
                    </div>
                    <div>
                      <span className="text-slate-500 block">No. Rekening</span>
                      <strong className="font-mono">{selectedOrder.account_number_snapshot}</strong>
                    </div>
                    <div>
                      <span className="text-slate-500 block">Atas Nama</span>
                      <strong>{selectedOrder.account_holder_snapshot}</strong>
                    </div>
                  </div>
                ) : (
                  <p className="text-amber-800 font-medium">
                    Saat pesanan ini dibuat, rekening donasi belum diaktifkan oleh Admin. Nominal pilihan anggota tetap tersimpan di atas.
                  </p>
                )}
              </div>

              {/* Admin Status Control Panel */}
              <div className="rounded-2xl border-2 border-emerald-200 bg-white p-4 sm:p-5 space-y-4">
                <div className="flex items-center gap-2">
                  <ShieldCheck size={17} className="text-emerald-700" />
                  <h4 className="text-sm font-display font-bold text-slate-900">
                    Pengelolaan Status &amp; Konfirmasi Donasi (Khusus Admin)
                  </h4>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-slate-800 block">Status Pengerjaan Pesanan</label>
                    <select
                      value={editOrderStatus}
                      onChange={(e) => setEditOrderStatus(e.target.value as SongOrderStatus)}
                      className="w-full rounded-xl bg-slate-50 border border-slate-200 px-3.5 py-2.5 text-xs sm:text-sm font-semibold text-slate-900 focus:bg-white focus:border-emerald-500 outline-none"
                    >
                      {SONG_ORDER_STATUS_LIST.map((st) => (
                        <option key={st} value={st}>
                          {SONG_ORDER_STATUS_META[st].label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-slate-800 block">
                      Status Donasi (Konfirmasi Manual Admin)
                    </label>
                    <select
                      value={editPaymentStatus}
                      onChange={(e) => setEditPaymentStatus(e.target.value as SongPaymentStatus)}
                      className="w-full rounded-xl bg-slate-50 border border-slate-200 px-3.5 py-2.5 text-xs sm:text-sm font-semibold text-slate-900 focus:bg-white focus:border-emerald-500 outline-none"
                    >
                      {SONG_PAYMENT_STATUS_LIST.map((ps) => (
                        <option key={ps} value={ps}>
                          {SONG_PAYMENT_STATUS_META[ps].label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold text-slate-800">
                      Catatan Admin untuk Anggota (ditampilkan di Riwayat Pesanan Anggota)
                    </label>
                    <span className="text-[11px] font-mono text-slate-400">
                      {editAdminNotes.length}/{SONG_FIELD_LIMITS.ADMIN_NOTES_MAX}
                    </span>
                  </div>
                  <textarea
                    rows={3}
                    maxLength={SONG_FIELD_LIMITS.ADMIN_NOTES_MAX}
                    value={editAdminNotes}
                    onChange={(e) => setEditAdminNotes(e.target.value)}
                    placeholder="Contoh: Donasi telah kami terima. Proses aransemen sedang dikerjakan, estimasi selesai 5 hari kerja."
                    className="w-full rounded-xl bg-slate-50 border border-slate-200 px-3.5 py-2.5 text-xs sm:text-sm text-slate-900 focus:bg-white focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 outline-none resize-y"
                  />
                </div>

                <div className="flex flex-wrap items-center justify-end gap-2.5">
                  <button
                    type="button"
                    onClick={() => setSelectedOrder(null)}
                    className="min-h-[40px] px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold cursor-pointer"
                  >
                    Tutup
                  </button>
                  <button
                    type="button"
                    disabled={savingOrderStatus}
                    onClick={handleSaveOrderStatus}
                    className="min-h-[40px] px-5 py-2 rounded-xl bg-gradient-to-r from-emerald-700 to-teal-700 hover:from-emerald-800 hover:to-teal-800 text-white text-xs font-extrabold inline-flex items-center gap-2 shadow-sm cursor-pointer disabled:opacity-60"
                  >
                    {savingOrderStatus ? (
                      <Loader2 size={14} className="animate-spin" />
                    ) : (
                      <Check size={14} />
                    )}
                    <span>Simpan Perubahan Status</span>
                  </button>
                </div>
              </div>

              {/* Status Audit History */}
              {selectedOrder.status_history && selectedOrder.status_history.length > 0 && (
                <div className="space-y-2">
                  <p className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                    <Clock size={13} className="text-slate-500" />
                    Riwayat Perubahan Status
                  </p>
                  <div className="rounded-2xl bg-slate-50 border border-slate-200/80 divide-y divide-slate-200/60 text-xs max-h-44 overflow-y-auto">
                    {[...selectedOrder.status_history].reverse().map((entry, idx) => (
                      <div key={idx} className="px-3.5 py-2.5 flex flex-wrap items-start justify-between gap-2">
                        <div className="space-y-0.5 min-w-0">
                          <p className="font-bold text-slate-800">
                            {SONG_ORDER_STATUS_META[entry.order_status]?.label || entry.order_status} ·{' '}
                            <span className="font-semibold text-teal-800">
                              {SONG_PAYMENT_STATUS_META[entry.payment_status]?.label || entry.payment_status}
                            </span>
                          </p>
                          {entry.note && <p className="text-slate-600">{entry.note}</p>}
                        </div>
                        <div className="text-right text-[11px] text-slate-400 shrink-0">
                          <p className="font-semibold text-slate-600">{entry.changed_by}</p>
                          <p>{formatSongDateTime(entry.changed_at)}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* PREVIEW MODAL: PRATINJAU TAMPILAN ANGGOTA */}
      {showPreviewModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl border border-slate-200 shadow-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <CheckCircle2 size={18} className="text-emerald-700" />
                <h3 className="text-sm sm:text-base font-display font-bold text-slate-900">
                  Pratinjau Tampilan Anggota (Setelah Kirim Pesanan)
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowPreviewModal(false)}
                className="p-1.5 rounded-lg hover:bg-slate-100 cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>
            <DonationBankCard
              data={previewData}
              isPreview
              onCopied={() => showToast('info', 'Tombol salin berfungsi (pratinjau).')}
            />
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setShowPreviewModal(false)}
                className="min-h-[38px] px-5 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold cursor-pointer"
              >
                Tutup Pratinjau
              </button>
            </div>
          </div>
        </div>
      )}

      {/* DELETE INACTIVE BANK SETTING CONFIRMATION MODAL */}
      {deleteTargetSetting && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl border border-slate-200 shadow-2xl w-full max-w-md p-5 space-y-4">
            <h3 className="text-base font-display font-bold text-slate-900">
              Hapus Rekening Donasi Nonaktif?
            </h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              Anda akan menghapus rekening{' '}
              <strong>
                {deleteTargetSetting.bank_name} ({deleteTargetSetting.account_number})
              </strong>
              . Arsip transaksi pada pesanan lagu yang sudah dibuat tetap aman dan tidak terpengaruh.
            </p>
            <div className="flex justify-end gap-2.5 pt-2">
              <button
                type="button"
                disabled={deletingSetting}
                onClick={() => setDeleteTargetSetting(null)}
                className="min-h-[38px] px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={deletingSetting}
                onClick={handleConfirmDeleteSetting}
                className="min-h-[38px] px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                {deletingSetting ? <Loader2 size={14} className="animate-spin" /> : <Trash2 size={14} />}
                <span>Ya, Hapus</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
