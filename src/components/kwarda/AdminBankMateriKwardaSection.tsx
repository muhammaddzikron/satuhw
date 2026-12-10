import React, { useMemo, useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  Clock,
  Edit2,
  ExternalLink,
  FolderOpen,
  RefreshCw,
  RotateCcw,
  Save,
  Trash2,
  X,
  XCircle,
  AlertCircle,
  Building2,
  Link as LinkIcon
} from 'lucide-react';
import { MateriApprovalStatus, MateriOrgItem } from '../../types';
import { kwardaPtmaService } from '../../services/kwardaPtmaService';
import {
  SUGGESTED_KATEGORI_MATERI,
  getKwardaPtmaByCode,
  getKwardaPtmaMasterList,
  isValidProposalUrl
} from '../../utils/kwardaPtmaUtils';

interface AdminBankMateriKwardaSectionProps {
  items: MateriOrgItem[];
  loading?: boolean;
  searchQuery: string;
  adminName: string;
  onRefresh: () => Promise<void> | void;
  onSynced: () => Promise<void> | void;
  showToast: (type: 'success' | 'error' | 'info', msg: string) => void;
}

type StatusFilterKey = 'all' | MateriApprovalStatus;

const STATUS_PRIORITY: Record<MateriApprovalStatus, number> = {
  pending: 0,
  approved: 1,
  rejected: 2
};

