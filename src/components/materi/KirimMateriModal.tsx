import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  BookOpen,
  BookPlus,
  CheckCircle2,
  Clock,
  ExternalLink,
  FileText,
  History,
  Image as ImageIcon,
  Link2,
  Loader2,
  RefreshCw,
  Send,
  Sparkles,
  Trash2,
  Upload,
  Video,
  X
} from 'lucide-react';
import type { MaterialSubmission, User } from '../../types';
import {
  DEFAULT_MATERI_COVER,
  MATERIAL_SUBMISSION_CATEGORIES,
  extractDriveThumbnail,
  extractYoutubeThumbnail,
  getMaterialCategoryLabel,
  getSubmissionStatusMeta,
  isValidHttpUrl,
  materialSubmissionService
} from '../../services/materialSubmissionService';
import { uploadImageToDrive } from '../../utils/imageUploadUtils';
import { getCorsSafeUrl } from '../../lib/utils';

interface KirimMateriModalProps {
  isOpen: boolean;
  onClose: () => void;
  user: User | null;
  initialTab?: 'form' | 'history';
}

const ALLOWED_DOC_EXTENSIONS = [
  '.pdf',
  '.doc',
  '.docx',
  '.ppt',
  '.pptx',
  '.xls',
  '.xlsx',
  '.txt',
  '.rtf',
  '.odt',
  '.odp'
];

const ALLOWED_IMAGE_MIMES = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp']);
const MAX_DIRECT_DOC_BYTES = 1024 * 1024; // 1MB direct upload cap (larger files use Google Drive link)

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

