import React, { useEffect, useState, useMemo, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'motion/react';
import {
  Play,
  ArrowLeft,
  Youtube,
  Search,
  X,
  Video,
  RefreshCw,
  Plus,
  Pencil,
  Trash2,
  Save,
  Loader2,
  CheckCircle2,
  AlertCircle
} from 'lucide-react';
import { sheetsService, clearSheetsCache } from '../services/sheetsService';
import { extractYoutubeId } from '../utils/activityUtils';
import { useAuthStore } from '../store/useAuthStore';
import { isAdminPortalUser } from '../utils/authRoles';

interface UnifiedVideoItem {
  id: string;
  title: string;
  url: string;
  videoId: string;
  category?: string;
  source?: 'galeri' | 'kegiatan' | 'pelatihan';
  date?: string;
  description?: string;
}

export default function GalleryPage() {
  const navigate = useNavigate();
  const { user } = useAuthStore();
  const isAdmin = isAdminPortalUser(user);

  const [videoList, setVideoList] = useState<UnifiedVideoItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [activeVideoId, setActiveVideoId] = useState<string | null>(null);
  const [activeVideoTitle, setActiveVideoTitle] = useState<string>('');
  const [isRefreshing, setIsRefreshing] = useState(false);

  // Admin Edit / Add Video Modal State
  const [isVideoModalOpen, setIsVideoModalOpen] = useState(false);
  const [editingVideo, setEditingVideo] = useState<UnifiedVideoItem | null>(null);
  const [isSavingVideo, setIsSavingVideo] = useState(false);
  const [saveFeedback, setSaveFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [videoFormData, setVideoFormData] = useState({
    id: '',
    title: '',
    url: '',
    category: 'Galeri HW',
    date: '',
    description: ''
  });

  const fetchAllVideos = useCallback(async (forceFresh = false) => {
    try {
      if (forceFresh) {
        clearSheetsCache('contents');
        clearSheetsCache('galeri');
        clearSheetsCache('activities');
      }
      const videos = await sheetsService.getGalleryVideos();
      if (Array.isArray(videos)) {
        setVideoList(videos);
      }
    } catch (e) {
      console.warn('Error loading gallery videos:', e);
    } finally {
      setLoading(false);
      setIsRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchAllVideos();

    const unsubContents = sheetsService.subscribeToContents(() => {
      fetchAllVideos();
    });

    const unsubActivities = sheetsService.subscribeToActivities(() => {
      fetchAllVideos();
    });

    const handleUpdate = () => {
      fetchAllVideos();
    };
    window.addEventListener('hw_contents_updated', handleUpdate);
    window.addEventListener('contents_updated', handleUpdate);
    window.addEventListener('storage', handleUpdate);

    return () => {
      unsubContents();
      unsubActivities();
      window.removeEventListener('hw_contents_updated', handleUpdate);
      window.removeEventListener('contents_updated', handleUpdate);
      window.removeEventListener('storage', handleUpdate);
    };
  }, [fetchAllVideos]);

  const handleRefresh = async () => {
    setIsRefreshing(true);
    await fetchAllVideos(true);
  };

  const handleOpenVideoModal = (item?: UnifiedVideoItem) => {
    setSaveFeedback(null);
    if (item) {
      setEditingVideo(item);
      setVideoFormData({
        id: item.id || `galeri-${Date.now()}`,
        title: item.title || '',
        url: item.url || (item.videoId ? `https://www.youtube.com/watch?v=${item.videoId}` : ''),
        category: item.category || 'Galeri HW',
        date: item.date || new Date().toISOString().split('T')[0],
        description: item.description || ''
      });
    } else {
      setEditingVideo(null);
      setVideoFormData({
        id: `galeri-${Date.now()}`,
        title: '',
        url: '',
        category: 'Galeri HW',
        date: new Date().toISOString().split('T')[0],
        description: ''
      });
    }
    setIsVideoModalOpen(true);
  };

  const handleSaveVideo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!videoFormData.title.trim()) {
      setSaveFeedback({ type: 'error', message: 'Judul video wajib diisi.' });
      return;
    }
    if (!videoFormData.url.trim()) {
      setSaveFeedback({ type: 'error', message: 'Link YouTube / Video wajib diisi.' });
      return;
    }

    setIsSavingVideo(true);
    setSaveFeedback(null);
    try {
      const targetId = videoFormData.id || editingVideo?.id || `galeri-${Date.now()}`;
      const cleanUrl = videoFormData.url.trim();
      const cleanTitle = videoFormData.title.trim();
      const cleanCategory = videoFormData.category.trim() || 'Galeri HW';
      const cleanDate = videoFormData.date.trim() || new Date().toISOString().split('T')[0];
      const cleanDesc = videoFormData.description.trim();

      const res = await sheetsService.saveGaleriItem({
        id: targetId,
        section: 'galeri',
        type: 'list',
        field1: cleanUrl,
        field2: cleanTitle,
        field3: cleanCategory,
        field4: cleanDate,
        field5: cleanDesc,
        url: cleanUrl,
        videoUrl: cleanUrl,
        title: cleanTitle,
        judul: cleanTitle,
        category: cleanCategory,
        kategori: cleanCategory,
        date: cleanDate,
        description: cleanDesc,
        deskripsi: cleanDesc,
        previousTitle: editingVideo?.title || '',
        previousUrl: editingVideo?.url || ''
      });

      await fetchAllVideos(false);
      setSaveFeedback({
        type: 'success',
        message: res.spreadsheetSynced
          ? 'Video galeri berhasil disimpan & disinkronkan ke Spreadsheet!'
          : 'Video galeri berhasil disimpan!'
      });
      setTimeout(() => {
        setIsVideoModalOpen(false);
        setEditingVideo(null);
      }, 900);
    } catch (err: any) {
      setSaveFeedback({
        type: 'error',
        message: err?.message || 'Gagal menyimpan video galeri.'
      });
    } finally {
      setIsSavingVideo(false);
    }
  };

  const handleDeleteVideo = async (item: UnifiedVideoItem) => {
    if (!window.confirm(`Apakah Anda yakin ingin menghapus video "${item.title}" dari galeri?`)) return;
    try {
      setVideoList((prev) => prev.filter((v) => String(v.id) !== String(item.id)));
      await sheetsService.deleteGaleriItem(String(item.id), {
        title: item.title,
        url: item.url
      });
      await fetchAllVideos(false);
    } catch (err) {
      console.warn('Error deleting gallery video:', err);
    }
  };

  // Derive categories
  const categories = useMemo(() => {
    const set = new Set<string>();
    videoList.forEach((v) => {
      if (v.category && v.category.trim()) {
        set.add(v.category.trim());
      }
    });
    return ['all', ...Array.from(set)];
  }, [videoList]);

  // Filter videos
  const filteredVideos = useMemo(() => {
    return videoList.filter((item) => {
      const matchesSearch =
        (item.title || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
        (item.category || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
        (item.description || '').toLowerCase().includes(searchQuery.toLowerCase());

      const matchesCategory =
        selectedCategory === 'all' ||
        (item.category || '').toLowerCase() === selectedCategory.toLowerCase();

      return matchesSearch && matchesCategory;
    });
  }, [videoList, searchQuery, selectedCategory]);

  return (
    <div className="space-y-6 pb-8">
      {/* Executive Header & Filter Card (Wide Layout like Beranda) */}
      <section className="bg-white rounded-3xl border border-slate-200/80 p-5 sm:p-7 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start sm:items-center gap-3.5 min-w-0">
            <button
              id="btn-back-gallery"
              type="button"
              onClick={() => navigate('/')}
              className="min-h-[44px] min-w-[44px] bg-slate-100 hover:bg-emerald-50 hover:text-emerald-700 rounded-xl text-slate-600 transition-colors flex items-center justify-center cursor-pointer shrink-0"
              title="Kembali ke Beranda"
            >
              <ArrowLeft size={18} />
            </button>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                <h1 className="text-xl sm:text-2xl font-display font-bold text-slate-900 tracking-tight">
                  Galeri Video
                </h1>
                <span className="text-xs font-semibold text-emerald-700 tabular-nums">
                  · {videoList.length} Video
                </span>
              </div>
              <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
                Dokumentasi resmi, mars, pelatihan, dan kegiatan Gerakan Kepanduan Hizbul Wathan
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 self-start sm:self-auto shrink-0">
            {isAdmin && (
              <button
                id="btn-add-gallery-video"
                type="button"
                onClick={() => handleOpenVideoModal()}
                className="min-h-[44px] px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                title="Tambah Video Baru ke Galeri"
              >
                <Plus size={16} />
                <span>Tambah Video</span>
              </button>
            )}
            <button
              id="btn-refresh-gallery"
              type="button"
              onClick={handleRefresh}
              disabled={isRefreshing}
              className="min-h-[44px] px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl transition-colors disabled:opacity-50 cursor-pointer flex items-center gap-1.5 text-xs font-medium whitespace-nowrap"
              title="Segarkan Data Video"
            >
              <RefreshCw size={15} className={isRefreshing ? 'animate-spin text-emerald-700' : ''} />
              <span>Segarkan</span>
            </button>
          </div>
        </div>

        {/* Search Input */}
        <div className="relative">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" size={17} />
          <input
            id="input-search-gallery"
            type="text"
            placeholder="Cari judul video, kategori, atau deskripsi..."
            value={searchQuery || ''}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full bg-slate-50 border border-slate-200 focus:ring-2 focus:ring-emerald-600/15 focus:border-emerald-600 focus:bg-white rounded-xl py-3 pl-10 pr-10 text-sm text-slate-900 transition-all placeholder:text-slate-400 outline-none"
          />
          {searchQuery && (
            <button
              id="btn-clear-search-gallery"
              type="button"
              onClick={() => setSearchQuery('')}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-emerald-700 p-1 rounded-lg transition-colors cursor-pointer"
              aria-label="Hapus pencarian"
            >
              <X size={16} />
            </button>
          )}
        </div>

        {/* Category Filter Tabs */}
        {categories.length > 2 && (
          <div className="flex items-center gap-1.5 p-1 bg-slate-100 rounded-xl overflow-x-auto no-scrollbar">
            {categories.map((cat) => (
              <button
                key={`cat-${cat}`}
                id={`btn-cat-${cat}`}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={`px-3.5 py-2 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  selectedCategory === cat
                    ? 'bg-white text-slate-900 font-semibold shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {cat === 'all' ? 'Semua Video' : cat}
              </button>
            ))}
          </div>
        )}
      </section>

      {/* Summary Row */}
      {!loading && videoList.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 px-1">
          <p className="text-xs sm:text-sm text-slate-600">
            Menampilkan <strong className="text-slate-900 font-semibold tabular-nums">{filteredVideos.length}</strong> video
            {selectedCategory !== 'all' ? ` dalam kategori ${selectedCategory}` : ''}
            {searchQuery ? ` untuk "${searchQuery}"` : ''}
          </p>
          <span className="text-xs text-slate-400 hidden sm:inline">
            Sumber data: Galeri Video Dasbor Admin &amp; Spreadsheet
          </span>
        </div>
      )}

      {/* Wide Responsive Multi-Column Video Grid */}
      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {[1, 2, 3, 4, 5, 6].map((n) => (
            <div key={`skeleton-${n}`} className="bg-white rounded-2xl p-4 border border-slate-200/80 animate-pulse space-y-3">
              <div className="w-full aspect-video bg-slate-200 rounded-xl" />
              <div className="h-4 bg-slate-200 rounded w-3/4" />
              <div className="h-3 bg-slate-100 rounded w-1/2" />
            </div>
          ))}
        </div>
      ) : filteredVideos.length === 0 ? (
        <div className="bg-white rounded-3xl p-10 text-center border border-slate-200/80 space-y-3">
          <div className="w-14 h-14 bg-emerald-50 text-emerald-700 rounded-2xl flex items-center justify-center mx-auto">
            <Video size={26} />
          </div>
          <div>
            <h4 className="text-base font-display font-bold text-slate-900">
              {searchQuery ? 'Video Tidak Ditemukan' : 'Belum Ada Video'}
            </h4>
            <p className="text-xs sm:text-sm text-slate-500 mt-1 max-w-md mx-auto">
              {searchQuery
                ? `Tidak ada video yang cocok dengan kata kunci "${searchQuery}".`
                : 'Video galeri dapat ditambahkan melalui tombol Tambah Video atau menu Konten → Galeri Video di Dasbor Admin.'}
            </p>
          </div>
          {(searchQuery || selectedCategory !== 'all') && (
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setSelectedCategory('all');
              }}
              className="px-4 py-2.5 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold rounded-xl transition-colors cursor-pointer"
            >
              Reset Filter
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredVideos.map((item, index) => {
            const vId = item.videoId || extractYoutubeId(item.url);
            const thumbnail = vId ? `https://img.youtube.com/vi/${vId}/hqdefault.jpg` : '';

            return (
              <article
                key={`gallery-${item.id}-${index}`}
                className="bg-white rounded-2xl overflow-hidden border border-slate-200/80 hover:border-emerald-300 hover:shadow-sm group flex flex-col justify-between transition-all duration-150"
              >
                <div>
                  <button
                    id={`btn-play-video-${item.id}`}
                    type="button"
                    onClick={() => {
                      if (vId) {
                        setActiveVideoId(vId);
                        setActiveVideoTitle(item.title);
                      } else if (item.url) {
                        window.open(item.url, '_blank', 'noopener,noreferrer');
                      }
                    }}
                    className="relative aspect-video w-full bg-slate-900 overflow-hidden cursor-pointer block text-left"
                  >
                    {thumbnail ? (
                      <img
                        src={thumbnail}
                        alt={item.title}
                        loading="lazy"
                        decoding="async"
                        referrerPolicy="no-referrer"
                        onError={(e) => {
                          if (vId && e.currentTarget.src.includes('hqdefault.jpg')) {
                            e.currentTarget.src = `https://img.youtube.com/vi/${vId}/mqdefault.jpg`;
                          } else {
                            e.currentTarget.style.display = 'none';
                          }
                        }}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      />
                    ) : (
                      <div className="w-full h-full bg-gradient-to-br from-emerald-900 to-slate-900 flex items-center justify-center">
                        <Video size={32} className="text-emerald-300/80" />
                      </div>
                    )}
                    <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-black/15 to-transparent flex items-center justify-center">
                      <div className="w-12 h-12 bg-white/95 group-hover:bg-white rounded-full flex items-center justify-center text-slate-900 shadow-lg group-hover:scale-105 transition-transform">
                        <Play fill="currentColor" size={18} className="ml-0.5" />
                      </div>
                    </div>
                  </button>

                  <div className="p-4 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500 min-w-0">
                        <span className="font-medium text-emerald-700 truncate">{item.category || 'Galeri HW'}</span>
                        {item.source === 'kegiatan' && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>Dokumentasi Kegiatan</span>
                          </>
                        )}
                      </div>
                      {isAdmin && item.source !== 'kegiatan' && (
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleOpenVideoModal(item)}
                            className="p-1.5 text-slate-400 hover:text-emerald-700 hover:bg-emerald-50 rounded-lg transition-colors cursor-pointer"
                            title="Edit Video Galeri"
                          >
                            <Pencil size={13} />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteVideo(item)}
                            className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                            title="Hapus Video Galeri"
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      )}
                    </div>

                    <h3 className="font-display font-bold text-slate-900 text-sm sm:text-base line-clamp-2 leading-snug group-hover:text-emerald-800 transition-colors">
                      {item.title}
                    </h3>

                    {item.description && (
                      <p className="text-xs text-slate-500 line-clamp-2 leading-relaxed">
                        {item.description}
                      </p>
                    )}
                  </div>
                </div>

                <div className="px-4 pb-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
                  <span className="inline-flex items-center gap-1.5 text-rose-600 font-medium">
                    <Youtube size={14} /> YouTube
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      if (vId) {
                        setActiveVideoId(vId);
                        setActiveVideoTitle(item.title);
                      } else if (item.url) {
                        window.open(item.url, '_blank', 'noopener,noreferrer');
                      }
                    }}
                    className="text-emerald-700 hover:text-emerald-800 font-semibold hover:underline inline-flex items-center gap-1 cursor-pointer"
                  >
                    <span>Putar Video</span>
                    <Play size={11} className="fill-current" />
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Video Modal Overlay */}
      <AnimatePresence>
        {activeVideoId && (
          <div className="fixed inset-0 bg-black/90 backdrop-blur-md z-50 flex items-center justify-center p-3 sm:p-6">
            <div className="relative w-full max-w-4xl flex flex-col gap-3">
              <div className="flex items-center justify-between text-white gap-3">
                <h3 className="text-xs sm:text-sm font-semibold truncate">{activeVideoTitle || 'Pemutar Video'}</h3>
                <button
                  id="btn-close-video-modal"
                  type="button"
                  onClick={() => {
                    setActiveVideoId(null);
                    setActiveVideoTitle('');
                  }}
                  className="bg-white/10 hover:bg-white/20 text-white px-3.5 py-2 rounded-xl text-xs font-semibold border border-white/10 transition-colors flex items-center gap-1.5 cursor-pointer shrink-0"
                >
                  <span>Tutup</span>
                  <X size={14} />
                </button>
              </div>

              <motion.div
                initial={{ opacity: 0, scale: 0.96 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.96 }}
                className="w-full aspect-video bg-black rounded-2xl overflow-hidden shadow-2xl relative border border-slate-800"
              >
                <iframe
                  width="100%"
                  height="100%"
                  src={`https://www.youtube.com/embed/${activeVideoId}?autoplay=1&rel=0`}
                  title={activeVideoTitle || 'YouTube video player'}
                  frameBorder="0"
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                  allowFullScreen
                  className="w-full h-full"
                />
              </motion.div>
            </div>
          </div>
        )}
      </AnimatePresence>

      {/* Admin Add/Edit Gallery Video Modal */}
      <AnimatePresence>
        {isVideoModalOpen && (
          <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
            <motion.form
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.96 }}
              onSubmit={handleSaveVideo}
              className="bg-white rounded-3xl max-w-lg w-full p-5 sm:p-6 shadow-2xl border border-slate-200 space-y-4 my-auto"
            >
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <h3 className="text-base font-display font-bold text-slate-900 flex items-center gap-2">
                  <Video size={18} className="text-emerald-700" />
                  {editingVideo ? 'Edit Video Galeri' : 'Tambah Video Galeri'}
                </h3>
                <button
                  type="button"
                  onClick={() => setIsVideoModalOpen(false)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  <X size={18} />
                </button>
              </div>

              {saveFeedback && (
                <div
                  className={`p-3 rounded-xl text-xs font-semibold flex items-center gap-2 ${
                    saveFeedback.type === 'success'
                      ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                      : 'bg-rose-50 text-rose-800 border border-rose-200'
                  }`}
                >
                  {saveFeedback.type === 'success' ? <CheckCircle2 size={15} /> : <AlertCircle size={15} />}
                  <span>{saveFeedback.message}</span>
                </div>
              )}

              <div className="space-y-3">
                <div>
                  <label className="text-xs font-bold text-slate-700 block mb-1">Judul Video *</label>
                  <input
                    type="text"
                    required
                    value={videoFormData.title}
                    onChange={(e) => setVideoFormData((prev) => ({ ...prev, title: e.target.value }))}
                    placeholder="Contoh: Dokumentasi Jaya Melati 1 HW Jateng"
                    className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600"
                  />
                </div>

                <div>
                  <label className="text-xs font-bold text-slate-700 block mb-1">Link Video YouTube *</label>
                  <input
                    type="text"
                    required
                    value={videoFormData.url}
                    onChange={(e) => setVideoFormData((prev) => ({ ...prev, url: e.target.value }))}
                    placeholder="https://www.youtube.com/watch?v=..."
                    className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs font-bold text-slate-700 block mb-1">Kategori Video</label>
                    <input
                      type="text"
                      value={videoFormData.category}
                      onChange={(e) => setVideoFormData((prev) => ({ ...prev, category: e.target.value }))}
                      placeholder="Galeri HW / Pelatihan / Kegiatan"
                      className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-bold text-slate-700 block mb-1">Tanggal</label>
                    <input
                      type="text"
                      value={videoFormData.date}
                      onChange={(e) => setVideoFormData((prev) => ({ ...prev, date: e.target.value }))}
                      placeholder="2026-08-22"
                      className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600"
                    />
                  </div>
                </div>

                <div>
                  <label className="text-xs font-bold text-slate-700 block mb-1">Deskripsi Singkat</label>
                  <textarea
                    rows={3}
                    value={videoFormData.description}
                    onChange={(e) => setVideoFormData((prev) => ({ ...prev, description: e.target.value }))}
                    placeholder="Keterangan singkat mengenai video ini..."
                    className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsVideoModalOpen(false)}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isSavingVideo}
                  className="px-5 py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                >
                  {isSavingVideo ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
                  <span>{isSavingVideo ? 'Menyimpan...' : 'Simpan & Sinkronkan'}</span>
                </button>
              </div>
            </motion.form>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
