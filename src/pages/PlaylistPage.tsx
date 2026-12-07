import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import {
  Play,
  Pause,
  Square,
  SkipForward,
  SkipBack,
  Volume2,
  VolumeX,
  Music,
  ArrowLeft,
  Search,
  RefreshCw,
  X,
  Repeat,
  Repeat1,
  Shuffle,
  Download,
  Share2,
  FileText,
  Sparkles,
  Check,
  Disc,
  Radio,
  Edit2,
  Plus,
  Trash2,
  Save,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Database,
  HardDrive,
  User,
  Mic
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { useNavigate } from 'react-router-dom';
import { sheetsService } from '../services/sheetsService';
import { useAuthStore } from '../store/useAuthStore';
import {
  formatAudioUrl,
  isGoogleDriveUrl,
  extractGoogleDriveFileId,
  getGoogleDriveAudioCandidates,
  getGoogleDriveWebUrl,
  getAudioDownloadUrl
} from '../utils/audioUtils';
import { resolveTrackMetadata } from '../data/playlistCatalog';
import { copyToClipboard } from '../lib/utils';

const isPlaylistSectionName = (s?: string) =>
  ['playlist', 'lagu', 'musik', 'audio', 'songs', 'song', 'music', 'mars', 'daftarlagu', 'dataplaylist'].includes(
    (s || '').trim().toLowerCase()
  );

const getDeletedContentIds = (): string[] => {
  try {
    const s = localStorage.getItem('hw_settings');
    if (s) {
      const parsedS = JSON.parse(s);
      if (Array.isArray(parsedS.deletedContentIds)) {
        return parsedS.deletedContentIds.map((x: any) => String(x));
      }
    }
  } catch {}
  return [];
};

const mergeNonEmptyFields = (existing: any, incoming: any) => {
  const result: any = { ...(existing || {}) };
  if (!incoming) return result;
  Object.entries(incoming).forEach(([k, v]) => {
    if (v !== undefined && v !== null && String(v).trim() !== '') {
      result[k] = v;
    }
  });
  return result;
};

export const PlaylistPage: React.FC = () => {
  const navigate = useNavigate();
  const { user } = useAuthStore();
  const isAdmin = Boolean(user) && (user?.role === 'admin' || user?.role === 'superadmin');

  // Normalize playlist data strictly matching Admin Dashboard (no ghost/mock overrides)
  const sanitizeList = useCallback((list: any[]) => {
    const deletedIds = getDeletedContentIds();
    const seenKeys = new Set<string>();

    return (list || [])
      .filter((item: any) => {
        if (!item) return false;
        const itemId = String(item.id || '');
        if (itemId && deletedIds.includes(itemId)) return false;

        const explicitTitle = (item.field2 || item.judul || item.title || '').toString().trim();
        const meta = resolveTrackMetadata(item);
        const title = explicitTitle || meta.title || '';
        if (!title || title.toLowerCase() === 'judul lagu' || title === '-') return false;

        const normTitleKey = title.toLowerCase().replace(/[^a-z0-9]/g, '');
        const dedupKey = itemId || normTitleKey;
        if (seenKeys.has(dedupKey)) return false;
        seenKeys.add(dedupKey);
        return true;
      })
      .map((item) => {
        const meta = resolveTrackMetadata(item);
        const explicitTitle = (item.field2 || item.judul || item.title || '').toString().trim();
        const title = explicitTitle || meta.title;
        const audio = (item.field1 || item.audioUrl || item.audiourl || meta.audioUrl || '').toString().trim();
        const creator =
          (item.field3 || item.pencipta || item.creator || (meta.creator !== 'Pandu Hizbul Wathan' ? meta.creator : '') || '')
            .toString()
            .trim() || 'Pandu Hizbul Wathan';
        const vocalist =
          (item.field4 || item.vokalis || item.vocalist || (meta.vocalist !== 'Paduan Suara HW' ? meta.vocalist : '') || '')
            .toString()
            .trim() || 'Paduan Suara HW';
        const lyrics =
          (item.field5 || item.lirik || item.lyrics || (meta.lyrics && !meta.lyrics.includes('Lirik lagu belum tersedia') ? meta.lyrics : '') || '')
            .toString()
            .trim();

        return {
          ...item,
          id: item.id || meta.id || `playlist-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
          field1: audio,
          field2: title,
          field3: creator,
          field4: vocalist,
          field5: lyrics,
          title,
          judul: title,
          creator,
          pencipta: creator,
          vocalist,
          vokalis: vocalist,
          audioUrl: audio,
          audiourl: audio,
          lyrics,
          lirik: lyrics,
          category: item.kategori || item.category || meta.category || 'Lagu Pandu HW',
          theme: meta.theme
        };
      });
  }, []);

  // Merge strictly from server (Spreadsheet) + local admin playlist storage (NO hardcoded DEFAULT_PLAYLIST_SONGS injection)
  const getMergedPlaylist = useCallback(
    (serverList: any[]) => {
      const deletedIds = getDeletedContentIds();

      let cachedContentsPl: any[] = [];
      try {
        const cStr = localStorage.getItem('contents');
        if (cStr) {
          const parsedC = JSON.parse(cStr);
          if (Array.isArray(parsedC)) {
            cachedContentsPl = parsedC.filter((c: any) => c && isPlaylistSectionName(c.section) && !deletedIds.includes(String(c.id)));
          }
        }
      } catch {}

      let localPl: any[] = [];
      try {
        const stored = localStorage.getItem('hw_playlist') || localStorage.getItem('playlist');
        if (stored) {
          const parsed = JSON.parse(stored);
          if (Array.isArray(parsed)) {
            localPl = parsed.filter((c: any) => c && !deletedIds.includes(String(c.id)));
          }
        }
      } catch {}

      const cleanServer = (serverList || []).filter((c) => c && !deletedIds.includes(String(c.id)));
      const sourceItems = cleanServer.length > 0 ? [...cleanServer, ...localPl] : [...cachedContentsPl, ...localPl];

      const trackMap = new Map<string, any>();

      sourceItems.forEach((item: any) => {
        if (!item) return;
        const title = (item.field2 || item.judul || item.title || '').toString().trim();
        if (!title || title.toLowerCase() === 'judul lagu' || title === '-') return;

        const titleKey = title.toLowerCase().replace(/[^a-z0-9]/g, '');
        const idKey = String(item.id || '').trim().toLowerCase();

        let matchedKey = '';
        if (idKey && trackMap.has(idKey)) {
          matchedKey = idKey;
        } else {
          for (const [k, v] of trackMap.entries()) {
            const vTitle = (v.field2 || v.judul || v.title || '').toString().trim().toLowerCase().replace(/[^a-z0-9]/g, '');
            const vId = String(v.id || '').trim().toLowerCase();
            if ((idKey && vId === idKey) || (titleKey && vTitle === titleKey)) {
              matchedKey = k;
              break;
            }
          }
        }

        if (matchedKey) {
          trackMap.set(matchedKey, mergeNonEmptyFields(trackMap.get(matchedKey), item));
        } else {
          trackMap.set(idKey || titleKey, item);
        }
      });

      return sanitizeList(Array.from(trackMap.values()));
    },
    [sanitizeList]
  );

  // Instant initial playlist strictly from Admin Dashboard / Spreadsheet local cache
  const [rawPlaylist, setRawPlaylist] = useState<any[]>(() => getMergedPlaylist([]));
  const [loading, setLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');

  // Player state
  const [currentTrackIndex, setCurrentTrackIndex] = useState<number | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(1);
  const [isMuted, setIsMuted] = useState(false);
  const [loopMode, setLoopMode] = useState<'off' | 'one' | 'all'>('all');
  const [isShuffle, setIsShuffle] = useState(false);
  const [isPlayerModalOpen, setIsPlayerModalOpen] = useState(false);

  // Modals & UI feedback
  const [selectedTrackForLyrics, setSelectedTrackForLyrics] = useState<any | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [copiedLyrics, setCopiedLyrics] = useState(false);

  // Edit / Add Song Modal State (for Admin)
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [editingTrack, setEditingTrack] = useState<any | null>(null);
  const [songFormData, setSongFormData] = useState({
    id: '',
    title: '',
    creator: '',
    vocalist: '',
    audioUrl: '',
    lyrics: ''
  });
  const [isSavingSong, setIsSavingSong] = useState(false);
  const [saveFeedback, setSaveFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // Audio Playback & Google Drive candidate state
  const [audioErrorNotice, setAudioErrorNotice] = useState<string | null>(null);
  const driveCandidatesRef = useRef<string[]>([]);
  const driveCandidateIndexRef = useRef<number>(0);

  // Modal Audio Preview State
  const [isPreviewPlaying, setIsPreviewPlaying] = useState(false);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const previewAudioRef = useRef<HTMLAudioElement | null>(null);

  const audioRef = useRef<HTMLAudioElement | null>(null);

  // Fetch playlist data from Spreadsheet
  const fetchPlaylist = useCallback(async () => {
    try {
      const data = await sheetsService.getContents('playlist');
      setRawPlaylist(getMergedPlaylist(Array.isArray(data) ? data : []));
    } catch (error) {
      console.error('Error fetching playlist:', error);
      setRawPlaylist(getMergedPlaylist([]));
    } finally {
      setLoading(false);
    }
  }, [getMergedPlaylist]);

  useEffect(() => {
    const unsub = sheetsService.subscribeToContents((contents: any[]) => {
      const pl = (contents || []).filter((c: any) => isPlaylistSectionName(c?.section));
      setRawPlaylist(getMergedPlaylist(pl));
      setLoading(false);
    });

    const handleCustomUpdate = () => {
      fetchPlaylist();
    };
    window.addEventListener('hw_contents_updated', handleCustomUpdate);
    window.addEventListener('contents_updated', handleCustomUpdate);
    window.addEventListener('storage', handleCustomUpdate);

    fetchPlaylist();

    return () => {
      if (unsub) unsub();
      window.removeEventListener('hw_contents_updated', handleCustomUpdate);
      window.removeEventListener('contents_updated', handleCustomUpdate);
      window.removeEventListener('storage', handleCustomUpdate);
    };
  }, [fetchPlaylist, getMergedPlaylist]);

  // Normalized tracks preserving Admin input
  const tracks = useMemo(() => {
    return sanitizeList(rawPlaylist).map((t, idx) => {
      const meta = resolveTrackMetadata(t);
      return {
        ...meta,
        ...t,
        title: t.title || meta.title,
        creator: t.creator || meta.creator,
        vocalist: t.vocalist || meta.vocalist,
        lyrics: t.lyrics || meta.lyrics,
        audioUrl: t.audioUrl || meta.audioUrl,
        category: t.category || meta.category,
        theme: t.theme || meta.theme,
        index: idx
      };
    });
  }, [rawPlaylist, sanitizeList]);

  // Available categories
  const categories = useMemo(() => {
    const set = new Set<string>();
    tracks.forEach((t) => {
      if (t.category && String(t.category).trim()) {
        set.add(String(t.category).trim());
      }
    });
    return ['all', ...Array.from(set)];
  }, [tracks]);

  // Filtered tracks based on search & category
  const filteredTracks = useMemo(() => {
    const q = (searchQuery || '').toLowerCase().trim();
    return tracks.filter((track) => {
      const matchesCat =
        selectedCategory === 'all' ||
        String(track.category || '').toLowerCase() === selectedCategory.toLowerCase();
      if (!matchesCat) return false;
      if (!q) return true;
      return (
        track.title.toLowerCase().includes(q) ||
        track.creator.toLowerCase().includes(q) ||
        (track.vocalist && track.vocalist.toLowerCase().includes(q)) ||
        track.lyrics.toLowerCase().includes(q)
      );
    });
  }, [tracks, searchQuery, selectedCategory]);

  const currentTrack = useMemo(() => {
    if (currentTrackIndex === null || !tracks[currentTrackIndex]) return null;
    return tracks[currentTrackIndex];
  }, [currentTrackIndex, tracks]);

  // Format time utility
  const formatTime = (seconds: number) => {
    if (isNaN(seconds) || seconds < 0) return '0:00';
    const m = Math.floor(seconds / 60);
    const s = Math.floor(seconds % 60);
    return `${m}:${s < 10 ? '0' : ''}${s}`;
  };

  // Play / Pause track
  const handlePlayTrack = (trackIndex: number, openModal: boolean = true) => {
    if (currentTrackIndex === trackIndex) {
      if (isPlaying) {
        audioRef.current?.pause();
        setIsPlaying(false);
      } else {
        audioRef.current
          ?.play()
          .then(() => {
            setIsPlaying(true);
          })
          .catch((err) => {
            console.warn('Play error:', err);
            setIsPlaying(false);
          });
      }
    } else {
      setCurrentTrackIndex(trackIndex);
      setIsPlaying(true);
    }
    if (openModal) {
      setIsPlayerModalOpen(true);
    }
  };

  // Stop track completely
  const handleStopTrack = () => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
    setIsPlaying(false);
    setCurrentTime(0);
  };

  // Close player modal completely
  const handleClosePlayerModal = (stopAudio: boolean = false) => {
    if (stopAudio && audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      setIsPlaying(false);
      setCurrentTime(0);
    }
    setIsPlayerModalOpen(false);
  };

  // Audio source change listener with Google Drive candidates support
  useEffect(() => {
    if (currentTrackIndex !== null && audioRef.current && tracks[currentTrackIndex]) {
      const track = tracks[currentTrackIndex];
      setAudioErrorNotice(null);

      const isDrive = isGoogleDriveUrl(track.audioUrl);
      const candidates = isDrive
        ? getGoogleDriveAudioCandidates(track.audioUrl)
        : [formatAudioUrl(track.audioUrl, track.raw?.updatedAt || track.id)];

      driveCandidatesRef.current = candidates;
      driveCandidateIndexRef.current = 0;

      const initialUrl = candidates[0];
      audioRef.current.src = initialUrl;
      audioRef.current.load();

      const playPromise = audioRef.current.play();
      if (playPromise !== undefined) {
        playPromise
          .then(() => {
            setIsPlaying(true);
            setAudioErrorNotice(null);
          })
          .catch((err) => {
            console.warn('Playback initiation notice:', err);
          });
      }
    }
  }, [currentTrackIndex, tracks]);

  // Handle stream error with automated candidate cycling for Google Drive
  const handleAudioError = () => {
    const candidates = driveCandidatesRef.current;
    const nextIdx = driveCandidateIndexRef.current + 1;

    if (candidates && nextIdx < candidates.length && audioRef.current) {
      driveCandidateIndexRef.current = nextIdx;
      const fallbackUrl = candidates[nextIdx];
      audioRef.current.src = fallbackUrl;
      audioRef.current.load();
      audioRef.current.play().then(() => {
        setIsPlaying(true);
        setAudioErrorNotice(null);
      }).catch(() => {});
      return;
    }

    setIsPlaying(false);
    if (currentTrack && isGoogleDriveUrl(currentTrack.audioUrl)) {
      setAudioErrorNotice(
        'Lagu Google Drive ini tidak dapat diputar. Pastikan opsi Berbagi di Google Drive diset ke "Siapa saja yang memiliki link" (Anyone with the link).'
      );
    } else {
      setAudioErrorNotice('File audio tidak dapat dimuat atau format tidak didukung.');
    }
  };

  // Play next track logic
  const handleNextTrack = useCallback(() => {
    if (tracks.length === 0) return;
    if (isShuffle) {
      const randomIndex = Math.floor(Math.random() * tracks.length);
      handlePlayTrack(randomIndex, isPlayerModalOpen);
      return;
    }
    const nextIndex = currentTrackIndex === null ? 0 : (currentTrackIndex + 1) % tracks.length;
    handlePlayTrack(nextIndex, isPlayerModalOpen);
  }, [tracks, currentTrackIndex, isShuffle, isPlayerModalOpen]);

  // Play previous track logic
  const handlePrevTrack = useCallback(() => {
    if (tracks.length === 0) return;
    const prevIndex = currentTrackIndex === null ? tracks.length - 1 : (currentTrackIndex - 1 + tracks.length) % tracks.length;
    handlePlayTrack(prevIndex, isPlayerModalOpen);
  }, [tracks, currentTrackIndex, isPlayerModalOpen]);

  // Handle track ending
  const handleAudioEnded = () => {
    if (loopMode === 'one') {
      if (audioRef.current) {
        audioRef.current.currentTime = 0;
        audioRef.current.play().catch((err) => {
          console.warn('Loop playback warning:', err);
        });
      }
    } else if (loopMode === 'all') {
      handleNextTrack();
    } else {
      setIsPlaying(false);
    }
  };

  // Seek bar change
  const handleSeek = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = parseFloat(e.target.value);
    setCurrentTime(val);
    if (audioRef.current) {
      audioRef.current.currentTime = val;
    }
  };

  // Volume change
  const handleVolumeChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = parseFloat(e.target.value);
    setVolume(val);
    if (audioRef.current) {
      audioRef.current.volume = val;
      if (val === 0) {
        setIsMuted(true);
      } else if (isMuted) {
        setIsMuted(false);
      }
    }
  };

  const toggleMute = () => {
    if (audioRef.current) {
      audioRef.current.muted = !isMuted;
      setIsMuted(!isMuted);
    }
  };

  const toggleLoopMode = () => {
    if (loopMode === 'off') setLoopMode('all');
    else if (loopMode === 'all') setLoopMode('one');
    else setLoopMode('off');
  };

  const handleCopyLink = async (track: any) => {
    const url = track.audioUrl || window.location.href;
    await copyToClipboard(url);
    setCopiedId(track.id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const handleCopyLyrics = async (lyricsText: string) => {
    await copyToClipboard(lyricsText);
    setCopiedLyrics(true);
    setTimeout(() => setCopiedLyrics(false), 2000);
  };

  const handleDownload = (track: any) => {
    const downloadUrl = getAudioDownloadUrl(track.audioUrl, track.title);
    if (!downloadUrl) return;
    const a = document.createElement('a');
    a.href = downloadUrl;
    a.download = `${track.title.replace(/[^a-zA-Z0-9_-]/g, '_')}.mp3`;
    a.target = '_blank';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const handleTogglePreviewAudio = () => {
    if (!songFormData.audioUrl.trim()) return;
    if (isPreviewPlaying) {
      if (previewAudioRef.current) {
        previewAudioRef.current.pause();
      }
      setIsPreviewPlaying(false);
    } else {
      const streamUrl = formatAudioUrl(songFormData.audioUrl.trim());
      setPreviewError(null);
      if (previewAudioRef.current) {
        previewAudioRef.current.src = streamUrl;
        previewAudioRef.current.load();
        previewAudioRef.current
          .play()
          .then(() => {
            setIsPreviewPlaying(true);
          })
          .catch((err) => {
            console.warn('Preview error:', err);
            setPreviewError('Gagal memutar audio preview. Pastikan link Google Drive diset publik ("Siapa saja yang memiliki link").');
            setIsPreviewPlaying(false);
          });
      }
    }
  };

  const handleOpenEditModal = (track?: any) => {
    setSaveFeedback(null);
    setPreviewError(null);
    if (previewAudioRef.current) {
      previewAudioRef.current.pause();
    }
    setIsPreviewPlaying(false);

    if (track) {
      setEditingTrack(track);
      setSongFormData({
        id: track.id || track.raw?.id || '',
        title: track.title || track.raw?.field2 || '',
        creator: track.creator || track.raw?.field3 || 'Pandu Hizbul Wathan',
        vocalist: track.vocalist || track.raw?.vokalis || track.raw?.vocalist || track.raw?.field4 || 'Paduan Suara HW',
        audioUrl: track.audioUrl || track.raw?.field1 || '',
        lyrics: track.lyrics && !track.lyrics.includes('Lirik lagu belum tersedia') ? track.lyrics : track.raw?.field5 || ''
      });
    } else {
      setEditingTrack(null);
      setSongFormData({
        id: `playlist-${Date.now()}`,
        title: '',
        creator: 'Pandu Hizbul Wathan',
        vocalist: 'Paduan Suara HW',
        audioUrl: '',
        lyrics: ''
      });
    }
    setIsEditModalOpen(true);
  };

  const handleSaveSong = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!songFormData.title.trim()) {
      setSaveFeedback({ type: 'error', message: 'Judul lagu wajib diisi!' });
      return;
    }
    if (!songFormData.audioUrl.trim()) {
      setSaveFeedback({ type: 'error', message: 'Link file audio (MP3/Drive URL) wajib diisi!' });
      return;
    }

    try {
      setIsSavingSong(true);
      setSaveFeedback(null);

      const targetId = songFormData.id || (editingTrack ? editingTrack.id : `playlist-${Date.now()}`);
      const vocalistVal = songFormData.vocalist.trim() || 'Paduan Suara HW';
      const creatorVal = songFormData.creator.trim() || 'Pandu Hizbul Wathan';
      const payload: any = {
        id: targetId,
        section: 'playlist',
        type: 'list',
        field1: songFormData.audioUrl.trim(),
        field2: songFormData.title.trim(),
        field3: creatorVal,
        field4: vocalistVal,
        field5: songFormData.lyrics.trim(),
        judul: songFormData.title.trim(),
        title: songFormData.title.trim(),
        pencipta: creatorVal,
        creator: creatorVal,
        vokalis: vocalistVal,
        vocalist: vocalistVal,
        audioUrl: songFormData.audioUrl.trim(),
        audiourl: songFormData.audioUrl.trim(),
        lirik: songFormData.lyrics.trim(),
        lyrics: songFormData.lyrics.trim()
      };

      const res = await sheetsService.savePlaylistItem(payload);

      setRawPlaylist((prev) => {
        const clean = prev.filter(
          (p) => String(p.id) !== String(targetId) && (p.field2 || p.judul || '').trim().toLowerCase() !== payload.field2.toLowerCase()
        );
        return [payload, ...clean];
      });

      if (selectedTrackForLyrics && (selectedTrackForLyrics.id === targetId || selectedTrackForLyrics.title === payload.title)) {
        setSelectedTrackForLyrics({
          ...selectedTrackForLyrics,
          title: payload.title,
          creator: payload.creator,
          vocalist: payload.vocalist,
          lyrics: payload.lyrics,
          audioUrl: payload.audioUrl
        });
      }

      setSaveFeedback({
        type: 'success',
        message: res.spreadsheetSynced
          ? 'Lirik dan lagu berhasil disimpan & disinkronkan ke Spreadsheet!'
          : 'Lirik dan lagu berhasil disimpan!'
      });

      setTimeout(() => {
        setIsEditModalOpen(false);
      }, 1000);
    } catch (err: any) {
      console.error('Save song error:', err);
      setSaveFeedback({
        type: 'error',
        message: err?.message || 'Gagal menyimpan lagu. Silakan coba kembali.'
      });
    } finally {
      setIsSavingSong(false);
    }
  };

  const handleDeleteSong = async (trackId: string, trackTitle: string) => {
    if (!window.confirm(`Apakah Anda yakin ingin menghapus lagu "${trackTitle}" dari playlist?`)) {
      return;
    }
    const cleanId = String(trackId || '');
    try {
      setRawPlaylist((prev) => prev.filter((p) => String(p.id) !== cleanId));
      if (selectedTrackForLyrics?.id === cleanId) {
        setSelectedTrackForLyrics(null);
      }
      if (currentTrack?.id === cleanId) {
        handleStopTrack();
        setCurrentTrackIndex(null);
      }
      await sheetsService.deleteContent(cleanId);
    } catch (err) {
      console.error('Delete error:', err);
    }
  };

  return (
    <div className="space-y-6 pb-8 selection:bg-emerald-700 selection:text-white">
      {/* Executive Header & Filter Hero Card (Wide Layout like Beranda) */}
      <section className="bg-white rounded-3xl border border-slate-200/80 p-5 sm:p-7 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start sm:items-center gap-3.5 min-w-0">
            <button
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
                  Playlist Lagu HW
                </h1>
                <span className="text-xs font-semibold text-emerald-700 tabular-nums">
                  · {tracks.length} Lagu
                </span>
              </div>
              <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
                Koleksi lagu resmi, mars, dan hymne Gerakan Kepanduan Hizbul Wathan
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {isAdmin && (
              <button
                type="button"
                onClick={() => handleOpenEditModal()}
                className="min-h-[44px] px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                title="Tambah Lagu Baru ke Playlist"
              >
                <Plus size={16} />
                <span>Tambah Lagu</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                setLoading(true);
                fetchPlaylist();
              }}
              disabled={loading}
              className="min-h-[44px] px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl transition-colors disabled:opacity-50 cursor-pointer flex items-center gap-1.5 text-xs font-medium whitespace-nowrap"
              title="Perbarui Data dari Spreadsheet"
            >
              <RefreshCw size={15} className={loading ? 'animate-spin text-emerald-700' : ''} />
              <span className="hidden sm:inline">Segarkan</span>
            </button>
          </div>
        </div>

        {/* Search Bar + Quick Playback Row */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-center">
          <div className="lg:col-span-7 relative">
            <Search size={17} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
            <input
              type="text"
              placeholder="Cari judul lagu, nama pencipta, vokalis, atau lirik..."
              value={searchQuery || ''}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-slate-50 border border-slate-200 focus:border-emerald-600 focus:bg-white rounded-xl py-3 pl-10 pr-10 text-sm text-slate-900 placeholder:text-slate-400 focus:ring-2 focus:ring-emerald-600/15 outline-none transition-all"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 p-1 rounded-lg hover:bg-slate-200/60 transition-colors cursor-pointer"
                aria-label="Hapus pencarian"
              >
                <X size={16} />
              </button>
            )}
          </div>

          <div className="lg:col-span-5 flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={() => {
                if (tracks.length > 0) {
                  handlePlayTrack(0, true);
                }
              }}
              disabled={tracks.length === 0}
              className="flex-1 lg:flex-initial min-h-[44px] px-5 py-2.5 bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 active:scale-[0.98] text-white font-semibold text-xs sm:text-sm rounded-xl flex items-center justify-center gap-2 transition-all cursor-pointer whitespace-nowrap"
            >
              <Play size={15} fill="currentColor" />
              <span>Putar Semua</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setIsShuffle(!isShuffle);
                if (tracks.length > 0) {
                  const rand = Math.floor(Math.random() * tracks.length);
                  handlePlayTrack(rand, true);
                }
              }}
              disabled={tracks.length === 0}
              className={`min-h-[44px] px-3.5 py-2.5 rounded-xl border transition-colors cursor-pointer flex items-center gap-1.5 text-xs font-semibold whitespace-nowrap ${
                isShuffle
                  ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                  : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
              }`}
              title={isShuffle ? 'Acak Lagu: Aktif' : 'Acak Lagu: Nonaktif'}
            >
              <Shuffle size={15} />
              <span className="hidden sm:inline">Acak</span>
            </button>
          </div>
        </div>

        {/* Category Filter Tabs */}
        {categories.length > 2 && (
          <div className="flex items-center gap-1.5 p-1 bg-slate-100 rounded-xl overflow-x-auto no-scrollbar">
            {categories.map((cat) => (
              <button
                key={`pl-cat-${cat}`}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={`px-3.5 py-2 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  selectedCategory === cat
                    ? 'bg-white text-slate-900 font-semibold shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {cat === 'all' ? 'Semua Lagu' : cat}
              </button>
            ))}
          </div>
        )}
      </section>

      {/* Main Content */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {[1, 2, 3, 4, 5, 6].map((n) => (
            <div key={`pl-skeleton-${n}`} className="bg-white rounded-2xl p-5 border border-slate-200/80 animate-pulse space-y-3">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-xl bg-slate-200" />
                <div className="flex-1 space-y-2">
                  <div className="h-4 bg-slate-200 rounded w-3/4" />
                  <div className="h-3 bg-slate-100 rounded w-1/2" />
                </div>
              </div>
              <div className="h-14 bg-slate-100 rounded-xl" />
              <div className="h-10 bg-slate-100 rounded-xl" />
            </div>
          ))}
        </div>
      ) : filteredTracks.length === 0 ? (
        <div className="py-16 text-center bg-white rounded-3xl border border-slate-200/80 p-8 space-y-4">
          <div className="w-14 h-14 bg-emerald-50 text-emerald-700 rounded-2xl mx-auto flex items-center justify-center">
            <Music size={28} />
          </div>
          <div>
            <h3 className="text-base font-display font-bold text-slate-900">
              {searchQuery ? 'Lagu Tidak Ditemukan' : 'Belum Ada Daftar Lagu'}
            </h3>
            <p className="text-xs sm:text-sm text-slate-500 max-w-md mx-auto mt-1">
              {searchQuery
                ? `Tidak ada lagu yang cocok dengan kata kunci "${searchQuery}".`
                : 'Lagu dapat ditambahkan melalui menu Konten → Playlist Audio di Dasbor Admin.'}
            </p>
          </div>
          {(searchQuery || selectedCategory !== 'all') && (
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setSelectedCategory('all');
              }}
              className="px-5 py-2.5 bg-emerald-700 text-white rounded-xl text-xs font-semibold hover:bg-emerald-800 transition-colors cursor-pointer"
            >
              Reset Filter
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-5">
          {/* Active Now Playing Banner */}
          {currentTrack && (
            <div
              onClick={() => setIsPlayerModalOpen(true)}
              className="bg-slate-900 text-white rounded-2xl p-4 sm:p-5 border border-slate-800 cursor-pointer hover:border-emerald-500/60 transition-colors group"
            >
              <div className="flex items-center justify-between gap-4">
                <div className="flex items-center gap-3.5 min-w-0">
                  <div className={`w-12 h-12 rounded-xl bg-linear-to-br ${currentTrack.theme.gradient} flex items-center justify-center border border-white/15 shrink-0`}>
                    <Disc size={22} className={`text-white ${isPlaying ? 'animate-spin-slow' : ''}`} />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 text-[11px] text-emerald-400 font-medium">
                      <Radio size={12} />
                      <span>{isPlaying ? 'Sedang Diputar' : 'Terpilih'}</span>
                      <span aria-hidden="true">·</span>
                      <span className="truncate text-slate-300">{currentTrack.creator}</span>
                    </div>
                    <h3 className="text-sm sm:text-base font-display font-bold text-white truncate mt-0.5">
                      {currentTrack.title}
                    </h3>
                  </div>
                </div>

                <div className="flex items-center gap-3 shrink-0">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handlePlayTrack(currentTrack.index, false);
                    }}
                    className="w-11 h-11 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white flex items-center justify-center transition-colors cursor-pointer"
                    title={isPlaying ? 'Jeda' : 'Putar'}
                  >
                    {isPlaying ? <Pause size={18} fill="currentColor" /> : <Play size={18} fill="currentColor" className="ml-0.5" />}
                  </button>
                  <span className="text-xs text-emerald-300 font-semibold hidden sm:inline group-hover:underline whitespace-nowrap">
                    Buka Pemutar &rarr;
                  </span>
                </div>
              </div>
            </div>
          )}

          {/* Counter Summary Row */}
          <div className="flex flex-wrap items-center justify-between gap-2 px-1">
            <p className="text-xs sm:text-sm text-slate-600">
              Menampilkan <strong className="text-slate-900 font-semibold tabular-nums">{filteredTracks.length}</strong> lagu
              {selectedCategory !== 'all' ? ` dalam kategori ${selectedCategory}` : ''}
              {searchQuery ? ` untuk "${searchQuery}"` : ''}
            </p>
            <span className="text-xs text-slate-400 hidden sm:inline">
              Sumber data: Playlist Dasbor Admin &amp; Spreadsheet
            </span>
          </div>

          {/* Wide Multi-Column Responsive Song Cards Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredTracks.map((track) => {
              const isCurrent = currentTrackIndex === track.index;
              const isThisPlaying = isCurrent && isPlaying;
              const hasLyrics = track.lyrics && !track.lyrics.includes('Lirik lagu belum tersedia');

              return (
                <article
                  key={track.id || track.index}
                  className={`rounded-2xl border transition-all duration-150 p-5 flex flex-col justify-between ${
                    isCurrent
                      ? 'bg-emerald-50/40 border-emerald-400 ring-1 ring-emerald-500/20'
                      : 'bg-white border-slate-200/80 hover:border-emerald-300 hover:shadow-sm'
                  }`}
                >
                  <div>
                    {/* Editorial Kicker Row */}
                    <div className="flex items-center justify-between gap-2 mb-3">
                      <div className="flex items-center gap-1.5 text-xs text-slate-500 min-w-0">
                        <span className="font-mono font-semibold text-slate-400 tabular-nums shrink-0">
                          {String(track.index + 1).padStart(2, '0')}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="truncate font-medium text-emerald-700">{track.category}</span>
                      </div>

                      {isAdmin && (
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleOpenEditModal(track)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-emerald-700 hover:bg-emerald-50 transition-colors cursor-pointer"
                            title="Edit Lirik & Data Lagu"
                          >
                            <Edit2 size={14} />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteSong(track.id, track.title)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                            title="Hapus Lagu dari Playlist"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      )}
                    </div>

                    {/* Title + Disc Lockup */}
                    <div className="flex items-start gap-3.5">
                      <div
                        className={`w-12 h-12 rounded-xl bg-linear-to-br ${track.theme.gradient} flex items-center justify-center text-white shrink-0 border border-black/5`}
                      >
                        <Disc size={22} className={isThisPlaying ? 'animate-spin-slow' : ''} />
                      </div>
                      <div className="flex-1 min-w-0">
                        <h3 className="text-sm sm:text-base font-display font-bold text-slate-900 leading-snug line-clamp-2">
                          {track.title}
                        </h3>
                        <div className="mt-1.5 space-y-1 text-xs text-slate-600">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <User size={12} className="text-emerald-700 shrink-0" />
                            <span className="text-slate-400 shrink-0">Pencipta:</span>
                            <span className="font-medium text-slate-800 truncate">{track.creator}</span>
                          </div>
                          {track.vocalist && (
                            <div className="flex items-center gap-1.5 min-w-0">
                              <Mic size={12} className="text-slate-500 shrink-0" />
                              <span className="text-slate-400 shrink-0">Vokalis:</span>
                              <span className="font-medium text-slate-700 truncate">{track.vocalist}</span>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Lyrics Snippet */}
                    <div className="mt-4 p-3 rounded-xl bg-slate-50 border border-slate-200/70 min-h-[76px] flex flex-col justify-between gap-2">
                      {hasLyrics ? (
                        <>
                          <p className="text-xs text-slate-600 italic line-clamp-2 leading-relaxed">
                            &ldquo;{track.lyrics.substring(0, 120)}&rdquo;
                          </p>
                          <button
                            type="button"
                            onClick={() => setSelectedTrackForLyrics(track)}
                            className="text-xs font-semibold text-emerald-700 hover:text-emerald-800 inline-flex items-center gap-1 self-start cursor-pointer hover:underline"
                          >
                            <FileText size={13} />
                            <span>Baca Lirik Lengkap &rarr;</span>
                          </button>
                        </>
                      ) : (
                        <p className="text-xs text-slate-400 my-auto">
                          Lirik lagu belum ditambahkan
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Card Footer Actions */}
                  <div className="mt-4 pt-3.5 border-t border-slate-100 grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => handleDownload(track)}
                      className="min-h-[42px] py-2 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                      title="Unduh File Audio (MP3)"
                    >
                      <Download size={14} className="shrink-0" />
                      <span>Unduh</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handlePlayTrack(track.index, true)}
                      className={`min-h-[42px] py-2 px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                        isThisPlaying
                          ? 'bg-emerald-800 text-white'
                          : isCurrent
                            ? 'bg-slate-900 text-white hover:bg-black'
                            : 'bg-emerald-700 hover:bg-emerald-800 text-white'
                      }`}
                      title={isThisPlaying ? 'Jeda Audio' : 'Putar Lagu'}
                    >
                      {isThisPlaying ? (
                        <>
                          <Pause size={14} fill="currentColor" className="shrink-0" />
                          <span>Jeda</span>
                        </>
                      ) : (
                        <>
                          <Play size={14} fill="currentColor" className="ml-0.5 shrink-0" />
                          <span>Putar Lagu</span>
                        </>
                      )}
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      )}

      {/* CENTERED MUSIC PLAYER MODAL */}
      <AnimatePresence>
        {isPlayerModalOpen && currentTrack && (
          <motion.div
            key="playlist-player-modal-container"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-md"
          >
            <div className="absolute inset-0" onClick={() => handleClosePlayerModal(false)} />
            <motion.div
              initial={{ scale: 0.94, opacity: 0, y: 16 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.94, opacity: 0, y: 16 }}
              transition={{ duration: 0.18 }}
              className="bg-slate-950 text-white w-full max-w-md rounded-3xl shadow-2xl overflow-hidden border border-slate-800 flex flex-col relative z-10"
            >
              <div className="p-4 sm:p-5 border-b border-white/10 flex items-center justify-between">
                <div className="flex items-center gap-2 text-xs font-semibold text-emerald-400">
                  <Radio size={14} />
                  <span>{isPlaying ? 'Memutar Audio' : 'Pemutar Musik'}</span>
                </div>

                <button
                  type="button"
                  onClick={() => handleClosePlayerModal(false)}
                  className="w-9 h-9 rounded-xl bg-white/10 hover:bg-rose-600 text-slate-300 hover:text-white flex items-center justify-center transition-colors cursor-pointer"
                  title="Tutup Pemutar Musik"
                >
                  <X size={18} />
                </button>
              </div>

              <div className="p-6 sm:p-8 flex flex-col items-center justify-center text-center bg-radial from-emerald-950/40 to-slate-950">
                <div className={`w-36 h-36 sm:w-40 sm:h-40 rounded-full bg-linear-to-br ${currentTrack.theme.gradient} flex items-center justify-center text-white shadow-2xl border-4 border-white/20 overflow-hidden relative my-2`}>
                  <Disc size={80} className={isPlaying ? 'animate-spin-slow' : ''} />
                  <div className="absolute w-9 h-9 rounded-full bg-slate-950 border-2 border-white/30" />
                </div>

                <div className="mt-5 space-y-1.5 max-w-xs">
                  <h3 className="text-lg sm:text-xl font-display font-bold text-white leading-snug break-words">
                    {currentTrack.title}
                  </h3>
                  <p className="text-xs text-slate-300">
                    Cipt. {currentTrack.creator}
                    {currentTrack.vocalist ? ` · ${currentTrack.vocalist}` : ''}
                  </p>
                  {isGoogleDriveUrl(currentTrack.audioUrl) && (
                    <span className="inline-flex items-center gap-1 text-[11px] text-sky-300">
                      <HardDrive size={11} />
                      <span>Sumber Audio Google Drive</span>
                    </span>
                  )}
                </div>

                {audioErrorNotice && (
                  <div className="mt-4 p-3 bg-rose-950/80 border border-rose-500/40 rounded-2xl text-left space-y-2 w-full">
                    <div className="flex items-start gap-2 text-rose-200 text-xs">
                      <AlertCircle size={15} className="text-rose-400 shrink-0 mt-0.5" />
                      <p className="leading-snug">{audioErrorNotice}</p>
                    </div>
                    {isGoogleDriveUrl(currentTrack.audioUrl) && (
                      <a
                        href={getGoogleDriveWebUrl(currentTrack.audioUrl)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-xs font-semibold text-amber-300 hover:underline"
                      >
                        Buka di Google Drive &rarr;
                      </a>
                    )}
                  </div>
                )}
              </div>

              <div className="px-6 space-y-1.5">
                <input
                  type="range"
                  min={0}
                  max={duration || 100}
                  step={0.1}
                  value={currentTime || 0}
                  onChange={handleSeek}
                  className="w-full h-1.5 bg-white/15 rounded-lg appearance-none cursor-pointer accent-emerald-400"
                />
                <div className="flex items-center justify-between text-xs font-mono text-slate-400 tabular-nums">
                  <span>{formatTime(currentTime)}</span>
                  <span>{formatTime(duration)}</span>
                </div>
              </div>

              <div className="p-6 pt-3 flex flex-col gap-4">
                <div className="flex items-center justify-center gap-3 sm:gap-4">
                  <button
                    type="button"
                    onClick={() => setIsShuffle(!isShuffle)}
                    className={`p-2.5 rounded-xl transition-colors cursor-pointer ${
                      isShuffle ? 'text-emerald-400 bg-emerald-950/80 border border-emerald-500/40' : 'text-slate-400 hover:text-white'
                    }`}
                    title={isShuffle ? 'Shuffle Aktif' : 'Shuffle Nonaktif'}
                  >
                    <Shuffle size={18} />
                  </button>

                  <button
                    type="button"
                    onClick={handlePrevTrack}
                    className="p-3 text-slate-300 hover:text-white transition-colors cursor-pointer"
                    title="Lagu Sebelumnya"
                  >
                    <SkipBack size={22} fill="currentColor" />
                  </button>

                  <button
                    type="button"
                    onClick={handleStopTrack}
                    className="w-11 h-11 bg-white/10 hover:bg-rose-600 text-slate-300 hover:text-white rounded-xl flex items-center justify-center border border-white/10 transition-colors cursor-pointer"
                    title="Hentikan Lagu"
                  >
                    <Square size={16} fill="currentColor" />
                  </button>

                  <button
                    type="button"
                    onClick={() => handlePlayTrack(currentTrack.index, false)}
                    className="w-14 h-14 bg-emerald-600 hover:bg-emerald-500 text-white rounded-2xl flex items-center justify-center shadow-lg transition-colors cursor-pointer"
                    title={isPlaying ? 'Jeda' : 'Putar'}
                  >
                    {isPlaying ? <Pause size={24} fill="currentColor" /> : <Play size={24} fill="currentColor" className="ml-0.5" />}
                  </button>

                  <button
                    type="button"
                    onClick={handleNextTrack}
                    className="p-3 text-slate-300 hover:text-white transition-colors cursor-pointer"
                    title="Lagu Selanjutnya"
                  >
                    <SkipForward size={22} fill="currentColor" />
                  </button>

                  <button
                    type="button"
                    onClick={toggleLoopMode}
                    className={`p-2.5 rounded-xl transition-colors cursor-pointer ${
                      loopMode !== 'off' ? 'text-emerald-400 bg-emerald-950/80 border border-emerald-500/40' : 'text-slate-400 hover:text-white'
                    }`}
                    title={`Ulangi: ${loopMode === 'all' ? 'Semua' : loopMode === 'one' ? 'Satu Lagu' : 'Mati'}`}
                  >
                    {loopMode === 'one' ? <Repeat1 size={18} /> : <Repeat size={18} />}
                  </button>
                </div>

                <div className="pt-3 border-t border-white/10 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setSelectedTrackForLyrics(currentTrack)}
                      className="px-3 py-1.5 bg-white/10 hover:bg-white/20 text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <FileText size={14} />
                      <span>Lirik</span>
                    </button>

                    {isAdmin && (
                      <button
                        type="button"
                        onClick={() => handleOpenEditModal(currentTrack)}
                        className="px-3 py-1.5 bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border border-amber-500/30 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
                      >
                        <Edit2 size={13} />
                        <span className="hidden sm:inline">Edit</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => handleDownload(currentTrack)}
                      className="p-2 bg-white/10 hover:bg-white/20 text-slate-300 hover:text-white rounded-xl transition-colors cursor-pointer"
                      title="Unduh MP3"
                    >
                      <Download size={15} />
                    </button>

                    <button
                      type="button"
                      onClick={() => handleCopyLink(currentTrack)}
                      className="p-2 bg-white/10 hover:bg-white/20 text-slate-300 hover:text-white rounded-xl transition-colors cursor-pointer"
                      title="Salin Link"
                    >
                      {copiedId === currentTrack.id ? <Check size={15} className="text-emerald-400" /> : <Share2 size={15} />}
                    </button>
                  </div>

                  <div className="flex items-center gap-2">
                    <button type="button" onClick={toggleMute} className="text-slate-400 hover:text-white p-1 cursor-pointer">
                      {isMuted || volume === 0 ? <VolumeX size={16} /> : <Volume2 size={16} />}
                    </button>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.05}
                      value={isMuted ? 0 : volume ?? 1}
                      onChange={handleVolumeChange}
                      className="w-16 h-1.5 bg-white/20 rounded-lg appearance-none cursor-pointer accent-emerald-400"
                    />
                  </div>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Lyrics & Song Detail Modal */}
      <AnimatePresence>
        {selectedTrackForLyrics && (
          <motion.div
            key="playlist-lyrics-modal-container"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm"
          >
            <div className="absolute inset-0" onClick={() => setSelectedTrackForLyrics(null)} />
            <motion.div
              initial={{ scale: 0.95, opacity: 0, y: 16 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.95, opacity: 0, y: 16 }}
              className="bg-white w-full max-w-lg rounded-3xl shadow-2xl overflow-hidden border border-slate-200 flex flex-col max-h-[85vh] relative z-10"
            >
              <div className={`p-6 bg-linear-to-br ${selectedTrackForLyrics.theme.gradient} text-white relative`}>
                <button
                  type="button"
                  onClick={() => setSelectedTrackForLyrics(null)}
                  className="absolute top-4 right-4 p-2 bg-black/20 hover:bg-black/40 rounded-xl text-white transition-colors cursor-pointer"
                  title="Tutup Modal"
                >
                  <X size={18} />
                </button>

                <p className="text-xs text-white/80 font-medium">{selectedTrackForLyrics.category}</p>
                <h3 className="text-xl sm:text-2xl font-display font-bold text-white leading-tight mt-1">
                  {selectedTrackForLyrics.title}
                </h3>

                <div className="mt-3 pt-3 border-t border-white/15 flex flex-wrap items-center justify-between gap-2 text-xs text-white/90">
                  <span>
                    Pencipta: <strong>{selectedTrackForLyrics.creator}</strong>
                    {selectedTrackForLyrics.vocalist ? ` · Vokalis: ${selectedTrackForLyrics.vocalist}` : ''}
                  </span>
                  {isAdmin && (
                    <button
                      type="button"
                      onClick={() => handleOpenEditModal(selectedTrackForLyrics)}
                      className="px-3 py-1 rounded-lg bg-white/20 hover:bg-white/30 text-white text-xs font-semibold flex items-center gap-1 transition-colors cursor-pointer"
                    >
                      <Edit2 size={12} />
                      <span>Edit Lirik</span>
                    </button>
                  )}
                </div>
              </div>

              <div className="p-6 overflow-y-auto space-y-4 flex-1">
                <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                  <h4 className="text-xs font-semibold text-slate-500 flex items-center gap-1.5">
                    <FileText size={14} className="text-emerald-700" />
                    Lirik Lagu
                  </h4>

                  <button
                    type="button"
                    onClick={() => handleCopyLyrics(selectedTrackForLyrics.lyrics)}
                    className="px-3 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer border border-emerald-200"
                  >
                    {copiedLyrics ? (
                      <>
                        <Check size={14} className="text-emerald-600" />
                        <span>Tersalin!</span>
                      </>
                    ) : (
                      <>
                        <Share2 size={14} />
                        <span>Salin Lirik</span>
                      </>
                    )}
                  </button>
                </div>

                <div className="bg-slate-50 p-4 sm:p-5 rounded-2xl border border-slate-200/70">
                  <pre className="whitespace-pre-wrap font-sans text-xs sm:text-sm font-medium text-slate-800 leading-relaxed">
                    {selectedTrackForLyrics.lyrics || 'Lirik lagu belum tersedia.'}
                  </pre>
                </div>
              </div>

              <div className="p-4 bg-slate-50 border-t border-slate-100 flex items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => handleDownload(selectedTrackForLyrics)}
                  className="px-4 py-2.5 bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Download size={14} />
                  <span>Unduh Lagu</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    handlePlayTrack(selectedTrackForLyrics.index, true);
                    setSelectedTrackForLyrics(null);
                  }}
                  className="px-5 py-2.5 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl text-xs font-semibold flex items-center gap-2 transition-colors cursor-pointer"
                >
                  <Play size={14} fill="currentColor" />
                  <span>Putar Sekarang</span>
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* EDIT / ADD SONG MODAL (ADMIN) */}
      <AnimatePresence>
        {isEditModalOpen && (
          <motion.div
            key="playlist-edit-modal-container"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-md overflow-y-auto"
          >
            <div className="fixed inset-0" onClick={() => !isSavingSong && setIsEditModalOpen(false)} />
            <motion.div
              initial={{ scale: 0.95, opacity: 0, y: 16 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.95, opacity: 0, y: 16 }}
              className="bg-white w-full max-w-xl rounded-3xl shadow-2xl overflow-hidden border border-slate-200 flex flex-col relative z-10 my-6"
            >
              <div className="p-5 sm:p-6 bg-slate-900 text-white flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-emerald-500/20 text-emerald-400 flex items-center justify-center">
                    <Music size={20} />
                  </div>
                  <div>
                    <h3 className="text-base sm:text-lg font-display font-bold text-white">
                      {editingTrack ? 'Edit Data & Lirik Lagu' : 'Tambah Lagu Playlist Baru'}
                    </h3>
                    <p className="text-xs text-slate-400">Tersimpan langsung ke Google Spreadsheet</p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setIsEditModalOpen(false)}
                  disabled={isSavingSong}
                  className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white transition-colors cursor-pointer disabled:opacity-50"
                >
                  <X size={18} />
                </button>
              </div>

              <form onSubmit={handleSaveSong} className="p-6 space-y-4">
                {saveFeedback && (
                  <div
                    className={`p-4 rounded-2xl flex items-center gap-3 text-xs font-semibold ${
                      saveFeedback.type === 'success'
                        ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                        : 'bg-rose-50 text-rose-800 border border-rose-200'
                    }`}
                  >
                    {saveFeedback.type === 'success' ? (
                      <CheckCircle2 size={18} className="text-emerald-600 shrink-0" />
                    ) : (
                      <AlertCircle size={18} className="text-rose-600 shrink-0" />
                    )}
                    <span>{saveFeedback.message}</span>
                  </div>
                )}

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-700 flex items-center gap-1.5">
                    <Music size={13} className="text-emerald-700" />
                    Judul Lagu / Mars / Hymne *
                  </label>
                  <input
                    type="text"
                    required
                    value={songFormData.title || ''}
                    onChange={(e) => setSongFormData({ ...songFormData, title: e.target.value })}
                    placeholder="Contoh: Mars Gerakan Kepanduan Hizbul Wathan"
                    className="w-full bg-slate-50 border border-slate-200 focus:border-emerald-600 focus:bg-white rounded-xl py-2.5 px-3.5 text-sm text-slate-900 outline-none transition-all"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-slate-700 flex items-center gap-1.5">
                      <Sparkles size={13} className="text-amber-500" />
                      Pencipta Lagu
                    </label>
                    <input
                      type="text"
                      value={songFormData.creator || ''}
                      onChange={(e) => setSongFormData({ ...songFormData, creator: e.target.value })}
                      placeholder="Contoh: Muhammad Dzikron"
                      className="w-full bg-slate-50 border border-slate-200 focus:border-emerald-600 focus:bg-white rounded-xl py-2.5 px-3.5 text-sm text-slate-900 outline-none transition-all"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-slate-700 flex items-center gap-1.5">
                      <Mic size={13} className="text-emerald-700" />
                      Vokalis / Penyanyi
                    </label>
                    <input
                      type="text"
                      value={songFormData.vocalist || ''}
                      onChange={(e) => setSongFormData({ ...songFormData, vocalist: e.target.value })}
                      placeholder="Contoh: Paduan Suara HW"
                      className="w-full bg-slate-50 border border-slate-200 focus:border-emerald-600 focus:bg-white rounded-xl py-2.5 px-3.5 text-sm text-slate-900 outline-none transition-all"
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-semibold text-slate-700 flex items-center gap-1.5">
                      <Radio size={13} className="text-emerald-700" />
                      Link File Audio (MP3 / Google Drive) *
                    </label>
                    {songFormData.audioUrl.trim() && (
                      <button
                        type="button"
                        onClick={handleTogglePreviewAudio}
                        className={`px-2.5 py-1 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${
                          isPreviewPlaying ? 'bg-rose-600 text-white' : 'bg-emerald-100 text-emerald-800 hover:bg-emerald-200'
                        }`}
                      >
                        {isPreviewPlaying ? <Pause size={12} fill="currentColor" /> : <Play size={12} fill="currentColor" />}
                        <span>{isPreviewPlaying ? 'Hentikan' : 'Uji Audio'}</span>
                      </button>
                    )}
                  </div>
                  <input
                    type="text"
                    required
                    value={songFormData.audioUrl || ''}
                    onChange={(e) => {
                      setSongFormData({ ...songFormData, audioUrl: e.target.value });
                      setPreviewError(null);
                    }}
                    placeholder="https://drive.google.com/file/d/... atau link direct mp3"
                    className="w-full bg-slate-50 border border-slate-200 focus:border-emerald-600 focus:bg-white rounded-xl py-2.5 px-3.5 text-xs font-mono text-slate-800 outline-none transition-all"
                  />

                  {isGoogleDriveUrl(songFormData.audioUrl) && (
                    <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800">
                      Link Google Drive terdeteksi (ID: {extractGoogleDriveFileId(songFormData.audioUrl)}). Pastikan file diset publik.
                    </div>
                  )}

                  {previewError && (
                    <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700">
                      {previewError}
                    </div>
                  )}
                </div>

                <audio
                  ref={previewAudioRef}
                  onEnded={() => setIsPreviewPlaying(false)}
                  onError={() => {
                    setIsPreviewPlaying(false);
                    setPreviewError('Gagal memutar audio preview. Pastikan file Google Drive berstatus publik.');
                  }}
                />

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-700 flex items-center justify-between">
                    <span className="flex items-center gap-1.5">
                      <FileText size={13} className="text-emerald-700" />
                      Lirik Lagu Lengkap
                    </span>
                    <span className="text-[11px] text-slate-400">Mendukung baris baru</span>
                  </label>
                  <textarea
                    rows={6}
                    value={songFormData.lyrics || ''}
                    onChange={(e) => setSongFormData({ ...songFormData, lyrics: e.target.value })}
                    placeholder="Ketik atau tempel bait-bait lirik lagu lengkap di sini..."
                    className="w-full bg-slate-50 border border-slate-200 focus:border-emerald-600 focus:bg-white rounded-xl p-3.5 text-xs sm:text-sm text-slate-800 outline-none transition-all leading-relaxed"
                  />
                </div>

                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center gap-2.5">
                  <Database size={15} className="text-emerald-700 shrink-0" />
                  <p className="text-xs text-slate-600">
                    Perubahan akan disimpan ke Google Spreadsheet dan langsung sinkron ke Beranda.
                  </p>
                </div>

                <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2.5">
                  <button
                    type="button"
                    onClick={() => setIsEditModalOpen(false)}
                    disabled={isSavingSong}
                    className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50"
                  >
                    Batal
                  </button>

                  <button
                    type="submit"
                    disabled={isSavingSong}
                    className="px-5 py-2.5 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl text-xs font-semibold flex items-center gap-2 transition-colors cursor-pointer disabled:opacity-50"
                  >
                    {isSavingSong ? (
                      <>
                        <Loader2 size={15} className="animate-spin" />
                        <span>Menyimpan...</span>
                      </>
                    ) : (
                      <>
                        <Save size={15} />
                        <span>Simpan Lagu</span>
                      </>
                    )}
                  </button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Hidden Audio Element for Playback */}
      <audio
        ref={audioRef}
        onTimeUpdate={() => {
          if (audioRef.current) {
            setCurrentTime(audioRef.current.currentTime);
          }
        }}
        onLoadedMetadata={() => {
          if (audioRef.current) {
            setDuration(audioRef.current.duration);
          }
        }}
        onEnded={handleAudioEnded}
        onPlay={() => {
          setIsPlaying(true);
          setAudioErrorNotice(null);
        }}
        onPause={() => setIsPlaying(false)}
        onError={handleAudioError}
      />
    </div>
  );
};

export default PlaylistPage;
