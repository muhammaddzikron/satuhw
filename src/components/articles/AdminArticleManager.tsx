import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Newspaper,
  Plus,
  Search,
  Eye,
  Edit3,
  Trash2,
  Copy,
  Share2,
  RefreshCw,
  Upload,
  Loader2,
  X,
  Check,
  Globe,
  FileText,
  Archive,
  ExternalLink,
  Image as ImageIcon,
  ArrowLeft,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Clock,
  CheckCircle2,
  RotateCcw,
  Send,
  FileCode2,
  CloudUpload
} from 'lucide-react';
import { Article, ArticleStatus } from '../../types';
import { articleService, isKwardaSubmittedArticle } from '../../services/articleService';
import {
  DEFAULT_ARTICLE_THUMBNAIL,
  applyArticleThumbnailFallback,
  buildArticleShareUrl,
  formatArticleDate,
  formatArticleViews,
  generateArticleExcerpt,
  generateArticleSlug,
  getArticleThumbnailSrc,
  isArticleThumbnailInDrive,
  isSafeHttpUrl,
  needsThumbnailDriveMigration,
  resolveArticleImageUrl,
  sanitizeArticleHtml
} from '../../utils/articleUtils';
import { RichTextEditor } from './RichTextEditor';
import { ArticleShareButtons } from './ArticleShareButtons';
import { WordPressXmlImportModal } from './WordPressXmlImportModal';
import { MigrateThumbnailsToDriveModal } from './MigrateThumbnailsToDriveModal';

interface AdminArticleManagerProps {
  currentUserName?: string;
  showToast: (type: 'success' | 'error' | 'info', message: string) => void;
}

const ITEMS_PER_PAGE = 10;

