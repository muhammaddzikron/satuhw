import React, { useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  CloudUpload,
  ExternalLink,
  HardDrive,
  Image as ImageIcon,
  Loader2,
  RefreshCw,
  Search,
  Square,
  X
} from 'lucide-react';
import { Article } from '../../types';
import { articleService, UploadArticleImageResult } from '../../services/articleService';
import {
  getExternalImageHost,
  isArticleThumbnailInDrive,
  needsThumbnailDriveMigration,
  resolveArticleImageUrl
} from '../../utils/articleUtils';
import { IS_API_VALID, updateApiUrlFromStorage } from '../../utils/sheetsClient';

interface MigrateThumbnailsToDriveModalProps {
  articles: Article[];
  onClose: () => void;
  onArticleUpdated: (updated: Article) => void;
  onCompleted: (migratedCount: number) => Promise<void> | void;
  showToast: (type: 'success' | 'error' | 'info', message: string) => void;
}

type ItemRunState =
  | { status: 'idle' }
  | { status: 'processing' }
  | { status: 'done'; driveUrl: string; reusedCache?: boolean }
  | { status: 'error'; message: string };

export const MigrateThumbnailsToDriveModal: React.FC<MigrateThumbnailsToDriveModalProps> = ({
  articles,
  onClose,
  onArticleUpdated,
  onCompleted,
  showToast
}) => {
  const cancelRef = useRef(false);

  // Snapshot the initial list of articles that need migration so newly migrated items remain visible with green status
  const [migratedSnapshotMap, setMigratedSnapshotMap] = useState<Record<string, Article>>({});
  const [itemStates, setItemStates] = useState<Record<string, ItemRunState>>({});
  const [searchTerm, setSearchTerm] = useState('');
  const [viewMode, setViewMode] = useState<'pending' | 'drive'>('pending');
  const [reuseIdenticalUrl, setReuseIdenticalUrl] = useState(true);

  const [isRunning, setIsRunning] = useState(false);
  const [progress, setProgress] = useState<{
    done: number;
    total: number;
    currentTitle: string;
    succeeded: number;
    failed: number;
    cancelled: boolean;
  } | null>(null);

  updateApiUrlFromStorage();
  const isApiReady = IS_API_VALID;

  // Classify articles (preserving items migrated during this session inside the pending tab so admin sees results)
  const summary = useMemo(() => {
    let externalCount = 0;
    let inDriveCount = 0;
    let noThumbCount = 0;

    articles.forEach((art) => {
      const thumb = String(art.thumbnail_url || '').trim();
      if (!thumb) {
        noThumbCount++;
      } else if (isArticleThumbnailInDrive(thumb, art.thumbnail_drive_id)) {
        inDriveCount++;
      } else if (needsThumbnailDriveMigration(art)) {
        externalCount++;
      } else {
        noThumbCount++;
      }
    });

    return {
      total: articles.length,
      externalCount,
      inDriveCount,
      noThumbCount
    };
  }, [articles]);

  // Items displayed in "Perlu Dipindahkan" include currently-external articles plus those just migrated in this modal session
  const pendingList = useMemo(() => {
    const map = new Map<string, Article>();
    articles.forEach((art) => {
      if (needsThumbnailDriveMigration(art) || migratedSnapshotMap[art.id]) {
        map.set(art.id, migratedSnapshotMap[art.id] || art);
      }
    });
    return Array.from(map.values());
  }, [articles, migratedSnapshotMap]);

  const driveList = useMemo(() => {
    return articles.filter((art) => isArticleThumbnailInDrive(art.thumbnail_url, art.thumbnail_drive_id));
  }, [articles]);

  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => {
    return new Set(articles.filter((art) => needsThumbnailDriveMigration(art)).map((art) => art.id));
  });

  const activeList = viewMode === 'pending' ? pendingList : driveList;

  const filteredList = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return activeList;
    return activeList.filter(
      (art) =>
        art.judul.toLowerCase().includes(q) ||
        art.slug.toLowerCase().includes(q) ||
        (art.thumbnail_url || '').toLowerCase().includes(q)
    );
  }, [activeList, searchTerm]);

  const selectablePendingIds = useMemo(
    () =>
      pendingList
        .filter((art) => {
          const st = itemStates[art.id];
          return (!st || st.status !== 'done') && needsThumbnailDriveMigration(art);
        })
        .map((art) => art.id),
    [pendingList, itemStates]
  );

  const failedIds = useMemo(
    () =>
      pendingList
        .filter((art) => itemStates[art.id]?.status === 'error')
        .map((art) => art.id),
    [pendingList, itemStates]
  );

  const selectedReadyCount = useMemo(() => {
    const validSet = new Set(selectablePendingIds);
    let count = 0;
    selectedIds.forEach((id) => {
      if (validSet.has(id)) count++;
    });
    return count;
  }, [selectedIds, selectablePendingIds]);

  const toggleSelect = (id: string) => {
    if (isRunning) return;
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const selectAllPending = () => {
    if (isRunning) return;
    setSelectedIds(new Set(selectablePendingIds));
  };

  const clearSelection = () => {
    if (isRunning) return;
    setSelectedIds(new Set());
  };

  const selectFailedOnly = () => {
    if (isRunning) return;
    setSelectedIds(new Set(failedIds));
  };

  const runMigration = async (targetIds: string[]) => {
    if (isRunning) return;
    updateApiUrlFromStorage();
    if (!IS_API_VALID) {
      showToast(
        'error',
        'URL Google Spreadsheet/Drive Web App belum dikonfigurasi. Atur terlebih dahulu di menu Pengaturan.'
      );
      return;
    }

    const idSet = new Set(targetIds);
    const targets = articles.filter(
      (art) => idSet.has(art.id) && needsThumbnailDriveMigration(art) && itemStates[art.id]?.status !== 'done'
    );

    if (targets.length === 0) {
      showToast('info', 'Tidak ada thumbnail eksternal yang dipilih untuk dipindahkan.');
      return;
    }

    cancelRef.current = false;
    setIsRunning(true);
    setViewMode('pending');

    const dedupCache = new Map<string, UploadArticleImageResult>();
    let succeeded = 0;
    let failed = 0;
    let done = 0;
    let cancelled = false;

    setProgress({
      done: 0,
      total: targets.length,
      currentTitle: targets[0]?.judul || '',
      succeeded: 0,
      failed: 0,
      cancelled: false
    });

    for (let i = 0; i < targets.length; i++) {
      if (cancelRef.current) {
        cancelled = true;
        break;
      }

      const art = targets[i];
      setProgress({
        done,
        total: targets.length,
        currentTitle: art.judul,
        succeeded,
        failed,
        cancelled: false
      });

      setItemStates((prev) => ({
        ...prev,
        [art.id]: { status: 'processing' }
      }));

      try {
        const result = await articleService.migrateArticleThumbnailToDrive(art, {
          dedupCache,
          reuseIdenticalUrl
        });
        succeeded++;
        setItemStates((prev) => ({
          ...prev,
          [art.id]: {
            status: 'done',
            driveUrl: result.driveResult.url,
            reusedCache: result.reusedCache
          }
        }));
        setMigratedSnapshotMap((prev) => ({
          ...prev,
          [art.id]: result.article
        }));
        setSelectedIds((prev) => {
          const next = new Set(prev);
          next.delete(art.id);
          return next;
        });
        onArticleUpdated(result.article);
      } catch (err: any) {
        failed++;
        setItemStates((prev) => ({
          ...prev,
          [art.id]: {
            status: 'error',
            message: err?.message || 'Gagal memindahkan thumbnail ke Google Drive.'
          }
        }));
      }

      done++;
      setProgress({
        done,
        total: targets.length,
        currentTitle: targets[i + 1]?.judul || art.judul,
        succeeded,
        failed,
        cancelled: false
      });
    }

    setProgress((prev) =>
      prev
        ? {
            ...prev,
            done,
            succeeded,
            failed,
            cancelled
          }
        : null
    );
    setIsRunning(false);

    if (succeeded > 0) {
      await onCompleted(succeeded);
    }

    if (cancelled) {
      showToast(
        'info',
        `Proses dihentikan. ${succeeded} thumbnail berhasil dipindahkan ke Google Drive${failed > 0 ? `, ${failed} gagal` : ''}.`
      );
    } else if (failed === 0 && succeeded > 0) {
      showToast(
        'success',
        `Semua ${succeeded} thumbnail artikel berhasil dipindahkan ke Google Drive & tersinkron ke Spreadsheet.`
      );
    } else if (succeeded > 0 && failed > 0) {
      showToast(
        'info',
        `${succeeded} thumbnail berhasil dipindahkan ke Google Drive, ${failed} gagal. Anda bisa klik "Coba Ulang Gagal".`
      );
    } else if (failed > 0) {
      showToast('error', `Gagal memindahkan ${failed} thumbnail. Periksa pesan error di daftar untuk detailnya.`);
    }
  };

  const handleStop = () => {
    cancelRef.current = true;
  };

  const statusBadgeLabel = (status: Article['status']) => {
    if (status === 'published') return 'Publik';
    if (status === 'pending_review') return 'Menunggu Review';
    if (status === 'archived') return 'Arsip';
    return 'Draft';
  };

  const progressPct =
    progress && progress.total > 0 ? Math.min(100, Math.round((progress.done / progress.total) * 100)) : 0;

  return (
    <div
      className="fixed inset-0 z-[95] bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 overflow-y-auto"
      onClick={() => !isRunning && onClose()}
    >
      <div
        className="bg-white rounded-3xl border border-slate-200 shadow-2xl max-w-4xl w-full max-h-[90vh] flex flex-col overflow-hidden my-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 sm:px-6 py-4 bg-gradient-to-r from-emerald-900 via-teal-900 to-slate-900 text-white flex items-start justify-between gap-3 shrink-0">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-500/20 border border-emerald-400/30 text-emerald-300 flex items-center justify-center shrink-0">
              <CloudUpload size={20} />
            </div>
            <div>
              <h4 className="font-display font-bold text-base sm:text-lg leading-snug">
                Tools Pindah Thumbnail Artikel ke Google Drive
              </h4>
              <p className="text-xs text-slate-300 mt-0.5">
                Mengunduh gambar thumbnail eksternal, mengunggahnya ke folder{' '}
                <span className="font-mono text-emerald-200">SATU_HW/ARTIKEL_BERITA/THUMBNAIL</span>, dan memperbarui sheet{' '}
                <span className="font-mono text-emerald-200">ARTIKEL_BERITA</span> secara realtime.
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={isRunning}
            onClick={onClose}
            className="p-1.5 text-slate-300 hover:text-white hover:bg-white/10 rounded-lg transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
            aria-label="Tutup modal"
          >
            <X size={18} />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 sm:p-6 overflow-y-auto flex-1 space-y-4">
          {/* API Warning */}
          {!isApiReady && (
            <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 text-xs flex items-start gap-2.5">
              <AlertCircle size={16} className="text-amber-600 shrink-0 mt-0.5" />
              <p className="leading-relaxed">
                <strong>URL Google Spreadsheet / Apps Script belum terhubung.</strong> Pastikan URL Web App Apps Script sudah dikonfigurasi di menu Pengaturan agar thumbnail dapat disimpan ke Google Drive.
              </p>
            </div>
          )}

          {/* Summary Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-3">
            <div className="bg-slate-50 border border-slate-200/80 rounded-2xl p-3">
              <p className="text-[11px] font-medium text-slate-500">Total Artikel</p>
              <p className="text-xl font-display font-bold text-slate-900 mt-0.5 tabular-nums">{summary.total}</p>
            </div>
            <div className="bg-amber-50/80 border border-amber-200 rounded-2xl p-3">
              <p className="text-[11px] font-semibold text-amber-800">Perlu Dipindahkan</p>
              <p className="text-xl font-display font-bold text-amber-950 mt-0.5 tabular-nums">
                {summary.externalCount}
              </p>
            </div>
            <div className="bg-emerald-50/80 border border-emerald-200 rounded-2xl p-3">
              <p className="text-[11px] font-semibold text-emerald-800">Sudah di Drive</p>
              <p className="text-xl font-display font-bold text-emerald-950 mt-0.5 tabular-nums">
                {summary.inDriveCount}
              </p>
            </div>
            <div className="bg-slate-50 border border-slate-200/80 rounded-2xl p-3">
              <p className="text-[11px] font-medium text-slate-500">Tanpa Thumbnail</p>
              <p className="text-xl font-display font-bold text-slate-700 mt-0.5 tabular-nums">
                {summary.noThumbCount}
              </p>
            </div>
          </div>

          {/* Live Progress Banner */}
          {progress && (
            <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2 font-bold text-slate-900 min-w-0">
                  {isRunning ? (
                    <Loader2 size={15} className="animate-spin text-teal-600 shrink-0" />
                  ) : progress.failed > 0 ? (
                    <AlertCircle size={15} className="text-amber-600 shrink-0" />
                  ) : (
                    <CheckCircle2 size={15} className="text-emerald-600 shrink-0" />
                  )}
                  <span className="truncate">
                    {isRunning
                      ? `Memindahkan (${progress.done + 1}/${progress.total}): ${progress.currentTitle}`
                      : progress.cancelled
                        ? `Proses dihentikan pada ${progress.done} dari ${progress.total} artikel`
                        : `Selesai memproses ${progress.done} dari ${progress.total} artikel`}
                  </span>
                </div>
                <div className="flex items-center gap-3 font-mono text-[11px] shrink-0 tabular-nums">
                  <span className="text-emerald-700 font-bold">Berhasil: {progress.succeeded}</span>
                  <span className="text-rose-600 font-bold">Gagal: {progress.failed}</span>
                  <span className="text-slate-600 font-bold">{progressPct}%</span>
                </div>
              </div>
              <div className="w-full h-2.5 bg-slate-200 rounded-full overflow-hidden">
                <div
                  className={`h-full transition-all duration-300 ${
                    progress.failed > 0 && !isRunning ? 'bg-amber-500' : 'bg-emerald-600'
                  }`}
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            </div>
          )}

          {/* Tabs + Search + Selection Controls */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl w-fit">
              <button
                type="button"
                onClick={() => setViewMode('pending')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  viewMode === 'pending' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                URL Eksternal ({pendingList.length})
              </button>
              <button
                type="button"
                onClick={() => setViewMode('drive')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  viewMode === 'drive' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Sudah di Drive ({driveList.length})
              </button>
            </div>

            <div className="relative flex-1 sm:max-w-xs">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Cari judul atau domain gambar..."
                className="w-full pl-8 pr-3 py-2 text-xs bg-white border border-slate-200 rounded-xl outline-none focus:border-teal-500"
              />
            </div>
          </div>

          {viewMode === 'pending' && pendingList.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 bg-slate-50 border border-slate-200/80 rounded-xl text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={isRunning || selectablePendingIds.length === 0}
                  onClick={selectAllPending}
                  className="font-semibold text-teal-700 hover:underline disabled:opacity-40 cursor-pointer"
                >
                  Pilih Semua ({selectablePendingIds.length})
                </button>
                <span className="text-slate-300">|</span>
                <button
                  type="button"
                  disabled={isRunning || selectedIds.size === 0}
                  onClick={clearSelection}
                  className="font-semibold text-slate-600 hover:underline disabled:opacity-40 cursor-pointer"
                >
                  Batal Pilih
                </button>
                {failedIds.length > 0 && (
                  <>
                    <span className="text-slate-300">|</span>
                    <button
                      type="button"
                      disabled={isRunning}
                      onClick={selectFailedOnly}
                      className="font-semibold text-rose-600 hover:underline disabled:opacity-40 cursor-pointer"
                    >
                      Pilih yang Gagal ({failedIds.length})
                    </button>
                  </>
                )}
              </div>

              <label className="inline-flex items-center gap-2 text-[11px] font-medium text-slate-600 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={reuseIdenticalUrl}
                  disabled={isRunning}
                  onChange={(e) => setReuseIdenticalUrl(e.target.checked)}
                  className="rounded border-slate-300 text-teal-600 focus:ring-teal-500"
                />
                <span>Gabungkan file Drive jika URL thumbnail sama persis</span>
              </label>
            </div>
          )}

          {/* Article Thumbnail List */}
          {filteredList.length === 0 ? (
            <div className="py-12 px-6 text-center bg-slate-50/70 border border-dashed border-slate-200 rounded-2xl space-y-2">
              {viewMode === 'pending' && summary.externalCount === 0 ? (
                <>
                  <CheckCircle2 size={34} className="mx-auto text-emerald-500" />
                  <h5 className="font-display font-bold text-sm text-slate-900">
                    Semua Thumbnail Artikel Sudah Tersimpan di Google Drive
                  </h5>
                  <p className="text-xs text-slate-500 max-w-md mx-auto">
                    Tidak ada thumbnail dengan URL eksternal yang perlu dipindahkan. Semua gambar artikel aman di Google Drive.
                  </p>
                </>
              ) : (
                <>
                  <ImageIcon size={32} className="mx-auto text-slate-300" />
                  <p className="text-xs font-semibold text-slate-600">
                    Tidak ada artikel yang cocok dengan pencarian Anda.
                  </p>
                </>
              )}
            </div>
          ) : (
            <div className="border border-slate-200/90 rounded-2xl divide-y divide-slate-100 max-h-[42vh] overflow-y-auto">
              {filteredList.map((art) => {
                const st: ItemRunState = itemStates[art.id] || { status: 'idle' };
                const isDone = st.status === 'done' || isArticleThumbnailInDrive(art.thumbnail_url, art.thumbnail_drive_id);
                const isChecked = !isDone && selectedIds.has(art.id);
                const previewSrc = resolveArticleImageUrl(art.thumbnail_url);

                return (
                  <div
                    key={art.id}
                    className={`p-3 flex items-start sm:items-center gap-3 transition-colors ${
                      st.status === 'processing'
                        ? 'bg-teal-50/70'
                        : st.status === 'done'
                          ? 'bg-emerald-50/40'
                          : st.status === 'error'
                            ? 'bg-rose-50/40'
                            : 'hover:bg-slate-50/70'
                    }`}
                  >
                    {viewMode === 'pending' && (
                      <input
                        type="checkbox"
                        checked={isChecked}
                        disabled={isRunning || isDone}
                        onChange={() => toggleSelect(art.id)}
                        aria-label={`Pilih artikel ${art.judul}`}
                        className="mt-1 sm:mt-0 rounded border-slate-300 text-teal-600 focus:ring-teal-500 shrink-0 cursor-pointer disabled:opacity-40"
                      />
                    )}

                    {/* Thumbnail Preview */}
                    <div className="w-20 sm:w-24 aspect-[16/9] rounded-lg overflow-hidden bg-slate-100 border border-slate-200 shrink-0 flex items-center justify-center">
                      {previewSrc ? (
                        <img
                          src={previewSrc}
                          alt={art.judul}
                          loading="lazy"
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <ImageIcon size={16} className="text-slate-400" />
                      )}
                    </div>

                    {/* Title & Source URL */}
                    <div className="flex-1 min-w-0 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <p className="text-xs font-bold text-slate-900 line-clamp-1">{art.judul}</p>
                        <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 text-[10px] font-semibold">
                          {statusBadgeLabel(art.status)}
                        </span>
                      </div>
                      <p className="text-[11px] font-mono text-slate-500 truncate" title={art.thumbnail_url}>
                        {isDone
                          ? `Drive: ${art.thumbnail_url}`
                          : `${getExternalImageHost(art.thumbnail_url)} · ${art.thumbnail_url}`}
                      </p>
                      {st.status === 'error' && (
                        <p className="text-[11px] font-medium text-rose-700 leading-snug">
                          Gagal: {st.message}
                        </p>
                      )}
                      {st.status === 'done' && st.reusedCache && (
                        <p className="text-[11px] text-emerald-700">
                          Menggunakan file Drive yang sama dari URL thumbnail identik.
                        </p>
                      )}
                    </div>

                    {/* Status Badge */}
                    <div className="shrink-0 flex items-center gap-1.5">
                      {st.status === 'processing' ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-teal-100 text-teal-800 text-[11px] font-bold">
                          <Loader2 size={12} className="animate-spin" />
                          <span>Memindahkan...</span>
                        </span>
                      ) : st.status === 'done' || viewMode === 'drive' ? (
                        <a
                          href={art.thumbnail_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-100 hover:bg-emerald-200 text-emerald-800 text-[11px] font-bold transition-colors"
                          title="Buka thumbnail di Google Drive"
                        >
                          <HardDrive size={12} />
                          <span>Di Drive</span>
                          <ExternalLink size={11} />
                        </a>
                      ) : st.status === 'error' ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-100 text-rose-800 text-[11px] font-bold">
                          <AlertCircle size={12} />
                          <span>Gagal</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 text-[11px] font-semibold">
                          URL Luar
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="px-5 sm:px-6 py-4 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2.5 shrink-0">
          <div className="text-xs text-slate-600">
            {viewMode === 'pending' && summary.externalCount > 0 ? (
              <span>
                Dipilih: <strong className="text-slate-900 tabular-nums">{selectedReadyCount}</strong> dari{' '}
                <strong className="text-slate-900 tabular-nums">{selectablePendingIds.length}</strong> artikel siap pindah
              </span>
            ) : (
              <span>Folder tujuan: <span className="font-mono text-slate-800">SATU_HW/ARTIKEL_BERITA/THUMBNAIL</span></span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {isRunning ? (
              <button
                type="button"
                onClick={handleStop}
                className="px-4 py-2.5 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Square size={13} />
                <span>Hentikan Setelah Artikel Ini</span>
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2.5 bg-white hover:bg-slate-100 border border-slate-200 text-slate-700 rounded-xl text-xs font-semibold cursor-pointer"
                >
                  Tutup
                </button>
                {failedIds.length > 0 && (
                  <button
                    type="button"
                    disabled={!isApiReady}
                    onClick={() => runMigration(failedIds)}
                    className="px-4 py-2.5 bg-amber-500 hover:bg-amber-600 disabled:opacity-50 text-slate-950 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <RefreshCw size={14} />
                    <span>Coba Ulang Gagal ({failedIds.length})</span>
                  </button>
                )}
                {selectablePendingIds.length > 0 && (
                  <button
                    type="button"
                    disabled={!isApiReady || selectedReadyCount === 0}
                    onClick={() => runMigration(Array.from(selectedIds))}
                    className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white rounded-xl text-xs font-bold shadow-xs inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <CloudUpload size={15} />
                    <span>Pindahkan ke Drive ({selectedReadyCount} Artikel)</span>
                  </button>
                )}
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
