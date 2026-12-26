import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  FilePlus2,
  History,
  Inbox,
  Mail,
  RefreshCw,
  Search,
  Send,
  AlertCircle,
  Eye,
  Edit3,
  FileText,
  Trash2,
  X,
} from 'lucide-react';
import { KwardaPtmaEntity, User } from '../../types';
import {
  ESURAT_JENIS_PENGAJUAN_LIST,
  ESURAT_KLASIFIKASI_LIST,
  ESURAT_PENGAJUAN_STATUS_META,
  ESURAT_TARGET_SCOPE_LABELS,
  EsuratBundle,
  EsuratDistribusi,
  EsuratJenisPengajuan,
  EsuratKlasifikasiCode,
  EsuratPengajuan,
  formatEsuratDate,
  getTodayIsoDate,
  isValidSafeHttpUrl,
  mapJenisPengajuanToKodeKhusus,
  normalizeEsuratOrgCode,
} from '../../types/esurat';
import {
  ESURAT_SYNC_CHANNEL,
  applyLinkedOrgRestrictions,
  countUnreadDistribusiForOrg,
  deleteEsuratPengajuan,
  fetchEsuratBundle,
  filterDistribusiForOrg,
  filterPengajuanForOrg,
  getCachedEsuratBundle,
  markEsuratDistribusiRead,
  submitEsuratPengajuan,
  subscribeToOrgEsuratRealtime,
} from '../../services/esuratService';
import { markNotificationAsRead } from '../../utils/notificationUtils';
import {
  EsuratConfirmModal,
  EsuratCopyButton,
  EsuratDriveLinks,
  EsuratHistoryTimeline,
  EsuratModalShell,
  EsuratPengajuanBadge,
  EsuratToastBanner,
} from './EsuratShared';
import { EsuratPdfDriveField } from './EsuratPdfDriveField';

type KwardaEsuratTab = 'inbox' | 'ajukan' | 'status' | 'riwayat';

interface KwardaEsuratPanelProps {
  org: KwardaPtmaEntity;
  currentUser?: User | null;
  canManage: boolean;
  onBadgeChange?: (count: number) => void;
}

interface PengajuanFormState {
  id?: string;
  pemohon_jabatan: string;
  pemohon_whatsapp: string;
  pemohon_email: string;
  jenis_surat: EsuratJenisPengajuan;
  klasifikasi: EsuratKlasifikasiCode;
  perihal: string;
  tujuan: string;
  alasan: string;
  tanggal_kebutuhan: string;
  dokumen_pendukung_catatan: string;
  dokumen_pendukung_url: string;
}

const buildInitialForm = (user?: User | null, existing?: EsuratPengajuan | null): PengajuanFormState => {
  if (existing) {
    return {
      id: existing.id,
      pemohon_jabatan: existing.pemohon_jabatan || '',
      pemohon_whatsapp: existing.pemohon_whatsapp || user?.noHp || '',
      pemohon_email: existing.pemohon_email || user?.email || '',
      jenis_surat: existing.jenis_surat,
      klasifikasi: existing.klasifikasi,
      perihal: existing.perihal,
      tujuan: existing.tujuan,
      alasan: existing.alasan,
      tanggal_kebutuhan: existing.tanggal_kebutuhan || getTodayIsoDate(),
      dokumen_pendukung_catatan: existing.dokumen_pendukung_catatan || '',
      dokumen_pendukung_url: existing.dokumen_pendukung_url || '',
    };
  }
  return {
    pemohon_jabatan: '',
    pemohon_whatsapp: user?.noHp || '',
    pemohon_email: user?.email || '',
    jenis_surat: 'Surat Tugas',
    klasifikasi: 'B',
    perihal: '',
    tujuan: '',
    alasan: '',
    tanggal_kebutuhan: getTodayIsoDate(),
    dokumen_pendukung_catatan: '',
    dokumen_pendukung_url: '',
  };
};

