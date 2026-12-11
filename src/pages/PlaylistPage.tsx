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
  Mic,
  ListMusic,
  ChevronDown,
  ChevronUp
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { useNavigate, useLocation } from 'react-router-dom';
import { sheetsService, clearSheetsCache } from '../services/sheetsService';
import { useAuthStore } from '../store/useAuthStore';
import { isAdminPortalUser } from '../utils/authRoles';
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
import { isPlaylistSectionName, sanitizePlaylistItems, mergeAndNormalizePlaylist } from '../utils/playlistUtils';

export const PlaylistPage: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { user } = useAuthStore();
  const isAdmin = isAdminPortalUser(user);

  const sanitizeList = useCallback((list: any[]) => sanitizePlaylistItems(list), []);

  const getMergedPlaylist = useCallback(
    (serverList: any[]) => mergeAndNormalizePlaylist(serverList),
    []
  );

  // Instant initial playlist strictly from Admin Dashboard / Spreadsheet local cache
  const [rawPlaylist, setRawPlaylist] = useState<any[]>(() => mergeAndNormalizePlaylist([]));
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
  const [showPlayerQueue, setShowPlayerQueue] = useState(false);

  // Modals & UI feedback
  const [selectedTrackForLyrics, setSelectedTrackForLyrics] = useState<any | null>(null);
  const [isInlineLyricsEditing, setIsInlineLyricsEditing] = useState(false);
  const [inlineLyricsDraft, setInlineLyricsDraft] = useState('');
  const [isSavingInlineLyrics, setIsSavingInlineLyrics] = useState(false);
  const [inlineLyricsFeedback, setInlineLyricsFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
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
  const loadedTrackKeyRef = useRef<string>('');

  // Modal Audio Preview State (with Google Drive candidate fallback)
  const [isPreviewPlaying, setIsPreviewPlaying] = useState(false);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const previewAudioRef = useRef<HTMLAudioElement | null>(null);
  const previewDriveCandidatesRef = useRef<string[]>([]);
  const previewDriveCandidateIndexRef = useRef<number>(0);

  const audioRef = useRef<HTMLAudioElement | null>(null);

  // Fetch playlist data from Spreadsheet
  const fetchPlaylist = useCallback(async (forceRefresh = false) => {
    try {
      const data = await sheetsService.getContents('playlist', forceRefresh);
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
      fetchPlaylist(false);
    };
    window.addEventListener('hw_contents_updated', handleCustomUpdate);
    window.addEventListener('contents_updated', handleCustomUpdate);
    window.addEventListener('storage', handleCustomUpdate);

    fetchPlaylist(false);

    return () => {
      if (unsub) unsub();
      window.removeEventListener('hw_contents_updated', handleCustomUpdate);
      window.removeEventListener('contents_updated', handleCustomUpdate);
      window.removeEventListener('storage', handleCustomUpdate);
    };
  }, [fetchPlaylist, getMergedPlaylist]);

  // Normalized tracks preserving Admin input and updated lyrics
  const tracks = useMemo(() => {
    return sanitizeList(rawPlaylist).map((t, idx) => {
      const meta = resolveTrackMetadata(t);
      const hasExplicitLyrics = t.field5 !== undefined || t.lirik !== undefined || t.lyrics !== undefined;
      return {
        ...meta,
        ...t,
        title: t.title || meta.title,
        creator: t.creator || meta.creator,
        vocalist: t.vocalist || meta.vocalist,
        lyrics: hasExplicitLyrics ? (t.lyrics || '') : (t.lyrics || meta.lyrics),
        audioUrl: t.audioUrl || meta.audioUrl,
        category: t.category || meta.category,
        theme: t.theme || meta.theme,
        index: idx
      };
    });
  }, [rawPlaylist, sanitizeList]);

  // Keep open lyrics modal synchronized in realtime when tracks update
  useEffect(() => {
    if (!selectedTrackForLyrics) return;
    const updated = tracks.find(
      (t) =>
        String(t.id) === String(selectedTrackForLyrics.id) ||
        t.title.toLowerCase() === String(selectedTrackForLyrics.title || '').toLowerCase()
    );
    if (updated && (
      updated.lyrics !== selectedTrackForLyrics.lyrics ||
      updated.title !== selectedTrackForLyrics.title ||
      updated.creator !== selectedTrackForLyrics.creator ||
      updated.vocalist !== selectedTrackForLyrics.vocalist ||
      updated.audioUrl !== selectedTrackForLyrics.audioUrl
    )) {
      setSelectedTrackForLyrics(updated);
      if (!isInlineLyricsEditing) {
        setInlineLyricsDraft(updated.lyrics && !updated.lyrics.includes('Lirik lagu belum tersedia') ? updated.lyrics : '');
      }
    }
  }, [tracks, selectedTrackForLyrics, isInlineLyricsEditing]);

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

  // Compute upcoming tracks for player queue & "Berikutnya" banner
  const nextTrackIndex = useMemo(() => {
    if (tracks.length <= 1 || currentTrackIndex === null) return tracks.length > 0 ? 0 : null;
    return (currentTrackIndex + 1) % tracks.length;
  }, [tracks.length, currentTrackIndex]);

  const nextTrack = useMemo(() => {
    if (nextTrackIndex === null || !tracks[nextTrackIndex]) return null;
    return tracks[nextTrackIndex];
  }, [nextTrackIndex, tracks]);

  const upcomingQueueTracks = useMemo(() => {
    if (tracks.length === 0) return [];
    if (currentTrackIndex === null) return tracks.slice(0, 8);
    const ordered: any[] = [];
    for (let offset = 1; offset < tracks.length && ordered.length < 10; offset++) {
      const idx = (currentTrackIndex + offset) % tracks.length;
      if (tracks[idx]) ordered.push(tracks[idx]);
    }
    return ordered;
  }, [tracks, currentTrackIndex]);

  const appliedRouteTrackRef = useRef<string | null>(null);
  useEffect(() => {
    const selectedTrackId = (location.state as any)?.selectedTrackId;
    if (!selectedTrackId || tracks.length === 0) return;
    if (appliedRouteTrackRef.current === String(selectedTrackId)) return;
    const foundIdx = tracks.findIndex((t) => String(t.id) === String(selectedTrackId));
    if (foundIdx !== -1) {
      appliedRouteTrackRef.current = String(selectedTrackId);
      setCurrentTrackIndex(foundIdx);
      setIsPlayerModalOpen(true);
    }
  }, [location.state, tracks]);

  // Format time utility
  const formatTime = (seconds: number) => {
    if (isNaN(seconds) || seconds < 0) return '0:00';
    const m = Math.floor(seconds / 60);
    const s = Math.floor(seconds % 60);
    return `${m}:${s < 10 ? '0' : ''}${s}`;
  };

  // Play / Pause track
  const handlePlayTrack = useCallback((trackIndex: number, openModal: boolean = true) => {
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
  }, [currentTrackIndex, isPlaying]);

  // Stop track completely
  const handleStopTrack = () => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
    setIsPlaying(false);
    setCurrentTime(0);
  };

  // Close player modal without stopping audio unless requested
  const handleClosePlayerModal = (stopAudio: boolean = false) => {
    if (stopAudio && audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      setIsPlaying(false);
      setCurrentTime(0);
    }
    setIsPlayerModalOpen(false);
  };

  // Audio source change listener — only reloads <audio> when track id or audioUrl genuinely changes
  // (never interrupts playback when lyrics/title/creator are edited in realtime)
  useEffect(() => {
    if (currentTrackIndex === null || !audioRef.current || !tracks[currentTrackIndex]) {
      loadedTrackKeyRef.current = '';
      return;
    }

    const track = tracks[currentTrackIndex];
    const trackKey = `${track.id || ''}::${track.audioUrl || ''}`;
    if (loadedTrackKeyRef.current === trackKey) return;
    loadedTrackKeyRef.current = trackKey;

    setAudioErrorNotice(null);
    setCurrentTime(0);
    setDuration(0);

    const isDrive = isGoogleDriveUrl(track.audioUrl);
    const candidates = isDrive
      ? getGoogleDriveAudioCandidates(track.audioUrl)
      : [formatAudioUrl(track.audioUrl, track.updatedAt || track.id)];

    driveCandidatesRef.current = candidates;
    driveCandidateIndexRef.current = 0;

    const initialUrl = candidates[0] || '';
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
        'Lagu Google Drive ini belum dapat diputar langsung. Pastikan opsi Berbagi di Google Drive diset ke "Siapa saja yang memiliki link" (Anyone with the link).'
      );
    } else {
      setAudioErrorNotice('File audio tidak dapat dimuat atau format tidak didukung.');
    }
  };

  // Play next track logic (supports continuing within Music Player Pop-up)
  const handleNextTrack = useCallback(() => {
    if (tracks.length === 0) return;
    if (isShuffle && tracks.length > 1) {
      let randomIndex = Math.floor(Math.random() * tracks.length);
      if (randomIndex === currentTrackIndex) {
        randomIndex = (randomIndex + 1) % tracks.length;
      }
      setCurrentTrackIndex(randomIndex);
      setIsPlaying(true);
      return;
    }
    const nextIdx = currentTrackIndex === null ? 0 : (currentTrackIndex + 1) % tracks.length;
    setCurrentTrackIndex(nextIdx);
    setIsPlaying(true);
  }, [tracks.length, currentTrackIndex, isShuffle]);

  // Play previous track logic
  const handlePrevTrack = useCallback(() => {
    if (tracks.length === 0) return;
    const prevIndex = currentTrackIndex === null ? tracks.length - 1 : (currentTrackIndex - 1 + tracks.length) % tracks.length;
    setCurrentTrackIndex(prevIndex);
    setIsPlaying(true);
  }, [tracks.length, currentTrackIndex]);

  // Handle track ending — automatically continues to next song when loopMode !== 'one' and tracks > 1
  const handleAudioEnded = useCallback(() => {
    if (loopMode === 'one') {
      if (audioRef.current) {
        audioRef.current.currentTime = 0;
        audioRef.current.play().catch((err) => {
          console.warn('Loop playback warning:', err);
        });
      }
      return;
    }
    if (loopMode === 'all') {
      if (tracks.length === 1 && audioRef.current) {
        audioRef.current.currentTime = 0;
        audioRef.current.play().catch(() => {});
      } else {
        handleNextTrack();
      }
      return;
    }
    // loopMode === 'off': advance through remaining tracks until end of list, or stop if on last track
    if (currentTrackIndex !== null && currentTrackIndex + 1 < tracks.length) {
      handleNextTrack();
    } else {
      setIsPlaying(false);
    }
  }, [loopMode, tracks.length, currentTrackIndex, handleNextTrack]);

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
    a.download = `${track.title.replace(/[^a-zA-Z0-9._ -]/g, '_')}.mp3`;
    if (!downloadUrl.startsWith('/')) {
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
    }
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  // Admin Audio Preview with Google Drive multi-candidate cycling
  const handleTogglePreviewAudio = () => {
    const rawUrl = songFormData.audioUrl.trim();
    if (!rawUrl) return;

    if (isPreviewPlaying) {
      if (previewAudioRef.current) {
        previewAudioRef.current.pause();
      }
      setIsPreviewPlaying(false);
      return;
    }

    const candidates = isGoogleDriveUrl(rawUrl)
      ? getGoogleDriveAudioCandidates(rawUrl)
      : [formatAudioUrl(rawUrl)];

    previewDriveCandidatesRef.current = candidates;
    previewDriveCandidateIndexRef.current = 0;

    setPreviewError(null);
    if (previewAudioRef.current) {
      previewAudioRef.current.src = candidates[0] || '';
      previewAudioRef.current.load();
      previewAudioRef.current
        .play()
        .then(() => {
          setIsPreviewPlaying(true);
        })
        .catch(() => {
          // Wait for onError candidate cycling if needed
        });
    }
  };

  const handlePreviewAudioError = () => {
    const candidates = previewDriveCandidatesRef.current;
    const nextIdx = previewDriveCandidateIndexRef.current + 1;
    if (candidates && nextIdx < candidates.length && previewAudioRef.current) {
      previewDriveCandidateIndexRef.current = nextIdx;
      previewAudioRef.current.src = candidates[nextIdx];
      previewAudioRef.current.load();
      previewAudioRef.current.play().then(() => {
        setIsPreviewPlaying(true);
        setPreviewError(null);
      }).catch(() => {});
      return;
    }
    setIsPreviewPlaying(false);
    setPreviewError('Gagal memutar audio preview. Pastikan file Google Drive diset publik ("Siapa saja yang memiliki link").');
  };

  const handleOpenLyricsModal = (track: any) => {
    setSelectedTrackForLyrics(track);
    setIsInlineLyricsEditing(false);
    setInlineLyricsFeedback(null);
    setInlineLyricsDraft(
      track.lyrics && !track.lyrics.includes('Lirik lagu belum tersedia') ? track.lyrics : ''
    );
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

  // Unified realtime save for both full Edit Modal and inline Lyrics editor
  const savePlaylistItemRealtime = async (payload: any, previousTrack?: any) => {
    const nowIso = new Date().toISOString();
    const enrichedPayload = { ...payload, updatedAt: nowIso };

    // Optimistic update immediately across UI without interrupting active audio
    setRawPlaylist((prev) => {
      const oldTitleLower = (previousTrack?.title || '').trim().toLowerCase();
      const targetIdStr = String(enrichedPayload.id || '');
      const clean = prev.filter(
        (p) =>
          String(p.id) !== targetIdStr &&
          (p.field2 || p.judul || '').trim().toLowerCase() !== enrichedPayload.field2.toLowerCase() &&
          (!oldTitleLower || (p.field2 || p.judul || '').trim().toLowerCase() !== oldTitleLower)
      );
      return [enrichedPayload, ...clean];
    });

    const res = await sheetsService.savePlaylistItem(enrichedPayload);
    const canonical = { ...enrichedPayload, ...(res?.content || {}), updatedAt: res?.content?.updatedAt || nowIso };

    setRawPlaylist((prev) => {
      const idx = prev.findIndex(
        (p) =>
          String(p.id) === String(enrichedPayload.id) ||
          String(p.id) === String(canonical.id) ||
          (p.field2 || p.judul || '').trim().toLowerCase() === canonical.field2.toLowerCase()
      );
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = canonical;
        return next;
      }
      return [canonical, ...prev];
    });

    if (
      selectedTrackForLyrics &&
      (String(selectedTrackForLyrics.id) === String(enrichedPayload.id) ||
        String(selectedTrackForLyrics.id) === String(canonical.id) ||
        String(selectedTrackForLyrics.title || '').toLowerCase() === canonical.title.toLowerCase())
    ) {
      setSelectedTrackForLyrics((prevSel: any) =>
        prevSel
          ? {
              ...prevSel,
              id: canonical.id,
              title: canonical.title,
              creator: canonical.creator,
              vocalist: canonical.vocalist,
              lyrics: canonical.lyrics,
              field5: canonical.lyrics,
              lirik: canonical.lyrics,
              audioUrl: canonical.audioUrl,
              updatedAt: canonical.updatedAt
            }
          : prevSel
      );
    }

    return { res, canonical };
  };

  const handleSaveInlineLyrics = async () => {
    if (!selectedTrackForLyrics) return;
    try {
      setIsSavingInlineLyrics(true);
      setInlineLyricsFeedback(null);

      const cleanLyrics = inlineLyricsDraft.trim();
      const payload: any = {
        id: selectedTrackForLyrics.id || `playlist-${Date.now()}`,
        section: 'playlist',
        type: 'list',
        field1: selectedTrackForLyrics.audioUrl || '',
        field2: selectedTrackForLyrics.title || '',
        field3: selectedTrackForLyrics.creator || 'Pandu Hizbul Wathan',
        field4: selectedTrackForLyrics.vocalist || 'Paduan Suara HW',
        field5: cleanLyrics,
        judul: selectedTrackForLyrics.title || '',
        title: selectedTrackForLyrics.title || '',
        pencipta: selectedTrackForLyrics.creator || 'Pandu Hizbul Wathan',
        creator: selectedTrackForLyrics.creator || 'Pandu Hizbul Wathan',
        vokalis: selectedTrackForLyrics.vocalist || 'Paduan Suara HW',
        vocalist: selectedTrackForLyrics.vocalist || 'Paduan Suara HW',
        audioUrl: selectedTrackForLyrics.audioUrl || '',
        audiourl: selectedTrackForLyrics.audioUrl || '',
        lirik: cleanLyrics,
        lyrics: cleanLyrics,
        previousTitle: selectedTrackForLyrics.title || '',
        previousUrl: selectedTrackForLyrics.audioUrl || ''
      };

      const { res } = await savePlaylistItemRealtime(payload, selectedTrackForLyrics);
      setIsInlineLyricsEditing(false);
      setInlineLyricsFeedback({
        type: 'success',
        message: res?.spreadsheetSynced
          ? 'Lirik diperbarui & tersimpan realtime ke Google Spreadsheet.'
          : 'Lirik berhasil diperbarui secara realtime.'
      });
      setTimeout(() => setInlineLyricsFeedback(null), 3500);
    } catch (err: any) {
      setInlineLyricsFeedback({
        type: 'error',
        message: err?.message || 'Gagal menyimpan pembaruan lirik.'
      });
    } finally {
      setIsSavingInlineLyrics(false);
    }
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
      const lyricsVal = songFormData.lyrics.trim();
      const titleVal = songFormData.title.trim();
      const audioVal = songFormData.audioUrl.trim();

      const payload: any = {
        id: targetId,
        section: 'playlist',
        type: 'list',
        field1: audioVal,
        field2: titleVal,
        field3: creatorVal,
        field4: vocalistVal,
        field5: lyricsVal,
        judul: titleVal,
        title: titleVal,
        pencipta: creatorVal,
        creator: creatorVal,
        vokalis: vocalistVal,
        vocalist: vocalistVal,
        audioUrl: audioVal,
        audiourl: audioVal,
        lirik: lyricsVal,
        lyrics: lyricsVal,
        previousTitle: editingTrack?.title || '',
        previousUrl: editingTrack?.audioUrl || ''
      };

      const { res } = await savePlaylistItemRealtime(payload, editingTrack);

      setSaveFeedback({
        type: 'success',
        message: res?.spreadsheetSynced
          ? 'Lirik dan data lagu tersimpan realtime ke Google Spreadsheet!'
          : 'Lirik dan data lagu berhasil diperbarui!'
      });

      setTimeout(() => {
        setIsEditModalOpen(false);
      }, 750);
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
        setIsPlayerModalOpen(false);
      }
      await sheetsService.deletePlaylistItem(cleanId, { title: trackTitle });
    } catch (err) {
      console.error('Delete error:', err);
    }
  };

  return (
    <div className="space-y-6 pb-10 selection:bg-emerald-700 selection:text-white">
      {/* LUXURY EXECUTIVE HEADER & FILTER SHOWCASE */}
      <section className="relative overflow-hidden rounded-3xl bg-linear-to-br from-emerald-950 via-slate-900 to-emerald-950 text-white border border-emerald-800/60 shadow-xl">
        {/* Subtle Gold & Emerald Institutional Top Accent Line */}
        <div className="h-1 w-full bg-linear-to-r from-emerald-400 via-amber-400 to-emerald-500" />

        <div className="p-5 sm:p-8 space-y-6 relative">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start sm:items-center gap-4 min-w-0">
              <button
                type="button"
                onClick={() => navigate('/')}
                className="min-h-[44px] min-w-[44px] bg-white/10 hover:bg-white/20 border border-white/15 rounded-xl text-white transition-colors flex items-center justify-center cursor-pointer shrink-0"
                title="Kembali ke Beranda"
              >
                <ArrowLeft size={18} />
              </button>
              <div className="min-w-0">
                <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-amber-300/90">
                  Khazanah Audio &amp; Mars Resmi Hizbul Wathan
                </p>
                <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 mt-1">
                  <h1 className="text-2xl sm:text-3xl font-display font-bold text-white tracking-tight">
                    Playlist Lagu HW
                  </h1>
                  <span className="text-xs font-semibold text-emerald-300 tabular-nums">
                    · {tracks.length} Koleksi Lagu
                  </span>
                </div>
                <p className="text-xs sm:text-sm text-slate-300/85 mt-1 max-w-2xl">
                  Koleksi lagu perjuangan, mars, dan hymne resmi Gerakan Kepanduan Hizbul Wathan beserta lirik dan audio streaming.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2.5 shrink-0">
              {isAdmin && (
                <button
                  type="button"
                  onClick={() => handleOpenEditModal()}
                  className="min-h-[44px] px-4 py-2 bg-amber-400 hover:bg-amber-300 text-slate-950 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shadow-sm"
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
                  clearSheetsCache('contents');
                  clearSheetsCache('playlist');
                  fetchPlaylist(true);
                }}
                disabled={loading}
                className="min-h-[44px] px-3.5 py-2 bg-white/10 hover:bg-white/20 border border-white/15 text-white rounded-xl transition-colors disabled:opacity-50 cursor-pointer flex items-center gap-1.5 text-xs font-semibold whitespace-nowrap"
                title="Perbarui Data dari Spreadsheet"
              >
                <RefreshCw size={15} className={loading ? 'animate-spin text-amber-300' : ''} />
                <span className="hidden sm:inline">Segarkan</span>
              </button>
            </div>
          </div>

          {/* Search & Playback Command Row */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-center pt-1">
            <div className="lg:col-span-7 relative">
              <Search size={17} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-300/80 pointer-events-none" />
              <input
                type="text"
                placeholder="Cari judul lagu, nama pencipta, vokalis, atau penggalan lirik..."
                value={searchQuery || ''}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full bg-white/10 border border-white/15 focus:border-amber-300 focus:bg-white focus:text-slate-900 rounded-xl py-3 pl-10 pr-10 text-sm text-white placeholder:text-slate-300/75 focus:placeholder:text-slate-400 outline-none transition-all"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-300 hover:text-white p-1 rounded-lg hover:bg-white/10 transition-colors cursor-pointer"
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
                className="flex-1 lg:flex-initial min-h-[44px] px-5 py-2.5 bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 active:scale-[0.98] text-slate-950 font-bold text-xs sm:text-sm rounded-xl flex items-center justify-center gap-2 transition-all cursor-pointer whitespace-nowrap shadow-md"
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
                className={`min-h-[44px] px-4 py-2.5 rounded-xl border transition-colors cursor-pointer flex items-center gap-1.5 text-xs font-semibold whitespace-nowrap ${
                  isShuffle
                    ? 'bg-amber-400/20 text-amber-200 border-amber-400/50'
                    : 'bg-white/10 border-white/15 text-slate-200 hover:bg-white/20'
                }`}
                title={isShuffle ? 'Acak Lagu: Aktif' : 'Acak Lagu: Nonaktif'}
              >
                <Shuffle size={15} />
                <span>Acak</span>
              </button>
            </div>
          </div>

          {/* Category Filter Tabs */}
          {categories.length > 2 && (
            <div className="flex items-center gap-1.5 p-1 bg-black/25 border border-white/10 rounded-xl overflow-x-auto no-scrollbar">
              {categories.map((cat) => (
                <button
                  key={`pl-cat-${cat}`}
                  type="button"
                  onClick={() => setSelectedCategory(cat)}
                  className={`px-3.5 py-2 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-all cursor-pointer ${
                    selectedCategory === cat
                      ? 'bg-white text-emerald-950 font-bold shadow-sm'
                      : 'text-slate-300 hover:text-white hover:bg-white/10'
                  }`}
                >
                  {cat === 'all' ? 'Semua Lagu' : cat}
                </button>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Main Content */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {[1, 2, 3, 4, 5, 6].map((n) => (
            <div key={`pl-skeleton-${n}`} className="bg-white rounded-2xl p-5 border border-slate-200/80 animate-pulse space-y-3">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-xl bg-slate-200" />
                <div className="flex-1 space-y-2">
                  <div className="h-4 bg-slate-200 rounded w-3/4" />
                  <div className="h-3 bg-slate-100 rounded w-1/2" />
                </div>
              </div>
              <div className="h-9 bg-slate-100 rounded-xl" />
            </div>
          ))}
        </div>
      ) : filteredTracks.length === 0 ? (
        <div className="py-16 text-center bg-white rounded-3xl border border-slate-200/80 p-8 space-y-4">
          <div className="w-14 h-14 bg-emerald-50 text-emerald-700 rounded-2xl mx-auto flex items-center justify-center border border-emerald-100">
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
              className="relative overflow-hidden bg-slate-950 text-white rounded-2xl p-4 sm:p-5 border border-amber-400/35 cursor-pointer hover:border-amber-300/70 transition-all group shadow-lg"
            >
              <div className="flex items-center justify-between gap-4">
                <div className="flex items-center gap-3.5 min-w-0">
                  <div className={`w-12 h-12 rounded-full bg-linear-to-br ${currentTrack.theme.gradient} flex items-center justify-center border-2 border-amber-300/40 shrink-0 shadow-inner`}>
                    <Disc size={22} className={`text-white ${isPlaying ? 'animate-spin-slow' : ''}`} />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 text-[11px] text-amber-300 font-semibold">
                      <Radio size={12} />
                      <span>{isPlaying ? 'Sedang Diputar' : 'Terpilih'}</span>
                      <span aria-hidden="true">·</span>
                      <span className="truncate text-slate-300 font-normal">{currentTrack.creator}</span>
                    </div>
                    <h3 className="text-sm sm:text-base font-display font-bold text-white truncate mt-0.5">
                      {currentTrack.title}
                    </h3>
                    {nextTrack && (
                      <p className="text-[11px] text-slate-400 truncate mt-0.5">
                        Berikutnya: <span className="text-slate-200">{nextTrack.title}</span>
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handlePlayTrack(currentTrack.index, false);
                    }}
                    className="w-10 h-10 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 flex items-center justify-center transition-colors cursor-pointer shadow-sm"
                    title={isPlaying ? 'Jeda' : 'Putar'}
                  >
                    {isPlaying ? <Pause size={17} fill="currentColor" /> : <Play size={17} fill="currentColor" className="ml-0.5" />}
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleNextTrack();
                    }}
                    className="w-10 h-10 rounded-xl bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-colors cursor-pointer"
                    title="Lagu Selanjutnya"
                  >
                    <SkipForward size={16} fill="currentColor" />
                  </button>
                  <span className="text-xs text-amber-300 font-semibold hidden sm:inline group-hover:underline whitespace-nowrap pl-1">
                    Buka Pemutar &rarr;
                  </span>
                </div>
              </div>
              {duration > 0 && (
                <div className="mt-3 h-1 w-full bg-white/10 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-linear-to-r from-emerald-400 to-amber-300 transition-all duration-150"
                    style={{ width: `${Math.min(100, Math.max(0, (currentTime / duration) * 100))}%` }}
                  />
                </div>
              )}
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
              Sinkronisasi otomatis dengan Dasbor Admin &amp; Google Spreadsheet
            </span>
          </div>

          {/* Luxury Editorial Song Cards Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {filteredTracks.map((track) => {
              const isCurrent = currentTrackIndex === track.index;
              const isThisPlaying = isCurrent && isPlaying;
              const isDrive = isGoogleDriveUrl(track.audioUrl);

              return (
                <article
                  key={track.id || track.index}
                  className={`group relative overflow-hidden rounded-2xl border transition-all duration-200 flex flex-col justify-between ${
                    isCurrent
                      ? 'bg-linear-to-b from-emerald-50/70 via-white to-white border-emerald-500 ring-1 ring-emerald-500/20 shadow-md'
                      : 'bg-white border-slate-200/90 hover:border-emerald-300 hover:shadow-lg hover:shadow-emerald-950/5'
                  }`}
                >
                  {/* Top Luxury Hairline Accent */}
                  <div
                    className={`h-0.5 w-full transition-opacity ${
                      isCurrent
                        ? 'bg-linear-to-r from-emerald-600 via-amber-400 to-emerald-600 opacity-100'
                        : 'bg-linear-to-r from-emerald-600/70 via-amber-400/70 to-emerald-600/70 opacity-0 group-hover:opacity-100'
                    }`}
                  />

                  <div className="p-5 flex-1 flex flex-col justify-between">
                    <div>
                      {/* Editorial Kicker Row */}
                      <div className="flex items-center justify-between gap-2 mb-3.5">
                        <div className="flex items-center gap-2 text-xs min-w-0">
                          <span className="font-mono font-bold text-slate-400 tabular-nums shrink-0">
                            {String(track.index + 1).padStart(2, '0')}
                          </span>
                          <span className="text-slate-300" aria-hidden="true">/</span>
                          <span className="truncate font-semibold text-emerald-800">{track.category}</span>
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          {isDrive && (
                            <span
                              className="inline-flex items-center gap-1 text-[10px] font-medium text-slate-400 mr-1"
                              title="Audio tersimpan di Google Drive"
                            >
                              <HardDrive size={12} />
                            </span>
                          )}
                          {isAdmin && (
                            <>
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
                            </>
                          )}
                        </div>
                      </div>

                      {/* Disc Artwork + Song Identity */}
                      <div className="flex items-start gap-3.5">
                        <div
                          className={`relative w-13 h-13 rounded-full bg-linear-to-br ${track.theme.gradient} flex items-center justify-center text-white shrink-0 border-2 border-white shadow-md ring-1 ring-slate-900/10`}
                        >
                          <Disc size={24} className={isThisPlaying ? 'animate-spin-slow' : ''} />
                          <span className="absolute w-2.5 h-2.5 rounded-full bg-white/90 border border-slate-900/20" />
                        </div>

                        <div className="flex-1 min-w-0">
                          <h3 className="text-base font-display font-bold text-slate-900 leading-snug line-clamp-2 group-hover:text-emerald-900 transition-colors">
                            {track.title}
                          </h3>
                          <div className="mt-1.5 space-y-1 text-xs text-slate-600">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <User size={12} className="text-emerald-700 shrink-0" />
                              <span className="text-slate-400 shrink-0">Pencipta:</span>
                              <span className="font-semibold text-slate-800 truncate">{track.creator}</span>
                            </div>
                            {track.vocalist && (
                              <div className="flex items-center gap-1.5 min-w-0">
                                <Mic size={12} className="text-amber-600 shrink-0" />
                                <span className="text-slate-400 shrink-0">Vokalis:</span>
                                <span className="font-medium text-slate-700 truncate">{track.vocalist}</span>
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Compact 3-Button Action Strip: Lirik · Unduh · Putar */}
                    <div className="mt-4 pt-3.5 border-t border-slate-100 grid grid-cols-3 gap-2">
                      <button
                        type="button"
                        onClick={() => handleOpenLyricsModal(track)}
                        className="h-9 px-2.5 rounded-xl bg-slate-50 hover:bg-emerald-50 border border-slate-200 hover:border-emerald-300 text-slate-700 hover:text-emerald-800 text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                        title="Lihat & Salin Lirik Lagu"
                      >
                        <FileText size={13} className="shrink-0" />
                        <span>Lirik</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleDownload(track)}
                        className="h-9 px-2.5 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-700 text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                        title="Unduh File Audio"
                      >
                        <Download size={13} className="shrink-0" />
                        <span>Unduh</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handlePlayTrack(track.index, true)}
                        className={`h-9 px-2.5 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer whitespace-nowrap shadow-xs ${
                          isThisPlaying
                            ? 'bg-emerald-900 text-amber-300 border border-amber-400/40'
                            : isCurrent
                              ? 'bg-slate-900 text-white hover:bg-black'
                              : 'bg-emerald-700 hover:bg-emerald-800 text-white'
                        }`}
                        title={isThisPlaying ? 'Jeda Audio' : 'Putar Lagu'}
                      >
                        {isThisPlaying ? (
                          <>
                            <Pause size={13} fill="currentColor" className="shrink-0" />
                            <span>Jeda</span>
                          </>
                        ) : (
                          <>
                            <Play size={13} fill="currentColor" className="ml-0.5 shrink-0" />
                            <span>Putar</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      )}

      {/* CENTERED MUSIC PLAYER POP-UP WITH NEXT-TRACK CONTINUITY & QUEUE */}
      <AnimatePresence>
        {isPlayerModalOpen && currentTrack && (
          <motion.div
            key="playlist-player-modal-container"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-md overflow-y-auto"
          >
            <div className="fixed inset-0" onClick={() => handleClosePlayerModal(false)} />
            <motion.div
              initial={{ scale: 0.94, opacity: 0, y: 16 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.94, opacity: 0, y: 16 }}
              transition={{ duration: 0.18 }}
              className="bg-slate-950 text-white w-full max-w-md rounded-3xl shadow-2xl overflow-hidden border border-emerald-700/40 flex flex-col relative z-10 my-4"
            >
              <div className="h-1 w-full bg-linear-to-r from-emerald-500 via-amber-400 to-emerald-500" />

              <div className="p-4 sm:p-5 border-b border-white/10 flex items-center justify-between">
                <div className="flex items-center gap-2 text-xs font-semibold text-amber-300">
                  <Radio size={14} />
                  <span>{isPlaying ? 'Memutar Audio' : 'Pemutar Musik HW'}</span>
                  <span className="text-slate-500 font-mono tabular-nums">
                    ({(currentTrackIndex ?? 0) + 1}/{tracks.length})
                  </span>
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

              <div className="p-6 pb-5 flex flex-col items-center justify-center text-center bg-radial from-emerald-950/50 to-slate-950">
                <div className={`w-34 h-34 sm:w-38 sm:h-38 rounded-full bg-linear-to-br ${currentTrack.theme.gradient} flex items-center justify-center text-white shadow-2xl border-4 border-amber-300/25 overflow-hidden relative my-1`}>
                  <Disc size={76} className={isPlaying ? 'animate-spin-slow' : ''} />
                  <div className="absolute w-9 h-9 rounded-full bg-slate-950 border-2 border-amber-300/40" />
                </div>

                <div className="mt-4 space-y-1 max-w-xs">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-emerald-400">
                    {currentTrack.category}
                  </p>
                  <h3 className="text-lg sm:text-xl font-display font-bold text-white leading-snug break-words">
                    {currentTrack.title}
                  </h3>
                  <p className="text-xs text-slate-300">
                    Cipt. {currentTrack.creator}
                    {currentTrack.vocalist ? ` · ${currentTrack.vocalist}` : ''}
                  </p>
                  {isGoogleDriveUrl(currentTrack.audioUrl) && (
                    <span className="inline-flex items-center gap-1 text-[11px] text-sky-300 pt-0.5">
                      <HardDrive size={11} />
                      <span>Streaming Audio Google Drive</span>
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
                      isShuffle ? 'text-amber-300 bg-amber-400/15 border border-amber-400/35' : 'text-slate-400 hover:text-white'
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
                    className="w-14 h-14 bg-emerald-500 hover:bg-emerald-400 text-slate-950 rounded-2xl flex items-center justify-center shadow-lg transition-colors cursor-pointer"
                    title={isPlaying ? 'Jeda' : 'Putar'}
                  >
                    {isPlaying ? <Pause size={24} fill="currentColor" /> : <Play size={24} fill="currentColor" className="ml-0.5" />}
                  </button>

                  <button
                    type="button"
                    onClick={handleNextTrack}
                    className="p-3 text-slate-300 hover:text-amber-300 transition-colors cursor-pointer"
                    title="Lanjutkan ke Lagu Berikutnya"
                  >
                    <SkipForward size={22} fill="currentColor" />
                  </button>

                  <button
                    type="button"
                    onClick={toggleLoopMode}
                    className={`p-2.5 rounded-xl transition-colors cursor-pointer ${
                      loopMode !== 'off' ? 'text-emerald-300 bg-emerald-500/15 border border-emerald-500/35' : 'text-slate-400 hover:text-white'
                    }`}
                    title={`Putar Berkelanjutan: ${loopMode === 'all' ? 'Lanjut Semua Lagu' : loopMode === 'one' ? 'Ulang Satu Lagu' : 'Mati'}`}
                  >
                    {loopMode === 'one' ? <Repeat1 size={18} /> : <Repeat size={18} />}
                  </button>
                </div>

                {/* Next Track Preview + Expandable Upcoming Queue inside Pop-up */}
                {tracks.length > 1 && nextTrack && (
                  <div className="rounded-2xl bg-white/5 border border-white/10 overflow-hidden">
                    <div className="px-3.5 py-2.5 flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={handleNextTrack}
                        className="flex-1 min-w-0 text-left flex items-center gap-2.5 group cursor-pointer"
                        title="Klik untuk langsung memutar lagu berikutnya"
                      >
                        <div className="w-8 h-8 rounded-lg bg-emerald-500/20 text-emerald-300 flex items-center justify-center shrink-0 border border-emerald-500/30">
                          <SkipForward size={14} />
                        </div>
                        <div className="min-w-0">
                          <span className="text-[10px] font-semibold uppercase tracking-wider text-amber-300 block">
                            Lagu Berikutnya · Klik untuk Lanjut
                          </span>
                          <p className="text-xs font-semibold text-white truncate group-hover:text-emerald-300 transition-colors">
                            {nextTrack.title}
                          </p>
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => setShowPlayerQueue((v) => !v)}
                        className="px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-[11px] font-semibold text-slate-200 flex items-center gap-1 shrink-0 cursor-pointer transition-colors"
                        title="Lihat Antrean Lagu"
                      >
                        <ListMusic size={13} />
                        <span>Antrean</span>
                        {showPlayerQueue ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                      </button>
                    </div>

                    {showPlayerQueue && (
                      <div className="border-t border-white/10 max-h-40 overflow-y-auto divide-y divide-white/5">
                        {upcomingQueueTracks.map((qTrack) => (
                          <button
                            key={`queue-${qTrack.id || qTrack.index}`}
                            type="button"
                            onClick={() => {
                              setCurrentTrackIndex(qTrack.index);
                              setIsPlaying(true);
                            }}
                            className="w-full px-3.5 py-2 text-left hover:bg-white/10 flex items-center justify-between gap-2 transition-colors cursor-pointer"
                          >
                            <div className="min-w-0 flex items-center gap-2.5">
                              <span className="text-[11px] font-mono text-slate-400 tabular-nums shrink-0">
                                {String(qTrack.index + 1).padStart(2, '0')}
                              </span>
                              <div className="min-w-0">
                                <p className="text-xs font-medium text-white truncate">{qTrack.title}</p>
                                <p className="text-[10px] text-slate-400 truncate">{qTrack.creator}</p>
                              </div>
                            </div>
                            <Play size={12} className="text-emerald-400 shrink-0" />
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                <div className="pt-3 border-t border-white/10 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleOpenLyricsModal(currentTrack)}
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

      {/* LYRICS & REALTIME INLINE EDIT MODAL */}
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
            <div className="absolute inset-0" onClick={() => !isSavingInlineLyrics && setSelectedTrackForLyrics(null)} />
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
                  disabled={isSavingInlineLyrics}
                  className="absolute top-4 right-4 p-2 bg-black/20 hover:bg-black/40 rounded-xl text-white transition-colors cursor-pointer disabled:opacity-50"
                  title="Tutup Modal"
                >
                  <X size={18} />
                </button>

                <p className="text-xs text-white/80 font-medium">{selectedTrackForLyrics.category}</p>
                <h3 className="text-xl sm:text-2xl font-display font-bold text-white leading-tight mt-1 pr-8">
                  {selectedTrackForLyrics.title}
                </h3>

                <div className="mt-3 pt-3 border-t border-white/15 flex flex-wrap items-center justify-between gap-2 text-xs text-white/90">
                  <span>
                    Pencipta: <strong>{selectedTrackForLyrics.creator}</strong>
                    {selectedTrackForLyrics.vocalist ? ` · Vokalis: ${selectedTrackForLyrics.vocalist}` : ''}
                  </span>
                  {isAdmin && (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setIsInlineLyricsEditing((v) => !v);
                          setInlineLyricsFeedback(null);
                          setInlineLyricsDraft(
                            selectedTrackForLyrics.lyrics && !selectedTrackForLyrics.lyrics.includes('Lirik lagu belum tersedia')
                              ? selectedTrackForLyrics.lyrics
                              : ''
                          );
                        }}
                        className="px-3 py-1 rounded-lg bg-white/20 hover:bg-white/30 text-white text-xs font-semibold flex items-center gap-1 transition-colors cursor-pointer"
                      >
                        <Edit2 size={12} />
                        <span>{isInlineLyricsEditing ? 'Batal Edit' : 'Edit Lirik'}</span>
                      </button>
                    </div>
                  )}
                </div>
              </div>

              <div className="p-6 overflow-y-auto space-y-4 flex-1">
                {inlineLyricsFeedback && (
                  <div
                    className={`p-3 rounded-xl text-xs font-semibold flex items-center gap-2 ${
                      inlineLyricsFeedback.type === 'success'
                        ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                        : 'bg-rose-50 text-rose-800 border border-rose-200'
                    }`}
                  >
                    {inlineLyricsFeedback.type === 'success' ? (
                      <CheckCircle2 size={15} className="text-emerald-600 shrink-0" />
                    ) : (
                      <AlertCircle size={15} className="text-rose-600 shrink-0" />
                    )}
                    <span>{inlineLyricsFeedback.message}</span>
                  </div>
                )}

                <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                  <h4 className="text-xs font-semibold text-slate-500 flex items-center gap-1.5">
                    <FileText size={14} className="text-emerald-700" />
                    Lirik Lagu
                  </h4>

                  {!isInlineLyricsEditing && (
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
                  )}
                </div>

                {isInlineLyricsEditing && isAdmin ? (
                  <div className="space-y-3">
                    <textarea
                      rows={9}
                      value={inlineLyricsDraft}
                      onChange={(e) => setInlineLyricsDraft(e.target.value)}
                      placeholder="Ketik atau tempel bait-bait lirik lagu di sini..."
                      className="w-full bg-slate-50 border border-emerald-300 focus:border-emerald-600 focus:bg-white rounded-2xl p-4 text-xs sm:text-sm text-slate-800 outline-none leading-relaxed"
                    />
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] text-slate-500">
                        Menyimpan langsung ke aplikasi &amp; Google Spreadsheet
                      </span>
                      <button
                        type="button"
                        onClick={handleSaveInlineLyrics}
                        disabled={isSavingInlineLyrics}
                        className="px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
                      >
                        {isSavingInlineLyrics ? (
                          <>
                            <Loader2 size={14} className="animate-spin" />
                            <span>Menyimpan...</span>
                          </>
                        ) : (
                          <>
                            <Save size={14} />
                            <span>Simpan Lirik Realtime</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="bg-slate-50 p-4 sm:p-5 rounded-2xl border border-slate-200/70">
                    <pre className="whitespace-pre-wrap font-sans text-xs sm:text-sm font-medium text-slate-800 leading-relaxed">
                      {selectedTrackForLyrics.lyrics || 'Lirik lagu belum tersedia.'}
                    </pre>
                  </div>
                )}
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
                    <p className="text-xs text-slate-400">Tersimpan realtime ke Google Spreadsheet</p>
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
                      Link Google Drive terdeteksi (ID: {extractGoogleDriveFileId(songFormData.audioUrl)}). Mendukung streaming langsung jika file diset publik (&ldquo;Siapa saja yang memiliki link&rdquo;).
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
                  onError={handlePreviewAudioError}
                />

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-700 flex items-center justify-between">
                    <span className="flex items-center gap-1.5">
                      <FileText size={13} className="text-emerald-700" />
                      Lirik Lagu Lengkap
                    </span>
                    <span className="text-[11px] text-slate-400">Tersimpan realtime</span>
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
                    Perubahan lirik dan audio disimpan realtime ke Google Spreadsheet &amp; langsung sinkron ke Beranda.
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
