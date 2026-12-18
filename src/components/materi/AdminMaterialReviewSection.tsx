import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  Clock,
  Download,
  ExternalLink,
  Eye,
  FileText,
  History,
  Loader2,
  MapPin,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  User as UserIcon,
  Video,
  X,
  XCircle
} from 'lucide-react';
import type { Materi, MaterialSubmission } from '../../types';
import {
  DEFAULT_MATERI_COVER,
  getMaterialCategoryLabel,
  getSubmissionStatusMeta,
  isValidHttpUrl,
  materialSubmissionService
} from '../../services/materialSubmissionService';
import { handleDownloadDocument } from '../../utils/documentUtils';
import { getCorsSafeUrl } from '../../lib/utils';

interface AdminMaterialReviewSectionProps {
  onCatalogPublished?: (published?: Materi) => void;
  onPendingCountChange?: (count: number) => void;
}

function formatDateTimeId(iso?: string): string {
  if (!iso) return '-';
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    return d.toLocaleDateString('id-ID', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  } catch {
    return iso;
  }
}

export const AdminMaterialReviewSection: React.FC<AdminMaterialReviewSectionProps> = ({
  onCatalogPublished,
  onPendingCountChange
}) => {
  const [submissions, setSubmissions] = useState<MaterialSubmission[]>([]);
  const [loading, setLoading] = useState(true);
  const [showHistoryView, setShowHistoryView] = useState(false);

  // Modals
  const [detailItem, setDetailItem] = useState<MaterialSubmission | null>(null);
  const [actionModal, setActionModal] = useState<{
    item: MaterialSubmission;
    action: 'APPROVE' | 'NEEDS_REVISION' | 'REJECT';
  } | null>(null);
  const [adminNotes, setAdminNotes] = useState('');
  const [actionError, setActionError] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);
  const [feedbackToast, setFeedbackToast] = useState<{
    type: 'success' | 'info' | 'warning';
    text: string;
  } | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showFeedback = (type: 'success' | 'info' | 'warning', text: string) => {
    setFeedbackToast({ type, text });
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setFeedbackToast(null), 5000);
  };

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  const processingLockRef = useRef(false);

  const loadSubmissions = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const list = await materialSubmissionService.fetchAdminSubmissions();
      setSubmissions(list);
    } catch {
      // keep current state on transient failure
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSubmissions(false);
    const unsub = materialSubmissionService.subscribeSubmissions((items) => {
      if (Array.isArray(items)) {
        setSubmissions(items);
      }
    });
    return () => unsub();
  }, [loadSubmissions]);

  const pendingItems = useMemo(
    () => submissions.filter((s) => s.status === 'PENDING'),
    [submissions]
  );

  const reviewedItems = useMemo(
    () => submissions.filter((s) => s.status !== 'PENDING'),
    [submissions]
  );

  useEffect(() => {
    onPendingCountChange?.(pendingItems.length);
  }, [pendingItems.length, onPendingCountChange]);

  const openActionModal = (
    item: MaterialSubmission,
    action: 'APPROVE' | 'NEEDS_REVISION' | 'REJECT'
  ) => {
    setAdminNotes('');
    setActionError('');
    setActionModal({ item, action });
  };

  const handleConfirmAction = async () => {
    if (!actionModal || processingLockRef.current || isProcessing) return;

    const { item, action } = actionModal;
    const trimmedNotes = adminNotes.trim();

    if ((action === 'NEEDS_REVISION' || action === 'REJECT') && trimmedNotes.length < 3) {
      setActionError(
        action === 'NEEDS_REVISION'
          ? 'Catatan perbaikan untuk anggota wajib diisi (minimal 3 karakter).'
          : 'Alasan penolakan materi wajib diisi (minimal 3 karakter).'
      );
      return;
    }

    setActionError('');
    processingLockRef.current = true;
    setIsProcessing(true);

    try {
      const result = await materialSubmissionService.reviewSubmission(
        item,
        action,
        trimmedNotes
      );

      setSubmissions((prev) =>
        prev.map((s) => (s.id === result.submission.id ? result.submission : s))
      );

      if (action === 'APPROVE') {
        showFeedback(
          'success',
          result.alreadyApproved
            ? 'Materi ini sudah pernah disetujui sebelumnya.'
            : 'Materi berhasil disetujui dan langsung ditampilkan di katalog SATU HW JATENG.'
        );
        onCatalogPublished?.(result.publishedMateri);
      } else if (action === 'NEEDS_REVISION') {
        showFeedback('info', 'Status diubah menjadi Perlu Perbaikan. Catatan telah dikirim ke anggota.');
      } else {
        showFeedback('warning', 'Materi ditolak. Alasan penolakan telah dikirim ke anggota.');
      }

      setActionModal(null);
      setDetailItem(null);
      setAdminNotes('');
    } catch (err: any) {
      setActionError(err?.message || 'Gagal memproses keputusan review.');
    } finally {
      processingLockRef.current = false;
      setIsProcessing(false);
    }
  };

  const renderSubmissionCard = (item: MaterialSubmission) => {
    const statusMeta = getSubmissionStatusMeta(item.status);
    const isPending = item.status === 'PENDING';

    return (
      <div
        key={item.id}
        className={`rounded-2xl border bg-white p-3.5 sm:p-4 transition-all shadow-xs ${
          isPending
            ? 'border-amber-300/90 hover:border-amber-400 hover:shadow-md'
            : 'border-slate-200/90 hover:border-slate-300'
        }`}
      >
        <div className="flex flex-col sm:flex-row gap-3.5">
          {/* Cover Thumbnail */}
          <div className="w-full sm:w-24 h-36 sm:h-24 rounded-xl border border-slate-200 bg-slate-50 overflow-hidden shrink-0 flex items-center justify-center p-1.5">
            <img
              src={getCorsSafeUrl(item.coverImage || DEFAULT_MATERI_COVER)}
              alt={item.judul}
              className="w-full h-full object-contain rounded-lg"
              referrerPolicy="no-referrer"
              onError={(e) => {
                e.currentTarget.src = DEFAULT_MATERI_COVER;
              }}
            />
          </div>

          {/* Content Info */}
          <div className="flex-1 min-w-0 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <span
                  className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg border text-[10px] font-extrabold uppercase tracking-wide ${statusMeta.badgeClass}`}
                >
                  <span className={`w-1.5 h-1.5 rounded-full ${statusMeta.dotClass}`} />
                  {statusMeta.label}
                </span>
                <span className="px-2 py-0.5 rounded-lg bg-emerald-50 text-emerald-800 border border-emerald-200 text-[10px] font-bold">
                  {getMaterialCategoryLabel(item.kategori)}
                </span>
              </div>
              <span className="text-[11px] text-slate-500 inline-flex items-center gap-1 tabular-nums">
                <Clock size={12} />
                {formatDateTimeId(item.submittedAt)}
              </span>
            </div>

            <h4 className="font-display font-extrabold text-sm sm:text-base text-slate-900 leading-snug">
              {item.judul}
            </h4>

            {/* Sender Metadata */}
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-600">
              <span className="inline-flex items-center gap-1 font-semibold text-slate-800">
                <UserIcon size={12} className="text-emerald-700" />
                {item.submittedByName}
              </span>
              {item.submittedByNoKta && (
                <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-700">
                  KTA: {item.submittedByNoKta}
                </span>
              )}
              {(item.submittedByKwarda || item.submittedByQabilah) && (
                <span className="inline-flex items-center gap-1 text-slate-500">
                  <MapPin size={11} className="text-slate-400" />
                  {[item.submittedByQabilah, item.submittedByKwarda].filter(Boolean).join(' · ')}
                </span>
              )}
            </div>

            {item.konten && (
              <p className="text-xs text-slate-600 line-clamp-2 leading-relaxed">{item.konten}</p>
            )}

            {/* Resource Links */}
            <div className="flex flex-wrap items-center gap-2 pt-0.5">
              {item.driveUrl && isValidHttpUrl(item.driveUrl) && (
                <a
                  href={item.driveUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-[11px] font-bold transition-colors"
                >
                  <ExternalLink size={12} />
                  <span>Buka Google Drive / Berkas</span>
                </a>
              )}
              {item.uploadedFileUrl && (
                <button
                  type="button"
                  onClick={() => handleDownloadDocument(item.uploadedFileUrl, item.judul)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-200 text-[11px] font-bold cursor-pointer transition-colors"
                >
                  <Download size={12} />
                  <span>Unduh: {item.uploadedFileName || 'Berkas Materi'}</span>
                </button>
              )}
              {item.linkExternal && isValidHttpUrl(item.linkExternal) && (
                <a
                  href={item.linkExternal}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-[11px] font-bold transition-colors"
                >
                  <Video size={12} />
                  <span>Video / Referensi</span>
                </a>
              )}
            </div>

            {item.adminNotes && !isPending && (
              <div className="rounded-xl bg-slate-50 border border-slate-200 px-3 py-2 text-[11px] text-slate-700">
                <span className="font-bold">Catatan Review ({item.reviewedByName || 'Admin'}):</span>{' '}
                {item.adminNotes}
              </div>
            )}

            {/* Action Buttons */}
            <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setDetailItem(item)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold cursor-pointer transition-colors"
              >
                <Eye size={13} />
                <span>LIHAT DETAIL</span>
              </button>

              {isPending && (
                <>
                  <button
                    type="button"
                    onClick={() => openActionModal(item, 'APPROVE')}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-extrabold cursor-pointer shadow-xs transition-colors"
                  >
                    <CheckCircle2 size={13} />
                    <span>APPROVE / SETUJUI</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => openActionModal(item, 'NEEDS_REVISION')}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-800 border border-blue-200 text-xs font-bold cursor-pointer transition-colors"
                  >
                    <RotateCcw size={13} />
                    <span>PERLU PERBAIKAN</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => openActionModal(item, 'REJECT')}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-bold cursor-pointer transition-colors"
                  >
                    <XCircle size={13} />
                    <span>TOLAK</span>
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="px-4 py-4 sm:px-6 border-b border-slate-200/80 bg-gradient-to-br from-amber-50/75 via-white to-orange-50/45 space-y-3.5">
      {/* Section Header */}
      {feedbackToast && (
        <div
          className={`rounded-2xl px-4 py-3 border flex items-start justify-between gap-2.5 text-xs font-semibold shadow-sm ${
            feedbackToast.type === 'success'
              ? 'bg-emerald-800 text-white border-emerald-600'
              : feedbackToast.type === 'info'
                ? 'bg-blue-700 text-white border-blue-500'
                : 'bg-amber-700 text-white border-amber-500'
          }`}
        >
          <div className="flex items-start gap-2">
            <CheckCircle2 size={15} className="shrink-0 mt-0.5 text-amber-300" />
            <span>{feedbackToast.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedbackToast(null)}
            className="text-white/80 hover:text-white cursor-pointer shrink-0"
          >
            <X size={14} />
          </button>
        </div>
      )}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-amber-500 to-orange-600 text-white flex items-center justify-center shadow-sm shrink-0">
            <ShieldCheck size={18} />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h4 className="font-display font-extrabold text-sm sm:text-base text-slate-900 tracking-tight uppercase">
                MATERI MENUNGGU PERSETUJUAN
              </h4>
              {pendingItems.length > 0 && (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg bg-gradient-to-r from-amber-500 to-orange-600 text-white text-[11px] font-extrabold shadow-xs tabular-nums">
                  <AlertTriangle size={12} />
                  <span>MATERI MENUNGGU REVIEW ({pendingItems.length})</span>
                </span>
              )}
            </div>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Tinjau kontribusi materi pembelajaran dari anggota sebelum diterbitkan ke katalog SATU HW JATENG.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {reviewedItems.length > 0 && (
            <button
              type="button"
              onClick={() => setShowHistoryView((prev) => !prev)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-bold cursor-pointer transition-colors ${
                showHistoryView
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-white hover:bg-slate-50 text-slate-700 border-slate-200'
              }`}
            >
              <History size={13} />
              <span>Riwayat Review ({reviewedItems.length})</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => void loadSubmissions(false)}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 text-xs font-bold cursor-pointer transition-colors"
            title="Segarkan antrean materi kiriman anggota"
          >
            <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
            <span className="hidden sm:inline">Segarkan</span>
          </button>
        </div>
      </div>

      {/* Pending List or Empty Notice */}
      {loading && submissions.length === 0 ? (
        <div className="rounded-2xl border border-slate-200/80 bg-white/90 px-4 py-5 flex items-center justify-center gap-2 text-xs text-slate-500">
          <Loader2 size={16} className="animate-spin text-emerald-700" />
          <span>Memeriksa antrean materi kiriman anggota...</span>
        </div>
      ) : pendingItems.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-200 bg-white/85 px-4 py-3.5 flex items-center gap-2.5 text-xs text-slate-600 font-medium">
          <CheckCircle2 size={16} className="text-emerald-600 shrink-0" />
          <span>Tidak ada materi yang menunggu persetujuan.</span>
        </div>
      ) : (
        <div className="space-y-3">{pendingItems.map(renderSubmissionCard)}</div>
      )}

      {/* Optional Collapsible Reviewed History */}
      {showHistoryView && reviewedItems.length > 0 && (
        <div className="pt-2 border-t border-slate-200/80 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-extrabold text-slate-700 uppercase tracking-wide">
              Riwayat Keputusan Review ({reviewedItems.length})
            </span>
          </div>
          <div className="space-y-2.5">{reviewedItems.map(renderSubmissionCard)}</div>
        </div>
      )}

      {/* DETAIL MODAL */}
      {detailItem &&
        createPortal(
          <div
            className="fixed inset-0 z-[95] bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto"
            role="dialog"
            aria-modal="true"
            onClick={(e) => {
              if (e.target === e.currentTarget) setDetailItem(null);
            }}
          >
            <div className="bg-white rounded-3xl max-w-2xl w-full shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[90vh] my-auto">
              <div className="bg-gradient-to-br from-slate-950 via-emerald-950 to-emerald-900 px-5 py-4 text-white flex items-start justify-between gap-3 shrink-0">
                <div className="min-w-0">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-amber-300">
                    Pratinjau Detail Kiriman Anggota
                  </span>
                  <h3 className="font-display font-extrabold text-base sm:text-lg leading-snug mt-0.5">
                    {detailItem.judul}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setDetailItem(null)}
                  className="p-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white cursor-pointer shrink-0"
                >
                  <X size={18} />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto p-5 space-y-4">
                <div className="flex flex-col sm:flex-row gap-4 items-start">
                  <div className="w-full sm:w-32 h-40 sm:h-32 rounded-2xl border border-slate-200 bg-slate-50 flex items-center justify-center p-2 shrink-0">
                    <img
                      src={getCorsSafeUrl(detailItem.coverImage || DEFAULT_MATERI_COVER)}
                      alt={detailItem.judul}
                      className="w-full h-full object-contain rounded-xl"
                      referrerPolicy="no-referrer"
                      onError={(e) => {
                        e.currentTarget.src = DEFAULT_MATERI_COVER;
                      }}
                    />
                  </div>
                  <div className="flex-1 min-w-0 space-y-2 text-xs">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg border text-[10px] font-extrabold ${getSubmissionStatusMeta(detailItem.status).badgeClass}`}
                      >
                        {getSubmissionStatusMeta(detailItem.status).label}
                      </span>
                      <span className="px-2.5 py-0.5 rounded-lg bg-emerald-50 text-emerald-800 border border-emerald-200 text-[11px] font-bold">
                        {getMaterialCategoryLabel(detailItem.kategori)}
                      </span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1 text-slate-700">
                      <div>
                        <span className="text-[10px] font-bold uppercase text-slate-400 block">
                          Nama Pengirim
                        </span>
                        <span className="font-semibold text-slate-900">
                          {detailItem.submittedByName}
                        </span>
                      </div>
                      <div>
                        <span className="text-[10px] font-bold uppercase text-slate-400 block">
                          Waktu Pengiriman
                        </span>
                        <span className="font-medium">
                          {formatDateTimeId(detailItem.submittedAt)}
                        </span>
                      </div>
                      {detailItem.submittedByNoKta && (
                        <div>
                          <span className="text-[10px] font-bold uppercase text-slate-400 block">
                            Nomor KTA / NBM
                          </span>
                          <span className="font-mono font-semibold">
                            {detailItem.submittedByNoKta}
                          </span>
                        </div>
                      )}
                      {(detailItem.submittedByKwarda || detailItem.submittedByQabilah) && (
                        <div>
                          <span className="text-[10px] font-bold uppercase text-slate-400 block">
                            Asal Kwarda / Qabilah
                          </span>
                          <span className="font-medium">
                            {[detailItem.submittedByQabilah, detailItem.submittedByKwarda]
                              .filter(Boolean)
                              .join(' · ')}
                          </span>
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                {/* Syllabus / Summary */}
                <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 space-y-1.5">
                  <div className="text-xs font-extrabold text-slate-800 flex items-center gap-1.5">
                    <BookOpen size={14} className="text-emerald-700" />
                    <span>Ringkasan dan Isi Materi</span>
                  </div>
                  <p className="text-xs sm:text-sm text-slate-700 whitespace-pre-wrap leading-relaxed">
                    {detailItem.konten || 'Tidak ada ringkasan tambahan yang dituliskan pengirim.'}
                  </p>
                </div>

                {/* Files & External Links */}
                <div className="space-y-2">
                  <div className="text-xs font-extrabold text-slate-800 flex items-center gap-1.5">
                    <FileText size={14} className="text-emerald-700" />
                    <span>Berkas &amp; Tautan Materi</span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {detailItem.driveUrl && isValidHttpUrl(detailItem.driveUrl) && (
                      <a
                        href={detailItem.driveUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold transition-colors"
                      >
                        <ExternalLink size={14} />
                        <span>Buka Tautan Google Drive / Berkas</span>
                      </a>
                    )}
                    {detailItem.uploadedFileUrl && (
                      <button
                        type="button"
                        onClick={() =>
                          handleDownloadDocument(detailItem.uploadedFileUrl, detailItem.judul)
                        }
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-900 text-white text-xs font-bold cursor-pointer transition-colors"
                      >
                        <Download size={14} />
                        <span>Unduh Berkas ({detailItem.uploadedFileName || 'Dokumen'})</span>
                      </button>
                    )}
                    {detailItem.linkExternal && isValidHttpUrl(detailItem.linkExternal) && (
                      <a
                        href={detailItem.linkExternal}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold transition-colors"
                      >
                        <Video size={14} />
                        <span>Buka Video YouTube / Link Eksternal</span>
                      </a>
                    )}
                  </div>
                </div>

                {/* Audit Trail */}
                {Array.isArray(detailItem.statusHistory) && detailItem.statusHistory.length > 0 && (
                  <div className="space-y-2 pt-2 border-t border-slate-100">
                    <div className="text-xs font-extrabold text-slate-800">Riwayat Status</div>
                    <div className="space-y-1.5">
                      {detailItem.statusHistory.map((h, idx) => (
                        <div
                          key={`${h.timestamp}-${idx}`}
                          className="rounded-xl bg-slate-50 border border-slate-200/80 px-3 py-2 text-[11px] flex flex-col sm:flex-row sm:items-center justify-between gap-1"
                        >
                          <div>
                            <span className="font-bold text-slate-800">{h.actorName}</span>{' '}
                            <span className="text-slate-500">({h.status})</span>
                            {h.note && <p className="text-slate-600 mt-0.5">{h.note}</p>}
                          </div>
                          <span className="text-[10px] text-slate-400 shrink-0">
                            {formatDateTimeId(h.timestamp)}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setDetailItem(null)}
                  className="px-4 py-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 text-xs font-bold cursor-pointer"
                >
                  Tutup
                </button>
                {detailItem.status === 'PENDING' && (
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => openActionModal(detailItem, 'REJECT')}
                      className="px-3.5 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-bold cursor-pointer"
                    >
                      Tolak
                    </button>
                    <button
                      type="button"
                      onClick={() => openActionModal(detailItem, 'NEEDS_REVISION')}
                      className="px-3.5 py-2 rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-800 border border-blue-200 text-xs font-bold cursor-pointer"
                    >
                      Perlu Perbaikan
                    </button>
                    <button
                      type="button"
                      onClick={() => openActionModal(detailItem, 'APPROVE')}
                      className="px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-extrabold cursor-pointer shadow-xs"
                    >
                      Approve / Setujui
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* CONFIRMATION / NOTES MODAL (Approve / Needs Revision / Reject) */}
      {actionModal &&
        createPortal(
          <div
            className="fixed inset-0 z-[100] bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4"
            role="dialog"
            aria-modal="true"
            onClick={(e) => {
              if (e.target === e.currentTarget && !isProcessing) setActionModal(null);
            }}
          >
            <div className="bg-white rounded-3xl max-w-md w-full shadow-2xl border border-slate-200 overflow-hidden">
              <div
                className={`px-5 py-4 text-white flex items-center justify-between gap-2 ${
                  actionModal.action === 'APPROVE'
                    ? 'bg-gradient-to-r from-emerald-800 to-teal-800'
                    : actionModal.action === 'NEEDS_REVISION'
                      ? 'bg-gradient-to-r from-blue-700 to-indigo-700'
                      : 'bg-gradient-to-r from-rose-700 to-red-700'
                }`}
              >
                <h3 className="font-display font-extrabold text-sm sm:text-base">
                  {actionModal.action === 'APPROVE'
                    ? 'Konfirmasi Persetujuan Materi'
                    : actionModal.action === 'NEEDS_REVISION'
                      ? 'Minta Perbaikan Materi'
                      : 'Tolak Kiriman Materi'}
                </h3>
                <button
                  type="button"
                  disabled={isProcessing}
                  onClick={() => setActionModal(null)}
                  className="p-1 rounded-lg bg-white/15 hover:bg-white/25 text-white cursor-pointer"
                >
                  <X size={16} />
                </button>
              </div>

              <div className="p-5 space-y-3.5">
                <div className="rounded-2xl bg-slate-50 border border-slate-200 p-3 space-y-1">
                  <div className="text-xs font-extrabold text-slate-900">
                    {actionModal.item.judul}
                  </div>
                  <div className="text-[11px] text-slate-600">
                    {getMaterialCategoryLabel(actionModal.item.kategori)} · Pengirim:{' '}
                    <span className="font-semibold">{actionModal.item.submittedByName}</span>
                  </div>
                </div>

                {actionModal.action === 'APPROVE' ? (
                  <p className="text-xs sm:text-sm text-slate-700 leading-relaxed font-medium">
                    Apakah Anda yakin ingin menyetujui materi ini dan menampilkannya di katalog SATU HW JATENG?
                  </p>
                ) : (
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-slate-800 block">
                      {actionModal.action === 'NEEDS_REVISION'
                        ? 'Catatan Perbaikan untuk Anggota *'
                        : 'Alasan Penolakan Materi *'}
                    </label>
                    <textarea
                      rows={4}
                      value={adminNotes}
                      onChange={(e) => setAdminNotes(e.target.value)}
                      placeholder={
                        actionModal.action === 'NEEDS_REVISION'
                          ? 'Contoh: Mohon buka akses Google Drive untuk publik dan lengkapi ringkasan silabus materi...'
                          : 'Contoh: Materi sudah tersedia di katalog atau berkas tidak sesuai pedoman HW...'
                      }
                      className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 focus:outline-none focus:bg-white focus:border-emerald-600"
                    />
                  </div>
                )}

                {actionError && (
                  <p className="text-xs font-semibold text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-3 py-2">
                    {actionError}
                  </p>
                )}

                <div className="flex items-center justify-end gap-2 pt-2">
                  <button
                    type="button"
                    disabled={isProcessing}
                    onClick={() => setActionModal(null)}
                    className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold cursor-pointer disabled:opacity-50"
                  >
                    Batal
                  </button>
                  <button
                    type="button"
                    disabled={isProcessing}
                    onClick={handleConfirmAction}
                    className={`px-4 py-2 rounded-xl text-white text-xs font-extrabold flex items-center gap-1.5 cursor-pointer disabled:opacity-60 ${
                      actionModal.action === 'APPROVE'
                        ? 'bg-emerald-700 hover:bg-emerald-800'
                        : actionModal.action === 'NEEDS_REVISION'
                          ? 'bg-blue-700 hover:bg-blue-800'
                          : 'bg-rose-700 hover:bg-rose-800'
                    }`}
                  >
                    {isProcessing && <Loader2 size={14} className="animate-spin" />}
                    <span>
                      {actionModal.action === 'APPROVE'
                        ? 'Ya, Setujui & Terbitkan'
                        : actionModal.action === 'NEEDS_REVISION'
                          ? 'Kirim Catatan Perbaikan'
                          : 'Konfirmasi Tolak'}
                    </span>
                  </button>
                </div>
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};