export const KirimMateriModal: React.FC<KirimMateriModalProps> = ({
  isOpen,
  onClose,
  user,
  initialTab = 'form'
}) => {
  const [activeTab, setActiveTab] = useState<'form' | 'history'>(initialTab);
  const [editingSubmission, setEditingSubmission] = useState<MaterialSubmission | null>(null);

  // Form states
  const [judul, setJudul] = useState('');
  const [kategori, setKategori] = useState('umum');
  const [driveUrl, setDriveUrl] = useState('');
  const [uploadedFileUrl, setUploadedFileUrl] = useState('');
  const [uploadedFileName, setUploadedFileName] = useState('');
  const [uploadedFileMime, setUploadedFileMime] = useState('');
  const [konten, setKonten] = useState('');
  const [coverImage, setCoverImage] = useState('');
  const [linkExternal, setLinkExternal] = useState('');

  // Status states
  const [formError, setFormError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isUploadingCover, setIsUploadingCover] = useState(false);
  const [isReadingFile, setIsReadingFile] = useState(false);
  const [toastBanner, setToastBanner] = useState<{
    type: 'success' | 'error' | 'info';
    text: string;
  } | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = (type: 'success' | 'error' | 'info', text: string) => {
    setToastBanner({ type, text });
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => {
      setToastBanner(null);
    }, 5200);
  };

  // Member submission history
  const [mySubmissions, setMySubmissions] = useState<MaterialSubmission[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);

  // Double-submit guard
  const submittingLockRef = useRef(false);
  const clientRequestIdRef = useRef<string>('');

  const resetForm = () => {
    setEditingSubmission(null);
    setJudul('');
    setKategori('umum');
    setDriveUrl('');
    setUploadedFileUrl('');
    setUploadedFileName('');
    setUploadedFileMime('');
    setKonten('');
    setCoverImage('');
    setLinkExternal('');
    setFormError('');
    clientRequestIdRef.current = `req-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  };

  const loadHistory = async () => {
    if (!user) return;
    setLoadingHistory(true);
    try {
      const list = await materialSubmissionService.fetchMySubmissions();
      setMySubmissions(list);
    } catch {
      // keep existing cache silently
    } finally {
      setLoadingHistory(false);
    }
  };

  useEffect(() => {
    if (!isOpen) return;
    setActiveTab(initialTab);
    if (!clientRequestIdRef.current) {
      clientRequestIdRef.current = `req-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    }
    void loadHistory();
  }, [isOpen, initialTab, user?.id, user?.email]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isSubmitting) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, isSubmitting, onClose]);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  if (!isOpen || !user) {
    return toastBanner
      ? createPortal(
          <div className="fixed top-5 right-4 left-4 sm:left-auto sm:max-w-md z-[120] pointer-events-auto">
            <div
              className={`rounded-2xl px-4 py-3 shadow-2xl border flex items-start gap-2.5 text-xs font-semibold ${
                toastBanner.type === 'success'
                  ? 'bg-emerald-900 text-white border-emerald-500/40'
                  : toastBanner.type === 'error'
                    ? 'bg-rose-800 text-white border-rose-400/40'
                    : 'bg-slate-900 text-white border-amber-400/40'
              }`}
            >
              <CheckCircle2 size={16} className="shrink-0 mt-0.5 text-amber-300" />
              <span className="flex-1 leading-relaxed">{toastBanner.text}</span>
              <button
                type="button"
                onClick={() => setToastBanner(null)}
                className="text-white/75 hover:text-white cursor-pointer shrink-0"
              >
                <X size={14} />
              </button>
            </div>
          </div>,
          document.body
        )
      : null;
  }

  const handleDocumentUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const lowerName = file.name.toLowerCase();
    const hasAllowedExt = ALLOWED_DOC_EXTENSIONS.some((ext) => lowerName.endsWith(ext));
    if (!hasAllowedExt) {
      setFormError(
        'Format berkas tidak didukung. Gunakan PDF, DOC, DOCX, PPT, PPTX, XLS, XLSX, TXT, RTF, ODT, atau ODP.'
      );
      return;
    }

    if (file.size > MAX_DIRECT_DOC_BYTES) {
      setFormError(
        'Ukuran berkas melebihi 1 MB untuk unggah langsung. Silakan unggah berkas Anda ke Google Drive lalu tempel tautannya pada kolom Link Google Drive.'
      );
      return;
    }

    setFormError('');
    setIsReadingFile(true);
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      if (result.startsWith('data:')) {
        setUploadedFileUrl(result);
        setUploadedFileName(file.name);
        setUploadedFileMime(file.type || 'application/octet-stream');
        showToast('success', `Berkas "${file.name}" siap dikirim.`);
      } else {
        setFormError('Gagal membaca file berkas. Silakan coba lagi atau gunakan Link Google Drive.');
      }
      setIsReadingFile(false);
    };
    reader.onerror = () => {
      setFormError('Gagal membaca file berkas. Silakan coba lagi atau gunakan Link Google Drive.');
      setIsReadingFile(false);
    };
    reader.readAsDataURL(file);
  };

  const handleCoverUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const extOk = /\.(jpe?g|png|webp)$/i.test(file.name);
    if (!ALLOWED_IMAGE_MIMES.has(file.type.toLowerCase()) && !extOk) {
      showToast('error', 'Format cover harus JPG, JPEG, PNG, atau WEBP.');
      return;
    }

    setIsUploadingCover(true);
    try {
      const result = await uploadImageToDrive(file, {
        prefix: 'MateriAnggota',
        folder: 'Materi',
        nameHint: judul || 'Cover',
        maxDim: 900,
        quality: 0.8,
        maxSizeMb: 5
      });
      if (result?.url) {
        setCoverImage(result.url);
        showToast('success', 'Cover materi berhasil disiapkan.');
      } else {
        setCoverImage(DEFAULT_MATERI_COVER);
      }
    } catch {
      // Never block submission due to thumbnail failure; fall back safely
      setCoverImage(DEFAULT_MATERI_COVER);
      showToast('info', 'Menggunakan logo default SATU HW JATENG sebagai cover materi.');
    } finally {
      setIsUploadingCover(false);
    }
  };

  const handleAutoThumbnail = () => {
    const ytThumb = extractYoutubeThumbnail(linkExternal);
    if (ytThumb) {
      setCoverImage(ytThumb);
      showToast('success', 'Thumbnail otomatis diambil dari video YouTube.');
      return;
    }
    const driveThumb = extractDriveThumbnail(driveUrl);
    if (driveThumb) {
      setCoverImage(driveThumb);
      showToast('success', 'Thumbnail otomatis diambil dari tautan Google Drive.');
      return;
    }
    setCoverImage(DEFAULT_MATERI_COVER);
    showToast(
      'info',
      'Tautan belum memiliki pratinjau otomatis. Menggunakan thumbnail default SATU HW JATENG.'
    );
  };

  const startRevisionEdit = (item: MaterialSubmission) => {
    setEditingSubmission(item);
    setJudul(item.judul || '');
    setKategori('umum');
    setDriveUrl(item.driveUrl || '');
    setUploadedFileUrl(item.uploadedFileUrl || '');
    setUploadedFileName(item.uploadedFileName || '');
    setUploadedFileMime(item.uploadedFileMime || '');
    setKonten(item.konten || '');
    setCoverImage(item.coverImage === DEFAULT_MATERI_COVER ? '' : item.coverImage || '');
    setLinkExternal(item.linkExternal || '');
    setFormError('');
    setActiveTab('form');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submittingLockRef.current || isSubmitting) return;

    const cleanJudul = judul.trim();
    const cleanDrive = driveUrl.trim();
    const cleanExt = linkExternal.trim();
    const cleanKonten = konten.trim();

    if (cleanJudul.length < 3) {
      setFormError('Judul Materi / Modul wajib diisi (minimal 3 karakter).');
      return;
    }

    if (!MATERIAL_SUBMISSION_CATEGORIES.some((c) => c.value === kategori)) {
      setFormError('Silakan pilih Kategori / Tingkat Materi yang valid.');
      return;
    }

    if (!cleanDrive && !uploadedFileUrl) {
      setFormError(
        'Harap masukkan Link Google Drive / berkas materi atau unggah file dokumen terlebih dahulu.'
      );
      return;
    }

    if (cleanDrive && !isValidHttpUrl(cleanDrive)) {
      setFormError(
        'Format Link Google Drive / berkas materi tidak valid. Pastikan diawali http:// atau https://.'
      );
      return;
    }

    if (cleanExt && !isValidHttpUrl(cleanExt)) {
      setFormError(
        'Format Link Eksternal / Video YouTube tidak valid. Pastikan diawali http:// atau https://.'
      );
      return;
    }

    // Best-effort automatic thumbnail resolution (never fails submission)
    let resolvedCover = coverImage.trim();
    if (!resolvedCover) {
      resolvedCover =
        extractYoutubeThumbnail(cleanExt) ||
        extractDriveThumbnail(cleanDrive) ||
        DEFAULT_MATERI_COVER;
    }

    setFormError('');
    submittingLockRef.current = true;
    setIsSubmitting(true);

    try {
      if (editingSubmission) {
        await materialSubmissionService.resubmitMaterial(editingSubmission.id, {
          judul: cleanJudul,
          kategori,
          driveUrl: cleanDrive,
          uploadedFileUrl,
          uploadedFileName,
          uploadedFileMime,
          konten: cleanKonten,
          coverImage: resolvedCover,
          linkExternal: cleanExt
        });
        showToast(
          'success',
          'Perbaikan materi berhasil dikirim ulang dan sedang menunggu peninjauan kembali oleh Admin.'
        );
      } else {
        await materialSubmissionService.submitMaterial({
          judul: cleanJudul,
          kategori,
          driveUrl: cleanDrive,
          uploadedFileUrl,
          uploadedFileName,
          uploadedFileMime,
          konten: cleanKonten,
          coverImage: resolvedCover,
          linkExternal: cleanExt,
          clientRequestId: clientRequestIdRef.current
        });
        showToast(
          'success',
          'Terima kasih! Materi Anda berhasil dikirim dan sedang menunggu persetujuan Admin.'
        );
      }

      resetForm();
      void loadHistory();
      onClose();
    } catch (err: any) {
      setFormError(err?.message || 'Gagal mengirim materi. Silakan periksa kembali isian Anda.');
    } finally {
      submittingLockRef.current = false;
      setIsSubmitting(false);
    }
  };

  const needsRevisionCount = mySubmissions.filter((s) => s.status === 'NEEDS_REVISION').length;
  const effectivePreviewCover =
    coverImage.trim() ||
    extractYoutubeThumbnail(linkExternal) ||
    extractDriveThumbnail(driveUrl) ||
    DEFAULT_MATERI_COVER;

  const modalContent = (
    <div
      className="fixed inset-0 z-[90] bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-2.5 sm:p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="kirim-materi-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isSubmitting) onClose();
      }}
    >
      <div className="relative w-full max-w-2xl bg-white rounded-3xl shadow-2xl border border-emerald-900/15 overflow-hidden flex flex-col max-h-[92vh] my-auto">
        {/* Header — Obsidian Emerald & Gold */}
        <div className="relative bg-gradient-to-br from-slate-950 via-emerald-950 to-emerald-900 px-5 sm:px-6 pt-5 pb-4 text-white shrink-0">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-transparent via-amber-300/80 to-transparent"
          />
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-3 min-w-0">
              <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-amber-400 to-amber-600 text-slate-950 flex items-center justify-center shadow-lg shrink-0 ring-2 ring-amber-300/30">
                <BookPlus size={22} strokeWidth={2.2} />
              </div>
              <div className="min-w-0">
                <h2
                  id="kirim-materi-modal-title"
                  className="font-display font-extrabold text-lg sm:text-xl tracking-tight text-white leading-tight"
                >
                  KIRIM MATERI
                </h2>
                <p className="text-xs sm:text-[13px] text-emerald-100/90 mt-1 leading-relaxed">
                  Berbagi ilmu dan pengalaman untuk mengembangkan pendidikan Kepanduan Hizbul Wathan.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => !isSubmitting && onClose()}
              disabled={isSubmitting}
              aria-label="Tutup modal Kirim Materi"
              className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white/90 transition-colors cursor-pointer shrink-0 disabled:opacity-50"
            >
              <X size={18} />
            </button>
          </div>

          {/* Segmented Modal Tabs */}
          <div className="mt-4 grid grid-cols-2 gap-2 bg-slate-950/45 p-1 rounded-2xl border border-white/10">
            <button
              type="button"
              onClick={() => setActiveTab('form')}
              className={`px-3 py-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                activeTab === 'form'
                  ? 'bg-white text-emerald-950 shadow-sm'
                  : 'text-emerald-100/85 hover:text-white hover:bg-white/10'
              }`}
            >
              <Send size={14} />
              <span>{editingSubmission ? 'Perbaiki Materi' : 'Form Kirim Materi'}</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('history')}
              className={`px-3 py-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                activeTab === 'history'
                  ? 'bg-white text-emerald-950 shadow-sm'
                  : 'text-emerald-100/85 hover:text-white hover:bg-white/10'
              }`}
            >
              <History size={14} />
              <span>Riwayat Kiriman</span>
              {mySubmissions.length > 0 && (
                <span
                  className={`px-1.5 py-0.5 rounded-md text-[10px] font-extrabold tabular-nums ${
                    needsRevisionCount > 0
                      ? 'bg-blue-500 text-white'
                      : activeTab === 'history'
                        ? 'bg-emerald-100 text-emerald-900'
                        : 'bg-amber-400 text-slate-950'
                  }`}
                >
                  {mySubmissions.length}
                </span>
              )}
            </button>
          </div>
        </div>

        {/* Body */}
        {activeTab === 'form' ? (
          <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0">
            <div className="flex-1 overflow-y-auto px-5 sm:px-6 py-4 space-y-4">
              {/* Information Notice */}
              <div className="rounded-2xl bg-emerald-50/90 border border-emerald-200/80 p-3.5 flex items-start gap-2.5 text-xs text-emerald-950 leading-relaxed">
                <BookOpen size={16} className="text-emerald-700 shrink-0 mt-0.5" />
                <p>
                  Silakan kirimkan materi pembelajaran, modul, silabus, atau referensi yang bermanfaat. Materi yang Anda kirimkan akan ditinjau oleh Admin sebelum ditampilkan di perpustakaan materi SATU HW JATENG.
                </p>
              </div>

              {/* Revision Mode Callout */}
              {editingSubmission && (
                <div className="rounded-2xl bg-blue-50 border border-blue-200 p-3.5 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-extrabold text-blue-900">
                      Mode Perbaikan &amp; Kirim Ulang
                    </span>
                    <button
                      type="button"
                      onClick={resetForm}
                      className="text-[11px] font-bold text-blue-700 hover:underline cursor-pointer"
                    >
                      Batal Edit
                    </button>
                  </div>
                  {editingSubmission.adminNotes && (
                    <p className="text-xs text-blue-800 leading-relaxed">
                      <span className="font-bold">Catatan Admin:</span> {editingSubmission.adminNotes}
                    </p>
                  )}
                </div>
              )}

              {formError && (
                <div className="rounded-2xl bg-rose-50 border border-rose-200 p-3.5 flex items-start gap-2.5 text-xs text-rose-800 font-medium">
                  <AlertCircle size={16} className="text-rose-600 shrink-0 mt-0.5" />
                  <span>{formError}</span>
                </div>
              )}

              {/* A. Judul Materi / Modul */}
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-800 flex items-center gap-1">
                  <span>A. Judul Materi / Modul</span>
                  <span className="text-rose-600">*</span>
                </label>
                <input
                  type="text"
                  required
                  maxLength={200}
                  value={judul}
                  onChange={(e) => setJudul(e.target.value)}
                  placeholder="Contoh: Modul Kepanduan HW Dasar, Silabus Jaya Melati 1, Panduan Pelatih Qabilah"
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/15 transition-all"
                />
              </div>

              {/* B. Kategori / Tingkat Materi */}
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-800 flex items-center gap-1">
                  <span>B. Kategori / Tingkat Materi</span>
                  <span className="text-rose-600">*</span>
                </label>
                <select
                  value={kategori}
                  onChange={(e) => setKategori(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm font-semibold text-slate-900 focus:outline-none focus:bg-white focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/15 transition-all cursor-pointer"
                >
                  {MATERIAL_SUBMISSION_CATEGORIES.map((cat) => (
                    <option key={cat.value} value={cat.value}>
                      {cat.label}
                    </option>
                  ))}
                </select>
              </div>

              {/* C. Link Google Drive / Berkas Materi */}
              <div className="space-y-2 rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5 sm:p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="text-xs font-bold text-slate-800 flex items-center gap-1">
                    <span>C. Link Google Drive / Berkas Materi</span>
                    <span className="text-rose-600">*</span>
                  </label>
                  <span className="text-[11px] font-semibold text-emerald-700">
                    Isi link atau unggah berkas
                  </span>
                </div>

                <div className="relative">
                  <Link2
                    size={15}
                    className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
                  />
                  <input
                    type="url"
                    value={driveUrl}
                    onChange={(e) => setDriveUrl(e.target.value)}
                    placeholder="https://drive.google.com/file/d/.../view?usp=sharing"
                    className="w-full pl-9 pr-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-xs sm:text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/15 transition-all"
                  />
                </div>

                <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200/80 rounded-xl px-3 py-2 leading-relaxed">
                  <strong>Penting:</strong> Pastikan izin akses tautan Google Drive diatur ke{' '}
                  <em>&ldquo;Siapa saja yang memiliki link dapat melihat&rdquo;</em> agar dapat dibuka dan ditinjau oleh Admin.
                </p>

                {/* Direct Document File Upload */}
                <div className="pt-1 flex flex-col sm:flex-row sm:items-center gap-2.5">
                  <label className="inline-flex items-center justify-center gap-2 px-3.5 py-2 rounded-xl bg-emerald-800 hover:bg-emerald-900 text-white text-xs font-bold cursor-pointer transition-colors shrink-0 shadow-xs">
                    {isReadingFile ? (
                      <Loader2 size={14} className="animate-spin" />
                    ) : (
                      <Upload size={14} />
                    )}
                    <span>{uploadedFileName ? 'Ganti Berkas Dokumen' : 'Unggah Berkas Dokumen'}</span>
                    <input
                      type="file"
                      accept={ALLOWED_DOC_EXTENSIONS.join(',')}
                      onChange={handleDocumentUpload}
                      className="hidden"
                    />
                  </label>
                  <span className="text-[11px] text-slate-500">
                    Format: PDF, DOC, DOCX, PPT, PPTX, XLS, XLSX (maks. 1 MB untuk unggah langsung).
                  </span>
                </div>

                {uploadedFileName && (
                  <div className="flex items-center justify-between gap-2 bg-emerald-50 border border-emerald-200 rounded-xl px-3 py-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <FileText size={15} className="text-emerald-700 shrink-0" />
                      <span className="text-xs font-semibold text-emerald-950 truncate">
                        {uploadedFileName}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setUploadedFileUrl('');
                        setUploadedFileName('');
                        setUploadedFileMime('');
                      }}
                      className="p-1 rounded-lg text-rose-600 hover:bg-rose-100 transition-colors cursor-pointer shrink-0"
                      title="Hapus berkas terlampir"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                )}
              </div>

              {/* D. Ringkasan dan Isi Materi */}
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-800 flex items-center justify-between gap-2">
                  <span>D. Ringkasan dan Isi Materi</span>
                  <span className="text-[11px] font-medium text-slate-500">
                    Opsional, sangat dianjurkan
                  </span>
                </label>
                <textarea
                  rows={5}
                  maxLength={10000}
                  value={konten}
                  onChange={(e) => setKonten(e.target.value)}
                  placeholder="Jelaskan isi materi, pokok bahasan, tujuan pembelajaran, sasaran peserta, atau panduan belajar..."
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/15 transition-all leading-relaxed"
                />
              </div>

              {/* E. Cover / Thumbnail Materi */}
              <div className="space-y-2 rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5 sm:p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                    <ImageIcon size={14} className="text-emerald-700" />
                    <span>E. Cover / Thumbnail Materi</span>
                  </label>
                  <button
                    type="button"
                    onClick={handleAutoThumbnail}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-100 hover:bg-amber-200 text-amber-900 text-[11px] font-bold transition-colors cursor-pointer"
                  >
                    <Sparkles size={12} />
                    <span>Ambil Thumbnail Otomatis</span>
                  </button>
                </div>

                <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3">
                  <div className="w-20 h-20 rounded-2xl border border-slate-200 bg-white overflow-hidden flex items-center justify-center shrink-0 shadow-xs p-1">
                    <img
                      src={getCorsSafeUrl(effectivePreviewCover)}
                      alt="Pratinjau Cover Materi"
                      className="w-full h-full object-contain rounded-xl"
                      referrerPolicy="no-referrer"
                      onError={(e) => {
                        const target = e.currentTarget;
                        if (target.src !== DEFAULT_MATERI_COVER) {
                          target.src = DEFAULT_MATERI_COVER;
                        }
                      }}
                    />
                  </div>
                  <div className="flex-1 min-w-0 space-y-2 w-full">
                    <div className="flex flex-wrap items-center gap-2">
                      <label className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold cursor-pointer transition-colors">
                        {isUploadingCover ? (
                          <Loader2 size={14} className="animate-spin" />
                        ) : (
                          <Upload size={14} />
                        )}
                        <span>{isUploadingCover ? 'Mengunggah...' : 'Unggah Gambar Cover'}</span>
                        <input
                          type="file"
                          accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                          onChange={handleCoverUpload}
                          disabled={isUploadingCover}
                          className="hidden"
                        />
                      </label>
                      {coverImage && (
                        <button
                          type="button"
                          onClick={() => setCoverImage('')}
                          className="px-2.5 py-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-100 text-slate-600 text-xs font-semibold cursor-pointer"
                        >
                          Reset Default
                        </button>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-500 leading-relaxed">
                      Format JPG, JPEG, PNG, atau WEBP. Jika dikosongkan, sistem otomatis menggunakan thumbnail dari tautan atau logo resmi SATU HW JATENG.
                    </p>
                  </div>
                </div>
              </div>

              {/* F. Link Eksternal / Video YouTube (Opsional) */}
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-800 flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5">
                    <Video size={14} className="text-emerald-700" />
                    <span>F. Link Eksternal / Video YouTube (Opsional)</span>
                  </span>
                  <span className="text-[11px] font-medium text-slate-500">Boleh dikosongkan</span>
                </label>
                <input
                  type="url"
                  value={linkExternal}
                  onChange={(e) => setLinkExternal(e.target.value)}
                  placeholder="https://youtube.com/watch?v=... atau tautan referensi eksternal"
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/15 transition-all"
                />
              </div>
            </div>

            {/* G. Tombol Aksi */}
            <div className="px-5 sm:px-6 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => !isSubmitting && onClose()}
                disabled={isSubmitting}
                className="px-4 sm:px-5 py-2.5 rounded-xl bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 text-xs font-bold uppercase tracking-wide transition-colors cursor-pointer disabled:opacity-50"
              >
                BATAL
              </button>
              <button
                type="submit"
                disabled={isSubmitting || isUploadingCover || isReadingFile}
                className="px-5 sm:px-6 py-2.5 rounded-xl bg-gradient-to-r from-emerald-800 via-emerald-700 to-teal-700 hover:from-emerald-900 hover:to-teal-800 text-white text-xs font-extrabold uppercase tracking-wide shadow-md shadow-emerald-900/20 flex items-center gap-2 transition-all cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 size={15} className="animate-spin" />
                    <span>MENGIRIM...</span>
                  </>
                ) : (
                  <>
                    <Send size={14} />
                    <span>{editingSubmission ? 'KIRIM ULANG REVISI' : 'KIRIM MATERI'}</span>
                  </>
                )}
              </button>
            </div>
          </form>
        ) : (
          /* Riwayat Pengiriman Materi Anggota */
          <div className="flex flex-col flex-1 min-h-0">
            <div className="px-5 sm:px-6 py-3 bg-slate-50 border-b border-slate-200/80 flex items-center justify-between gap-2 shrink-0">
              <div>
                <h3 className="text-xs font-extrabold text-slate-800 uppercase tracking-wide">
                  Riwayat Pengiriman Materi Anda
                </h3>
                <p className="text-[11px] text-slate-500">
                  Pantau status review dan catatan dari Admin untuk materi yang pernah Anda kirim.
                </p>
              </div>
              <button
                type="button"
                onClick={() => void loadHistory()}
                disabled={loadingHistory}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 text-xs font-semibold cursor-pointer shrink-0"
              >
                <RefreshCw size={13} className={loadingHistory ? 'animate-spin' : ''} />
                <span>Muat Ulang</span>
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-5 sm:px-6 py-4 space-y-3">
              {loadingHistory && mySubmissions.length === 0 ? (
                <div className="py-12 flex flex-col items-center justify-center text-slate-400 gap-2">
                  <Loader2 size={24} className="animate-spin text-emerald-700" />
                  <p className="text-xs font-medium">Memuat riwayat kiriman materi...</p>
                </div>
              ) : mySubmissions.length === 0 ? (
                <div className="py-10 px-4 text-center rounded-2xl border border-dashed border-slate-200 bg-slate-50/70 space-y-3">
                  <div className="w-12 h-12 rounded-2xl bg-emerald-100 text-emerald-800 flex items-center justify-center mx-auto">
                    <BookPlus size={22} />
                  </div>
                  <div className="space-y-1">
                    <p className="text-sm font-bold text-slate-800">Belum ada materi yang dikirim</p>
                    <p className="text-xs text-slate-500 max-w-sm mx-auto">
                      Mulai bagikan modul, silabus, atau referensi Kepanduan Hizbul Wathan melalui tab Form Kirim Materi.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveTab('form')}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-800 hover:bg-emerald-900 text-white text-xs font-bold cursor-pointer"
                  >
                    <BookPlus size={14} />
                    <span>Kirim Materi Pertama</span>
                  </button>
                </div>
              ) : (
                mySubmissions.map((item) => {
                  const statusMeta = getSubmissionStatusMeta(item.status);
                  return (
                    <div
                      key={item.id}
                      className="rounded-2xl border border-slate-200/90 bg-white p-3.5 sm:p-4 shadow-xs space-y-2.5"
                    >
                      <div className="flex items-start gap-3">
                        <div className="w-14 h-14 rounded-xl border border-slate-200 bg-slate-50 overflow-hidden shrink-0 flex items-center justify-center p-1">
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
                        <div className="flex-1 min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span
                              className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg border text-[10px] font-extrabold tracking-wide ${statusMeta.badgeClass}`}
                            >
                              <span className={`w-1.5 h-1.5 rounded-full ${statusMeta.dotClass}`} />
                              {statusMeta.label}
                            </span>
                            <span className="text-[11px] text-slate-400 inline-flex items-center gap-1">
                              <Clock size={11} />
                              {formatDateTimeId(item.submittedAt)}
                            </span>
                          </div>
                          <h4 className="font-display font-bold text-sm text-slate-900 leading-snug">
                            {item.judul}
                          </h4>
                          <p className="text-[11px] font-semibold text-emerald-700">
                            {getMaterialCategoryLabel(item.kategori)}
                          </p>
                        </div>
                      </div>

                      {item.adminNotes && (
                        <div
                          className={`rounded-xl px-3 py-2 text-xs leading-relaxed border ${
                            item.status === 'REJECTED'
                              ? 'bg-rose-50 border-rose-200 text-rose-800'
                              : item.status === 'NEEDS_REVISION'
                                ? 'bg-blue-50 border-blue-200 text-blue-900'
                                : 'bg-emerald-50 border-emerald-200 text-emerald-900'
                          }`}
                        >
                          <span className="font-bold">Catatan Admin:</span> {item.adminNotes}
                        </div>
                      )}

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-100">
                        <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                          {item.driveUrl && isValidHttpUrl(item.driveUrl) && (
                            <a
                              href={item.driveUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-emerald-700 hover:underline font-semibold"
                            >
                              <ExternalLink size={12} /> Link Berkas
                            </a>
                          )}
                          {item.uploadedFileName && (
                            <span className="inline-flex items-center gap-1 text-slate-600 font-medium">
                              <FileText size={12} /> {item.uploadedFileName}
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-2">
                          {item.status === 'NEEDS_REVISION' && (
                            <button
                              type="button"
                              onClick={() => startRevisionEdit(item)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold cursor-pointer transition-colors"
                            >
                              <RefreshCw size={12} />
                              <span>Perbaiki &amp; Kirim Ulang</span>
                            </button>
                          )}
                          {item.status === 'APPROVED' && (
                            <Link
                              to="/materi"
                              onClick={onClose}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold transition-colors"
                            >
                              <CheckCircle2 size={12} />
                              <span>Lihat di Katalog</span>
                            </Link>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            <div className="px-5 sm:px-6 py-3 bg-slate-50 border-t border-slate-200 flex items-center justify-between gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  resetForm();
                  setActiveTab('form');
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-800 hover:bg-emerald-900 text-white text-xs font-bold cursor-pointer"
              >
                <BookPlus size={14} />
                <span>Kirim Materi Baru</span>
              </button>
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 text-xs font-bold uppercase cursor-pointer"
              >
                Tutup
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );

  return createPortal(
    <>
      {modalContent}
      {toastBanner && (
        <div className="fixed top-5 right-4 left-4 sm:left-auto sm:max-w-md z-[120] pointer-events-auto">
          <div
            className={`rounded-2xl px-4 py-3 shadow-2xl border flex items-start gap-2.5 text-xs font-semibold ${
              toastBanner.type === 'success'
                ? 'bg-emerald-900 text-white border-emerald-500/40'
                : toastBanner.type === 'error'
                  ? 'bg-rose-800 text-white border-rose-400/40'
                  : 'bg-slate-900 text-white border-amber-400/40'
            }`}
          >
            <CheckCircle2 size={16} className="shrink-0 mt-0.5 text-amber-300" />
            <span className="flex-1 leading-relaxed">{toastBanner.text}</span>
            <button
              type="button"
              onClick={() => setToastBanner(null)}
              className="text-white/75 hover:text-white cursor-pointer shrink-0"
            >
              <X size={14} />
            </button>
          </div>
        </div>
      )}
    </>,
    document.body
  );
};
