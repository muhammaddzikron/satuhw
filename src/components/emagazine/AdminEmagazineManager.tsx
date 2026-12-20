import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  Edit3,
  Eye,
  EyeOff,
  FileText,
  Globe,
  Link2,
  Loader2,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
  X
} from 'lucide-react';
import type { EMagazine } from '../../types';
import { emagazineService } from '../../services/emagazineService';
import {
  buildEmagazineWhatsappUrl,
  formatMagazineDate,
  inspectAndExtractDrivePdfCover,
  parseEmagazinePdfSource,
  type EMagazineFriendlyError,
  type InspectedDrivePdfResult
} from '../../utils/emagazineUtils';
import { EmagazineCover, WhatsAppShareIcon } from './EmagazineCover';
import { FlipbookReaderModal } from './FlipbookReaderModal';
import { cn } from '../../lib/utils';

interface AdminEmagazineManagerProps {
  currentUserId?: string;
  currentUserName?: string;
  showToast: (type: 'success' | 'error' | 'info', message: string) => void;
}

type StatusFilter = 'all' | 'published' | 'hidden';

export const AdminEmagazineManager: React.FC<AdminEmagazineManagerProps> = ({
  currentUserId,
  currentUserName,
  showToast
}) => {
  const [magazines, setMagazines] = useState<EMagazine[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');

  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<EMagazine | null>(null);
  const [titleInput, setTitleInput] = useState('');
  const [driveUrlInput, setDriveUrlInput] = useState('');

  const [inspecting, setInspecting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [inspectedData, setInspectedData] = useState<InspectedDrivePdfResult | null>(null);
  const [inspectedSourceUrl, setInspectedSourceUrl] = useState<string>('');
  const [formError, setFormError] = useState<EMagazineFriendlyError | null>(null);

  const [previewItem, setPreviewItem] = useState<EMagazine | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<EMagazine | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [togglingId, setTogglingId] = useState<string | null>(null);

  const inspectAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    setLoading(true);
    let syncedOnce = false;
    const unsub = emagazineService.subscribeMagazines(
      (items) => {
        setMagazines(items);
        setLoading(false);
        if (!syncedOnce && items.length > 0) {
          syncedOnce = true;
          void emagazineService.syncToServer(items);
        }
      },
      { includeAll: true }
    );

    return () => unsub();
  }, []);

  const handleManualRefresh = async () => {
    setRefreshing(true);
    try {
      const items = await emagazineService.listMagazines({ includeAll: true });
      setMagazines(items);
      void emagazineService.syncToServer(items);
      showToast('success', 'Daftar E-Majalah berhasil diperbarui.');
    } catch {
      showToast('error', 'Gagal menyegarkan daftar E-Majalah.');
    } finally {
      setRefreshing(false);
    }
  };

  const resetFormState = useCallback(() => {
    inspectAbortRef.current?.abort();
    inspectAbortRef.current = null;
    setEditingItem(null);
    setTitleInput('');
    setDriveUrlInput('');
    setInspectedData(null);
    setInspectedSourceUrl('');
    setInspecting(false);
    setSaving(false);
    setFormError(null);
  }, []);

  const openAddModal = () => {
    resetFormState();
    setIsFormOpen(true);
  };

  const openEditModal = (item: EMagazine) => {
    resetFormState();
    setEditingItem(item);
    setTitleInput(item.title);
    setDriveUrlInput(item.google_drive_url);
    setInspectedData({
      fileId: item.google_drive_file_id,
      resourceKey: item.resource_key,
      normalizedUrl: item.google_drive_url,
      totalPages: item.total_pages,
      coverDataUrl: item.cover_url,
      aspectRatio: item.cover_aspect_ratio || 0.707
    });
    setInspectedSourceUrl(item.google_drive_url);
    setIsFormOpen(true);
  };

  const closeFormModal = () => {
    if (saving) return;
    resetFormState();
    setIsFormOpen(false);
  };

  const runPdfInspection = useCallback(async (rawUrl: string): Promise<InspectedDrivePdfResult | null> => {
    const trimmedUrl = rawUrl.trim();
    const parsed = parseEmagazinePdfSource(trimmedUrl);
    if (parsed.ok === false) {
      setFormError(parsed.error);
      setInspectedData(null);
      setInspectedSourceUrl('');
      return null;
    }

    inspectAbortRef.current?.abort();
    const ctrl = new AbortController();
    inspectAbortRef.current = ctrl;

    setInspecting(true);
    setFormError(null);

    try {
      const token = (await emagazineService.ensureSessionToken(false)) || (await emagazineService.ensureSessionToken(true));
      const result = await inspectAndExtractDrivePdfCover(trimmedUrl, {
        sessionToken: token,
        signal: ctrl.signal
      });
      setInspectedData(result);
      setInspectedSourceUrl(trimmedUrl);
      return result;
    } catch (err: any) {
      if (err?.name === 'AbortError') return null;
      const friendly: EMagazineFriendlyError = err?.title
        ? err
        : {
            code: 'UNKNOWN',
            title: 'Validasi PDF Gagal',
            message: err instanceof Error ? err.message : 'Gagal membaca dokumen PDF dari Google Drive.'
          };
      setFormError(friendly);
      setInspectedData(null);
      setInspectedSourceUrl('');
      return null;
    } finally {
      setInspecting(false);
    }
  }, []);

  useEffect(() => {
    if (!isFormOpen) return;
    const trimmed = driveUrlInput.trim();
    if (!trimmed) {
      setFormError(null);
      if (!editingItem) {
        setInspectedData(null);
        setInspectedSourceUrl('');
      }
      return;
    }
    if (trimmed === inspectedSourceUrl && inspectedData) {
      return;
    }
    const parsed = parseEmagazinePdfSource(trimmed);
    if (parsed.ok === false) {
      return;
    }

    const timer = window.setTimeout(() => {
      void runPdfInspection(trimmed);
    }, 550);

    return () => window.clearTimeout(timer);
  }, [driveUrlInput, isFormOpen, editingItem, inspectedSourceUrl, inspectedData, runPdfInspection]);

  const handleSaveSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = titleInput.trim();
    const cleanUrl = driveUrlInput.trim();

    if (cleanTitle.length < 2) {
      setFormError({
        code: 'UNKNOWN',
        title: 'Judul Wajib Diisi',
        message: 'Masukkan Judul E-Majalah minimal 2 karakter.'
      });
      return;
    }

    const parsed = parseEmagazinePdfSource(cleanUrl);
    if (parsed.ok === false) {
      setFormError(parsed.error);
      return;
    }

    setSaving(true);
    setFormError(null);

    try {
      let metadata = inspectedData;
      const urlChanged = !metadata || inspectedSourceUrl !== cleanUrl;
      if (urlChanged) {
        metadata = await runPdfInspection(cleanUrl);
        if (!metadata) {
          setSaving(false);
          return;
        }
      }

      const saved = await emagazineService.saveMagazine({
        id: editingItem?.id,
        title: cleanTitle,
        google_drive_url: metadata.normalizedUrl,
        google_drive_file_id: metadata.fileId,
        resource_key: metadata.resourceKey,
        cover_url: metadata.coverDataUrl,
        cover_aspect_ratio: metadata.aspectRatio,
        total_pages: metadata.totalPages,
        is_published: editingItem ? editingItem.is_published : false,
        published_at: editingItem?.published_at,
        created_by: editingItem?.created_by || currentUserId || 'admin',
        created_by_name: editingItem?.created_by_name || currentUserName || 'Admin SATU HW'
      });

      showToast(
        'success',
        editingItem
          ? `E-Majalah "${saved.title}" berhasil diperbarui.`
          : `E-Majalah "${saved.title}" berhasil disimpan (${saved.total_pages} hal). Preview sampul siap, klik Publikasikan agar tampil ke pembaca.`
      );
      closeFormModal();
    } catch (err: any) {
      setFormError({
        code: 'UNKNOWN',
        title: 'Gagal Menyimpan E-Majalah',
        message: err instanceof Error ? err.message : 'Terjadi kesalahan saat menyimpan data E-Majalah.'
      });
    } finally {
      setSaving(false);
    }
  };

  const handleTogglePublish = async (item: EMagazine) => {
    setTogglingId(item.id);
    try {
      const updated = await emagazineService.togglePublish(item);
      showToast(
        'success',
        updated.is_published
          ? `E-Majalah "${updated.title}" resmi dipublikasikan.`
          : `E-Majalah "${updated.title}" disembunyikan dari pembaca.`
      );
    } catch {
      showToast('error', 'Gagal mengubah status publikasi E-Majalah.');
    } finally {
      setTogglingId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await emagazineService.deleteMagazine(deleteTarget.id);
      showToast('success', `E-Majalah "${deleteTarget.title}" telah dihapus dari aplikasi.`);
      setDeleteTarget(null);
    } catch {
      showToast('error', 'Gagal menghapus E-Majalah.');
    } finally {
      setDeleting(false);
    }
  };

  const stats = useMemo(() => {
    const published = magazines.filter((m) => m.is_published).length;
    const hidden = magazines.length - published;
    const views = magazines.reduce((acc, m) => acc + Number(m.view_count || 0), 0);
    return { total: magazines.length, published, hidden, views };
  }, [magazines]);

  const filteredMagazines = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return magazines.filter((item) => {
      if (statusFilter === 'published' && !item.is_published) return false;
      if (statusFilter === 'hidden' && item.is_published) return false;
      if (q && !item.title.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [magazines, searchQuery, statusFilter]);

  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-6">
      {/* Header Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-5 border-b border-slate-200/80">
        <div className="flex items-start sm:items-center gap-3.5 min-w-0">
          <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-emerald-600 to-teal-800 text-white flex items-center justify-center shadow-sm shrink-0">
            <BookOpen size={22} />
          </div>
          <div className="min-w-0">
            <h3 className="text-lg sm:text-xl font-display font-bold text-slate-900 leading-tight">
              Manajemen E-Majalah
            </h3>
            <p className="text-xs sm:text-sm text-slate-500 mt-0.5 leading-relaxed">
              Kelola majalah, buku, buletin, dan modul PDF dari Google Drive untuk pembaca Flipbook.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0 self-stretch sm:self-end md:self-center">
          <button
            type="button"
            onClick={handleManualRefresh}
            disabled={refreshing}
            className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 h-10 px-3.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
          >
            <RefreshCw size={14} className={refreshing ? 'animate-spin' : ''} />
            <span>Segarkan</span>
          </button>
          <button
            type="button"
            onClick={openAddModal}
            className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 h-10 px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs sm:text-sm font-bold shadow-xs transition-colors cursor-pointer whitespace-nowrap"
          >
            <Plus size={16} />
            <span>Tambah E-Majalah</span>
          </button>
        </div>
      </div>

      {/* Compact Stats Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-2xl border border-slate-200/80 bg-slate-50/70 px-4 py-3.5">
          <span className="text-xs font-medium text-slate-500 block">Total E-Majalah</span>
          <span className="text-xl sm:text-2xl font-bold text-slate-900 tabular-nums mt-1 block">{stats.total}</span>
        </div>
        <div className="rounded-2xl border border-emerald-200/80 bg-emerald-50/60 px-4 py-3.5">
          <span className="text-xs font-medium text-emerald-700 block">Dipublikasikan</span>
          <span className="text-xl sm:text-2xl font-bold text-emerald-900 tabular-nums mt-1 block">{stats.published}</span>
        </div>
        <div className="rounded-2xl border border-amber-200/80 bg-amber-50/60 px-4 py-3.5">
          <span className="text-xs font-medium text-amber-700 block">Disembunyikan / Draf</span>
          <span className="text-xl sm:text-2xl font-bold text-amber-900 tabular-nums mt-1 block">{stats.hidden}</span>
        </div>
        <div className="rounded-2xl border border-sky-200/80 bg-sky-50/60 px-4 py-3.5">
          <span className="text-xs font-medium text-sky-700 block">Total Pembaca</span>
          <span className="text-xl sm:text-2xl font-bold text-sky-900 tabular-nums mt-1 block">
            {stats.views.toLocaleString('id-ID')}
          </span>
        </div>
      </div>

      {/* Search & Status Filter */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="relative flex-1 md:max-w-md">
          <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari judul E-Majalah..."
            className="w-full h-10 pl-10 pr-9 rounded-xl border border-slate-200 bg-white text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-500/15"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Hapus pencarian"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-md text-slate-400 hover:text-slate-700 cursor-pointer"
            >
              <X size={14} />
            </button>
          )}
        </div>

        <div className="inline-flex items-center p-1 rounded-xl bg-slate-100 border border-slate-200/70 self-start md:self-auto max-w-full overflow-x-auto">
          {(
            [
              { key: 'all', label: `Semua (${stats.total})` },
              { key: 'published', label: `Terbit (${stats.published})` },
              { key: 'hidden', label: `Draf (${stats.hidden})` }
            ] as const
          ).map((f) => (
            <button
              key={f.key}
              type="button"
              onClick={() => setStatusFilter(f.key)}
              className={cn(
                'px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer whitespace-nowrap',
                statusFilter === f.key
                  ? 'bg-white text-slate-900 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              )}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {/* Data Table (Desktop xl+) & Responsive Cards (Mobile / Tablet < xl) */}
      {loading ? (
        <div className="space-y-3">
          {Array.from({ length: 4 }).map((_, i) => (
            <div
              key={i}
              className="h-20 rounded-2xl border border-slate-200/70 bg-slate-50 animate-pulse"
            />
          ))}
        </div>
      ) : filteredMagazines.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-slate-300 bg-slate-50/70 p-10 text-center space-y-3">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-white border border-slate-200 flex items-center justify-center text-slate-400 shadow-2xs">
            <BookOpen size={26} />
          </div>
          <div className="space-y-1 max-w-md mx-auto">
            <h4 className="text-base font-bold text-slate-800">
              {searchQuery || statusFilter !== 'all'
                ? 'Tidak Ada E-Majalah yang Cocok'
                : 'Belum Ada E-Majalah'}
            </h4>
            <p className="text-xs sm:text-sm text-slate-500">
              {searchQuery || statusFilter !== 'all'
                ? 'Coba ubah kata kunci pencarian atau pilih filter status lainnya.'
                : 'Tambahkan E-Majalah pertama Anda hanya dengan Judul dan Link PDF Google Drive. Sampul dan jumlah halaman diproses otomatis.'}
            </p>
          </div>
          {!searchQuery && statusFilter === 'all' && (
            <button
              type="button"
              onClick={openAddModal}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold transition-colors cursor-pointer"
            >
              <Plus size={15} />
              Tambah E-Majalah Pertama
            </button>
          )}
        </div>
      ) : (
        <>
          <div className="hidden xl:block rounded-2xl border border-slate-200/80 overflow-hidden bg-white">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/80 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    <th className="py-3 px-4">Sampul &amp; Judul E-Majalah</th>
                    <th className="py-3 px-3 text-right whitespace-nowrap">Halaman</th>
                    <th className="py-3 px-3 whitespace-nowrap">Tanggal Publikasi</th>
                    <th className="py-3 px-3 whitespace-nowrap">Status</th>
                    <th className="py-3 px-3 text-right whitespace-nowrap">Pembaca</th>
                    <th className="py-3 px-4 text-right whitespace-nowrap">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {filteredMagazines.map((item) => (
                    <tr key={item.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-3.5 min-w-0">
                          <button
                            type="button"
                            onClick={() => setPreviewItem(item)}
                            title="Klik untuk Preview Flipbook"
                            className="w-12 aspect-[3/4] shrink-0 rounded-lg border border-slate-200 bg-slate-100 overflow-hidden shadow-2xs hover:ring-2 hover:ring-emerald-500/40 transition-all cursor-pointer"
                          >
                            <EmagazineCover magazine={item} compactFallback />
                          </button>
                          <div className="min-w-0">
                            <div className="font-bold text-slate-900 line-clamp-2 leading-snug">
                              {item.title}
                            </div>
                            <div className="text-[11px] font-mono text-slate-400 truncate mt-0.5 max-w-[260px]">
                              Drive ID: {item.google_drive_file_id}
                            </div>
                          </div>
                        </div>
                      </td>

                      <td className="py-3.5 px-3 text-right font-mono tabular-nums text-slate-700 font-semibold whitespace-nowrap">
                        {item.total_pages} hal
                      </td>

                      <td className="py-3.5 px-3 text-xs text-slate-600 tabular-nums whitespace-nowrap">
                        {item.is_published
                          ? formatMagazineDate(item.published_at || item.updated_at)
                          : <span className="text-slate-400 italic">Belum terbit</span>}
                      </td>

                      <td className="py-3.5 px-3 whitespace-nowrap">
                        {item.is_published ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-semibold">
                            <Globe size={12} />
                            Dipublikasikan
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 border border-slate-200 text-slate-600 text-xs font-semibold">
                            <EyeOff size={12} />
                            Disembunyikan
                          </span>
                        )}
                      </td>

                      <td className="py-3.5 px-3 text-right font-mono tabular-nums text-slate-700 font-semibold whitespace-nowrap">
                        {Number(item.view_count || 0).toLocaleString('id-ID')}
                      </td>

                      <td className="py-3.5 px-4">
                        <div className="flex items-center justify-end gap-1.5 whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => setPreviewItem(item)}
                            title="Preview Flipbook"
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-sky-50 hover:bg-sky-100 border border-sky-200 text-sky-700 text-xs font-semibold transition-colors cursor-pointer"
                          >
                            <Eye size={13} />
                            <span>Preview</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => handleTogglePublish(item)}
                            disabled={togglingId === item.id}
                            title={item.is_published ? 'Sembunyikan E-Majalah' : 'Publikasikan E-Majalah'}
                            className={cn(
                              'inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50',
                              item.is_published
                                ? 'bg-amber-50 hover:bg-amber-100 border-amber-200 text-amber-800'
                                : 'bg-emerald-600 hover:bg-emerald-700 border-emerald-600 text-white'
                            )}
                          >
                            {togglingId === item.id ? (
                              <Loader2 size={13} className="animate-spin" />
                            ) : item.is_published ? (
                              <EyeOff size={13} />
                            ) : (
                              <Globe size={13} />
                            )}
                            <span>{item.is_published ? 'Sembunyikan' : 'Publikasikan'}</span>
                          </button>

                          {item.is_published && (
                            <a
                              href={buildEmagazineWhatsappUrl(item)}
                              target="_blank"
                              rel="noopener noreferrer"
                              title={`Bagikan "${item.title}" ke WhatsApp`}
                              aria-label={`Bagikan ${item.title} ke WhatsApp`}
                              className="p-1.5 rounded-lg bg-[#25D366]/12 hover:bg-[#25D366] border border-[#25D366]/35 text-[#128C7E] hover:text-white transition-colors"
                            >
                              <WhatsAppShareIcon size={14} />
                            </a>
                          )}

                          <button
                            type="button"
                            onClick={() => openEditModal(item)}
                            title="Edit E-Majalah"
                            className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 transition-colors cursor-pointer"
                          >
                            <Edit3 size={14} />
                          </button>

                          <button
                            type="button"
                            onClick={() => setDeleteTarget(item)}
                            title="Hapus E-Majalah"
                            className="p-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 transition-colors cursor-pointer"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 xl:hidden">
            {filteredMagazines.map((item) => (
              <div
                key={item.id}
                className="rounded-2xl border border-slate-200/80 bg-white p-4 flex flex-col justify-between gap-3.5 shadow-2xs hover:border-emerald-200 transition-colors"
              >
                <div className="flex items-start gap-3.5 min-w-0">
                  <button
                    type="button"
                    onClick={() => setPreviewItem(item)}
                    title="Klik untuk Preview Flipbook"
                    className="w-16 sm:w-20 aspect-[3/4] shrink-0 rounded-xl border border-slate-200 bg-slate-100 overflow-hidden shadow-2xs hover:ring-2 hover:ring-emerald-500/40 transition-all cursor-pointer"
                  >
                    <EmagazineCover magazine={item} compactFallback />
                  </button>

                  <div className="min-w-0 flex-1 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <h4 className="font-bold text-sm sm:text-[15px] text-slate-900 line-clamp-2 leading-snug">
                        {item.title}
                      </h4>
                    </div>

                    <p className="text-[11px] font-mono text-slate-400 truncate">
                      Drive ID: {item.google_drive_file_id}
                    </p>

                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600 font-mono tabular-nums">
                      <span className="font-semibold text-slate-700">{item.total_pages} hal</span>
                      <span className="text-slate-300">·</span>
                      <span>{Number(item.view_count || 0).toLocaleString('id-ID')} pembaca</span>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-0.5">
                      {item.is_published ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 text-[11px] font-semibold">
                          <Globe size={11} />
                          Dipublikasikan
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-slate-100 border border-slate-200 text-slate-600 text-[11px] font-semibold">
                          <EyeOff size={11} />
                          Disembunyikan
                        </span>
                      )}
                      <span className="text-[11px] text-slate-500 tabular-nums">
                        {item.is_published
                          ? formatMagazineDate(item.published_at || item.updated_at)
                          : 'Belum terbit'}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setPreviewItem(item)}
                    className="flex-1 min-w-[96px] h-9 inline-flex items-center justify-center gap-1.5 px-3 rounded-xl bg-sky-50 hover:bg-sky-100 border border-sky-200 text-sky-700 text-xs font-semibold transition-colors cursor-pointer"
                  >
                    <Eye size={14} />
                    <span>Preview</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleTogglePublish(item)}
                    disabled={togglingId === item.id}
                    className={cn(
                      'flex-1 min-w-[116px] h-9 inline-flex items-center justify-center gap-1.5 px-3 rounded-xl border text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50',
                      item.is_published
                        ? 'bg-amber-50 hover:bg-amber-100 border-amber-200 text-amber-800'
                        : 'bg-emerald-600 hover:bg-emerald-700 border-emerald-600 text-white'
                    )}
                  >
                    {togglingId === item.id ? (
                      <Loader2 size={13} className="animate-spin" />
                    ) : item.is_published ? (
                      <EyeOff size={13} />
                    ) : (
                      <Globe size={13} />
                    )}
                    <span>{item.is_published ? 'Sembunyikan' : 'Publikasikan'}</span>
                  </button>
                  {item.is_published && (
                    <a
                      href={buildEmagazineWhatsappUrl(item)}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={`Bagikan ${item.title} ke WhatsApp`}
                      title={`Bagikan "${item.title}" ke WhatsApp`}
                      className="w-9 h-9 inline-flex items-center justify-center rounded-xl bg-[#25D366]/12 hover:bg-[#25D366] border border-[#25D366]/35 text-[#128C7E] hover:text-white transition-colors shrink-0"
                    >
                      <WhatsAppShareIcon size={16} />
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={() => openEditModal(item)}
                    aria-label="Edit E-Majalah"
                    title="Edit E-Majalah"
                    className="w-9 h-9 inline-flex items-center justify-center rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 transition-colors cursor-pointer shrink-0"
                  >
                    <Edit3 size={15} />
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(item)}
                    aria-label="Hapus E-Majalah"
                    title="Hapus E-Majalah"
                    className="w-9 h-9 inline-flex items-center justify-center rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-600 transition-colors cursor-pointer shrink-0"
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </>
      )}

      {/* Add / Edit Modal */}
      {isFormOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={editingItem ? 'Edit E-Majalah' : 'Tambah E-Majalah'}
          className="fixed inset-0 z-[105] bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="bg-white rounded-3xl border border-slate-200 shadow-2xl w-full max-w-xl overflow-hidden flex flex-col max-h-[92vh]">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200/80 bg-slate-50/70">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-emerald-700 text-white flex items-center justify-center">
                  <BookOpen size={18} />
                </div>
                <div>
                  <h4 className="text-base font-bold text-slate-900">
                    {editingItem ? 'Edit E-Majalah' : 'Tambah E-Majalah'}
                  </h4>
                  <p className="text-xs text-slate-500">
                    Sampul halaman 1 &amp; total halaman otomatis diambil dari PDF.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={closeFormModal}
                disabled={saving}
                aria-label="Tutup form"
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSaveSubmit} className="p-6 space-y-5 overflow-y-auto">
              <div className="space-y-1.5">
                <label htmlFor="emag-title" className="block text-xs font-bold text-slate-700">
                  1. Judul E-Majalah <span className="text-rose-500">*</span>
                </label>
                <input
                  id="emag-title"
                  type="text"
                  required
                  maxLength={240}
                  value={titleInput}
                  onChange={(e) => setTitleInput(e.target.value)}
                  placeholder="Contoh: Majalah Pandu Hizbul Wathan Edisi XII"
                  className="w-full h-11 px-3.5 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-500/15"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="emag-drive-url" className="block text-xs font-bold text-slate-700">
                  2. Link File PDF Google Drive <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <Link2 size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                  <input
                    id="emag-drive-url"
                    type="text"
                    inputMode="url"
                    required
                    value={driveUrlInput}
                    onChange={(e) => setDriveUrlInput(e.target.value)}
                    placeholder="https://drive.google.com/file/d/.../view"
                    className="w-full h-11 pl-10 pr-3.5 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-500/15"
                  />
                </div>
                <p className="text-[11px] text-slate-500">
                  Pastikan berbagi Google Drive disetel ke <span className="font-semibold text-slate-700">&ldquo;Siapa saja yang memiliki link&rdquo;</span> agar file dapat dibaca sistem.
                </p>
              </div>

              {inspecting && (
                <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4 flex items-center gap-3">
                  <Loader2 size={20} className="text-emerald-700 animate-spin shrink-0" />
                  <div className="text-xs text-emerald-900">
                    <p className="font-bold">Memvalidasi PDF &amp; merender sampul otomatis...</p>
                    <p className="text-emerald-700/80 mt-0.5">Mengekstrak Google Drive File ID, jumlah halaman, dan halaman 1 sebagai cover.</p>
                  </div>
                </div>
              )}

              {!inspecting && formError && (
                <div className="rounded-2xl border border-rose-200 bg-rose-50/80 p-4 flex items-start gap-3">
                  <AlertTriangle size={18} className="text-rose-600 shrink-0 mt-0.5" />
                  <div className="flex-1 text-xs space-y-1">
                    <p className="font-bold text-rose-900">{formError.title}</p>
                    <p className="text-rose-700 leading-relaxed">{formError.message}</p>
                    <button
                      type="button"
                      onClick={() => void runPdfInspection(driveUrlInput)}
                      className="inline-flex items-center gap-1 mt-1 px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-semibold cursor-pointer"
                    >
                      <RefreshCw size={12} />
                      Coba Lagi
                    </button>
                  </div>
                </div>
              )}

              {!inspecting && inspectedData && (
                <div className="rounded-2xl border border-slate-200 bg-slate-50/80 p-4 flex items-center gap-4">
                  <div
                    className="w-20 shrink-0 rounded-xl border border-slate-200 bg-white overflow-hidden shadow-xs"
                    style={{ aspectRatio: String(inspectedData.aspectRatio || 0.707) }}
                  >
                    <img
                      src={inspectedData.coverDataUrl}
                      alt="Preview sampul halaman 1"
                      className="w-full h-full object-contain bg-white"
                    />
                  </div>
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-700">
                      <CheckCircle2 size={14} />
                      <span>PDF Valid &amp; Sampul Otomatis Siap</span>
                    </div>
                    <div className="text-xs text-slate-600 space-y-0.5">
                      <p>
                        Total Halaman:{' '}
                        <span className="font-mono font-bold text-slate-900">{inspectedData.totalPages} halaman</span>
                      </p>
                      <p className="font-mono text-[11px] text-slate-500 truncate">
                        Drive File ID: {inspectedData.fileId}
                      </p>
                    </div>
                    <div className="inline-flex items-center gap-1 text-[11px] text-slate-500">
                      <Sparkles size={12} className="text-amber-500" />
                      <span>Sampul otomatis dari halaman 1 PDF tanpa upload manual.</span>
                    </div>
                  </div>
                </div>
              )}

              <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-200/80">
                <button
                  type="button"
                  onClick={closeFormModal}
                  disabled={saving}
                  className="px-4 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs sm:text-sm font-semibold transition-colors cursor-pointer disabled:opacity-50"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving || inspecting}
                  className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs sm:text-sm font-bold shadow-xs transition-colors cursor-pointer disabled:opacity-60"
                >
                  {saving ? (
                    <>
                      <Loader2 size={15} className="animate-spin" />
                      <span>Memproses &amp; Menyimpan...</span>
                    </>
                  ) : (
                    <span>Simpan</span>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Konfirmasi Hapus E-Majalah"
          className="fixed inset-0 z-[110] bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="bg-white rounded-3xl border border-slate-200 shadow-2xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-rose-100 text-rose-600 flex items-center justify-center shrink-0">
                <Trash2 size={20} />
              </div>
              <div className="space-y-1">
                <h4 className="text-base font-bold text-slate-900">Hapus E-Majalah?</h4>
                <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                  E-Majalah <span className="font-bold text-slate-900">&ldquo;{deleteTarget.title}&rdquo;</span> akan dihapus dari katalog SATUHW.com. File PDF asli Anda di Google Drive <span className="font-semibold text-emerald-700">tidak akan dihapus</span>.
                </p>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                disabled={deleting}
                className="px-4 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                disabled={deleting}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer disabled:opacity-60"
              >
                {deleting && <Loader2 size={14} className="animate-spin" />}
                Ya, Hapus
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Fullscreen Flipbook Reader Modal */}
      {previewItem && (
        <FlipbookReaderModal
          magazine={previewItem}
          isPreview={true}
          onClose={() => setPreviewItem(null)}
        />
      )}
    </div>
  );
};