export const AdminBankMateriKwardaSection: React.FC<AdminBankMateriKwardaSectionProps> = ({
  items,
  loading = false,
  searchQuery,
  adminName,
  onRefresh,
  onSynced,
  showToast
}) => {
  const [statusFilter, setStatusFilter] = useState<StatusFilterKey>('all');
  const [orgFilter, setOrgFilter] = useState<string>('ALL');
  const [kategoriFilter, setKategoriFilter] = useState<string>('ALL');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);

  // Reject modal state
  const [rejectTarget, setRejectTarget] = useState<MateriOrgItem | null>(null);
  const [rejectNote, setRejectNote] = useState('');

  // Delete modal state
  const [deleteTarget, setDeleteTarget] = useState<MateriOrgItem | null>(null);

  // Edit modal state
  const [editTarget, setEditTarget] = useState<MateriOrgItem | null>(null);
  const [editNamaMateri, setEditNamaMateri] = useState('');
  const [editLinkDrive, setEditLinkDrive] = useState('');
  const [editKategori, setEditKategori] = useState('');
  const [editCustomKategori, setEditCustomKategori] = useState('');
  const [editPemateri, setEditPemateri] = useState('');
  const [editKeterangan, setEditKeterangan] = useState('');
  const [editStatus, setEditStatus] = useState<MateriApprovalStatus>('pending');
  const [editError, setEditError] = useState('');

  const masterList = useMemo(() => getKwardaPtmaMasterList(), []);

  const counts = useMemo(() => {
    let pending = 0;
    let approved = 0;
    let rejected = 0;
    items.forEach((item) => {
      const st = item.approvalStatus || 'approved';
      if (st === 'pending') pending++;
      else if (st === 'rejected') rejected++;
      else approved++;
    });
    return { total: items.length, pending, approved, rejected };
  }, [items]);

  const availableCategories = useMemo(() => {
    const set = new Set<string>();
    items.forEach((item) => {
      if (item.kategoriMateri) set.add(item.kategoriMateri);
    });
    return Array.from<string>(set).sort();
  }, [items]);

  const filteredItems = useMemo(() => {
    const q = (searchQuery || '').toLowerCase().trim();
    return items
      .filter((item) => {
        const st: MateriApprovalStatus = item.approvalStatus || 'approved';
        if (statusFilter !== 'all' && st !== statusFilter) return false;

        const normOrg = (item.orgCode || '').padStart(2, '0');
        if (orgFilter !== 'ALL' && normOrg !== orgFilter) return false;

        if (kategoriFilter !== 'ALL' && (item.kategoriMateri || 'Kepanduan HW') !== kategoriFilter) {
          return false;
        }

        if (q) {
          const orgEnt = getKwardaPtmaByCode(item.orgCode);
          const orgName = (orgEnt?.name || '').toLowerCase();
          const match =
            (item.namaMateri || '').toLowerCase().includes(q) ||
            (item.keterangan || '').toLowerCase().includes(q) ||
            (item.pemateri || '').toLowerCase().includes(q) ||
            (item.kategoriMateri || '').toLowerCase().includes(q) ||
            (item.orgCode || '').toLowerCase().includes(q) ||
            orgName.includes(q);
          if (!match) return false;
        }
        return true;
      })
      .sort((a, b) => {
        const stA: MateriApprovalStatus = a.approvalStatus || 'approved';
        const stB: MateriApprovalStatus = b.approvalStatus || 'approved';
        if (STATUS_PRIORITY[stA] !== STATUS_PRIORITY[stB]) {
          return STATUS_PRIORITY[stA] - STATUS_PRIORITY[stB];
        }
        return (b.updatedAt || b.createdAt || '').localeCompare(a.updatedAt || a.createdAt || '');
      });
  }, [items, statusFilter, orgFilter, kategoriFilter, searchQuery]);

  const handleManualRefresh = async () => {
    setIsRefreshing(true);
    try {
      await onRefresh();
    } finally {
      setIsRefreshing(false);
    }
  };

  const handleChangeStatus = async (
    item: MateriOrgItem,
    nextStatus: MateriApprovalStatus,
    note?: string
  ) => {
    if (busyId) return;
    setBusyId(item.id);
    try {
      await kwardaPtmaService.updateMateriApprovalStatus(item.id, item.orgCode, nextStatus, {
        approvedBy: adminName || 'Admin SATU HW',
        rejectionNote: note
      });
      await onSynced();
      if (nextStatus === 'approved') {
        showToast('success', `Materi "${item.namaMateri}" disetujui & tayang realtime ke Spreadsheet.`);
      } else if (nextStatus === 'rejected') {
        showToast('info', `Materi "${item.namaMateri}" ditolak dan tersinkron ke Spreadsheet.`);
      } else {
        showToast('info', `Materi "${item.namaMateri}" ditarik kembali ke antrean Menunggu Approval.`);
      }
    } catch (err: any) {
      showToast('error', `Gagal memperbarui status materi: ${err?.message || 'Error'}`);
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmReject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rejectTarget) return;
    const target = rejectTarget;
    const note = rejectNote.trim();
    setRejectTarget(null);
    setRejectNote('');
    await handleChangeStatus(target, 'rejected', note);
  };

  const handleOpenEdit = (item: MateriOrgItem) => {
    setEditTarget(item);
    setEditNamaMateri(item.namaMateri || '');
    setEditLinkDrive(item.linkDrive || '');
    if (item.kategoriMateri && SUGGESTED_KATEGORI_MATERI.includes(item.kategoriMateri)) {
      setEditKategori(item.kategoriMateri);
      setEditCustomKategori('');
    } else if (item.kategoriMateri) {
      setEditKategori('__custom__');
      setEditCustomKategori(item.kategoriMateri);
    } else {
      setEditKategori(SUGGESTED_KATEGORI_MATERI[0] || 'Kepanduan HW');
      setEditCustomKategori('');
    }
    setEditPemateri(item.pemateri || '');
    setEditKeterangan(item.keterangan || '');
    setEditStatus(item.approvalStatus || 'approved');
    setEditError('');
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editTarget || busyId) return;
    if (!editNamaMateri.trim()) {
      setEditError('Nama materi wajib diisi.');
      return;
    }
    if (!editLinkDrive.trim() || !isValidProposalUrl(editLinkDrive)) {
      setEditError('Link Google Drive harus diawali http:// atau https:// yang valid.');
      return;
    }

    const finalKategori =
      editKategori === '__custom__'
        ? editCustomKategori.trim() || 'Lainnya'
        : editKategori.trim() || 'Kepanduan HW';

    setBusyId(editTarget.id);
    setEditError('');
    try {
      const nowIso = new Date().toISOString();
      await kwardaPtmaService.addOrUpdateMateri({
        ...editTarget,
        namaMateri: editNamaMateri.trim(),
        kategoriMateri: finalKategori,
        linkDrive: editLinkDrive.trim(),
        pemateri: editPemateri.trim() || undefined,
        keterangan: editKeterangan.trim() || undefined,
        approvalStatus: editStatus,
        approvedAt: editStatus === 'approved' ? (editTarget.approvedAt || nowIso) : '',
        approvedBy: editStatus === 'approved' ? (editTarget.approvedBy || adminName || 'Admin SATU HW') : '',
        rejectionNote: editStatus === 'rejected' ? (editTarget.rejectionNote || '') : ''
      });
      setEditTarget(null);
      await onSynced();
      showToast('success', 'Perubahan materi Kwarda/PTMA tersimpan realtime ke Spreadsheet.');
    } catch (err: any) {
      setEditError(err?.message || 'Gagal menyimpan perubahan ke Spreadsheet.');
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget || busyId) return;
    const target = deleteTarget;
    setBusyId(target.id);
    try {
      await kwardaPtmaService.deleteMateri(target.id, target.orgCode);
      setDeleteTarget(null);
      await onSynced();
      showToast('success', `Materi "${target.namaMateri}" dihapus realtime dari Spreadsheet.`);
    } catch (err: any) {
      showToast('error', `Gagal menghapus materi: ${err?.message || 'Error'}`);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="mt-4 border-t-2 border-dashed border-emerald-100 bg-gradient-to-b from-emerald-50/35 via-white to-white">
      {/* Section Header */}
      <div className="px-4 sm:px-6 pt-6 pb-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2.5 flex-wrap">
            <span className="p-2 bg-emerald-100 text-emerald-700 rounded-xl">
              <FolderOpen size={18} />
            </span>
            <h4 className="text-base font-display font-black text-gray-900">
              Bank Materi &amp; Arsip Kwarda/ PTMA
            </h4>
            {counts.pending > 0 && (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-300 text-[10px] font-black">
                <Clock size={11} />
                {counts.pending} Menunggu Approval
              </span>
            )}
          </div>
          <p className="text-xs text-gray-500 max-w-3xl leading-relaxed">
            Seluruh materi yang diinput oleh akun Kwarda &amp; Qabilah PTMA masuk ke daftar moderasi ini dan <strong>tidak langsung tayang</strong> sebelum disetujui (Approve) oleh Admin. Data tersinkron realtime dengan Spreadsheet.
          </p>
        </div>

        <button
          type="button"
          onClick={handleManualRefresh}
          disabled={isRefreshing || loading}
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2 bg-white hover:bg-emerald-50 text-emerald-800 border border-emerald-200 rounded-xl text-xs font-bold transition-all cursor-pointer disabled:opacity-50 self-start lg:self-auto shrink-0"
        >
          <RefreshCw size={14} className={isRefreshing || loading ? 'animate-spin' : ''} />
          <span>{isRefreshing ? 'Menyinkronkan...' : 'Sinkron Spreadsheet'}</span>
        </button>
      </div>

      {/* Filter Toolbar */}
      <div className="px-4 sm:px-6 pb-4 space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          {(
            [
              { key: 'all', label: 'Semua', count: counts.total, activeClass: 'bg-slate-900 text-white' },
              {
                key: 'pending',
                label: 'Menunggu Approval',
                count: counts.pending,
                activeClass: 'bg-amber-500 text-white'
              },
              {
                key: 'approved',
                label: 'Disetujui / Tayang',
                count: counts.approved,
                activeClass: 'bg-emerald-600 text-white'
              },
              {
                key: 'rejected',
                label: 'Ditolak',
                count: counts.rejected,
                activeClass: 'bg-rose-600 text-white'
              }
            ] as const
          ).map((tab) => {
            const isActive = statusFilter === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setStatusFilter(tab.key)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-[11px] font-bold transition-all cursor-pointer border ${
                  isActive
                    ? `${tab.activeClass} border-transparent shadow-sm`
                    : 'bg-white text-gray-600 border-gray-200 hover:border-emerald-300 hover:text-emerald-800'
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`px-1.5 py-0.5 rounded-full text-[10px] font-black ${
                    isActive ? 'bg-white/20 text-white' : 'bg-gray-100 text-gray-700'
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
          <div className="flex-1 sm:max-w-xs">
            <select
              value={orgFilter}
              onChange={(e) => setOrgFilter(e.target.value)}
              className="w-full px-3 py-2 bg-white border border-gray-200 rounded-xl text-xs font-medium text-gray-800 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 cursor-pointer"
            >
              <option value="ALL">Semua Asal Kwarda &amp; Qabilah PTMA</option>
              {masterList.map((org) => (
                <option key={org.code} value={org.code}>
                  {org.code}. {org.name}
                </option>
              ))}
            </select>
          </div>

          <div className="flex-1 sm:max-w-xs">
            <select
              value={kategoriFilter}
              onChange={(e) => setKategoriFilter(e.target.value)}
              className="w-full px-3 py-2 bg-white border border-gray-200 rounded-xl text-xs font-medium text-gray-800 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 cursor-pointer"
            >
              <option value="ALL">Semua Kategori Materi</option>
              {availableCategories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>

          {(statusFilter !== 'all' || orgFilter !== 'ALL' || kategoriFilter !== 'ALL') && (
            <button
              type="button"
              onClick={() => {
                setStatusFilter('all');
                setOrgFilter('ALL');
                setKategoriFilter('ALL');
              }}
              className="px-3 py-2 text-xs font-bold text-gray-500 hover:text-gray-800 bg-gray-100 hover:bg-gray-200 rounded-xl transition-colors cursor-pointer self-start sm:self-auto"
            >
              Reset Filter
            </button>
          )}

          <div className="sm:ml-auto text-[11px] font-bold text-gray-500 self-end sm:self-center">
            Menampilkan <span className="text-emerald-700 font-black">{filteredItems.length}</span> dari{' '}
            {items.length} materi
          </div>
        </div>
      </div>

      {/* Cards Grid */}
      <div className="px-4 sm:px-6 pb-8">
        {loading && items.length === 0 ? (
          <div className="py-12 text-center bg-white rounded-3xl border border-gray-100">
            <div className="w-7 h-7 border-2 border-emerald-600 border-t-transparent rounded-full animate-spin mx-auto mb-2.5" />
            <p className="text-xs text-gray-500 font-medium">Memuat Bank Materi Kwarda/PTMA dari Spreadsheet...</p>
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="py-12 text-center bg-white rounded-3xl border border-gray-100 space-y-2">
            <div className="w-12 h-12 bg-gray-100 rounded-full flex items-center justify-center mx-auto text-gray-300">
              <BookOpen size={22} />
            </div>
            <p className="text-xs font-bold text-gray-500">
              {items.length === 0
                ? 'Belum ada materi yang diinput oleh Kwarda atau Qabilah PTMA.'
                : 'Tidak ada materi Kwarda/PTMA yang sesuai filter.'}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredItems.map((item) => {
              const status: MateriApprovalStatus = item.approvalStatus || 'approved';
              const origin = getKwardaPtmaByCode(item.orgCode);
              const originLabel = origin ? `${origin.code} • ${origin.name}` : `Org: ${item.orgCode || '-'}`;
              const isBusy = busyId === item.id;

              return (
                <div
                  key={item.id}
                  className={`rounded-3xl border p-4 flex flex-col justify-between gap-3 transition-all bg-white hover:shadow-lg ${
                    status === 'pending'
                      ? 'border-amber-200 ring-1 ring-amber-100'
                      : status === 'rejected'
                      ? 'border-rose-200 bg-rose-50/20'
                      : 'border-gray-100 hover:border-emerald-200'
                  }`}
                >
                  <div className="space-y-2.5">
                    {/* Top badges */}
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      {status === 'pending' ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-100 text-amber-800 text-[10px] font-black uppercase tracking-wide">
                          <Clock size={11} /> Menunggu Approval
                        </span>
                      ) : status === 'rejected' ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-100 text-rose-700 text-[10px] font-black uppercase tracking-wide">
                          <XCircle size={11} /> Ditolak
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-100 text-emerald-800 text-[10px] font-black uppercase tracking-wide">
                          <CheckCircle2 size={11} /> Tayang
                        </span>
                      )}

                      {item.linkDrive && (
                        <a
                          href={item.linkDrive}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-blue-600 hover:text-blue-800 hover:underline text-[10px] font-bold"
                        >
                          <ExternalLink size={11} /> Berkas Drive
                        </a>
                      )}
                    </div>

                    {/* Org & Category */}
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-indigo-50 text-indigo-700 border border-indigo-200/80 text-[10px] font-bold max-w-full truncate">
                        <Building2 size={10} className="shrink-0" />
                        <span className="truncate">{originLabel}</span>
                      </span>
                      <span className="px-2 py-0.5 rounded-lg bg-gray-100 text-gray-600 text-[10px] font-bold">
                        {item.kategoriMateri || 'Kepanduan HW'}
                      </span>
                    </div>

                    {/* Title & Description */}
                    <div>
                      <h5 className="text-xs font-black text-gray-900 leading-snug line-clamp-2">
                        {item.namaMateri}
                      </h5>
                      {item.keterangan && (
                        <p className="text-[11px] text-gray-500 line-clamp-2 mt-1 leading-relaxed">
                          {item.keterangan}
                        </p>
                      )}
                    </div>

                    {/* Metadata */}
                    <div className="text-[10px] text-gray-400 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                      <span>
                        Input: {item.createdAt ? new Date(item.createdAt).toLocaleDateString('id-ID') : '-'}
                      </span>
                      {item.pemateri && (
                        <>
                          <span>•</span>
                          <span className="text-gray-600 font-semibold truncate max-w-[160px]">
                            Pemateri: {item.pemateri}
                          </span>
                        </>
                      )}
                    </div>

                    {status === 'approved' && item.approvedBy && (
                      <p className="text-[10px] text-emerald-700 bg-emerald-50/70 border border-emerald-100 rounded-xl px-2.5 py-1 font-medium">
                        Disetujui oleh <strong>{item.approvedBy}</strong>
                        {item.approvedAt ? ` • ${new Date(item.approvedAt).toLocaleDateString('id-ID')}` : ''}
                      </p>
                    )}

                    {status === 'rejected' && item.rejectionNote && (
                      <p className="text-[10px] text-rose-700 bg-rose-50 border border-rose-100 rounded-xl px-2.5 py-1 font-medium">
                        Alasan: {item.rejectionNote}
                      </p>
                    )}
                  </div>

                  {/* Admin Moderation Actions */}
                  <div className="pt-3 border-t border-gray-100 flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {status !== 'approved' && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleChangeStatus(item, 'approved')}
                          className="inline-flex items-center gap-1 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold rounded-xl shadow-xs transition-all cursor-pointer disabled:opacity-50"
                        >
                          <CheckCircle2 size={13} />
                          <span>{isBusy ? 'Proses...' : 'Approve'}</span>
                        </button>
                      )}

                      {status === 'approved' && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleChangeStatus(item, 'pending')}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 text-[11px] font-bold rounded-xl transition-all cursor-pointer disabled:opacity-50"
                          title="Tarik kembali ke status Menunggu Approval"
                        >
                          <RotateCcw size={12} />
                          <span>Pending</span>
                        </button>
                      )}

                      {status !== 'rejected' && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => {
                            setRejectTarget(item);
                            setRejectNote(item.rejectionNote || '');
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-[11px] font-bold rounded-xl transition-all cursor-pointer disabled:opacity-50"
                        >
                          <XCircle size={13} />
                          <span>Tolak</span>
                        </button>
                      )}
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleOpenEdit(item)}
                        className="p-1.5 text-gray-400 hover:text-emerald-700 hover:bg-emerald-50 rounded-lg transition-colors cursor-pointer disabled:opacity-50"
                        title="Edit Materi Kwarda/PTMA"
                      >
                        <Edit2 size={14} />
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => setDeleteTarget(item)}
                        className="p-1.5 text-gray-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer disabled:opacity-50"
                        title="Hapus Materi Kwarda/PTMA"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Reject Reason Modal */}
      {rejectTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <form
            onSubmit={handleConfirmReject}
            className="bg-white w-full max-w-md rounded-3xl shadow-2xl border border-gray-100 overflow-hidden"
          >
            <div className="p-5 bg-rose-600 text-white flex items-center justify-between">
              <div className="flex items-center gap-2">
                <XCircle size={18} />
                <h4 className="text-sm font-bold">Tolak Materi Kwarda/ PTMA</h4>
              </div>
              <button
                type="button"
                onClick={() => setRejectTarget(null)}
                className="p-1 hover:bg-white/15 rounded-lg cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>
            <div className="p-5 space-y-4 text-xs">
              <p className="text-gray-600 leading-relaxed">
                Materi <strong>&quot;{rejectTarget.namaMateri}&quot;</strong> tidak akan ditayangkan ke akun Kwarda/PTMA maupun halaman Materi anggota.
              </p>
              <div>
                <label className="block text-[11px] font-bold text-gray-700 uppercase tracking-wider mb-1.5">
                  Catatan / Alasan Penolakan (Opsional)
                </label>
                <textarea
                  rows={3}
                  value={rejectNote}
                  onChange={(e) => setRejectNote(e.target.value)}
                  placeholder="Contoh: Link Google Drive belum dibuka akses publik, mohon perbaiki dan kirim ulang."
                  className="w-full px-3.5 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-xs text-gray-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-rose-500/20 focus:border-rose-500 resize-none"
                />
              </div>
              <div className="flex items-center justify-end gap-2 pt-2 border-t border-gray-100">
                <button
                  type="button"
                  onClick={() => setRejectTarget(null)}
                  className="px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 font-bold rounded-xl cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white font-bold rounded-xl cursor-pointer"
                >
                  Konfirmasi Tolak
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* Edit Modal */}
      {editTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white w-full max-w-lg rounded-3xl shadow-2xl border border-gray-100 overflow-hidden flex flex-col max-h-[90vh]">
            <div className="p-5 bg-gradient-to-r from-emerald-800 to-teal-900 text-white flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Edit2 size={16} />
                <div>
                  <h4 className="text-sm font-bold">Edit Materi Bank Arsip Kwarda/ PTMA</h4>
                  <p className="text-[11px] text-emerald-200">
                    {getKwardaPtmaByCode(editTarget.orgCode)?.name || `Org: ${editTarget.orgCode}`}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setEditTarget(null)}
                className="p-1 hover:bg-white/15 rounded-lg cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>
            <form onSubmit={handleSaveEdit} className="p-5 overflow-y-auto space-y-4 text-xs">
              {editError && (
                <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 rounded-xl flex items-center gap-2">
                  <AlertCircle size={15} className="shrink-0" />
                  <span>{editError}</span>
                </div>
              )}

              <div>
                <label className="block text-[11px] font-bold text-gray-700 uppercase tracking-wider mb-1.5">
                  Nama Materi <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  value={editNamaMateri}
                  onChange={(e) => setEditNamaMateri(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-xs text-gray-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
                  required
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-gray-700 uppercase tracking-wider mb-1.5">
                  Link Google Drive <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <LinkIcon size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" />
                  <input
                    type="url"
                    value={editLinkDrive}
                    onChange={(e) => setEditLinkDrive(e.target.value)}
                    className="w-full pl-9 pr-3.5 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-xs font-mono text-gray-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-gray-700 uppercase tracking-wider mb-1.5">
                    Kategori Materi
                  </label>
                  <select
                    value={editKategori}
                    onChange={(e) => setEditKategori(e.target.value)}
                    className="w-full px-3 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-xs text-gray-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
                  >
                    {SUGGESTED_KATEGORI_MATERI.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                    <option value="__custom__">+ Kategori Kustom...</option>
                  </select>
                  {editKategori === '__custom__' && (
                    <input
                      type="text"
                      value={editCustomKategori}
                      onChange={(e) => setEditCustomKategori(e.target.value)}
                      placeholder="Ketik kategori..."
                      className="w-full mt-2 px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl text-xs"
                    />
                  )}
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-gray-700 uppercase tracking-wider mb-1.5">
                    Status Approval Admin
                  </label>
                  <select
                    value={editStatus}
                    onChange={(e) => setEditStatus(e.target.value as MateriApprovalStatus)}
                    className="w-full px-3 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-xs font-bold text-gray-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
                  >
                    <option value="pending">Menunggu Approval (Pending)</option>
                    <option value="approved">Disetujui / Tayang (Approved)</option>
                    <option value="rejected">Ditolak (Rejected)</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-gray-700 uppercase tracking-wider mb-1.5">
                  Pemateri / Narasumber
                </label>
                <input
                  type="text"
                  value={editPemateri}
                  onChange={(e) => setEditPemateri(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-xs text-gray-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-gray-700 uppercase tracking-wider mb-1.5">
                  Keterangan
                </label>
                <textarea
                  rows={3}
                  value={editKeterangan}
                  onChange={(e) => setEditKeterangan(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-xs text-gray-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 resize-none"
                />
              </div>

              <div className="pt-3 border-t border-gray-100 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditTarget(null)}
                  className="px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 font-bold rounded-xl cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={Boolean(busyId)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl cursor-pointer disabled:opacity-50"
                >
                  <Save size={14} />
                  <span>{busyId ? 'Menyimpan...' : 'Simpan & Sinkron'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white w-full max-w-sm rounded-3xl shadow-2xl border border-gray-100 p-6 text-center space-y-4">
            <div className="w-12 h-12 bg-rose-50 text-rose-600 rounded-2xl flex items-center justify-center mx-auto">
              <Trash2 size={22} />
            </div>
            <div>
              <h4 className="text-sm font-bold text-gray-900">Hapus Materi Kwarda/ PTMA?</h4>
              <p className="text-xs text-gray-500 mt-1">
                Materi <strong>&quot;{deleteTarget.namaMateri}&quot;</strong> akan dihapus permanen dari Spreadsheet.
              </p>
            </div>
            <div className="flex items-center justify-center gap-2 pt-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 text-xs font-bold rounded-xl cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={Boolean(busyId)}
                onClick={handleConfirmDelete}
                className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold rounded-xl cursor-pointer disabled:opacity-50"
              >
                {busyId ? 'Menghapus...' : 'Ya, Hapus'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