function toDatetimeLocalValue(iso?: string): string {
  if (!iso) return '';
  const dt = new Date(iso);
  if (isNaN(dt.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}T${pad(dt.getHours())}:${pad(dt.getMinutes())}`;
}

export const AdminArticleManager: React.FC<AdminArticleManagerProps> = ({
  currentUserName = 'Admin SATU HW',
  showToast
}) => {
  const [articles, setArticles] = useState<Article[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Table filter / search / sort / pagination
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'semua' | ArticleStatus>('semua');
  const [sortBy, setSortBy] = useState<'newest' | 'views' | 'title'>('newest');
  const [currentPage, setCurrentPage] = useState(1);

  // Editor form state
  const [isEditorOpen, setIsEditorOpen] = useState(false);
  const [editingArticle, setEditingArticle] = useState<Article | null>(null);
  const [isSlugManual, setIsSlugManual] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [uploadingThumb, setUploadingThumb] = useState(false);
  const [thumbMode, setThumbMode] = useState<'upload' | 'url'>('upload');

  const [formData, setFormData] = useState<{
    id?: string;
    judul: string;
    slug: string;
    isi_artikel: string;
    cuplikan: string;
    thumbnail_url: string;
    thumbnail_drive_id: string;
    status: ArticleStatus;
    tanggal_publikasi: string;
    meta_title: string;
    meta_description: string;
  }>({
    judul: '',
    slug: '',
    isi_artikel: '',
    cuplikan: '',
    thumbnail_url: '',
    thumbnail_drive_id: '',
    status: 'draft',
    tanggal_publikasi: '',
    meta_title: '',
    meta_description: ''
  });

  // Preview, Share, Import XML, Migrate Thumbnails, and Delete Confirmation modals
  const [previewArticle, setPreviewArticle] = useState<Article | null>(null);
  const [shareArticle, setShareArticle] = useState<Article | null>(null);
  const [showXmlImport, setShowXmlImport] = useState(false);
  const [showMigrateThumbs, setShowMigrateThumbs] = useState(false);
  const [migratingSingleThumb, setMigratingSingleThumb] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Article | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [togglingId, setTogglingId] = useState<string | null>(null);

  const loadArticles = useCallback(async (forceRefresh = false) => {
    if (forceRefresh) setRefreshing(true);
    else setLoading(true);
    try {
      const list = await articleService.getAdminArticles(forceRefresh);
      setArticles(list);
    } catch (err: any) {
      showToast('error', err?.message || 'Gagal memuat daftar artikel.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [showToast]);

  useEffect(() => {
    loadArticles(true);
    const onUpdated = () => {
      articleService.getAdminArticles(false).then(setArticles).catch(() => {});
    };
    window.addEventListener('articles_updated', onUpdated);
    return () => window.removeEventListener('articles_updated', onUpdated);
  }, [loadArticles]);

  // Summary metrics
  const stats = useMemo(() => {
    const total = articles.length;
    const pendingReview = articles.filter((a) => a.status === 'pending_review').length;
    const published = articles.filter((a) => a.status === 'published').length;
    const draft = articles.filter((a) => a.status === 'draft').length;
    const totalViews = articles.reduce((sum, a) => sum + (Number(a.total_views) || 0), 0);
    const externalThumbCount = articles.filter((a) => needsThumbnailDriveMigration(a)).length;
    return { total, pendingReview, published, draft, totalViews, externalThumbCount };
  }, [articles]);

  // Filtered + sorted table list
  const filteredArticles = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = articles.filter((art) => {
      if (statusFilter !== 'semua' && art.status !== statusFilter) return false;
      if (!q) return true;
      return (
        art.judul.toLowerCase().includes(q) ||
        art.slug.toLowerCase().includes(q) ||
        (art.cuplikan || '').toLowerCase().includes(q) ||
        (art.created_by || '').toLowerCase().includes(q)
      );
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'views') {
        return (Number(b.total_views) || 0) - (Number(a.total_views) || 0);
      }
      if (sortBy === 'title') {
        return a.judul.localeCompare(b.judul, 'id');
      }
      // Prioritize pending_review items at top when viewing 'semua' sorted by newest
      if (statusFilter === 'semua' && a.status !== b.status) {
        if (a.status === 'pending_review') return -1;
        if (b.status === 'pending_review') return 1;
      }
      const da = new Date(a.tanggal_publikasi || a.tanggal_dibuat || 0).getTime() || 0;
      const db = new Date(b.tanggal_publikasi || b.tanggal_dibuat || 0).getTime() || 0;
      return db - da;
    });
  }, [articles, searchQuery, statusFilter, sortBy]);

  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, statusFilter, sortBy]);

  const totalPages = Math.max(1, Math.ceil(filteredArticles.length / ITEMS_PER_PAGE));
  const paginatedArticles = useMemo(() => {
    const start = (currentPage - 1) * ITEMS_PER_PAGE;
    return filteredArticles.slice(start, start + ITEMS_PER_PAGE);
  }, [filteredArticles, currentPage]);

  const openCreateForm = () => {
    setEditingArticle(null);
    setIsSlugManual(false);
    setThumbMode('upload');
    setFormData({
      judul: '',
      slug: '',
      isi_artikel: '',
      cuplikan: '',
      thumbnail_url: '',
      thumbnail_drive_id: '',
      status: 'draft',
      tanggal_publikasi: '',
      meta_title: '',
      meta_description: ''
    });
    setIsEditorOpen(true);
  };

  const openEditForm = (art: Article) => {
    setEditingArticle(art);
    setIsSlugManual(true);
    setThumbMode(art.thumbnail_drive_id ? 'upload' : 'url');
    setFormData({
      id: art.id,
      judul: art.judul,
      slug: art.slug,
      isi_artikel: art.isi_artikel || '',
      cuplikan: art.cuplikan || '',
      thumbnail_url: art.thumbnail_url || '',
      thumbnail_drive_id: art.thumbnail_drive_id || '',
      status: art.status,
      tanggal_publikasi: toDatetimeLocalValue(art.tanggal_publikasi),
      meta_title: art.meta_title || '',
      meta_description: art.meta_description || ''
    });
    setIsEditorOpen(true);
  };

  const handleTitleChange = (nextTitle: string) => {
    setFormData((prev) => ({
      ...prev,
      judul: nextTitle,
      slug: isSlugManual ? prev.slug : generateArticleSlug(nextTitle)
    }));
  };

  const handleUploadThumbnail = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setUploadingThumb(true);
    try {
      const res = await articleService.uploadArticleImage(file, 'thumbnail', formData.judul || file.name);
      setFormData((prev) => ({
        ...prev,
        thumbnail_url: res.url,
        thumbnail_drive_id: res.fileId
      }));
      showToast('success', 'Thumbnail berhasil diunggah ke Google Drive (SATU_HW/ARTIKEL_BERITA/THUMBNAIL).');
    } catch (err: any) {
      showToast('error', err?.message || 'Gagal mengunggah thumbnail ke Google Drive.');
    } finally {
      setUploadingThumb(false);
    }
  };

  const handleMigrateEditorThumbToDrive = async () => {
    const currentUrl = formData.thumbnail_url.trim();
    if (!currentUrl || isArticleThumbnailInDrive(currentUrl, formData.thumbnail_drive_id)) {
      return;
    }
    setMigratingSingleThumb(true);
    try {
      const res = await articleService.migrateThumbnailUrlToDrive(
        currentUrl,
        formData.slug || formData.judul || 'thumbnail-artikel'
      );
      setFormData((prev) => ({
        ...prev,
        thumbnail_url: res.url,
        thumbnail_drive_id: res.fileId
      }));
      setThumbMode('upload');
      showToast('success', 'Thumbnail eksternal berhasil dipindahkan ke Google Drive. Jangan lupa klik Simpan.');
    } catch (err: any) {
      showToast('error', err?.message || 'Gagal memindahkan thumbnail ke Google Drive.');
    } finally {
      setMigratingSingleThumb(false);
    }
  };

  const handleSaveArticle = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.judul.trim()) {
      showToast('error', 'Judul artikel wajib diisi.');
      return;
    }
    if (formData.thumbnail_url.trim() && !isSafeHttpUrl(formData.thumbnail_url.trim())) {
      showToast('error', 'URL thumbnail tidak valid. Pastikan diawali https:// atau http://.');
      return;
    }

    setIsSaving(true);
    try {
      const pubIso = formData.tanggal_publikasi
        ? new Date(formData.tanggal_publikasi).toISOString()
        : formData.status === 'published'
          ? (editingArticle?.tanggal_publikasi || new Date().toISOString())
          : '';

      const { article, synced } = await articleService.saveArticle({
        id: editingArticle?.id || formData.id,
        judul: formData.judul.trim(),
        slug: generateArticleSlug(formData.slug || formData.judul),
        isi_artikel: formData.isi_artikel,
        cuplikan: formData.cuplikan.trim() || generateArticleExcerpt(formData.isi_artikel, 175),
        thumbnail_url: formData.thumbnail_url.trim(),
        thumbnail_drive_id: formData.thumbnail_drive_id.trim(),
        status: formData.status,
        tanggal_publikasi: pubIso,
        meta_title: formData.meta_title.trim() || formData.judul.trim(),
        meta_description:
          formData.meta_description.trim() ||
          formData.cuplikan.trim() ||
          generateArticleExcerpt(formData.isi_artikel, 160),
        meta_image: formData.thumbnail_url.trim(),
        created_by: editingArticle?.created_by || currentUserName
      });

      setArticles((prev) => [article, ...prev.filter((a) => a.id !== article.id)]);
      setIsEditorOpen(false);
      setEditingArticle(null);
      showToast(
        'success',
        synced
          ? `Artikel "${article.judul}" berhasil disimpan dan tersinkron ke Google Spreadsheet.`
          : `Artikel "${article.judul}" disimpan lokal (hubungkan URL Apps Script untuk sinkron Spreadsheet).`
      );
      loadArticles(true);
    } catch (err: any) {
      showToast('error', err?.message || 'Gagal menyimpan artikel.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleApproveArticle = async (art: Article) => {
    setTogglingId(art.id);
    try {
      const { article, synced } = await articleService.toggleArticleStatus(art.id, 'published');
      if (article) {
        setArticles((prev) => prev.map((a) => (a.id === art.id ? article : a)));
      }
      if (previewArticle && previewArticle.id === art.id) {
        setPreviewArticle(null);
      }
      showToast(
        'success',
        `Berita "${art.judul}" telah disetujui dan tayang di Beranda & halaman Artikel${synced ? ' (tersinkron Spreadsheet)' : ''}.`
      );
    } catch (err: any) {
      showToast('error', err?.message || 'Gagal menyetujui dan mempublikasikan berita.');
    } finally {
      setTogglingId(null);
    }
  };

  const handleReturnToDraft = async (art: Article) => {
    setTogglingId(art.id);
    try {
      const { article, synced } = await articleService.toggleArticleStatus(art.id, 'draft');
      if (article) {
        setArticles((prev) => prev.map((a) => (a.id === art.id ? article : a)));
      }
      if (previewArticle && previewArticle.id === art.id) {
        setPreviewArticle(null);
      }
      showToast(
        'info',
        `Berita "${art.judul}" dikembalikan ke Draft untuk revisi${synced ? ' dan tersinkron' : ''}.`
      );
    } catch (err: any) {
      showToast('error', err?.message || 'Gagal mengubah status berita ke Draft.');
    } finally {
      setTogglingId(null);
    }
  };

  const handleTogglePublish = async (art: Article) => {
    if (art.status === 'pending_review') {
      await handleApproveArticle(art);
      return;
    }
    const nextStatus: ArticleStatus = art.status === 'published' ? 'draft' : 'published';
    setTogglingId(art.id);
    try {
      const { article, synced } = await articleService.toggleArticleStatus(art.id, nextStatus);
      if (article) {
        setArticles((prev) => prev.map((a) => (a.id === art.id ? article : a)));
      }
      showToast(
        'success',
        nextStatus === 'published'
          ? `Artikel "${art.judul}" berhasil dipublikasikan${synced ? ' ke Spreadsheet' : ''}.`
          : `Artikel "${art.judul}" diubah ke Draft${synced ? ' dan tersinkron' : ''}.`
      );
    } catch (err: any) {
      showToast('error', err?.message || 'Gagal mengubah status artikel.');
    } finally {
      setTogglingId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setIsDeleting(true);
    try {
      const { synced } = await articleService.deleteArticle(deleteTarget.id);
      setArticles((prev) => prev.filter((a) => a.id !== deleteTarget.id));
      showToast(
        'success',
        `Artikel "${deleteTarget.judul}" berhasil dihapus${synced ? ' dari Google Spreadsheet' : ''}.`
      );
      setDeleteTarget(null);
    } catch (err: any) {
      showToast('error', err?.message || 'Gagal menghapus artikel.');
    } finally {
      setIsDeleting(false);
    }
  };

  const handleCopyArticleLink = async (art: Article) => {
    const url = buildArticleShareUrl(art.slug);
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = url;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
    showToast('success', 'Link artikel berhasil disalin.');
  };

  const openDraftPreview = () => {
    const previewObj: Article = {
      id: editingArticle?.id || 'preview',
      judul: formData.judul.trim() || 'Pratinjau Judul Artikel',
      slug: generateArticleSlug(formData.slug || formData.judul || 'pratinjau'),
      cuplikan: formData.cuplikan.trim() || generateArticleExcerpt(formData.isi_artikel, 175),
      isi_artikel: formData.isi_artikel,
      thumbnail_url: resolveArticleImageUrl(formData.thumbnail_url),
      thumbnail_drive_id: formData.thumbnail_drive_id,
      status: formData.status,
      tanggal_dibuat: editingArticle?.tanggal_dibuat || new Date().toISOString(),
      tanggal_diperbarui: new Date().toISOString(),
      tanggal_publikasi: formData.tanggal_publikasi
        ? new Date(formData.tanggal_publikasi).toISOString()
        : new Date().toISOString(),
      total_views: editingArticle?.total_views || 0,
      meta_title: formData.meta_title || formData.judul,
      meta_description: formData.meta_description || formData.cuplikan,
      meta_image: resolveArticleImageUrl(formData.thumbnail_url),
      created_by: editingArticle?.created_by || currentUserName
    };
    setPreviewArticle(previewObj);
  };

  const statusTextLabel = (status: ArticleStatus) => {
    if (status === 'published') return 'Dipublikasikan';
    if (status === 'pending_review') return 'Menunggu Review';
    if (status === 'archived') return 'Arsip';
    return 'Draft';
  };

  // =========================================================================
  // EDITOR VIEW
  // =========================================================================
  if (isEditorOpen) {
    const resolvedThumb = resolveArticleImageUrl(formData.thumbnail_url);
    const previewSlug = generateArticleSlug(formData.slug || formData.judul || 'judul-artikel');

    return (
      <div className="p-5 sm:p-8 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-200">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => {
                setIsEditorOpen(false);
                setEditingArticle(null);
              }}
              className="p-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl transition-colors cursor-pointer"
              title="Kembali ke Daftar Artikel"
            >
              <ArrowLeft size={18} />
            </button>
            <div>
              <h3 className="font-display font-bold text-lg text-slate-900">
                {editingArticle ? 'Edit Artikel / Berita' : 'Tambah Artikel / Berita Baru'}
              </h3>
              <p className="text-xs text-slate-500">
                Data artikel tersimpan ke sheet ARTIKEL_BERITA dan gambar ke folder Google Drive SATU_HW.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={openDraftPreview}
            className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <Eye size={15} /> Pratinjau Artikel
          </button>
        </div>

        <form onSubmit={handleSaveArticle} className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Main Column (Left 8 cols) */}
          <div className="lg:col-span-8 space-y-5">
            <div>
              <label className="text-xs font-bold text-slate-800 block mb-1.5">
                Nama / Judul Artikel <span className="text-rose-600">*</span>
              </label>
              <input
                type="text"
                required
                value={formData.judul}
                onChange={(e) => handleTitleChange(e.target.value)}
                placeholder="Contoh: Kwarwil HW Jawa Tengah Gelar Pelatihan Jaya Melati Tingkat Wilayah"
                className="w-full px-4 py-3 text-sm font-semibold text-slate-900 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:bg-white focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs font-bold text-slate-800">Slug Artikel (URL SEO-Friendly)</label>
                {isSlugManual && (
                  <button
                    type="button"
                    onClick={() => {
                      setIsSlugManual(false);
                      setFormData((p) => ({ ...p, slug: generateArticleSlug(p.judul) }));
                    }}
                    className="text-[11px] font-semibold text-teal-700 hover:underline cursor-pointer"
                  >
                    Buat otomatis dari judul
                  </button>
                )}
              </div>
              <div className="flex items-center bg-slate-50 border border-slate-200 rounded-xl overflow-hidden focus-within:bg-white focus-within:border-teal-500 focus-within:ring-2 focus-within:ring-teal-500/20">
                <span className="px-3 py-2.5 text-xs text-slate-500 bg-slate-100 border-r border-slate-200 font-mono shrink-0">
                  /artikel/
                </span>
                <input
                  type="text"
                  value={formData.slug}
                  onChange={(e) => {
                    setIsSlugManual(true);
                    setFormData((p) => ({ ...p, slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '-') }));
                  }}
                  placeholder="perkemahan-besar-hizbul-wathan"
                  className="flex-1 px-3 py-2.5 text-xs font-mono text-slate-800 bg-transparent outline-none"
                />
              </div>
              <p className="text-[11px] text-slate-500 mt-1 font-mono truncate">
                URL Publik: {buildArticleShareUrl(previewSlug)}
              </p>
            </div>

            <div>
              <label className="text-xs font-bold text-slate-800 block mb-1.5">
                Isi Artikel (Rich Text Editor)
              </label>
              <RichTextEditor
                value={formData.isi_artikel}
                onChange={(html) => setFormData((p) => ({ ...p, isi_artikel: html }))}
                titleHint={formData.judul || 'artikel-hw'}
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs font-bold text-slate-800">Cuplikan Artikel (Ringkasan Singkat)</label>
                <button
                  type="button"
                  onClick={() =>
                    setFormData((p) => ({ ...p, cuplikan: generateArticleExcerpt(p.isi_artikel, 175) }))
                  }
                  className="text-[11px] font-semibold text-teal-700 hover:underline cursor-pointer"
                >
                  Ambil otomatis dari isi
                </button>
              </div>
              <textarea
                rows={3}
                value={formData.cuplikan}
                onChange={(e) => setFormData((p) => ({ ...p, cuplikan: e.target.value }))}
                placeholder="Ringkasan singkat artikel (maksimal 2-3 baris). Jika dikosongkan, sistem akan membuat otomatis dari isi artikel."
                className="w-full px-4 py-3 text-xs text-slate-800 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:bg-white focus:border-teal-500 resize-none leading-relaxed"
              />
            </div>
          </div>

          {/* Sidebar Column (Right 4 cols) */}
          <div className="lg:col-span-4 space-y-5">
            {/* Publikasi & Status */}
            <div className="bg-slate-50 border border-slate-200/80 rounded-2xl p-4 space-y-4">
              <h4 className="font-display font-bold text-sm text-slate-900">Pengaturan Publikasi</h4>

              {editingArticle && isKwardaSubmittedArticle(editingArticle) && (
                <div className="p-3 rounded-xl bg-indigo-50 border border-indigo-200/80 text-xs text-indigo-900 space-y-1">
                  <p className="font-bold flex items-center gap-1.5">
                    <Send size={13} className="text-indigo-600" />
                    <span>Kiriman Berita Wilayah</span>
                  </p>
                  <p className="text-[11px] text-indigo-800/90 leading-snug">{editingArticle.created_by}</p>
                </div>
              )}

              <div>
                <label className="text-xs font-semibold text-slate-700 block mb-1.5">Status Artikel</label>
                <select
                  value={formData.status}
                  onChange={(e) => setFormData((p) => ({ ...p, status: e.target.value as ArticleStatus }))}
                  className="w-full px-3.5 py-2.5 text-xs font-semibold text-slate-800 bg-white border border-slate-200 rounded-xl outline-none focus:border-teal-500"
                >
                  <option value="pending_review">Menunggu Review (Kiriman Kwarda)</option>
                  <option value="draft">Draft (Belum Tayang)</option>
                  <option value="published">Publikasikan (Tayang di Publik)</option>
                  <option value="archived">Arsip (Disembunyikan)</option>
                </select>
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-700 block mb-1.5">
                  Tanggal Publikasi (Opsional)
                </label>
                <input
                  type="datetime-local"
                  value={formData.tanggal_publikasi}
                  onChange={(e) => setFormData((p) => ({ ...p, tanggal_publikasi: e.target.value }))}
                  className="w-full px-3.5 py-2.5 text-xs text-slate-800 bg-white border border-slate-200 rounded-xl outline-none focus:border-teal-500"
                />
                <p className="text-[11px] text-slate-500 mt-1">
                  Otomatis terisi waktu saat ini ketika status dipilih Publikasikan.
                </p>
              </div>

              <div className="flex flex-col gap-2 pt-2 border-t border-slate-200">
                {editingArticle?.status === 'pending_review' && formData.status !== 'published' && (
                  <button
                    type="button"
                    disabled={isSaving || uploadingThumb}
                    onClick={() => {
                      setFormData((p) => ({ ...p, status: 'published' }));
                    }}
                    className="w-full py-2.5 px-4 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <CheckCircle2 size={15} />
                    <span>Set Status ke Approve &amp; Publikasikan</span>
                  </button>
                )}
                <button
                  type="submit"
                  disabled={isSaving || uploadingThumb}
                  className="w-full py-2.5 px-4 bg-gradient-to-r from-emerald-600 via-teal-600 to-sky-600 hover:from-emerald-700 hover:to-sky-700 disabled:opacity-50 text-white rounded-xl text-xs font-bold shadow-xs inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  {isSaving ? (
                    <>
                      <Loader2 size={15} className="animate-spin" />
                      <span>Menyimpan ke Spreadsheet...</span>
                    </>
                  ) : (
                    <>
                      <Check size={15} />
                      <span>
                        {editingArticle
                          ? formData.status === 'published' && editingArticle.status === 'pending_review'
                            ? 'Approve & Publikasikan Berita'
                            : 'Simpan Perubahan Artikel'
                          : 'Simpan Artikel'}
                      </span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsEditorOpen(false);
                    setEditingArticle(null);
                  }}
                  className="w-full py-2.5 px-4 bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 rounded-xl text-xs font-semibold cursor-pointer"
                >
                  Batal
                </button>
              </div>
            </div>

            {/* Thumbnail Upload & External URL */}
            <div className="bg-slate-50 border border-slate-200/80 rounded-2xl p-4 space-y-3.5">
              <div className="flex items-center justify-between">
                <h4 className="font-display font-bold text-sm text-slate-900">Thumbnail Artikel (16:9)</h4>
              </div>

              <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-xl">
                <button
                  type="button"
                  onClick={() => setThumbMode('upload')}
                  className={`flex-1 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                    thumbMode === 'upload' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Upload Drive
                </button>
                <button
                  type="button"
                  onClick={() => setThumbMode('url')}
                  className={`flex-1 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                    thumbMode === 'url' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  URL Eksternal
                </button>
              </div>

              {resolvedThumb ? (
                <div className="space-y-2">
                  <div className="aspect-[16/9] w-full rounded-xl overflow-hidden border border-slate-200 bg-slate-200">
                    <img
                      key={resolvedThumb}
                      src={resolvedThumb}
                      alt={formData.judul || 'Preview Thumbnail'}
                      referrerPolicy="no-referrer"
                      onError={(e) => applyArticleThumbnailFallback(e.currentTarget)}
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <label className="text-xs font-semibold text-teal-700 hover:underline cursor-pointer inline-flex items-center gap-1">
                      <Upload size={13} /> Ganti Gambar
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
                        className="hidden"
                        disabled={uploadingThumb}
                        onChange={handleUploadThumbnail}
                      />
                    </label>
                    <button
                      type="button"
                      onClick={() => setFormData((p) => ({ ...p, thumbnail_url: '', thumbnail_drive_id: '' }))}
                      className="text-xs font-semibold text-rose-600 hover:underline cursor-pointer"
                    >
                      Hapus Thumbnail
                    </button>
                  </div>
                  {!isArticleThumbnailInDrive(formData.thumbnail_url, formData.thumbnail_drive_id) && (
                    <button
                      type="button"
                      disabled={migratingSingleThumb || uploadingThumb}
                      onClick={handleMigrateEditorThumbToDrive}
                      className="w-full py-2 px-3 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-800 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
                    >
                      {migratingSingleThumb ? (
                        <>
                          <Loader2 size={13} className="animate-spin" />
                          <span>Memindahkan ke Google Drive...</span>
                        </>
                      ) : (
                        <>
                          <CloudUpload size={13} />
                          <span>Pindahkan Thumbnail Ini ke Google Drive</span>
                        </>
                      )}
                    </button>
                  )}
                </div>
              ) : (
                <div className="space-y-1.5">
                  <div className="aspect-[16/9] w-full rounded-xl overflow-hidden border border-dashed border-slate-300 bg-slate-100">
                    <img
                      src={DEFAULT_ARTICLE_THUMBNAIL}
                      alt="Thumbnail Default SATU HW"
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <p className="text-[11px] text-slate-500 text-center">
                    Menggunakan thumbnail default SATU HW (tampil otomatis jika kosong/rusak)
                  </p>
                </div>
              )}

              {thumbMode === 'upload' ? (
                <label className="w-full py-2.5 px-3 bg-white hover:bg-teal-50 border border-slate-200 hover:border-teal-300 text-slate-700 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer transition-colors">
                  {uploadingThumb ? (
                    <>
                      <Loader2 size={14} className="animate-spin text-teal-600" />
                      <span>Mengunggah ke Google Drive...</span>
                    </>
                  ) : (
                    <>
                      <Upload size={14} className="text-teal-700" />
                      <span>Pilih File (JPG, PNG, WEBP)</span>
                    </>
                  )}
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
                    className="hidden"
                    disabled={uploadingThumb}
                    onChange={handleUploadThumbnail}
                  />
                </label>
              ) : (
                <div>
                  <input
                    type="url"
                    value={formData.thumbnail_url}
                    onChange={(e) =>
                      setFormData((p) => ({ ...p, thumbnail_url: e.target.value, thumbnail_drive_id: '' }))
                    }
                    placeholder="https://example.com/gambar-berita.jpg"
                    className="w-full px-3 py-2.5 text-xs bg-white border border-slate-200 rounded-xl outline-none focus:border-teal-500"
                  />
                  <p className="text-[11px] text-slate-500 mt-1">
                    URL langsung digunakan tanpa mengunggah ulang ke Google Drive.
                  </p>
                </div>
              )}
            </div>

            {/* SEO Settings */}
            <div className="bg-slate-50 border border-slate-200/80 rounded-2xl p-4 space-y-3.5">
              <h4 className="font-display font-bold text-sm text-slate-900">SEO & Pratinjau Share</h4>
              <div>
                <label className="text-xs font-semibold text-slate-700 block mb-1">Meta Title</label>
                <input
                  type="text"
                  value={formData.meta_title}
                  onChange={(e) => setFormData((p) => ({ ...p, meta_title: e.target.value }))}
                  placeholder="Default mengikuti judul artikel"
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-xl outline-none focus:border-teal-500"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-700 block mb-1">Meta Description</label>
                <textarea
                  rows={2}
                  value={formData.meta_description}
                  onChange={(e) => setFormData((p) => ({ ...p, meta_description: e.target.value }))}
                  placeholder="Default mengikuti cuplikan artikel (120-160 karakter)"
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-xl outline-none focus:border-teal-500 resize-none"
                />
              </div>
              <p className="text-[11px] text-slate-500">
                Meta Image otomatis memakai thumbnail artikel untuk pratinjau WhatsApp, Facebook, Telegram, dan X.
              </p>
            </div>
          </div>
        </form>

        {/* Preview Modal */}
        {previewArticle && (
          <ArticlePreviewModal article={previewArticle} onClose={() => setPreviewArticle(null)} />
        )}
      </div>
    );
  }

  // =========================================================================
  // LIST & DASHBOARD VIEW
  // =========================================================================
  return (
    <div className="p-3.5 sm:p-6 lg:p-8 space-y-5 sm:space-y-6">
      {/* Header Banner */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 bg-gradient-to-r from-emerald-900 via-teal-900 to-slate-900 p-5 sm:p-6 rounded-3xl text-white">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs font-semibold text-emerald-300">
            <Newspaper size={16} />
            <span>Portal Redaksi SATU HW</span>
          </div>
          <h3 className="text-lg sm:text-xl font-display font-bold">Manajemen Artikel & Berita</h3>
          <p className="text-xs text-slate-300">
            Kelola berita resmi, unggah gambar ke Google Drive, dan sinkronisasi realtime ke Google Spreadsheet.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => loadArticles(true)}
            disabled={refreshing}
            className="px-4 py-2.5 bg-white/10 hover:bg-white/20 text-white rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
          >
            <RefreshCw size={14} className={refreshing ? 'animate-spin' : ''} />
            <span>Sinkronkan</span>
          </button>
          <button
            type="button"
            onClick={() => setShowMigrateThumbs(true)}
            className="px-4 py-2.5 bg-sky-400/15 hover:bg-sky-400/25 border border-sky-300/35 text-sky-100 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
            title="Pindahkan semua gambar thumbnail eksternal artikel agar tersimpan aman di Google Drive"
          >
            <CloudUpload size={15} />
            <span>Pindah Thumbnail ke Drive</span>
            {stats.externalThumbCount > 0 && (
              <span className="px-1.5 py-0.5 rounded-md bg-sky-300 text-slate-950 text-[10px] font-black leading-none tabular-nums">
                {stats.externalThumbCount}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => setShowXmlImport(true)}
            className="px-4 py-2.5 bg-amber-400/15 hover:bg-amber-400/25 border border-amber-300/35 text-amber-100 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
          >
            <FileCode2 size={15} />
            <span>Import XML</span>
          </button>
          <button
            type="button"
            onClick={openCreateForm}
            className="px-5 py-2.5 bg-emerald-500 hover:bg-emerald-600 text-slate-950 rounded-xl text-xs font-bold shadow-md inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Plus size={16} />
            <span>Tambah Artikel</span>
          </button>
        </div>
      </div>

      {/* Ringkasan Statistik Artikel */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 sm:gap-4">
        <div className="bg-slate-50 border border-slate-200/80 rounded-2xl p-4">
          <p className="text-xs font-medium text-slate-500">Total Artikel</p>
          <p className="text-2xl font-display font-bold text-slate-900 mt-1 tabular-nums">{stats.total}</p>
        </div>
        <button
          type="button"
          onClick={() => setStatusFilter('pending_review')}
          className={`text-left rounded-2xl p-4 border transition-all cursor-pointer ${
            stats.pendingReview > 0
              ? 'bg-indigo-50/90 border-indigo-300 hover:bg-indigo-100/70 shadow-2xs'
              : 'bg-indigo-50/40 border-indigo-200/60 hover:bg-indigo-50'
          }`}
        >
          <p className="text-xs font-semibold text-indigo-800 flex items-center gap-1">
            <Clock size={13} />
            <span>Menunggu Review</span>
          </p>
          <p className="text-2xl font-display font-bold text-indigo-950 mt-1 tabular-nums">{stats.pendingReview}</p>
        </button>
        <div className="bg-emerald-50/70 border border-emerald-200/70 rounded-2xl p-4">
          <p className="text-xs font-medium text-emerald-800">Dipublikasikan</p>
          <p className="text-2xl font-display font-bold text-emerald-900 mt-1 tabular-nums">{stats.published}</p>
        </div>
        <div className="bg-amber-50/70 border border-amber-200/70 rounded-2xl p-4">
          <p className="text-xs font-medium text-amber-800">Draft</p>
          <p className="text-2xl font-display font-bold text-amber-900 mt-1 tabular-nums">{stats.draft}</p>
        </div>
        <div className="col-span-2 sm:col-span-1 bg-sky-50/70 border border-sky-200/70 rounded-2xl p-4">
          <p className="text-xs font-medium text-sky-800">Total Views</p>
          <p className="text-2xl font-display font-bold text-sky-900 mt-1 tabular-nums">
            {new Intl.NumberFormat('id-ID').format(stats.totalViews)}
          </p>
        </div>
      </div>

      {/* Banner Notifikasi Kiriman Berita Kwarda yang Menunggu Review */}
      {stats.pendingReview > 0 && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-2xl bg-indigo-50 border border-indigo-200 text-indigo-950">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-xl bg-indigo-600 text-white flex items-center justify-center shrink-0">
              <Send size={16} />
            </div>
            <div>
              <p className="text-xs sm:text-sm font-bold text-indigo-950">
                Ada {stats.pendingReview} kiriman berita dari Kwarda menunggu review &amp; persetujuan Admin
              </p>
              <p className="text-xs text-indigo-800/85 mt-0.5">
                Tinjau isi berita lalu klik <strong>Approve &amp; Publikasikan</strong> agar otomatis tampil di Beranda dan halaman Artikel/Berita.
              </p>
            </div>
          </div>
          {statusFilter !== 'pending_review' && (
            <button
              type="button"
              onClick={() => setStatusFilter('pending_review')}
              className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold whitespace-nowrap cursor-pointer shrink-0 self-start sm:self-center"
            >
              Tinjau Kiriman ({stats.pendingReview})
            </button>
          )}
        </div>
      )}

      {/* Search, Filter & Sort Toolbar */}
      <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3 bg-slate-50 p-3.5 rounded-2xl border border-slate-200/70">
        <div className="relative flex-1 min-w-0">
          <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari judul artikel, slug, atau pengirim Kwarda..."
            className="w-full pl-9 pr-4 py-2.5 text-xs bg-white border border-slate-200 rounded-xl outline-none focus:border-teal-500"
          />
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
          <div className="flex flex-wrap items-center gap-1 p-1 bg-white border border-slate-200 rounded-xl">
            {(
              [
                { id: 'semua', label: 'Semua' },
                { id: 'pending_review', label: 'Menunggu Review' },
                { id: 'published', label: 'Publik' },
                { id: 'draft', label: 'Draft' },
                { id: 'archived', label: 'Arsip' }
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setStatusFilter(opt.id)}
                className={`px-2.5 sm:px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap text-center inline-flex items-center gap-1.5 ${
                  statusFilter === opt.id
                    ? opt.id === 'pending_review'
                      ? 'bg-indigo-600 text-white shadow-2xs'
                      : 'bg-teal-600 text-white shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <span>{opt.label}</span>
                {opt.id === 'pending_review' && stats.pendingReview > 0 && (
                  <span
                    className={`px-1.5 py-0.5 rounded-md text-[10px] font-black leading-none ${
                      statusFilter === 'pending_review'
                        ? 'bg-white text-indigo-700'
                        : 'bg-indigo-100 text-indigo-700'
                    }`}
                  >
                    {stats.pendingReview}
                  </span>
                )}
              </button>
            ))}
          </div>

          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as any)}
            className="px-3 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-200 rounded-xl outline-none focus:border-teal-500"
          >
            <option value="newest">Urutkan: Tanggal Terbaru</option>
            <option value="views">Urutkan: Views Tertinggi</option>
            <option value="title">Urutkan: Judul A-Z</option>
          </select>
        </div>
      </div>

      {/* Articles Table / List */}
      {loading ? (
        <div className="py-16 flex flex-col items-center justify-center gap-3 text-slate-500">
          <Loader2 size={28} className="animate-spin text-teal-600" />
          <p className="text-xs font-medium">Memuat data artikel dari Spreadsheet...</p>
        </div>
      ) : filteredArticles.length === 0 ? (
        <div className="py-14 px-6 text-center bg-slate-50/70 rounded-3xl border border-dashed border-slate-200 space-y-3">
          <Newspaper size={36} className="mx-auto text-slate-300" />
          <div className="space-y-1">
            <h4 className="font-display font-bold text-sm text-slate-800">
              {articles.length === 0 ? 'Belum Ada Artikel atau Berita' : 'Tidak Ada Artikel yang Cocok'}
            </h4>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              {articles.length === 0
                ? 'Mulai publikasikan berita dan artikel resmi Hizbul Wathan Jawa Tengah agar tampil di halaman beranda SATU HW.'
                : 'Coba ubah kata kunci pencarian atau filter status untuk melihat artikel lainnya.'}
            </p>
          </div>
          {articles.length === 0 && (
            <button
              type="button"
              onClick={openCreateForm}
              className="px-5 py-2.5 bg-teal-600 hover:bg-teal-700 text-white rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus size={15} /> Tambah Artikel Pertama
            </button>
          )}
        </div>
      ) : (
        <div className="bg-white border border-slate-200/80 rounded-2xl overflow-hidden">
          <div className="px-4 py-3 bg-slate-50/80 border-b border-slate-200/80 flex items-center justify-between text-xs text-slate-600">
            <span className="font-semibold tabular-nums">
              Menampilkan {paginatedArticles.length} dari {filteredArticles.length} artikel
            </span>
            <span className="text-[11px] text-slate-400">Sheet: ARTIKEL_BERITA</span>
          </div>

          {/* Desktop Table (xl+ only so all columns fit cleanly with zero horizontal scroll) */}
          <div className="hidden xl:block">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/60 text-xs font-semibold text-slate-500">
                  <th className="py-3 px-3 w-11 text-center">No</th>
                  <th className="py-3 px-3 w-24">Thumbnail</th>
                  <th className="py-3 px-3">Judul Artikel</th>
                  <th className="py-3 px-3 w-32">Tanggal</th>
                  <th className="py-3 px-3 w-28">Status</th>
                  <th className="py-3 px-3 w-20 text-right">Views</th>
                  <th className="py-3 px-3 w-52 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {paginatedArticles.map((art, idx) => {
                  const rowNum = (currentPage - 1) * ITEMS_PER_PAGE + idx + 1;
                  const thumb = getArticleThumbnailSrc(art.thumbnail_url);
                  const isKwardaSubmission = isKwardaSubmittedArticle(art);
                  return (
                    <tr
                      key={art.id}
                      className={`transition-colors ${
                        art.status === 'pending_review'
                          ? 'bg-indigo-50/35 hover:bg-indigo-50/70'
                          : 'hover:bg-slate-50/80'
                      }`}
                    >
                      <td className="py-3 px-3 text-center font-mono text-slate-500 tabular-nums">{rowNum}</td>
                      <td className="py-3 px-3">
                        <div className="w-20 aspect-[16/9] rounded-lg overflow-hidden bg-slate-100 border border-slate-200/80 shrink-0">
                          <img
                            key={thumb}
                            src={thumb}
                            alt={art.judul}
                            loading="lazy"
                            referrerPolicy="no-referrer"
                            onError={(e) => applyArticleThumbnailFallback(e.currentTarget)}
                            className="w-full h-full object-cover"
                          />
                        </div>
                      </td>
                      <td className="py-3 px-3 max-w-md min-w-0">
                        <p className="font-semibold text-slate-900 line-clamp-1">{art.judul}</p>
                        <p className="text-[11px] text-slate-500 line-clamp-1 mt-0.5 font-mono">/{art.slug}</p>
                        {art.created_by && (
                          <p
                            className={`text-[11px] line-clamp-1 mt-0.5 ${
                              isKwardaSubmission ? 'font-semibold text-indigo-700' : 'text-slate-400'
                            }`}
                          >
                            {art.created_by}
                          </p>
                        )}
                      </td>
                      <td className="py-3 px-3 text-slate-600 whitespace-nowrap">
                        {formatArticleDate(art.tanggal_publikasi || art.tanggal_dibuat)}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md font-semibold text-[11px] border ${
                            art.status === 'published'
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200/80'
                              : art.status === 'pending_review'
                                ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
                                : art.status === 'archived'
                                  ? 'bg-slate-100 text-slate-600 border-slate-200'
                                  : 'bg-amber-50 text-amber-700 border-amber-200/80'
                          }`}
                        >
                          {art.status === 'pending_review' && <Clock size={11} />}
                          <span>{statusTextLabel(art.status)}</span>
                        </span>
                      </td>
                      <td className="py-3 px-3 text-right font-mono font-semibold text-slate-700 tabular-nums whitespace-nowrap">
                        {new Intl.NumberFormat('id-ID').format(art.total_views || 0)}
                      </td>
                      <td className="py-3 px-3">
                        <div className="flex items-center justify-end gap-1 flex-nowrap">
                          {art.status === 'pending_review' && (
                            <button
                              type="button"
                              disabled={togglingId === art.id}
                              onClick={() => handleApproveArticle(art)}
                              className="px-2.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white rounded-lg text-[11px] font-bold inline-flex items-center gap-1 transition-colors cursor-pointer mr-0.5"
                              title="Approve & Publikasikan ke Beranda dan Artikel"
                            >
                              {togglingId === art.id ? (
                                <Loader2 size={13} className="animate-spin" />
                              ) : (
                                <CheckCircle2 size={13} />
                              )}
                              <span>Approve</span>
                            </button>
                          )}
                          {art.status === 'published' ? (
                            <Link
                              to={`/artikel/${art.slug}`}
                              className="p-1.5 text-slate-600 hover:text-teal-700 hover:bg-teal-50 rounded-lg transition-colors"
                              title="Lihat Halaman Detail Artikel"
                            >
                              <ExternalLink size={15} />
                            </Link>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setPreviewArticle(art)}
                              className="p-1.5 text-slate-600 hover:text-indigo-700 hover:bg-indigo-50 rounded-lg transition-colors cursor-pointer"
                              title={art.status === 'pending_review' ? 'Review & Pratinjau Kiriman' : 'Pratinjau Draft'}
                            >
                              <Eye size={15} />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => openEditForm(art)}
                            className="p-1.5 text-slate-600 hover:text-amber-700 hover:bg-amber-50 rounded-lg transition-colors cursor-pointer"
                            title="Edit Artikel"
                          >
                            <Edit3 size={15} />
                          </button>
                          {art.status !== 'pending_review' && (
                            <button
                              type="button"
                              disabled={togglingId === art.id}
                              onClick={() => handleTogglePublish(art)}
                              className="p-1.5 text-slate-600 hover:text-emerald-700 hover:bg-emerald-50 rounded-lg transition-colors cursor-pointer disabled:opacity-40"
                              title={art.status === 'published' ? 'Ubah ke Draft (Unpublish)' : 'Publikasikan Artikel'}
                            >
                              {togglingId === art.id ? (
                                <Loader2 size={15} className="animate-spin" />
                              ) : art.status === 'published' ? (
                                <Archive size={15} />
                              ) : (
                                <Globe size={15} />
                              )}
                            </button>
                          )}
                          {art.status === 'pending_review' && (
                            <button
                              type="button"
                              disabled={togglingId === art.id}
                              onClick={() => handleReturnToDraft(art)}
                              className="p-1.5 text-slate-600 hover:text-amber-700 hover:bg-amber-50 rounded-lg transition-colors cursor-pointer disabled:opacity-40"
                              title="Kembalikan ke Draft"
                            >
                              <RotateCcw size={15} />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handleCopyArticleLink(art)}
                            className="p-1.5 text-slate-600 hover:text-sky-700 hover:bg-sky-50 rounded-lg transition-colors cursor-pointer"
                            title="Salin Link Artikel"
                          >
                            <Copy size={15} />
                          </button>
                          <button
                            type="button"
                            onClick={() => setShareArticle(art)}
                            className="p-1.5 text-slate-600 hover:text-emerald-700 hover:bg-emerald-50 rounded-lg transition-colors cursor-pointer"
                            title="Bagikan Artikel"
                          >
                            <Share2 size={15} />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(art)}
                            className="p-1.5 text-slate-500 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                            title="Hapus Artikel"
                          >
                            <Trash2 size={15} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Mobile & Tablet Responsive Boxy Card Grid (zero horizontal scroll, crisp layout) */}
          <div className="xl:hidden p-3 sm:p-4 bg-slate-50/50 grid grid-cols-1 md:grid-cols-2 gap-3 sm:gap-3.5">
            {paginatedArticles.map((art, idx) => {
              const rowNum = (currentPage - 1) * ITEMS_PER_PAGE + idx + 1;
              const thumb = getArticleThumbnailSrc(art.thumbnail_url);
              const isKwardaSubmission = isKwardaSubmittedArticle(art);
              return (
                <div
                  key={art.id}
                  className={`rounded-2xl border shadow-2xs transition-all p-3.5 sm:p-4 flex flex-col justify-between gap-3 ${
                    art.status === 'pending_review'
                      ? 'bg-indigo-50/40 border-indigo-200/90 hover:border-indigo-400'
                      : 'bg-white border-slate-200/85 hover:border-teal-300/80 hover:shadow-sm'
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <div className="w-24 sm:w-28 aspect-[16/10] rounded-xl overflow-hidden bg-slate-100 border border-slate-200/80 shrink-0">
                      <img
                        key={thumb}
                        src={thumb}
                        alt={art.judul}
                        loading="lazy"
                        referrerPolicy="no-referrer"
                        onError={(e) => applyArticleThumbnailFallback(e.currentTarget)}
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="flex-1 min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-mono text-[10px] font-bold text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded-md tabular-nums">
                          #{rowNum}
                        </span>
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md font-bold text-[10px] border ${
                            art.status === 'published'
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200/80'
                              : art.status === 'pending_review'
                                ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
                                : art.status === 'archived'
                                  ? 'bg-slate-100 text-slate-600 border-slate-200'
                                  : 'bg-amber-50 text-amber-700 border-amber-200/80'
                          }`}
                        >
                          {art.status === 'pending_review' && <Clock size={10} />}
                          <span>{statusTextLabel(art.status)}</span>
                        </span>
                      </div>
                      <h4 className="font-display font-bold text-sm text-slate-900 line-clamp-2 leading-snug">
                        {art.judul}
                      </h4>
                      <p className="text-[11px] text-slate-400 font-mono truncate">/{art.slug}</p>
                      {art.created_by && (
                        <p
                          className={`text-[11px] truncate ${
                            isKwardaSubmission ? 'font-semibold text-indigo-700' : 'text-slate-500'
                          }`}
                        >
                          {art.created_by}
                        </p>
                      )}
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-500 tabular-nums pt-0.5">
                        <span>{formatArticleDate(art.tanggal_publikasi || art.tanggal_dibuat)}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-semibold text-slate-600">{formatArticleViews(art.total_views)}</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-1.5 pt-2.5 border-t border-slate-100">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {art.status === 'pending_review' && (
                        <button
                          type="button"
                          disabled={togglingId === art.id}
                          onClick={() => handleApproveArticle(art)}
                          className="px-2.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer transition-colors disabled:opacity-50"
                        >
                          {togglingId === art.id ? (
                            <Loader2 size={12} className="animate-spin" />
                          ) : (
                            <CheckCircle2 size={12} />
                          )}
                          <span>Approve</span>
                        </button>
                      )}
                      {art.status === 'published' ? (
                        <Link
                          to={`/artikel/${art.slug}`}
                          className="px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-[11px] font-bold inline-flex items-center gap-1 transition-colors"
                        >
                          <ExternalLink size={12} /> Lihat
                        </Link>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setPreviewArticle(art)}
                          className="px-2.5 py-1.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-800 border border-indigo-200/70 rounded-xl text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer transition-colors"
                        >
                          <Eye size={12} /> {art.status === 'pending_review' ? 'Review' : 'Pratinjau'}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => openEditForm(art)}
                        className="px-2.5 py-1.5 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200/70 rounded-xl text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer transition-colors"
                      >
                        <Edit3 size={12} /> Edit
                      </button>
                      {art.status === 'pending_review' ? (
                        <button
                          type="button"
                          disabled={togglingId === art.id}
                          onClick={() => handleReturnToDraft(art)}
                          className="px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer transition-colors disabled:opacity-50"
                        >
                          <RotateCcw size={12} /> Draft
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={togglingId === art.id}
                          onClick={() => handleTogglePublish(art)}
                          className="px-2.5 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200/70 rounded-xl text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer transition-colors disabled:opacity-50"
                        >
                          {togglingId === art.id ? (
                            <Loader2 size={12} className="animate-spin" />
                          ) : art.status === 'published' ? (
                            <Archive size={12} />
                          ) : (
                            <Globe size={12} />
                          )}
                          <span>{art.status === 'published' ? 'Draft' : 'Publik'}</span>
                        </button>
                      )}
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => handleCopyArticleLink(art)}
                        className="p-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl cursor-pointer transition-colors"
                        title="Salin Link Artikel"
                      >
                        <Copy size={13} />
                      </button>
                      <button
                        type="button"
                        onClick={() => setShareArticle(art)}
                        className="p-2 bg-teal-50 hover:bg-teal-100 text-teal-800 rounded-xl cursor-pointer transition-colors"
                        title="Bagikan Artikel"
                      >
                        <Share2 size={13} />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(art)}
                        className="p-2 bg-rose-50 hover:bg-rose-100 text-rose-700 rounded-xl cursor-pointer transition-colors"
                        title="Hapus Artikel"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="px-4 py-3 border-t border-slate-200/80 flex items-center justify-between text-xs">
              <span className="text-slate-500 tabular-nums">
                Halaman {currentPage} dari {totalPages}
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={currentPage <= 1}
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  className="p-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
                >
                  <ChevronLeft size={14} />
                </button>
                <button
                  type="button"
                  disabled={currentPage >= totalPages}
                  onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                  className="p-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
                >
                  <ChevronRight size={14} />
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Preview / Review Modal */}
      {previewArticle && (
        <ArticlePreviewModal
          article={previewArticle}
          onClose={() => setPreviewArticle(null)}
          isBusy={togglingId === previewArticle.id}
          onApprove={
            previewArticle.status === 'pending_review' && previewArticle.id !== 'preview'
              ? () => handleApproveArticle(previewArticle)
              : undefined
          }
          onReturnToDraft={
            previewArticle.status === 'pending_review' && previewArticle.id !== 'preview'
              ? () => handleReturnToDraft(previewArticle)
              : undefined
          }
          onEdit={
            previewArticle.status === 'pending_review' && previewArticle.id !== 'preview'
              ? () => {
                  const target = previewArticle;
                  setPreviewArticle(null);
                  openEditForm(target);
                }
              : undefined
          }
        />
      )}

      {/* Import WordPress XML Modal */}
      {showXmlImport && (
        <WordPressXmlImportModal
          existingArticles={articles}
          currentUserName={currentUserName}
          onClose={() => setShowXmlImport(false)}
          onImported={async () => {
            await loadArticles(true);
          }}
          showToast={showToast}
        />
      )}

      {/* Migrate All External Thumbnails to Google Drive Modal */}
      {showMigrateThumbs && (
        <MigrateThumbnailsToDriveModal
          articles={articles}
          onClose={() => setShowMigrateThumbs(false)}
          onArticleUpdated={(updated) => {
            setArticles((prev) => prev.map((a) => (a.id === updated.id ? updated : a)));
          }}
          onCompleted={async () => {
            await loadArticles(true);
          }}
          showToast={showToast}
        />
      )}

      {/* Share Modal */}
      {shareArticle && (
        <div
          className="fixed inset-0 z-[90] bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setShareArticle(null)}
        >
          <div
            className="bg-white rounded-3xl border border-slate-200 shadow-2xl max-w-lg w-full p-6 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h4 className="font-display font-bold text-base text-slate-900">Bagikan Artikel</h4>
                <p className="text-xs text-slate-500 mt-0.5 line-clamp-1">{shareArticle.judul}</p>
              </div>
              <button
                type="button"
                onClick={() => setShareArticle(null)}
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            {shareArticle.status !== 'published' && (
              <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-3.5 py-2.5">
                {shareArticle.status === 'pending_review'
                  ? 'Berita ini masih Menunggu Review Admin. Approve dan publikasikan terlebih dahulu agar tautan dapat dibuka oleh pengunjung umum.'
                  : 'Artikel ini masih berstatus Draft. Publikasikan terlebih dahulu agar tautan dapat dibuka oleh pengunjung umum.'}
              </p>
            )}

            <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono text-teal-800 break-all">
              {buildArticleShareUrl(shareArticle.slug)}
            </div>

            <ArticleShareButtons
              article={shareArticle}
              onCopied={() => showToast('success', 'Link artikel berhasil disalin.')}
            />
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <div
          className="fixed inset-0 z-[90] bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => !isDeleting && setDeleteTarget(null)}
        >
          <div
            className="bg-white rounded-3xl border border-slate-200 shadow-2xl max-w-md w-full p-6 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
                <Trash2 size={20} />
              </div>
              <div>
                <h4 className="font-display font-bold text-base text-slate-900">Hapus Artikel?</h4>
                <p className="text-xs text-slate-500">Tindakan ini menghapus data artikel dari Spreadsheet.</p>
              </div>
            </div>
            <p className="text-xs text-slate-700 leading-relaxed bg-slate-50 border border-slate-200 rounded-xl p-3.5">
              Anda yakin ingin menghapus artikel <strong className="text-slate-900">"{deleteTarget.judul}"</strong>? Artikel yang dihapus tidak akan tampil lagi di halaman publik.
            </p>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={isDeleting}
                onClick={() => setDeleteTarget(null)}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-semibold cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={isDeleting}
                onClick={handleConfirmDelete}
                className="px-4 py-2 bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                {isDeleting ? <Loader2 size={14} className="animate-spin" /> : <Trash2 size={14} />}
                <span>{isDeleting ? 'Menghapus...' : 'Ya, Hapus Artikel'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

const ArticlePreviewModal: React.FC<{
  article: Article;
  onClose: () => void;
  isBusy?: boolean;
  onApprove?: () => void;
  onReturnToDraft?: () => void;
  onEdit?: () => void;
}> = ({ article, onClose, isBusy = false, onApprove, onReturnToDraft, onEdit }) => {
  const thumb = getArticleThumbnailSrc(article.thumbnail_url);
  const safeHtml = sanitizeArticleHtml(article.isi_artikel);

  return (
    <div
      className="fixed inset-0 z-[95] bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6 overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-3xl border border-slate-200 shadow-2xl max-w-3xl w-full max-h-[88vh] flex flex-col overflow-hidden my-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50 shrink-0">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-700">
            <FileText size={15} className="text-teal-700" />
            <span>
              {article.status === 'pending_review'
                ? 'Review Kiriman Berita Kwarda'
                : 'Pratinjau Tampilan Artikel'}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-500 hover:text-slate-900 rounded-lg cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        <div className="p-5 sm:p-8 overflow-y-auto flex-1 space-y-5">
          <div className="space-y-2.5">
            {article.created_by && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-indigo-50 text-indigo-700 border border-indigo-200 text-[11px] font-bold">
                {article.created_by}
              </span>
            )}
            <h1 className="font-display font-bold text-2xl sm:text-3xl text-slate-900 leading-tight">
              {article.judul}
            </h1>
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 tabular-nums">
              <span className="inline-flex items-center gap-1">
                <Calendar size={13} />
                {formatArticleDate(article.tanggal_publikasi || article.tanggal_dibuat)}
              </span>
              <span aria-hidden="true">|</span>
              <span className="inline-flex items-center gap-1">
                <Eye size={13} />
                {formatArticleViews(article.total_views)}
              </span>
            </div>
          </div>

          <div className="aspect-[16/9] w-full rounded-2xl overflow-hidden bg-slate-100 border border-slate-200">
            <img
              key={thumb}
              src={thumb}
              alt={article.judul}
              referrerPolicy="no-referrer"
              onError={(e) => applyArticleThumbnailFallback(e.currentTarget)}
              className="w-full h-full object-cover"
            />
          </div>

          <div
            className="article-prose"
            dangerouslySetInnerHTML={{ __html: safeHtml || '<p>Belum ada isi artikel.</p>' }}
          />
        </div>

        {(onApprove || onReturnToDraft || onEdit) && (
          <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2">
              {onReturnToDraft && (
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={onReturnToDraft}
                  className="px-3.5 py-2 bg-white hover:bg-slate-100 border border-slate-200 text-slate-700 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <RotateCcw size={14} />
                  <span>Kembalikan ke Draft</span>
                </button>
              )}
              {onEdit && (
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={onEdit}
                  className="px-3.5 py-2 bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-800 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <Edit3 size={14} />
                  <span>Edit Dulu</span>
                </button>
              )}
            </div>

            {onApprove && (
              <button
                type="button"
                disabled={isBusy}
                onClick={onApprove}
                className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white rounded-xl text-xs font-bold shadow-xs inline-flex items-center gap-1.5 cursor-pointer"
              >
                {isBusy ? <Loader2 size={14} className="animate-spin" /> : <CheckCircle2 size={14} />}
                <span>Approve &amp; Publikasikan ke Beranda</span>
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
