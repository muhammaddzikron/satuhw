import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Send,
  X,
  Eye,
  Upload,
  Loader2,
  Image as ImageIcon,
  CheckCircle2,
  Clock,
  Newspaper,
  ExternalLink,
  AlertCircle,
  FileText,
  Calendar,
  RefreshCw,
  ChevronDown,
  ChevronUp,
  Plus
} from 'lucide-react';
import { Article, KwardaPtmaEntity } from '../../types';
import { articleService } from '../../services/articleService';
import {
  DEFAULT_ARTICLE_THUMBNAIL,
  applyArticleThumbnailFallback,
  buildArticleShareUrl,
  formatArticleDate,
  generateArticleExcerpt,
  generateArticleSlug,
  getArticleThumbnailSrc,
  isSafeHttpUrl,
  resolveArticleImageUrl,
  sanitizeArticleHtml
} from '../../utils/articleUtils';
import { RichTextEditor } from './RichTextEditor';

interface KwardaSubmitArticleModalProps {
  isOpen: boolean;
  onClose: () => void;
  org: KwardaPtmaEntity;
  senderName: string;
}

export const KwardaSubmitArticleModal: React.FC<KwardaSubmitArticleModalProps> = ({
  isOpen,
  onClose,
  org,
  senderName
}) => {
  const [modalTab, setModalTab] = useState<'form' | 'history'>('form');
  const [isSlugManual, setIsSlugManual] = useState(false);
  const [thumbMode, setThumbMode] = useState<'upload' | 'url'>('upload');
  const [uploadingThumb, setUploadingThumb] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showSeoFields, setShowSeoFields] = useState(false);
  const [showPreview, setShowPreview] = useState(false);

  const [errorMsg, setErrorMsg] = useState('');
  const [submittedArticle, setSubmittedArticle] = useState<{ article: Article; synced: boolean } | null>(null);

  const [formData, setFormData] = useState({
    judul: '',
    slug: '',
    isi_artikel: '',
    cuplikan: '',
    thumbnail_url: '',
    thumbnail_drive_id: '',
    meta_title: '',
    meta_description: ''
  });

  // History of articles submitted by this Kwarda / PTMA
  const [orgArticles, setOrgArticles] = useState<Article[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);

  const orgPrefix = useMemo(
    () => (org.type === 'Kwarda' ? `Kiriman Kwarda ${org.name}` : `Kiriman Qabilah PTMA ${org.name}`),
    [org.type, org.name]
  );

  const loadOrgSubmissions = useCallback(
    async (forceRefresh = false) => {
      setLoadingHistory(true);
      try {
        const all = await articleService.getAdminArticles(forceRefresh);
        const prefixLower = orgPrefix.toLowerCase();
        const mine = all.filter((a) => (a.created_by || '').toLowerCase().startsWith(prefixLower));
        setOrgArticles(mine);
      } catch {
        // Ignore silent history fetch errors
      } finally {
        setLoadingHistory(false);
      }
    },
    [orgPrefix]
  );

  useEffect(() => {
    if (!isOpen) return;
    loadOrgSubmissions(true);
    const onUpdated = () => {
      loadOrgSubmissions(false);
    };
    window.addEventListener('articles_updated', onUpdated);
    return () => window.removeEventListener('articles_updated', onUpdated);
  }, [isOpen, loadOrgSubmissions]);

  // Lock background scroll while modal is open
  useEffect(() => {
    if (!isOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [isOpen]);

  const resetForm = () => {
    setFormData({
      judul: '',
      slug: '',
      isi_artikel: '',
      cuplikan: '',
      thumbnail_url: '',
      thumbnail_drive_id: '',
      meta_title: '',
      meta_description: ''
    });
    setIsSlugManual(false);
    setThumbMode('upload');
    setShowSeoFields(false);
    setErrorMsg('');
    setSubmittedArticle(null);
  };

  const handleClose = () => {
    if (isSubmitting || uploadingThumb) return;
    setShowPreview(false);
    onClose();
  };

  const handleTitleChange = (nextTitle: string) => {
    setFormData((prev) => ({
      ...prev,
      judul: nextTitle,
      slug: isSlugManual ? prev.slug : generateArticleSlug(nextTitle)
    }));
    if (errorMsg) setErrorMsg('');
  };

  const handleUploadThumbnail = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setErrorMsg('');
    setUploadingThumb(true);
    try {
      const res = await articleService.uploadArticleImage(
        file,
        'thumbnail',
        formData.judul || `${org.name}-${file.name}`
      );
      setFormData((prev) => ({
        ...prev,
        thumbnail_url: res.url,
        thumbnail_drive_id: res.fileId
      }));
    } catch (err: any) {
      setErrorMsg(err?.message || 'Gagal mengunggah thumbnail ke Google Drive.');
    } finally {
      setUploadingThumb(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    const trimmedTitle = formData.judul.trim();
    if (!trimmedTitle) {
      setErrorMsg('Judul berita wajib diisi.');
      return;
    }

    const plainBody = generateArticleExcerpt(formData.isi_artikel, 5000).trim();
    if (!plainBody) {
      setErrorMsg('Isi berita wajib diisi sebelum dikirim ke Admin.');
      return;
    }

    if (formData.thumbnail_url.trim() && !isSafeHttpUrl(formData.thumbnail_url.trim())) {
      setErrorMsg('URL thumbnail tidak valid. Pastikan diawali https:// atau http://.');
      return;
    }

    setIsSubmitting(true);
    try {
      const result = await articleService.submitKwardaArticle(
        {
          judul: trimmedTitle,
          slug: generateArticleSlug(formData.slug || trimmedTitle),
          isi_artikel: formData.isi_artikel,
          cuplikan: formData.cuplikan.trim() || generateArticleExcerpt(formData.isi_artikel, 175),
          thumbnail_url: formData.thumbnail_url.trim(),
          thumbnail_drive_id: formData.thumbnail_drive_id.trim(),
          meta_title: formData.meta_title.trim() || trimmedTitle,
          meta_description:
            formData.meta_description.trim() ||
            formData.cuplikan.trim() ||
            generateArticleExcerpt(formData.isi_artikel, 160)
        },
        {
          orgType: org.type,
          orgName: org.name,
          senderName: senderName || `Pengurus ${org.type} ${org.name}`
        }
      );

      setSubmittedArticle(result);
      setOrgArticles((prev) => [result.article, ...prev.filter((a) => a.id !== result.article.id)]);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Gagal mengirim berita. Silakan coba lagi.');
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!isOpen) return null;

  const resolvedThumb = resolveArticleImageUrl(formData.thumbnail_url);
  const previewSlug = generateArticleSlug(formData.slug || formData.judul || 'judul-berita');
  const pendingCount = orgArticles.filter((a) => a.status === 'pending_review').length;

  return (
    <div
      className="fixed inset-0 z-[80] bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-2.5 sm:p-5 overflow-y-auto"
      onClick={handleClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="kwarda-kirim-berita-title"
    >
      <div
        className="bg-white rounded-3xl border border-slate-200 shadow-2xl w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden my-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="bg-gradient-to-r from-emerald-900 via-teal-900 to-slate-900 text-white px-5 sm:px-6 py-4 sm:py-5 shrink-0">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-3 min-w-0">
              <div className="w-10 h-10 rounded-2xl bg-emerald-500/20 border border-emerald-400/30 flex items-center justify-center text-emerald-300 shrink-0 mt-0.5">
                <Send size={19} />
              </div>
              <div className="min-w-0">
                <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-300">
                  {org.type === 'Kwarda' ? `Kwarda ${org.name}` : `Qabilah PTMA ${org.name}`}
                </p>
                <h3
                  id="kwarda-kirim-berita-title"
                  className="font-display font-bold text-base sm:text-lg text-white leading-snug"
                >
                  Kirim Berita / Artikel Kepanduan
                </h3>
                <p className="text-xs text-slate-300 mt-0.5">
                  Kiriman masuk ke Dasbor Artikel/Berita Admin untuk direview &amp; disetujui sebelum tayang di Beranda.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={handleClose}
              disabled={isSubmitting || uploadingThumb}
              className="p-2 bg-white/10 hover:bg-white/20 text-white rounded-xl transition-colors cursor-pointer shrink-0 disabled:opacity-40"
              aria-label="Tutup pop-up kirim berita"
            >
              <X size={18} />
            </button>
          </div>

          {/* Segmented Tabs inside Modal */}
          <div className="flex flex-wrap items-center justify-between gap-2 mt-4 pt-3 border-t border-white/10">
            <div className="inline-flex items-center gap-1 p-1 bg-white/10 rounded-xl">
              <button
                type="button"
                onClick={() => setModalTab('form')}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
                  modalTab === 'form'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-white/80 hover:text-white'
                }`}
              >
                <Send size={13} />
                <span>Tulis Berita Baru</span>
              </button>
              <button
                type="button"
                onClick={() => setModalTab('history')}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
                  modalTab === 'history'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-white/80 hover:text-white'
                }`}
              >
                <Newspaper size={13} />
                <span>Riwayat Kiriman ({orgArticles.length})</span>
                {pendingCount > 0 && (
                  <span className="px-1.5 py-0.5 rounded-md bg-amber-400 text-slate-950 text-[10px] font-black leading-none">
                    {pendingCount}
                  </span>
                )}
              </button>
            </div>

            {modalTab === 'form' && !submittedArticle && (
              <button
                type="button"
                onClick={() => setShowPreview(true)}
                className="px-3.5 py-1.5 bg-white/10 hover:bg-white/20 text-white rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <Eye size={14} />
                <span>Pratinjau Berita</span>
              </button>
            )}
          </div>
        </div>

        {/* Modal Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 bg-slate-50/40">
          {modalTab === 'history' ? (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h4 className="font-display font-bold text-sm text-slate-900">
                    Status Berita Kiriman {org.type} {org.name}
                  </h4>
                  <p className="text-xs text-slate-500">
                    Pantau status review Admin. Setelah disetujui, berita otomatis tayang di Beranda &amp; halaman Artikel.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => loadOrgSubmissions(true)}
                  disabled={loadingHistory}
                  className="px-3 py-1.5 bg-white hover:bg-slate-100 border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                >
                  <RefreshCw size={13} className={loadingHistory ? 'animate-spin' : ''} />
                  <span>Segarkan</span>
                </button>
              </div>

              {loadingHistory && orgArticles.length === 0 ? (
                <div className="py-12 flex flex-col items-center justify-center gap-2 text-slate-500">
                  <Loader2 size={24} className="animate-spin text-teal-600" />
                  <span className="text-xs font-medium">Memuat riwayat kiriman berita...</span>
                </div>
              ) : orgArticles.length === 0 ? (
                <div className="py-12 px-5 text-center bg-white rounded-2xl border border-dashed border-slate-200 space-y-3">
                  <Newspaper size={32} className="mx-auto text-slate-300" />
                  <div className="space-y-1">
                    <p className="text-sm font-bold text-slate-800">Belum Ada Berita yang Dikirim</p>
                    <p className="text-xs text-slate-500 max-w-md mx-auto">
                      Bagikan liputan kegiatan, pelatihan, atau prestasi {org.type} {org.name} agar dapat direview Admin dan ditayangkan di SATU HW.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      resetForm();
                      setModalTab('form');
                    }}
                    className="px-4 py-2 bg-teal-600 hover:bg-teal-700 text-white rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Plus size={14} /> Tulis Berita Pertama
                  </button>
                </div>
              ) : (
                <div className="space-y-3">
                  {orgArticles.map((art) => {
                    const thumb = getArticleThumbnailSrc(art.thumbnail_url);
                    const badge =
                      art.status === 'published'
                        ? {
                            label: 'Disetujui & Tayang',
                            cls: 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          }
                        : art.status === 'pending_review'
                          ? {
                              label: 'Menunggu Review Admin',
                              cls: 'bg-indigo-50 text-indigo-700 border-indigo-200'
                            }
                          : art.status === 'archived'
                            ? {
                                label: 'Arsip',
                                cls: 'bg-slate-100 text-slate-600 border-slate-200'
                              }
                            : {
                                label: 'Draft / Revisi Admin',
                                cls: 'bg-amber-50 text-amber-800 border-amber-200'
                              };

                    return (
                      <div
                        key={art.id}
                        className="bg-white rounded-2xl border border-slate-200/80 p-3.5 sm:p-4 flex flex-col sm:flex-row items-start gap-3.5"
                      >
                        <div className="w-full sm:w-28 aspect-[16/9] rounded-xl overflow-hidden bg-slate-100 border border-slate-200 shrink-0">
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
                        <div className="flex-1 min-w-0 space-y-1.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-bold border ${badge.cls}`}>
                              {art.status === 'pending_review' && <Clock size={11} />}
                              {art.status === 'published' && <CheckCircle2 size={11} />}
                              <span>{badge.label}</span>
                            </span>
                            <span className="text-[11px] text-slate-400 tabular-nums">
                              Dikirim {formatArticleDate(art.tanggal_dibuat)}
                            </span>
                          </div>
                          <h5 className="font-display font-bold text-sm text-slate-900 line-clamp-2">
                            {art.judul}
                          </h5>
                          <p className="text-xs text-slate-500 line-clamp-2">{art.cuplikan}</p>
                          {art.status === 'published' && (
                            <div className="pt-1">
                              <Link
                                to={`/artikel/${art.slug}`}
                                onClick={handleClose}
                                className="inline-flex items-center gap-1 text-xs font-bold text-teal-700 hover:text-teal-800 hover:underline"
                              >
                                <ExternalLink size={12} />
                                <span>Buka Artikel Tayang</span>
                              </Link>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          ) : submittedArticle ? (
            /* Success Confirmation State */
            <div className="py-8 px-4 sm:px-8 max-w-xl mx-auto text-center space-y-5 bg-white rounded-3xl border border-emerald-200/80 shadow-xs my-2">
              <div className="w-16 h-16 rounded-3xl bg-emerald-50 border border-emerald-200 text-emerald-600 flex items-center justify-center mx-auto">
                <CheckCircle2 size={34} />
              </div>
              <div className="space-y-2">
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200 text-xs font-bold">
                  <Clock size={13} /> Status: Menunggu Review Admin
                </span>
                <h4 className="font-display font-bold text-lg text-slate-900">
                  Berita Berhasil Dikirim ke Admin!
                </h4>
                <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                  Berita <strong className="text-slate-900">"{submittedArticle.article.judul}"</strong> telah masuk ke{' '}
                  <strong>Dasbor Artikel / Berita Admin</strong>{' '}
                  {submittedArticle.synced ? 'dan tersinkron ke Google Spreadsheet' : '(tersimpan di cache lokal)'}. Setelah
                  direview dan disetujui Admin, berita akan otomatis tayang di halaman Beranda dan Artikel/Berita.
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setSubmittedArticle(null);
                    setModalTab('history');
                  }}
                  className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-xl text-xs font-bold cursor-pointer"
                >
                  Lihat Riwayat Kiriman
                </button>
                <button
                  type="button"
                  onClick={resetForm}
                  className="px-4 py-2.5 bg-teal-600 hover:bg-teal-700 text-white rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus size={14} /> Kirim Berita Lainnya
                </button>
                <button
                  type="button"
                  onClick={handleClose}
                  className="px-4 py-2.5 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 rounded-xl text-xs font-semibold cursor-pointer"
                >
                  Tutup
                </button>
              </div>
            </div>
          ) : (
            /* Submission Form */
            <form id="kwarda-submit-article-form" onSubmit={handleSubmit} className="space-y-5">
              {/* Review Workflow Info Notice */}
              <div className="flex items-start gap-3 p-3.5 rounded-2xl bg-indigo-50/80 border border-indigo-200/80 text-indigo-950">
                <Clock size={17} className="text-indigo-600 shrink-0 mt-0.5" />
                <div className="text-xs leading-relaxed">
                  <p className="font-bold">Alur Review &amp; Publikasi Berita Wilayah</p>
                  <p className="text-indigo-900/80 mt-0.5">
                    Berita dikirim atas nama <strong>{orgPrefix} · {senderName}</strong> dengan status{' '}
                    <strong>Menunggu Review Admin</strong>. Setelah di-approve Admin, berita langsung muncul di Beranda &amp; halaman Artikel/Berita.
                  </p>
                </div>
              </div>

              {errorMsg && (
                <div className="flex items-start gap-2.5 p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-medium">
                  <AlertCircle size={16} className="text-rose-600 shrink-0 mt-0.5" />
                  <span>{errorMsg}</span>
                </div>
              )}

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                {/* Left Column: Title, Slug, Rich Text Editor, Excerpt */}
                <div className="lg:col-span-8 space-y-4">
                  <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200/80 space-y-4">
                    <div>
                      <label className="text-xs font-bold text-slate-800 block mb-1.5">
                        Nama / Judul Berita <span className="text-rose-600">*</span>
                      </label>
                      <input
                        type="text"
                        required
                        value={formData.judul}
                        onChange={(e) => handleTitleChange(e.target.value)}
                        placeholder={`Contoh: ${org.type} HW ${org.name} Gelar Pelatihan Kepanduan`}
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
                            setFormData((p) => ({
                              ...p,
                              slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '-')
                            }));
                          }}
                          placeholder="kegiatan-hizbul-wathan-daerah"
                          className="flex-1 px-3 py-2.5 text-xs font-mono text-slate-800 bg-transparent outline-none"
                        />
                      </div>
                      <p className="text-[11px] text-slate-400 mt-1 font-mono truncate">
                        URL Publik: {buildArticleShareUrl(previewSlug)}
                      </p>
                    </div>

                    <div>
                      <label className="text-xs font-bold text-slate-800 block mb-1.5">
                        Isi Berita (Rich Text Editor) <span className="text-rose-600">*</span>
                      </label>
                      <RichTextEditor
                        value={formData.isi_artikel}
                        onChange={(html) => {
                          setFormData((p) => ({ ...p, isi_artikel: html }));
                          if (errorMsg) setErrorMsg('');
                        }}
                        titleHint={formData.judul || org.name}
                        placeholder="Tulis liputan berita kegiatan secara lengkap di sini..."
                      />
                    </div>

                    <div>
                      <div className="flex items-center justify-between mb-1.5">
                        <label className="text-xs font-bold text-slate-800">Cuplikan Berita (Ringkasan Singkat)</label>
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
                        placeholder="Ringkasan singkat berita (2-3 baris). Jika dikosongkan, sistem akan membuat otomatis dari isi berita."
                        className="w-full px-4 py-3 text-xs text-slate-800 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:bg-white focus:border-teal-500 resize-none leading-relaxed"
                      />
                    </div>
                  </div>
                </div>

                {/* Right Column: Thumbnail & Optional SEO */}
                <div className="lg:col-span-4 space-y-4">
                  {/* Thumbnail Upload / URL */}
                  <div className="bg-white border border-slate-200/80 rounded-2xl p-4 space-y-3.5">
                    <h4 className="font-display font-bold text-sm text-slate-900">Thumbnail Berita (16:9)</h4>

                    <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl">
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
                        <div className="aspect-[16/9] w-full rounded-xl overflow-hidden border border-slate-200 bg-slate-100">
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
                            Hapus
                          </button>
                        </div>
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
                      <label className="w-full py-2.5 px-3 bg-slate-50 hover:bg-teal-50 border border-slate-200 hover:border-teal-300 text-slate-700 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer transition-colors">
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
                          placeholder="https://example.com/foto-kegiatan.jpg"
                          className="w-full px-3 py-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl outline-none focus:bg-white focus:border-teal-500"
                        />
                        <p className="text-[11px] text-slate-500 mt-1">
                          Gunakan tautan gambar HTTPS yang dapat diakses publik.
                        </p>
                      </div>
                    )}
                  </div>

                  {/* Optional SEO Section */}
                  <div className="bg-white border border-slate-200/80 rounded-2xl overflow-hidden">
                    <button
                      type="button"
                      onClick={() => setShowSeoFields((v) => !v)}
                      className="w-full px-4 py-3 flex items-center justify-between text-xs font-bold text-slate-800 hover:bg-slate-50 cursor-pointer"
                    >
                      <span>Pengaturan SEO (Opsional)</span>
                      {showSeoFields ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
                    </button>
                    {showSeoFields && (
                      <div className="px-4 pb-4 pt-1 space-y-3 border-t border-slate-100">
                        <div>
                          <label className="text-xs font-semibold text-slate-700 block mb-1">Meta Title</label>
                          <input
                            type="text"
                            value={formData.meta_title}
                            onChange={(e) => setFormData((p) => ({ ...p, meta_title: e.target.value }))}
                            placeholder="Default mengikuti judul berita"
                            className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl outline-none focus:bg-white focus:border-teal-500"
                          />
                        </div>
                        <div>
                          <label className="text-xs font-semibold text-slate-700 block mb-1">Meta Description</label>
                          <textarea
                            rows={2}
                            value={formData.meta_description}
                            onChange={(e) => setFormData((p) => ({ ...p, meta_description: e.target.value }))}
                            placeholder="Default mengikuti cuplikan berita"
                            className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl outline-none focus:bg-white focus:border-teal-500 resize-none"
                          />
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Status Pengiriman Box */}
                  <div className="bg-slate-50 border border-slate-200/80 rounded-2xl p-4 space-y-2">
                    <p className="text-xs font-bold text-slate-800">Status Pengiriman</p>
                    <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-indigo-50 text-indigo-700 border border-indigo-200 text-xs font-bold">
                      <Clock size={13} />
                      <span>Menunggu Review Admin</span>
                    </div>
                    <p className="text-[11px] text-slate-500 leading-relaxed">
                      Berita hanya dapat dipublikasikan oleh Admin setelah proses verifikasi selesai.
                    </p>
                  </div>
                </div>
              </div>
            </form>
          )}
        </div>

        {/* Sticky Modal Footer for Form Tab */}
        {modalTab === 'form' && !submittedArticle && (
          <div className="px-5 sm:px-6 py-3.5 bg-white border-t border-slate-200 flex flex-wrap items-center justify-between gap-2.5 shrink-0">
            <button
              type="button"
              onClick={handleClose}
              disabled={isSubmitting || uploadingThumb}
              className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-semibold cursor-pointer disabled:opacity-50"
            >
              Batal
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowPreview(true)}
                className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Eye size={14} />
                <span>Pratinjau</span>
              </button>
              <button
                type="submit"
                form="kwarda-submit-article-form"
                disabled={isSubmitting || uploadingThumb}
                className="px-5 py-2.5 bg-gradient-to-r from-emerald-600 via-teal-600 to-sky-600 hover:from-emerald-700 hover:to-sky-700 disabled:opacity-50 text-white rounded-xl text-xs font-bold shadow-sm inline-flex items-center gap-2 cursor-pointer"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 size={15} className="animate-spin" />
                    <span>Mengirim ke Admin...</span>
                  </>
                ) : (
                  <>
                    <Send size={15} />
                    <span>Kirim Berita untuk Review Admin</span>
                  </>
                )}
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Live Preview Overlay inside Modal */}
      {showPreview && (
        <div
          className="fixed inset-0 z-[90] bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6 overflow-y-auto"
          onClick={() => setShowPreview(false)}
        >
          <div
            className="bg-white rounded-3xl border border-slate-200 shadow-2xl max-w-3xl w-full max-h-[88vh] flex flex-col overflow-hidden my-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50 shrink-0">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-700">
                <FileText size={15} className="text-teal-700" />
                <span>Pratinjau Berita Kiriman</span>
              </div>
              <button
                type="button"
                onClick={() => setShowPreview(false)}
                className="p-1.5 text-slate-500 hover:text-slate-900 rounded-lg cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <div className="p-5 sm:p-8 overflow-y-auto flex-1 space-y-5">
              <div className="space-y-2.5">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-indigo-50 text-indigo-700 border border-indigo-200 text-[11px] font-bold">
                  {orgPrefix} · {senderName}
                </span>
                <h1 className="font-display font-bold text-2xl sm:text-3xl text-slate-900 leading-tight">
                  {formData.judul.trim() || 'Pratinjau Judul Berita'}
                </h1>
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 tabular-nums">
                  <span className="inline-flex items-center gap-1">
                    <Calendar size={13} />
                    {formatArticleDate(new Date().toISOString())}
                  </span>
                </div>
              </div>

              <div className="aspect-[16/9] w-full rounded-2xl overflow-hidden bg-slate-100 border border-slate-200">
                <img
                  key={resolvedThumb || DEFAULT_ARTICLE_THUMBNAIL}
                  src={resolvedThumb || DEFAULT_ARTICLE_THUMBNAIL}
                  alt={formData.judul || 'Thumbnail berita'}
                  referrerPolicy="no-referrer"
                  onError={(e) => applyArticleThumbnailFallback(e.currentTarget)}
                  className="w-full h-full object-cover"
                />
              </div>

              <div
                className="article-prose"
                dangerouslySetInnerHTML={{
                  __html: sanitizeArticleHtml(formData.isi_artikel) || '<p>Belum ada isi berita.</p>'
                }}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