export const KwardaEsuratPanel: React.FC<KwardaEsuratPanelProps> = ({
  org,
  currentUser,
  canManage,
  onBadgeChange,
}) => {
  const [bundle, setBundle] = useState<EsuratBundle>(() => getCachedEsuratBundle());
  const [activeTab, setActiveTab] = useState<KwardaEsuratTab>('inbox');
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [search, setSearch] = useState('');
  const [toast, setToast] = useState<{ type: 'success' | 'error' | 'info'; message: string } | null>(null);
  const [selectedDist, setSelectedDist] = useState<EsuratDistribusi | null>(null);
  const [selectedPengajuan, setSelectedPengajuan] = useState<EsuratPengajuan | null>(null);
  const [editingRevision, setEditingRevision] = useState<EsuratPengajuan | null>(null);
  const [confirmDeletePengajuan, setConfirmDeletePengajuan] = useState<EsuratPengajuan | null>(null);
  const [deletingPengajuan, setDeletingPengajuan] = useState(false);
  const [form, setForm] = useState<PengajuanFormState>(() => buildInitialForm(currentUser));

  const notify = useCallback((type: 'success' | 'error' | 'info', message: string) => {
    setToast({ type, message });
  }, []);

  const orgDistribusi = useMemo(
    () => filterDistribusiForOrg(bundle.distribusi, org.code, org.type),
    [bundle.distribusi, org.code, org.type],
  );

  const orgPengajuan = useMemo(
    () => filterPengajuanForOrg(bundle.pengajuan, org.code),
    [bundle.pengajuan, org.code],
  );

  const normOrgCode = useMemo(() => normalizeEsuratOrgCode(org.code), [org.code]);

  const readDistIds = useMemo(() => {
    const set = new Set<string>();
    bundle.penerima.forEach((p) => {
      if (normalizeEsuratOrgCode(p.org_code) === normOrgCode && p.is_read) {
        set.add(p.distribusi_id);
      }
    });
    return set;
  }, [bundle.penerima, normOrgCode]);

  const unreadInboxCount = useMemo(
    () => countUnreadDistribusiForOrg(bundle.distribusi, bundle.penerima, org.code, org.type),
    [bundle.distribusi, bundle.penerima, org.code, org.type],
  );

  const revisionCount = useMemo(
    () => orgPengajuan.filter((p) => p.status === 'Perlu Perbaikan').length,
    [orgPengajuan],
  );

  const activePengajuan = useMemo(
    () => orgPengajuan.filter((p) => p.status !== 'Selesai' && p.status !== 'Ditolak'),
    [orgPengajuan],
  );

  const finishedPengajuan = useMemo(
    () => orgPengajuan.filter((p) => p.status === 'Surat Terbit' || p.status === 'Selesai' || p.status === 'Ditolak'),
    [orgPengajuan],
  );

  useEffect(() => {
    onBadgeChange?.(unreadInboxCount + revisionCount);
  }, [unreadInboxCount, revisionCount, onBadgeChange]);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const fresh = await fetchEsuratBundle({ orgCode: org.code, orgType: org.type });
      setBundle(fresh);
    } catch {
      notify('error', 'Gagal memuat data E-Surat organisasi. Silakan coba lagi.');
    } finally {
      setLoading(false);
    }
  }, [org.code, org.type, notify]);

  useEffect(() => {
    refresh();
    const unsubRealtime = subscribeToOrgEsuratRealtime(org.code, org.type, (liveBundle) => {
      setBundle(liveBundle);
    });
    const onSync = () => {
      const cached = getCachedEsuratBundle();
      const restrictedDist = applyLinkedOrgRestrictions(cached.distribusi, cached.keluar);
      const orgDist = filterDistribusiForOrg(restrictedDist, org.code, org.type);
      const allowedDistIds = new Set(orgDist.map((d) => d.id));
      setBundle({
        masuk: [],
        keluar: [],
        pengajuan: filterPengajuanForOrg(cached.pengajuan, org.code),
        distribusi: orgDist,
        penerima: cached.penerima.filter(
          (p) => normalizeEsuratOrgCode(p.org_code) === normOrgCode && allowedDistIds.has(p.distribusi_id),
        ),
        konfigurasi: cached.konfigurasi,
        logs: [],
      });
    };
    window.addEventListener(ESURAT_SYNC_CHANNEL, onSync);
    const interval = window.setInterval(() => {
      if (typeof document === 'undefined' || document.visibilityState === 'visible') {
        refresh();
      }
    }, 30000);
    return () => {
      unsubRealtime();
      window.removeEventListener(ESURAT_SYNC_CHANNEL, onSync);
      window.clearInterval(interval);
    };
  }, [refresh, org.code, org.type, normOrgCode]);

  const handleOpenDistribusi = async (dist: EsuratDistribusi) => {
    setSelectedDist(dist);
    const userKey = currentUser?.email || currentUser?.id || '';
    markNotificationAsRead(`org-esurat-dist-${dist.id}-${org.code}`, userKey);
    markNotificationAsRead(`org-esurat-dist-${dist.id}-${normOrgCode}`, userKey);
    if (!readDistIds.has(dist.id)) {
      try {
        const updatedPenerima = await markEsuratDistribusiRead(dist, org, currentUser);
        setBundle((prev) => {
          const rest = prev.penerima.filter((p) => p.id !== updatedPenerima.id);
          return { ...prev, penerima: [updatedPenerima, ...rest] };
        });
      } catch {
        // ignore non-fatal mark-read failure
      }
    }
  };

  const handleOpenPengajuanDetail = (item: EsuratPengajuan) => {
    setSelectedPengajuan(item);
    const userKey = currentUser?.email || currentUser?.id || '';
    markNotificationAsRead(`org-esurat-status-${item.id}-${item.status}`, userKey);
  };

  const handleDeletePengajuan = async () => {
    if (!confirmDeletePengajuan) return;
    setDeletingPengajuan(true);
    try {
      await deleteEsuratPengajuan(confirmDeletePengajuan, currentUser);
      setBundle((prev) => ({
        ...prev,
        pengajuan: prev.pengajuan.filter((p) => p.id !== confirmDeletePengajuan.id),
      }));
      if (selectedPengajuan?.id === confirmDeletePengajuan.id) setSelectedPengajuan(null);
      if (editingRevision?.id === confirmDeletePengajuan.id) {
        setEditingRevision(null);
        setForm(buildInitialForm(currentUser));
      }
      notify('success', `Pengajuan ${confirmDeletePengajuan.nomor_pengajuan} berhasil dihapus.`);
      setConfirmDeletePengajuan(null);
    } catch (err: any) {
      notify('error', err?.message || 'Gagal menghapus pengajuan surat.');
    } finally {
      setDeletingPengajuan(false);
    }
  };

  const handleStartRevision = (item: EsuratPengajuan) => {
    setEditingRevision(item);
    setForm(buildInitialForm(currentUser, item));
    setSelectedPengajuan(null);
    setActiveTab('ajukan');
  };

  const handleCancelRevision = () => {
    setEditingRevision(null);
    setForm(buildInitialForm(currentUser));
  };

  const handleJenisChange = (jenis: EsuratJenisPengajuan) => {
    const mapped = mapJenisPengajuanToKodeKhusus(jenis);
    setForm((prev) => ({ ...prev, jenis_surat: jenis, klasifikasi: mapped.klasifikasi }));
  };

  const handleSubmitPengajuan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManage) {
      notify('error', 'Anda tidak memiliki hak kelola untuk mengirim pengajuan surat atas nama organisasi ini.');
      return;
    }
    if (!form.perihal.trim() || !form.tujuan.trim() || !form.alasan.trim()) {
      notify('error', 'Perihal, tujuan surat, dan alasan/uraian kebutuhan wajib diisi.');
      return;
    }
    if (form.dokumen_pendukung_url.trim() && !isValidSafeHttpUrl(form.dokumen_pendukung_url.trim())) {
      notify('error', 'Tautan dokumen pendukung harus diawali http:// atau https://');
      return;
    }

    setSubmitting(true);
    try {
      const saved = await submitEsuratPengajuan(
        {
          id: editingRevision?.id,
          org,
          pemohon_jabatan: form.pemohon_jabatan.trim() || `Pengurus ${org.type}`,
          pemohon_whatsapp: form.pemohon_whatsapp.trim(),
          pemohon_email: form.pemohon_email.trim(),
          jenis_surat: form.jenis_surat,
          klasifikasi: form.klasifikasi,
          perihal: form.perihal.trim(),
          tujuan: form.tujuan.trim(),
          alasan: form.alasan.trim(),
          tanggal_kebutuhan: form.tanggal_kebutuhan || getTodayIsoDate(),
          dokumen_pendukung_catatan: form.dokumen_pendukung_catatan.trim(),
          dokumen_pendukung_url: form.dokumen_pendukung_url.trim(),
        },
        currentUser,
      );
      setBundle((prev) => {
        const rest = prev.pengajuan.filter((p) => p.id !== saved.id);
        return { ...prev, pengajuan: [saved, ...rest] };
      });
      notify(
        'success',
        editingRevision
          ? `Perbaikan pengajuan ${saved.nomor_pengajuan} berhasil dikirim ulang ke Kwarwil.`
          : `Pengajuan surat ${saved.nomor_pengajuan} berhasil dikirim dan menunggu verifikasi Kwarwil.`,
      );
      setEditingRevision(null);
      setForm(buildInitialForm(currentUser));
      setActiveTab('status');
    } catch (err: any) {
      notify('error', err?.message || 'Gagal mengirim pengajuan surat.');
    } finally {
      setSubmitting(false);
    }
  };

  const q = search.trim().toLowerCase();
  const filteredInbox = useMemo(() => {
    if (!q) return orgDistribusi;
    return orgDistribusi.filter(
      (d) =>
        d.nomor_surat.toLowerCase().includes(q) ||
        d.judul_surat.toLowerCase().includes(q) ||
        d.perihal.toLowerCase().includes(q) ||
        d.kategori.toLowerCase().includes(q),
    );
  }, [orgDistribusi, q]);

  const filteredStatus = useMemo(() => {
    if (!q) return orgPengajuan;
    return orgPengajuan.filter(
      (p) =>
        p.nomor_pengajuan.toLowerCase().includes(q) ||
        p.perihal.toLowerCase().includes(q) ||
        p.jenis_surat.toLowerCase().includes(q) ||
        p.status.toLowerCase().includes(q) ||
        (p.nomor_surat_terbit || '').toLowerCase().includes(q),
    );
  }, [orgPengajuan, q]);

  const filteredRiwayat = useMemo(() => {
    if (!q) return finishedPengajuan;
    return finishedPengajuan.filter(
      (p) =>
        p.nomor_pengajuan.toLowerCase().includes(q) ||
        p.perihal.toLowerCase().includes(q) ||
        (p.nomor_surat_terbit || '').toLowerCase().includes(q),
    );
  }, [finishedPengajuan, q]);

  const readInboxCount = orgDistribusi.length - unreadInboxCount;

  return (
    <div className="space-y-4 sm:space-y-5 pb-20 xl:pb-0">
      {/* Header Banner */}
      <div className="rounded-2xl border border-emerald-200/70 bg-gradient-to-br from-emerald-900 via-teal-800 to-emerald-800 p-4 sm:p-5 text-white shadow-sm">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-amber-300 text-xs font-bold uppercase tracking-wider">
              <Mail className="h-4 w-4" />
              E-Surat • {org.type} {org.name}
            </div>
            <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight">
              Administrasi Persuratan Terintegrasi
            </h2>
            <p className="text-xs sm:text-sm text-emerald-100/90 max-w-2xl">
              Terima surat resmi dari Kwarwil HW Jawa Tengah, ajukan kebutuhan surat organisasi, dan pantau status penerbitan nomor resmi secara realtime.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={refresh}
              disabled={loading}
              className="inline-flex items-center gap-2 rounded-xl border border-white/25 bg-white/10 px-3.5 py-2 text-xs font-bold text-white backdrop-blur-xs transition hover:bg-white/20 disabled:opacity-60"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              Sinkronkan
            </button>
            {canManage && (
              <button
                type="button"
                onClick={() => {
                  setEditingRevision(null);
                  setForm(buildInitialForm(currentUser));
                  setActiveTab('ajukan');
                }}
                className="inline-flex items-center gap-2 rounded-xl bg-amber-400 px-3.5 py-2 text-xs font-bold text-emerald-950 shadow-sm transition hover:bg-amber-300"
              >
                <FilePlus2 className="h-3.5 w-3.5" />
                Ajukan Surat Baru
              </button>
            )}
          </div>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-xl border border-white/15 bg-white/10 p-3">
            <p className="text-[11px] font-medium text-emerald-100">Surat Masuk Kwarwil</p>
            <p className="mt-1 text-2xl font-extrabold">{orgDistribusi.length}</p>
          </div>
          <div className="rounded-xl border border-white/15 bg-white/10 p-3">
            <p className="text-[11px] font-medium text-amber-200">Belum Dibaca</p>
            <p className="mt-1 text-2xl font-extrabold text-amber-300">{unreadInboxCount}</p>
          </div>
          <div className="rounded-xl border border-white/15 bg-white/10 p-3">
            <p className="text-[11px] font-medium text-emerald-100">Pengajuan Aktif</p>
            <p className="mt-1 text-2xl font-extrabold">{activePengajuan.length}</p>
          </div>
          <div className="rounded-xl border border-white/15 bg-white/10 p-3">
            <p className="text-[11px] font-medium text-orange-200">Perlu Perbaikan</p>
            <p className="mt-1 text-2xl font-extrabold text-orange-300">{revisionCount}</p>
          </div>
        </div>
      </div>

      <EsuratToastBanner toast={toast} onDismiss={() => setToast(null)} />

      {unreadInboxCount > 0 && activeTab !== 'inbox' && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs text-amber-950 shadow-2xs">
          <div className="flex items-center gap-2.5">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-amber-400 text-emerald-950 font-extrabold">{unreadInboxCount}</span>
            <p className="font-semibold">
              Ada <strong>{unreadInboxCount} surat masuk baru</strong> dari Kwarwil HW Jawa Tengah yang belum dibaca. Notifikasi akan hilang otomatis setelah surat dibuka.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setActiveTab('inbox')}
            className="rounded-xl bg-emerald-700 px-3 py-1.5 font-bold text-white hover:bg-emerald-800"
          >
            Buka Surat Masuk
          </button>
        </div>
      )}

      {/* Sub-tab Navigation */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2 overflow-x-auto pb-1 sm:pb-0 sm:flex-wrap no-scrollbar">
          <button
            type="button"
            onClick={() => setActiveTab('inbox')}
            className={`shrink-0 whitespace-nowrap inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-bold transition ${
              activeTab === 'inbox'
                ? 'border-emerald-700 bg-emerald-700 text-white shadow-sm'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            <Inbox className="h-3.5 w-3.5" />
            Surat dari Kwarwil
            {unreadInboxCount > 0 && (
              <span className={`rounded-full px-1.5 py-0.5 text-[10px] font-extrabold ${activeTab === 'inbox' ? 'bg-amber-400 text-emerald-950' : 'bg-rose-500 text-white'}`}>
                {unreadInboxCount}
              </span>
            )}
          </button>

          {canManage && (
            <button
              type="button"
              onClick={() => setActiveTab('ajukan')}
              className={`shrink-0 whitespace-nowrap inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-bold transition ${
                activeTab === 'ajukan'
                  ? 'border-emerald-700 bg-emerald-700 text-white shadow-sm'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              <FilePlus2 className="h-3.5 w-3.5" />
              {editingRevision ? 'Perbaiki Pengajuan' : 'Ajukan Surat'}
            </button>
          )}

          <button
            type="button"
            onClick={() => setActiveTab('status')}
            className={`shrink-0 whitespace-nowrap inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-bold transition ${
              activeTab === 'status'
                ? 'border-emerald-700 bg-emerald-700 text-white shadow-sm'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            <Clock className="h-3.5 w-3.5" />
            Status Pengajuan
            {revisionCount > 0 && (
              <span className={`rounded-full px-1.5 py-0.5 text-[10px] font-extrabold ${activeTab === 'status' ? 'bg-orange-400 text-emerald-950' : 'bg-orange-500 text-white'}`}>
                {revisionCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('riwayat')}
            className={`shrink-0 whitespace-nowrap inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-bold transition ${
              activeTab === 'riwayat'
                ? 'border-emerald-700 bg-emerald-700 text-white shadow-sm'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            <History className="h-3.5 w-3.5" />
            Riwayat Surat
          </button>
        </div>

        {activeTab !== 'ajukan' && (
          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nomor, perihal..."
              className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-9 pr-9 text-xs text-slate-800 outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                aria-label="Hapus pencarian"
                className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        )}
      </div>

      {/* TAB 1: SURAT DARI KWARWIL */}
      {activeTab === 'inbox' && (
        <div className="rounded-2xl border border-slate-200 bg-white shadow-2xs overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-5 py-3.5">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Surat Resmi dari Kwarwil HW Jawa Tengah</h3>
              <p className="text-xs text-slate-500">
                {readInboxCount} sudah dibaca • {unreadInboxCount} belum dibaca
              </p>
            </div>
          </div>

          {filteredInbox.length === 0 ? (
            <div className="p-10 text-center">
              <Inbox className="mx-auto h-10 w-10 text-slate-300" />
              <p className="mt-2 text-sm font-semibold text-slate-700">Belum ada surat masuk dari Kwarwil</p>
              <p className="mt-1 text-xs text-slate-500">Surat resmi yang didistribusikan ke {org.type} {org.name} akan tampil otomatis di sini.</p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {filteredInbox.map((dist) => {
                const isRead = readDistIds.has(dist.id);
                return (
                  <div
                    key={dist.id}
                    className={`flex flex-col gap-3 px-5 py-4 transition sm:flex-row sm:items-center sm:justify-between ${
                      isRead ? 'bg-white hover:bg-slate-50/70' : 'bg-emerald-50/45 hover:bg-emerald-50/75'
                    }`}
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        {!isRead ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800 border border-amber-200">
                            Baru
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                            <CheckCircle2 className="h-3 w-3 text-emerald-600" /> Dibaca
                          </span>
                        )}
                        <span className="font-mono text-xs font-bold text-emerald-800">{dist.nomor_surat}</span>
                        <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600">
                          {dist.kategori || `Klas. ${dist.klasifikasi}`}
                        </span>
                      </div>
                      <h4 className="text-sm font-bold text-slate-900">{dist.judul_surat || dist.perihal}</h4>
                      <p className="text-xs text-slate-500">
                        Tanggal surat: {formatEsuratDate(dist.tanggal_surat)} • Didistribusikan: {formatEsuratDate(dist.distributed_at, true)}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleOpenDistribusi(dist)}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-800 transition hover:bg-emerald-700 hover:text-white"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        Buka Surat
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: AJUKAN / PERBAIKI SURAT */}
      {activeTab === 'ajukan' && canManage && (
        <form onSubmit={handleSubmitPengajuan} className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-2xs space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
            <div>
              <h3 className="text-base font-bold text-slate-900">
                {editingRevision ? `Perbaikan Pengajuan ${editingRevision.nomor_pengajuan}` : 'Formulir Pengajuan Surat ke Kwarwil'}
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Identitas pengaju: <strong>{org.type} {org.name}</strong> ({org.code}) • Pemohon: <strong>{currentUser?.namaLengkap || currentUser?.email || '-'}</strong>
              </p>
            </div>
            {editingRevision && (
              <button
                type="button"
                onClick={handleCancelRevision}
                className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50"
              >
                Batal Revisi
              </button>
            )}
          </div>

          {editingRevision && editingRevision.catatan_admin && (
            <div className="flex items-start gap-2.5 rounded-xl border border-orange-200 bg-orange-50 p-3.5 text-xs text-orange-900">
              <AlertCircle className="h-4 w-4 shrink-0 text-orange-600 mt-0.5" />
              <div>
                <p className="font-bold">Catatan Perbaikan dari Admin Kwarwil:</p>
                <p className="mt-0.5 leading-relaxed">{editingRevision.catatan_admin}</p>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">Jabatan Pemohon *</label>
              <input
                type="text"
                required
                value={form.pemohon_jabatan}
                onChange={(e) => setForm((p) => ({ ...p, pemohon_jabatan: e.target.value }))}
                placeholder="Contoh: Ketua / Sekretaris"
                className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">No. WhatsApp / HP</label>
              <input
                type="text"
                value={form.pemohon_whatsapp}
                onChange={(e) => setForm((p) => ({ ...p, pemohon_whatsapp: e.target.value }))}
                placeholder="08xxxxxxxxxx"
                className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">Email Kontak</label>
              <input
                type="email"
                value={form.pemohon_email}
                onChange={(e) => setForm((p) => ({ ...p, pemohon_email: e.target.value }))}
                placeholder="email@organisasi.id"
                className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">Jenis Surat yang Diajukan *</label>
              <select
                value={form.jenis_surat}
                onChange={(e) => handleJenisChange(e.target.value as EsuratJenisPengajuan)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"
              >
                {ESURAT_JENIS_PENGAJUAN_LIST.map((j) => (
                  <option key={j} value={j}>{j}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">Klasifikasi Surat *</label>
              <select
                value={form.klasifikasi}
                onChange={(e) => setForm((p) => ({ ...p, klasifikasi: e.target.value as EsuratKlasifikasiCode }))}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"
              >
                {ESURAT_KLASIFIKASI_LIST.map((k) => (
                  <option key={k.code} value={k.code}>{k.label}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">Tanggal Kebutuhan *</label>
              <input
                type="date"
                required
                value={form.tanggal_kebutuhan}
                onChange={(e) => setForm((p) => ({ ...p, tanggal_kebutuhan: e.target.value }))}
                className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">Perihal / Judul Kebutuhan *</label>
              <input
                type="text"
                required
                value={form.perihal}
                onChange={(e) => setForm((p) => ({ ...p, perihal: e.target.value }))}
                placeholder="Contoh: Permohonan SK Pengurus Kwarda Periode..."
                className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">Tujuan Surat *</label>
              <input
                type="text"
                required
                value={form.tujuan}
                onChange={(e) => setForm((p) => ({ ...p, tujuan: e.target.value }))}
                placeholder="Contoh: Pimpinan Daerah Muhammadiyah / Panitia Kegiatan"
                className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-slate-700">Alasan / Uraian Kebutuhan *</label>
            <textarea
              required
              rows={4}
              value={form.alasan}
              onChange={(e) => setForm((p) => ({ ...p, alasan: e.target.value }))}
              placeholder="Jelaskan latar belakang, nama kegiatan/personalia yang terkait, serta rincian kebutuhan surat..."
              className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"
            />
          </div>

          <div className="space-y-4">
            <EsuratPdfDriveField
              label="Dokumen Pendukung (Upload PDF ke Drive / Tautan Google Drive)"
              value={form.dokumen_pendukung_url}
              onChangeUrl={(url) => setForm((p) => ({ ...p, dokumen_pendukung_url: url }))}
              onUploaded={(res) => {
                setForm((p) => ({
                  ...p,
                  dokumen_pendukung_url: res.url,
                  dokumen_pendukung_catatan: p.dokumen_pendukung_catatan.trim()
                    ? p.dokumen_pendukung_catatan
                    : res.fileName,
                }));
              }}
              category="pengajuan"
              folderUrl={bundle.konfigurasi.folder_drive_pengajuan_url || bundle.konfigurasi.folder_drive_utama_url}
              folderLinkLabel="Buka Folder Pengajuan"
              prefixHint={`${org.code}_${form.jenis_surat}`}
              placeholder="https://drive.google.com/..."
              helperText="Unggah file PDF langsung ke Google Drive penyimpanan, atau tempel tautan Google Drive secara manual."
              onNotify={notify}
              disabled={submitting}
            />
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">Catatan Lampiran Pendukung</label>
              <input
                type="text"
                value={form.dokumen_pendukung_catatan}
                onChange={(e) => setForm((p) => ({ ...p, dokumen_pendukung_catatan: e.target.value }))}
                placeholder="Contoh: Proposal kegiatan & daftar nama peserta"
                className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-3 border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={() => {
                setEditingRevision(null);
                setForm(buildInitialForm(currentUser));
              }}
              className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
            >
              Reset Form
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-700 px-5 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-emerald-800 disabled:opacity-60"
            >
              <Send className="h-3.5 w-3.5" />
              {submitting ? 'Mengirim...' : editingRevision ? 'Kirim Ulang Perbaikan' : 'Kirim Pengajuan ke Kwarwil'}
            </button>
          </div>
        </form>
      )}

      {/* TAB 3: STATUS PENGAJUAN */}
      {activeTab === 'status' && (
        <div className="rounded-2xl border border-slate-200 bg-white shadow-2xs overflow-hidden">
          <div className="border-b border-slate-100 px-5 py-3.5">
            <h3 className="text-sm font-bold text-slate-900">Daftar & Status Pengajuan Surat</h3>
            <p className="text-xs text-slate-500">Pantau proses verifikasi, perbaikan, hingga penerbitan nomor surat resmi dari Kwarwil.</p>
          </div>
          {filteredStatus.length === 0 ? (
            <div className="p-10 text-center">
              <FileText className="mx-auto h-10 w-10 text-slate-300" />
              <p className="mt-2 text-sm font-semibold text-slate-700">Belum ada pengajuan surat</p>
              <p className="mt-1 text-xs text-slate-500">Klik tombol “Ajukan Surat Baru” untuk mengirim permohonan surat ke Kwarwil.</p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {filteredStatus.map((item) => {
                const statusMeta = ESURAT_PENGAJUAN_STATUS_META[item.status];
                return (
                  <div key={item.id} className="flex flex-col gap-3 px-5 py-4 hover:bg-slate-50/70 sm:flex-row sm:items-center sm:justify-between">
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-bold text-slate-700">{item.nomor_pengajuan}</span>
                        <EsuratPengajuanBadge status={item.status} />
                        <span className="text-[11px] text-slate-500">{item.jenis_surat}</span>
                      </div>
                      <h4 className="text-sm font-bold text-slate-900">{item.perihal}</h4>
                      <p className="text-xs text-slate-500">
                        Diajukan: {formatEsuratDate(item.created_at, true)} • Tujuan: {item.tujuan}
                      </p>
                      {item.nomor_surat_terbit && (
                        <p className="text-xs font-bold text-emerald-700">
                          Nomor Resmi Terbit: <span className="font-mono">{item.nomor_surat_terbit}</span>
                        </p>
                      )}
                      {item.status === 'Perlu Perbaikan' && item.catatan_admin && (
                        <p className="text-xs text-orange-700 font-medium">
                          Catatan Admin: {item.catatan_admin}
                        </p>
                      )}
                      {item.status === 'Ditolak' && item.alasan_penolakan && (
                        <p className="text-xs text-rose-700 font-medium">
                          Alasan Penolakan: {item.alasan_penolakan}
                        </p>
                      )}
                      {!item.nomor_surat_terbit && statusMeta && (
                        <p className="text-[11px] text-slate-400">{statusMeta.description}</p>
                      )}
                    </div>
                    <div className="flex shrink-0 flex-wrap items-center gap-2">
                      {canManage && item.status === 'Perlu Perbaikan' && (
                        <button
                          type="button"
                          onClick={() => handleStartRevision(item)}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-orange-600 px-3 py-2 text-xs font-bold text-white transition hover:bg-orange-700"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                          Perbaiki
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleOpenPengajuanDetail(item)}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 transition hover:bg-slate-100"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        Detail
                      </button>
                      {canManage && !item.nomor_surat_terbit && (
                        <button
                          type="button"
                          onClick={() => setConfirmDeletePengajuan(item)}
                          className="rounded-xl border border-rose-200 bg-rose-50 p-2 text-rose-600 transition hover:bg-rose-100"
                          title="Hapus Pengajuan"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 4: RIWAYAT SURAT */}
      {activeTab === 'riwayat' && (
        <div className="rounded-2xl border border-slate-200 bg-white shadow-2xs overflow-hidden">
          <div className="border-b border-slate-100 px-5 py-3.5">
            <h3 className="text-sm font-bold text-slate-900">Riwayat Surat Terbit, Selesai & Ditolak</h3>
            <p className="text-xs text-slate-500">Arsip pengajuan yang telah memiliki keputusan akhir beserta dokumen hasil resmi.</p>
          </div>
          {filteredRiwayat.length === 0 ? (
            <div className="p-10 text-center">
              <History className="mx-auto h-10 w-10 text-slate-300" />
              <p className="mt-2 text-sm font-semibold text-slate-700">Belum ada riwayat surat selesai</p>
            </div>
          ) : (
            <>
              {/* Mobile & iPad Card View (< xl) */}
              <div className="block xl:hidden">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 p-3 sm:p-4 bg-slate-50/40">
                  {filteredRiwayat.map((item) => (
                    <div
                      key={`riwayat-card-${item.id}`}
                      className="flex flex-col justify-between gap-3 rounded-2xl border border-slate-200/90 bg-white p-3.5 sm:p-4 shadow-2xs"
                    >
                      <div className="space-y-2.5">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0 flex-1">
                            <p className="font-mono text-xs font-bold text-slate-800 break-all">{item.nomor_pengajuan}</p>
                            {item.nomor_surat_terbit && (
                              <p className="mt-0.5 font-mono text-[11px] font-bold text-emerald-700 break-all">{item.nomor_surat_terbit}</p>
                            )}
                          </div>
                          <div className="shrink-0">
                            <EsuratPengajuanBadge status={item.status} />
                          </div>
                        </div>

                        <div className="border-t border-slate-100 pt-2.5">
                          <h4 className="text-sm font-bold text-slate-900 leading-snug break-words">{item.perihal}</h4>
                          <p className="mt-0.5 text-[11px] text-slate-500">{item.jenis_surat} • {formatEsuratDate(item.updated_at)}</p>
                        </div>

                        <div className="border-t border-slate-100 pt-2.5">
                          <p className="mb-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">Dokumen Hasil</p>
                          <EsuratDriveLinks url={item.file_hasil_drive_url} compact />
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-2 border-t border-slate-100 pt-2.5">
                        <button
                          type="button"
                          onClick={() => handleOpenPengajuanDetail(item)}
                          className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100"
                        >
                          <Eye className="h-3.5 w-3.5" /> Detail
                        </button>
                        {canManage && !item.nomor_surat_terbit && (
                          <button
                            type="button"
                            onClick={() => setConfirmDeletePengajuan(item)}
                            className="rounded-xl border border-rose-200 bg-rose-50 p-2 text-rose-600 hover:bg-rose-100"
                            title="Hapus Pengajuan"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Desktop Table View (xl+) */}
              <div className="hidden xl:block overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                    <tr>
                      <th className="px-4 py-3 font-bold">No. Pengajuan / Resmi</th>
                      <th className="px-4 py-3 font-bold">Perihal & Jenis</th>
                      <th className="px-4 py-3 font-bold">Status</th>
                      <th className="px-4 py-3 font-bold">Dokumen Hasil</th>
                      <th className="px-4 py-3 font-bold text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredRiwayat.map((item) => (
                      <tr key={item.id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-3 align-top">
                          <p className="font-mono font-bold text-slate-800">{item.nomor_pengajuan}</p>
                          {item.nomor_surat_terbit && (
                            <p className="mt-0.5 font-mono text-[11px] font-bold text-emerald-700">{item.nomor_surat_terbit}</p>
                          )}
                        </td>
                        <td className="px-4 py-3 align-top">
                          <p className="font-bold text-slate-900">{item.perihal}</p>
                          <p className="text-[11px] text-slate-500">{item.jenis_surat} • {formatEsuratDate(item.updated_at)}</p>
                        </td>
                        <td className="px-4 py-3 align-top">
                          <EsuratPengajuanBadge status={item.status} />
                        </td>
                        <td className="px-4 py-3 align-top">
                          <EsuratDriveLinks url={item.file_hasil_drive_url} compact />
                        </td>
                        <td className="px-4 py-3 align-top text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleOpenPengajuanDetail(item)}
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-bold text-slate-700 hover:bg-slate-100"
                            >
                              <Eye className="h-3 w-3" /> Detail
                            </button>
                            {canManage && !item.nomor_surat_terbit && (
                              <button
                                type="button"
                                onClick={() => setConfirmDeletePengajuan(item)}
                                className="rounded-lg border border-rose-200 bg-rose-50 p-1.5 text-rose-600 hover:bg-rose-100"
                                title="Hapus Pengajuan"
                              >
                                <Trash2 className="h-3 w-3" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      )}

      {/* Modal Detail Surat dari Kwarwil */}
      {selectedDist && (
        <EsuratModalShell
          subtitle={`Surat Resmi Kwarwil • ${ESURAT_TARGET_SCOPE_LABELS[selectedDist.target_scope]}`}
          title={selectedDist.judul_surat || selectedDist.perihal}
          onClose={() => setSelectedDist(null)}
        >
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3.5">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wide text-emerald-700">Nomor Surat Resmi</p>
                <p className="font-mono text-sm font-extrabold text-emerald-950">{selectedDist.nomor_surat}</p>
              </div>
              <EsuratCopyButton text={selectedDist.nomor_surat} label="Salin Nomor" />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 text-xs">
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                <p className="text-slate-500">Tanggal Surat</p>
                <p className="mt-0.5 font-bold text-slate-900">{formatEsuratDate(selectedDist.tanggal_surat)}</p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                <p className="text-slate-500">Kategori / Klasifikasi</p>
                <p className="mt-0.5 font-bold text-slate-900">{selectedDist.kategori || '-'} • Klas. {selectedDist.klasifikasi}</p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 sm:col-span-2">
                <p className="text-slate-500">Perihal</p>
                <p className="mt-0.5 font-bold text-slate-900">{selectedDist.perihal}</p>
              </div>
              {selectedDist.catatan && (
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 sm:col-span-2">
                  <p className="text-slate-500">Catatan / Arahan Kwarwil</p>
                  <p className="mt-0.5 text-slate-800 whitespace-pre-wrap leading-relaxed">{selectedDist.catatan}</p>
                </div>
              )}
            </div>

            <div className="rounded-xl border border-slate-200 p-3.5">
              <p className="mb-2 text-xs font-bold text-slate-800">Dokumen Surat Resmi</p>
              <EsuratDriveLinks url={selectedDist.drive_url} fileName={selectedDist.drive_file_name} />
            </div>
          </div>
        </EsuratModalShell>
      )}

      {/* Modal Detail Pengajuan */}
      {selectedPengajuan && (
        <EsuratModalShell
          subtitle={`Pengajuan ${selectedPengajuan.nomor_pengajuan}`}
          title={selectedPengajuan.perihal}
          onClose={() => setSelectedPengajuan(null)}
        >
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <EsuratPengajuanBadge status={selectedPengajuan.status} />
              {selectedPengajuan.nomor_surat_terbit && (
                <div className="flex items-center gap-2">
                  <span className="font-mono text-xs font-extrabold text-emerald-800 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-lg">
                    {selectedPengajuan.nomor_surat_terbit}
                  </span>
                  <EsuratCopyButton text={selectedPengajuan.nomor_surat_terbit} />
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 text-xs">
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                <p className="text-slate-500">Jenis & Klasifikasi</p>
                <p className="mt-0.5 font-bold text-slate-900">{selectedPengajuan.jenis_surat} ({selectedPengajuan.klasifikasi})</p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                <p className="text-slate-500">Tanggal Kebutuhan</p>
                <p className="mt-0.5 font-bold text-slate-900">{formatEsuratDate(selectedPengajuan.tanggal_kebutuhan)}</p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 sm:col-span-2">
                <p className="text-slate-500">Tujuan Surat</p>
                <p className="mt-0.5 font-bold text-slate-900">{selectedPengajuan.tujuan}</p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 sm:col-span-2">
                <p className="text-slate-500">Alasan / Uraian Kebutuhan</p>
                <p className="mt-0.5 text-slate-800 whitespace-pre-wrap leading-relaxed">{selectedPengajuan.alasan}</p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                <p className="text-slate-500">Pemohon</p>
                <p className="mt-0.5 font-bold text-slate-900">{selectedPengajuan.pemohon_nama}</p>
                <p className="text-[11px] text-slate-500">{selectedPengajuan.pemohon_jabatan} • {selectedPengajuan.pemohon_whatsapp || '-'}</p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                <p className="text-slate-500">Dokumen Pendukung</p>
                <div className="mt-1">
                  <EsuratDriveLinks url={selectedPengajuan.dokumen_pendukung_url} compact />
                </div>
                {selectedPengajuan.dokumen_pendukung_catatan && (
                  <p className="mt-1 text-[11px] text-slate-500">{selectedPengajuan.dokumen_pendukung_catatan}</p>
                )}
              </div>
            </div>

            {selectedPengajuan.catatan_admin && (
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                <p className="font-bold">Catatan Admin Kwarwil:</p>
                <p className="mt-0.5 whitespace-pre-wrap">{selectedPengajuan.catatan_admin}</p>
              </div>
            )}

            {selectedPengajuan.alasan_penolakan && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-900">
                <p className="font-bold">Alasan Penolakan:</p>
                <p className="mt-0.5 whitespace-pre-wrap">{selectedPengajuan.alasan_penolakan}</p>
              </div>
            )}

            {selectedPengajuan.file_hasil_drive_url && (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3.5">
                <p className="mb-2 text-xs font-bold text-emerald-900">File Surat Hasil Resmi</p>
                <EsuratDriveLinks url={selectedPengajuan.file_hasil_drive_url} />
              </div>
            )}

            {canManage && selectedPengajuan.status === 'Perlu Perbaikan' && (
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => handleStartRevision(selectedPengajuan)}
                  className="inline-flex items-center gap-2 rounded-xl bg-orange-600 px-4 py-2 text-xs font-bold text-white hover:bg-orange-700"
                >
                  <Edit3 className="h-3.5 w-3.5" />
                  Perbaiki & Ajukan Ulang
                </button>
              </div>
            )}

            <div>
              <p className="mb-2 text-xs font-bold text-slate-800">Riwayat Proses</p>
              <EsuratHistoryTimeline entries={selectedPengajuan.history} />
            </div>

            {canManage && !selectedPengajuan.nomor_surat_terbit && (
              <div className="flex justify-end border-t border-slate-200 pt-3">
                <button
                  type="button"
                  onClick={() => setConfirmDeletePengajuan(selectedPengajuan)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-bold text-rose-700 hover:bg-rose-100"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Hapus Pengajuan
                </button>
              </div>
            )}
          </div>
        </EsuratModalShell>
      )}

      {confirmDeletePengajuan && (
        <EsuratConfirmModal
          title="Hapus Pengajuan Surat?"
          message={`Pengajuan "${confirmDeletePengajuan.nomor_pengajuan} — ${confirmDeletePengajuan.perihal}" akan dihapus permanen dari sistem dan Spreadsheet.`}
          confirmLabel="Hapus Permanen"
          danger
          loading={deletingPengajuan}
          onConfirm={handleDeletePengajuan}
          onCancel={() => setConfirmDeletePengajuan(null)}
        />
      )}
    </div>
  );
};
