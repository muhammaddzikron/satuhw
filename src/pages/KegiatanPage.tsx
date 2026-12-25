import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { useNavigate, useLocation, Link } from 'react-router-dom';
import { motion, AnimatePresence } from 'motion/react';
import {
  isParticipantOfActivity,
  isOnlyTrainingActivity,
  sortActivityAppsByDate,
  sortActivitiesNewestFirst,
  isExternalRegistration,
  getExternalLinks,
  ExternalRegistrationLinkItem,
  buildActivityShareWhatsAppUrl,
  buildActivityParticipantsRecapText,
  buildActivityParticipantsWhatsAppUrl,
  hasActivityFee
} from '../utils/activityUtils';
import { 
  Calendar, 
  MapPin, 
  Tag, 
  Users, 
  CheckCircle2, 
  ChevronRight, 
  ArrowLeft, 
  Search, 
  Info, 
  Sparkles, 
  CreditCard, 
  ShieldCheck, 
  Clock, 
  Loader2, 
  Check, 
  X,
  Share2,
  Award,
  Send,
  UserCheck,
  UserPlus,
  Plus,
  Edit3,
  Trash2,
  Music,
  Download,
  Volume2,
  Upload,
  FileText,
  MessageCircle,
  Copy,
  ExternalLink,
  Youtube,
  Play,
  Globe,
  Link2,
  LayoutGrid,
  Tent,
  Landmark,
  QrCode,
  Eye
} from 'lucide-react';
import { formatAudioUrl, handleAudioFileUpload } from '../utils/audioUtils';
import { formatDocumentUrl, handleDocumentFileUpload, handleDownloadDocument } from '../utils/documentUtils';
import { getDriveDirectLink, getCorsSafeUrl, cn } from '../lib/utils';
import {
  ACTIVITY_UNSUR_OPTIONS,
  ACTIVITY_JABATAN_OPTIONS,
  ACTIVITY_KATEGORI_UNDANGAN_OPTIONS,
  ACTIVITY_KWARDA_OPTIONS,
  ACTIVITY_QABILAH_PTMA_OPTIONS,
  withCurrentOption,
  normalizeActivityParticipantOrigin
} from '../data/activityFormOptions';
import { ThemeSongPlayer } from '../components/ThemeSongPlayer';
import { KegiatanPiagamModal } from '../components/qr/KegiatanPiagamModal';
import { AdminQrScannerModal } from '../components/qr/AdminQrScannerModal';
import { AdminAttendanceRecapPanel } from '../components/qr/AdminAttendanceRecapPanel';
import {
  hasValidKtaNumber,
  KTA_REGISTRATION_URL,
  MISSING_KTA_PIAGAM_MESSAGE
} from '../utils/kegiatanPiagamGenerator';
import { useAuthStore } from '../store/useAuthStore';
import { sheetsService, clearSheetsCache } from '../services/sheetsService';
import { KWARDA_QABILAH_JATENG } from '../data/kwardaList';
import { CopyAccountButton } from '../components/CopyAccountButton';
import { uploadImageToDrive } from '../utils/imageUploadUtils';
import {
  canCreateActivity,
  canDeleteSpecificActivity,
  canManageActivity,
  isActivityCreator,
  isAdminPortalUser,
  isKwardaPtmaRoleUser,
  isPanduAdminUser,
  isSuperAdminUser
} from '../utils/authRoles';
import { resolveUserOrgAccess } from '../utils/kwardaPtmaUtils';
import { buildWaDigits } from '../utils/contentUtils';
import { qrAttendanceService } from '../services/qrAttendanceService';
import type { MemberAttendanceHistoryItem } from '../types';

export default function KegiatanPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { user, isAuthenticated } = useAuthStore();

  const isAdmin = isAdminPortalUser(user);
  const isKwardaPtma = isKwardaPtmaRoleUser(user);
  const canCreate = canCreateActivity(user);
  const canViewWaContact = Boolean((isAuthenticated && user) || isAdmin || isSuperAdminUser(user));
  const userOrgAccess = useMemo(() => (user ? resolveUserOrgAccess(user) : null), [user]);
  const [myAttendanceHistory, setMyAttendanceHistory] = useState<MemberAttendanceHistoryItem[]>([]);
  const [myPiagamTarget, setMyPiagamTarget] = useState<{ activity: any; ktaNumber: string; myAtt: MemberAttendanceHistoryItem } | null>(null);
  const [missingKtaPiagamOpen, setMissingKtaPiagamOpen] = useState(false);

  // Owner / Admin QR Scanner, Attendance Recap & Rekap WA Modal State
  const [scannerActivity, setScannerActivity] = useState<any | null>(null);
  const [presensiActivity, setPresensiActivity] = useState<any | null>(null);
  const [rekapWaActivity, setRekapWaActivity] = useState<any | null>(null);
  const [copiedRekapWa, setCopiedRekapWa] = useState(false);

  const [activities, setActivities] = useState<any[]>(() => {
    try {
      const stored = localStorage.getItem('hw_activities');
      if (stored) {
        const parsed = JSON.parse(stored);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch (e) {}
    return [];
  });
  const [activityApps, setActivityApps] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('Semua');

  const [selectedActivity, setSelectedActivity] = useState<any | null>(null);
  const [isDetailModalOpen, setIsDetailModalOpen] = useState(false);
  const [isRegisterModalOpen, setIsRegisterModalOpen] = useState(false);

  const [isParticipantsModalOpen, setIsParticipantsModalOpen] = useState(false);
  const [selectedActivityForParticipants, setSelectedActivityForParticipants] = useState<any | null>(null);
  const [participantsModalSearch, setParticipantsModalSearch] = useState('');
  const [detailParticipantsSearch, setDetailParticipantsSearch] = useState('');

  // Add & Edit Activity Modal State
  const [isAddActivityModalOpen, setIsAddActivityModalOpen] = useState(false);
  const [editingActivity, setEditingActivity] = useState<any | null>(null);
  const [newActivityForm, setNewActivityForm] = useState({
    namaKegiatan: '',
    kategori: 'Rapat HW',
    tanggal: '',
    lokasi: '',
    biaya: 'Gratis',
    kuota: 'Terbuka',
    penyelenggara: 'Kwartir Wilayah HW Jawa Tengah',
    gambarUrl: '',
    youtubeUrl: '',
    deskripsi: '',
    status: 'Buka',
    registrationType: 'internal' as 'internal' | 'external',
    externalLinks: [
      { id: '1', label: 'Formulir Pendaftaran (Google Form)', url: '' }
    ] as ExternalRegistrationLinkItem[],
    themeSongUrl: '',
    themeSongTitle: '',
    proposalUrl: '',
    rekeningPembayaran: 'Bank Syariah Indonesia (BSI) 7307427448 a.n. Kwarwil HW Jateng',
    konfirmasiPembayaran: '089688754000'
  });
  const [isSavingActivity, setIsSavingActivity] = useState(false);
  const [toastMsg, setToastMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const showToast = useCallback((type: 'success' | 'error', text: string) => {
    setToastMsg({ type, text });
    setTimeout(() => {
      setToastMsg(prev => (prev && prev.text === text ? null : prev));
    }, 4000);
  }, []);

  // Activity Participant Edit / Delete State (Admin or Activity Creator Owner)
  const [editingParticipant, setEditingParticipant] = useState<any | null>(null);
  const [isEditParticipantModalOpen, setIsEditParticipantModalOpen] = useState(false);
  const [isSavingParticipant, setIsSavingParticipant] = useState(false);
  const [participantEditError, setParticipantEditError] = useState<string>('');

  const resolveActivityForParticipant = useCallback(
    (participant: any, explicitActivity?: any) => {
      if (explicitActivity) return explicitActivity;
      const pid = String(participant?.activityId || participant?.activity_id || participant?.kegiatanId || '').trim();
      if (pid) {
        const found = activities.find((a) => String(a?.id || '').trim() === pid);
        if (found) return found;
      }
      return selectedActivityForParticipants || selectedActivity || null;
    },
    [activities, selectedActivityForParticipants, selectedActivity]
  );

  const handleStartEditParticipant = (participant: any, explicitActivity?: any) => {
    const targetAct = resolveActivityForParticipant(participant, explicitActivity);
    if (!canManageActivity(user, targetAct)) {
      showToast('error', 'Anda hanya dapat mengelola peserta pada kegiatan yang Anda buat sendiri.');
      return;
    }
    const normalizedOrigin = normalizeActivityParticipantOrigin(participant);
    setParticipantEditError('');
    setEditingParticipant({
      ...participant,
      _originalId: participant.id || '',
      _originalNama: participant.namaLengkap || participant.nama || '',
      _originalNoHp: participant.noHp || participant.noWa || '',
      _originalActivityId: participant.activityId || participant.activity_id || participant.kegiatanId || (targetAct?.id || ''),
      id: participant.id,
      activityId: participant.activityId || participant.activity_id || participant.kegiatanId || (targetAct?.id || ''),
      namaLengkap: participant.namaLengkap || participant.nama || '',
      noKta: participant.noKta || participant.nomorKta || '',
      noHp: participant.noHp || participant.noWa || '',
      email: participant.email || '',
      unsur: normalizedOrigin.unsur,
      utusan: normalizedOrigin.utusan,
      qabilahPtma: normalizedOrigin.qabilahPtma,
      qabilah: normalizedOrigin.qabilahPtma,
      jabatan: participant.jabatan || 'Anggota',
      kategoriUndangan: participant.kategoriUndangan || participant.kategori || 'Tidak Ada / Umum'
    });
    setIsEditParticipantModalOpen(true);
  };

  const handleSaveParticipant = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingParticipant) return;
    const targetAct = resolveActivityForParticipant(editingParticipant);
    if (!canManageActivity(user, targetAct)) {
      setParticipantEditError('Anda hanya dapat mengubah data peserta pada kegiatan yang Anda buat sendiri.');
      return;
    }
    if (!editingParticipant.namaLengkap?.trim()) {
      setParticipantEditError('Nama peserta wajib diisi.');
      return;
    }
    if (!editingParticipant.noHp?.trim()) {
      setParticipantEditError('Nomor WhatsApp / HP wajib diisi.');
      return;
    }

    setParticipantEditError('');
    setIsSavingParticipant(true);
    try {
      const cleanKta = String(editingParticipant.noKta || editingParticipant.nomorKta || '').trim();
      const selectedUnsur = String(editingParticipant.unsur || 'Kwarwil HW Jateng').trim();
      const resolvedUtusan =
        selectedUnsur === 'Kwarda HW'
          ? String(editingParticipant.utusan || ACTIVITY_KWARDA_OPTIONS[0]).trim()
          : selectedUnsur === 'Qabilah PTMA'
            ? String(editingParticipant.qabilahPtma || ACTIVITY_QABILAH_PTMA_OPTIONS[0] || '').trim()
            : selectedUnsur;
      const resolvedPtma =
        selectedUnsur === 'Qabilah PTMA'
          ? String(editingParticipant.qabilahPtma || ACTIVITY_QABILAH_PTMA_OPTIONS[0] || '').trim()
          : '';

      const partToSave = {
        ...editingParticipant,
        nama: editingParticipant.namaLengkap.trim(),
        namaLengkap: editingParticipant.namaLengkap.trim(),
        noKta: cleanKta,
        nomorKta: cleanKta,
        noHp: editingParticipant.noHp.trim(),
        noWa: editingParticipant.noHp.trim(),
        unsur: selectedUnsur,
        utusan: resolvedUtusan,
        qabilahPtma: resolvedPtma,
        qabilah: resolvedPtma,
        asalKwarda: resolvedUtusan,
        jabatan: editingParticipant.jabatan?.trim() || 'Anggota',
        kategoriUndangan: editingParticipant.kategoriUndangan?.trim() || 'Tidak Ada / Umum',
        kategori: editingParticipant.kategoriUndangan?.trim() || 'Tidak Ada / Umum',
        updatedAt: new Date().toISOString()
      };

      // Save to Google Spreadsheet & cache (with retry & validation)
      const savedPart = await sheetsService.registerActivity(partToSave);
      setActivityApps(prev =>
        (prev || []).map(a =>
          String(a.id) === String(partToSave.id) || String(a.id) === String(editingParticipant._originalId || '')
            ? (savedPart || partToSave)
            : a
        )
      );

      clearSheetsCache('activityApplications');
      const updated = await sheetsService.getActivityApplications(true);
      if (updated && updated.length > 0) {
        setActivityApps(updated);
      }
      setIsEditParticipantModalOpen(false);
      setEditingParticipant(null);
      showToast('success', 'Data peserta berhasil diperbarui.');
    } catch (err: any) {
      setParticipantEditError('Gagal memperbarui data peserta: ' + (err?.message || 'Cek koneksi internet'));
    } finally {
      setIsSavingParticipant(false);
    }
  };

  const handleDeleteParticipant = async (participant: any, explicitActivity?: any) => {
    const targetAct = resolveActivityForParticipant(participant, explicitActivity);
    if (!canManageActivity(user, targetAct)) {
      showToast('error', 'Anda hanya dapat menghapus data peserta pada kegiatan yang Anda buat sendiri.');
      return;
    }
    const participantName = participant.namaLengkap || participant.nama || 'Peserta';
    if (!window.confirm(`Apakah Anda yakin ingin menghapus peserta "${participantName}" dari kegiatan ini? Data pendaftaran akan dihapus secara permanen.`)) {
      return;
    }

    try {
      const partId = String(participant.id);
      // Optimistic state update
      setActivityApps(prev => (prev || []).filter(a => String(a.id) !== partId));

      // Delete from Google Spreadsheet & cache
      await sheetsService.deleteActivityApplication(partId);
      clearSheetsCache('activityApplications');
      const updated = await sheetsService.getActivityApplications(true);
      if (updated) {
        setActivityApps(updated);
      }
      showToast('success', `Peserta "${participantName}" berhasil dihapus dari kegiatan.`);
    } catch (err: any) {
      showToast('error', 'Gagal menghapus data peserta: ' + (err.message || 'Cek koneksi internet'));
    }
  };

  const handleDownloadThemeSong = async (url: string, fileName?: string) => {
    if (!url) return;
    try {
      const name = fileName || 'Themesong_Kegiatan.mp3';
      const cleanName = name.toLowerCase().endsWith('.mp3') ? name : `${name}.mp3`;
      const res = await fetch(url);
      if (!res.ok) throw new Error('Fetch failed');
      const blob = await res.blob();
      const blobUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = blobUrl;
      a.download = cleanName;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(blobUrl);
    } catch (e) {
      const a = document.createElement('a');
      a.href = url;
      a.target = '_blank';
      a.download = fileName || 'Themesong_Kegiatan.mp3';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    }
  };
  const kwardaOptions = KWARDA_QABILAH_JATENG.slice(0, 35).map(item => item.name);
  const qabilahPtmaOptions = KWARDA_QABILAH_JATENG.slice(35).map(item => item.name);

  // Registration Form State
  const [formData, setFormData] = useState({
    namaLengkap: '',
    noKta: '',
    unsur: 'Kwarwil HW Jateng',
    utusan: 'Kabupaten Banyumas',
    qabilahPtma: 'Universitas Muhammadiyah Surakarta (UMS)',
    jabatan: 'Anggota',
    kategoriUndangan: 'Peserta',
    noHp: ''
  });

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [regSuccess, setRegSuccess] = useState<any | null>(null);

  const [activityCategoriesList, setActivityCategoriesList] = useState<string[]>(['Rapat HW', 'Silaturahmi', 'Perkemahan', 'Musyawarah']);

  useEffect(() => {
    // 1. Subscribe to updates from Google Spreadsheet & local cache
    const unsubCategories = sheetsService.subscribeToActivityCategories((cats: string[]) => {
      if (cats && Array.isArray(cats)) setActivityCategoriesList(cats);
    });

    const unsubActivities = sheetsService.subscribeToActivities((acts: any[]) => {
      if (acts && Array.isArray(acts)) {
        setActivities(acts);
      }
      setIsLoading(false);
    });

    const unsubApps = sheetsService.subscribeToActivityApplications((apps: any[]) => {
      if (apps && Array.isArray(apps)) setActivityApps(apps);
    });

    // 2. Fresh fetch from Google Spreadsheet so edits & deletions are always realtime
    sheetsService.getActivityCategories(true).then(cats => {
      if (Array.isArray(cats)) {
        setActivityCategoriesList(cats);
      }
    }).catch(() => {});

    sheetsService.getActivities(true).then(acts => {
      if (Array.isArray(acts)) {
        setActivities(acts);
      }
      setIsLoading(false);
    }).catch(() => {
      setIsLoading(false);
    });

    sheetsService.getActivityApplications().then(apps => {
      if (Array.isArray(apps)) {
        setActivityApps(apps);
      }
    }).catch(() => {});

    return () => {
      unsubCategories();
      unsubActivities();
      unsubApps();
    };
  }, []);

  useEffect(() => {
    if (user) {
      setFormData(prev => ({
        ...prev,
        namaLengkap: user.namaLengkap || prev.namaLengkap,
        noKta: (user as any)?.noKta || (user as any)?.nomorKta || prev.noKta,
        noHp: user.noHp || prev.noHp,
        utusan: user.asalKwarda || prev.utusan,
        qabilahPtma: user.qabilah || prev.qabilahPtma
      }));
    }
  }, [user]);

  const lastDeepLinkedIdRef = useRef<string>('');

  useEffect(() => {
    const hashParams = new URLSearchParams(location.search || '');
    const windowParams = typeof window !== 'undefined' ? new URLSearchParams(window.location.search || '') : new URLSearchParams();
    const queryActId = (
      hashParams.get('id') ||
      hashParams.get('kegiatan') ||
      hashParams.get('activityId') ||
      windowParams.get('id') ||
      windowParams.get('kegiatan') ||
      windowParams.get('activityId') ||
      ''
    ).trim();

    if (queryActId && activities.length > 0 && lastDeepLinkedIdRef.current !== queryActId) {
      const targetIdLower = queryActId.toLowerCase();
      const foundByQuery = activities.find(a => {
        const aid = String(a?.id || '').trim().toLowerCase();
        if (aid === targetIdLower) return true;
        if (
          (aid === 'keg-silaturahmi-pelatih' || aid === 'keg-1') &&
          (targetIdLower === 'keg-silaturahmi-pelatih' || targetIdLower === 'keg-1')
        ) {
          return true;
        }
        return false;
      });

      if (foundByQuery) {
        const statusLower = String(foundByQuery.status || '').trim().toLowerCase();
        const isClosed = statusLower === 'selesai' || statusLower === 'tutup';
        if (!isClosed || isAdmin || canManageActivity(user, foundByQuery)) {
          lastDeepLinkedIdRef.current = queryActId;
          setSelectedActivity(foundByQuery);
          const openRegParam = hashParams.get('daftar') || windowParams.get('daftar');
          if (openRegParam === '1' || openRegParam === 'true') {
            setIsRegisterModalOpen(true);
          } else {
            setIsDetailModalOpen(true);
          }
          return;
        }
      }
    }

    if (location.state?.selectedActivityId || location.state?.activity) {
      const actId = location.state.selectedActivityId || location.state.activity?.id;
      const found = activities.find(a => a.id === actId);
      const target = found || location.state.activity;
      if (target) {
        const statusLower = String(target.status || '').trim().toLowerCase();
        const isClosed = statusLower === 'selesai' || statusLower === 'tutup';
        if (isClosed && !isAdmin && !canManageActivity(user, target)) {
          return; // Restrict completed/closed activity access to admins & activity creator
        }
        setSelectedActivity(target);
        if (location.state.openRegister) {
          setIsRegisterModalOpen(true);
        } else {
          setIsDetailModalOpen(true);
        }
      }
    }
  }, [location.search, location.state, activities, isAdmin, user]);

  useEffect(() => {
    if (selectedActivity && activities.length > 0) {
      const updated = activities.find(a => a.id === selectedActivity.id);
      if (updated) {
        setSelectedActivity(updated);
      }
    }
  }, [activities]);

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    if (params.get('tab') === 'saya' && isAuthenticated && user) {
      setSelectedCategory('Kegiatan Saya');
    }
  }, [location.search, isAuthenticated, user]);

  // Load logged-in member's QR attendance history so attended events appear in "Kegiatan Saya"
  useEffect(() => {
    if (!isAuthenticated || !user) {
      setMyAttendanceHistory([]);
      if (selectedCategory === 'Kegiatan Saya') {
        setSelectedCategory('Semua');
      }
      return;
    }
    let cancelled = false;
    const loadMyAttendance = async (forceRefresh = false) => {
      try {
        const hist = await qrAttendanceService.getMyAttendanceHistory(forceRefresh);
        if (!cancelled) setMyAttendanceHistory(hist);
      } catch {
        // Keep existing state on transient error
      }
    };
    void loadMyAttendance(false);
    const onAttendanceUpdated = () => void loadMyAttendance(true);
    window.addEventListener('qr_attendance_updated', onAttendanceUpdated);
    return () => {
      cancelled = true;
      window.removeEventListener('qr_attendance_updated', onAttendanceUpdated);
    };
  }, [isAuthenticated, user?.id, user?.email, (user as any)?.noKta, (user as any)?.nomorKta, user?.nbm]);

  const myAttendanceByEvent = useMemo(() => {
    const byId = new Map<string, MemberAttendanceHistoryItem>();
    const byTitle = new Map<string, MemberAttendanceHistoryItem>();
    myAttendanceHistory.forEach((item) => {
      if (item.eventId) byId.set(String(item.eventId).trim(), item);
      const normTitle = String(item.eventName || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
      if (normTitle) byTitle.set(normTitle, item);
    });
    return { byId, byTitle };
  }, [myAttendanceHistory]);

  const getMyAttendanceForActivity = useCallback((act: any): MemberAttendanceHistoryItem | undefined => {
    if (!act) return undefined;
    const id = String(act.id || '').trim();
    if (id && myAttendanceByEvent.byId.has(id)) {
      return myAttendanceByEvent.byId.get(id);
    }
    const normTitle = String(act.namaKegiatan || act.title || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
    if (normTitle && myAttendanceByEvent.byTitle.has(normTitle)) {
      return myAttendanceByEvent.byTitle.get(normTitle);
    }
    return undefined;
  }, [myAttendanceByEvent]);

  const isUserRegisteredForActivity = useCallback((act: any): boolean => {
    if (!isAuthenticated || !user || !act) return false;
    const uId = String(user.id || '').trim();
    const uEmail = String(user.email || '').trim().toLowerCase();
    const normKta = (k: any) => String(k || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    const uKta = normKta((user as any).noKta || (user as any).nomorKta || (user as any).nbm);
    const normP = (p: any) => {
      let s = String(p || '').replace(/\D/g, '');
      if (s.startsWith('0')) s = s.slice(1);
      else if (s.startsWith('62')) s = s.slice(2);
      return s;
    };
    const uPhone = normP(user.noHp);

    return activityApps.some((app: any) => {
      if (!isParticipantOfActivity(app, act)) return false;
      const aId = String(app.userId || app.memberId || '').trim();
      const aEmail = String(app.email || '').trim().toLowerCase();
      const aKta = normKta(app.noKta || app.nomorKta || app.nbm);
      const aPhone = normP(app.noHp || app.noWa);
      return (
        (uId && aId && uId === aId) ||
        (uEmail && aEmail && uEmail === aEmail) ||
        (uKta && uKta.length >= 4 && aKta && uKta === aKta) ||
        (uPhone && uPhone.length >= 8 && aPhone && uPhone === aPhone)
      );
    });
  }, [isAuthenticated, user, activityApps]);

  const categories = useMemo(() => [
    'Semua',
    ...(isAuthenticated && user ? ['Kegiatan Saya'] : []),
    ...activityCategoriesList.filter(c => c !== 'Semua' && c !== 'Kegiatan Saya' && c.toLowerCase() !== 'pelatihan' && c.toLowerCase() !== 'kegiatan pelatihan')
  ], [activityCategoriesList, isAuthenticated, user]);

  // Accurate participant counting per activity (excluding activities with external registration)
  const participantCountMap = useMemo(() => {
    const map: Record<string, number> = {};
    if (!activityApps?.length || !activities?.length) return map;
    for (const act of activities) {
      if (!act?.id || isExternalRegistration(act)) continue;
      map[act.id] = activityApps.filter(app => isParticipantOfActivity(app, act)).length;
    }
    return map;
  }, [activityApps, activities]);

  const activeParticipantsList = useMemo(() => {
    if (!selectedActivityForParticipants || !activityApps?.length) return [];
    if (isExternalRegistration(selectedActivityForParticipants)) return [];
    const filtered = activityApps.filter(app => isParticipantOfActivity(app, selectedActivityForParticipants));
    return sortActivityAppsByDate(filtered, true);
  }, [selectedActivityForParticipants, activityApps]);

  const filteredActiveParticipantsList = useMemo(() => {
    const indexed = activeParticipantsList.map((app, idx) => ({ app, orderNo: idx + 1 }));
    const q = participantsModalSearch.trim().toLowerCase();
    if (!q) return indexed;
    return indexed.filter(({ app, orderNo }) => {
      const haystack = [
        `#${orderNo}`,
        String(orderNo),
        app.namaLengkap,
        app.noKta,
        app.nomorKta,
        app.utusan,
        app.qabilahPtma,
        app.unsur,
        app.asalDaerah,
        app.kwarda,
        app.jabatan,
        app.kategoriUndangan,
        app.kategori,
        canViewWaContact ? (app.noHp || app.noWa) : ''
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [activeParticipantsList, participantsModalSearch, canViewWaContact]);

  const detailParticipantsList = useMemo(() => {
    if (!selectedActivity || !activityApps?.length) return [];
    if (isExternalRegistration(selectedActivity)) return [];
    const filtered = activityApps.filter(app => isParticipantOfActivity(app, selectedActivity));
    return sortActivityAppsByDate(filtered, true);
  }, [selectedActivity, activityApps]);

  const filteredDetailParticipantsList = useMemo(() => {
    const indexed = detailParticipantsList.map((app, idx) => ({ app, orderNo: idx + 1 }));
    const q = detailParticipantsSearch.trim().toLowerCase();
    if (!q) return indexed;
    return indexed.filter(({ app, orderNo }) => {
      const haystack = [
        `#${orderNo}`,
        String(orderNo),
        app.namaLengkap,
        app.noKta,
        app.nomorKta,
        app.utusan,
        app.qabilahPtma,
        app.unsur,
        app.asalDaerah,
        app.kwarda,
        app.jabatan,
        app.kategoriUndangan,
        app.kategori,
        canViewWaContact ? (app.noHp || app.noWa) : ''
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [detailParticipantsList, detailParticipantsSearch, canViewWaContact]);

  useEffect(() => {
    if (!isParticipantsModalOpen) {
      setParticipantsModalSearch('');
    }
  }, [isParticipantsModalOpen, selectedActivityForParticipants?.id]);

  useEffect(() => {
    if (!isDetailModalOpen) {
      setDetailParticipantsSearch('');
    }
  }, [isDetailModalOpen, selectedActivity?.id]);

  const filteredActivities = useMemo(() => {
    const q = (searchQuery || '').trim().toLowerCase();
    const result = activities.filter(act => {
      // Exclude training activities from Kegiatan Page
      if (isOnlyTrainingActivity(act)) return false;

      const myAtt = getMyAttendanceForActivity(act);
      const hasAttended = Boolean(myAtt && (myAtt.attendanceStatus === 'HADIR' || myAtt.attendanceStatus === 'IZIN'));
      const isRegistered = isUserRegisteredForActivity(act);
      const isCreatorOwner = isActivityCreator(user, act);
      const isOwnerManaged = canManageActivity(user, act);

      // Completed / Closed activities: accessible by Admin, creator owner, OR logged-in member who attended in "Kegiatan Saya"
      const statusLower = String(act.status || '').trim().toLowerCase();
      const isCompleted = statusLower === 'selesai' || statusLower === 'tutup';
      if (isCompleted && !isAdmin && !isOwnerManaged && !(selectedCategory === 'Kegiatan Saya' && hasAttended)) {
        return false;
      }

      const matchesSearch = !q ||
                            (act.namaKegiatan || '').toLowerCase().includes(q) ||
                            (act.lokasi || '').toLowerCase().includes(q);
      if (!matchesSearch) return false;

      if (selectedCategory === 'Kegiatan Saya') {
        if (!isAuthenticated || !user) return false;
        return hasAttended || isRegistered || isCreatorOwner;
      }
      return selectedCategory === 'Semua' || act.kategori === selectedCategory;
    });

    return sortActivitiesNewestFirst(result);
  }, [activities, searchQuery, selectedCategory, user, isAuthenticated, isAdmin, getMyAttendanceForActivity, isUserRegisteredForActivity]);

  const resolveImageUrl = useCallback((url?: string | null) => {
    if (!url || typeof url !== 'string' || url.includes('unsplash.com')) return '';
    const driveDirect = getDriveDirectLink(url);
    if (driveDirect) return driveDirect;
    return url.trim();
  }, []);

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedActivity) return;
    if (!formData.namaLengkap.trim()) {
      showToast('error', 'Nama Lengkap wajib diisi.');
      return;
    }
    if (!formData.noKta?.trim()) {
      showToast('error', 'Nomor KTA HW Jateng wajib diisi. Jika belum punya, silahkan mendaftar di https://kta.hwjateng.org');
      return;
    }
    if (!formData.noHp.trim()) {
      showToast('error', 'Nomor WhatsApp wajib diisi.');
      return;
    }

    setIsSubmitting(true);
    try {
      const normP = (p: any) => {
        let str = String(p || '').replace(/\D/g, '');
        if (str.startsWith('0')) str = str.substring(1);
        else if (str.startsWith('62')) str = str.substring(2);
        return str;
      };
      const normN = (n: any) => String(n || '').toLowerCase().replace(/,?\s*(s\.pd|m\.pd|s\.h\.i\.|s\.ag|m\.ag|s\.kom|m\.kom|s\.e\.|m\.m\.|s\.st|dr\.|dra\.|drs\.|h\.|hj\.|ir\.|prof\.|ph\.d|lcm|s\.ip|m\.ip|s\.sos|m\.sos|s\.p|m\.p)\.?/gi, ' ').replace(/[^a-z0-9\s]/gi, ' ').trim();

      const reqPhone = normP(formData.noHp);
      const reqName = normN(formData.namaLengkap);

      const existingReg = activityApps.find((a: any) => {
        const aPhone = normP(a.noHp || a.noWa);
        const aName = normN(a.namaLengkap || a.nama);
        const sameAct = a.activityId === selectedActivity.id;

        const samePhoneAndName = reqPhone && aPhone && reqPhone === aPhone && reqPhone.length >= 7 && (reqName === aName || (reqName && aName && (reqName.includes(aName) || aName.includes(reqName))));
        const samePhoneAndAct = reqPhone && aPhone && reqPhone === aPhone && reqPhone.length >= 7 && sameAct;
        const sameNameAndAct = reqName && aName && reqName === aName && reqName.length >= 3 && sameAct;

        return samePhoneAndName || samePhoneAndAct || sameNameAndAct;
      });

      const cleanNoKta = String(formData.noKta || '').trim();
      const payload = {
        id: existingReg?.id || `actreg-${Date.now()}`,
        activityId: selectedActivity.id,
        namaKegiatan: selectedActivity.namaKegiatan,
        userId: user?.id || `user-act-${Date.now()}`,
        namaLengkap: formData.namaLengkap,
        noKta: cleanNoKta,
        nomorKta: cleanNoKta,
        email: user?.email || '',
        unsur: formData.unsur,
        utusan: formData.unsur === 'Kwarda HW' ? formData.utusan : '',
        qabilahPtma: formData.unsur === 'Qabilah PTMA' ? formData.qabilahPtma : '',
        jabatan: formData.jabatan,
        kategoriUndangan: formData.kategoriUndangan,
        noHp: formData.noHp,
        asalKwarda: formData.unsur === 'Kwarda HW' ? formData.utusan : formData.unsur,
        qabilah: formData.unsur === 'Qabilah PTMA' ? formData.qabilahPtma : formData.unsur,
        status: 'approved',
        tanggalDaftar: new Date().toISOString()
      };

      const result = await sheetsService.registerActivity(payload);
      setRegSuccess({
        id: result?.id || `actreg-${Date.now()}`,
        activity: selectedActivity,
        participant: payload
      });
      const updatedApps = await sheetsService.getActivityApplications();
      if (updatedApps) setActivityApps(updatedApps);
    } catch (e: any) {
      showToast('error', 'Gagal mendaftar kegiatan: ' + (e.message || 'Terjadi kesalahan'));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSaveNewActivity = async (e: React.FormEvent) => {
    e.preventDefault();
    if (editingActivity) {
      if (!canManageActivity(user, editingActivity)) {
        showToast('error', 'Anda hanya dapat mengedit kegiatan yang Anda buat sendiri.');
        return;
      }
    } else if (!canCreate) {
      showToast('error', 'Hanya Admin atau anggota Kwarda/PTMA yang dapat membuat kegiatan baru.');
      return;
    }
    if (!newActivityForm.namaKegiatan.trim()) {
      showToast('error', 'Nama Kegiatan wajib diisi.');
      return;
    }
    if (!newActivityForm.tanggal.trim()) {
      showToast('error', 'Tanggal pelaksanaan wajib diisi.');
      return;
    }
    if (!newActivityForm.lokasi.trim()) {
      showToast('error', 'Lokasi / Tempat kegiatan wajib diisi.');
      return;
    }

    if (newActivityForm.registrationType === 'external') {
      const validLinks = (newActivityForm.externalLinks || []).filter(l => l && l.url && l.url.trim().length > 0);
      if (validLinks.length === 0) {
        showToast('error', 'Untuk mode Pendaftaran Eksternal, silakan masukkan minimal 1 URL/Link Pendaftaran.');
        return;
      }
    }

    setIsSavingActivity(true);
    try {
      const actId = editingActivity ? editingActivity.id : `keg-${Date.now()}`;
      const imgClean = newActivityForm.gambarUrl.trim();
      const isExt = newActivityForm.registrationType === 'external';
      const validLinks = isExt ? (newActivityForm.externalLinks || []).filter(l => l && l.url && l.url.trim().length > 0) : [];
      const creatorEmailClean = String(editingActivity?.createdByEmail || user?.email || '').trim().toLowerCase();
      const creatorIdClean = String(editingActivity?.createdById || user?.id || (user as any)?.uid || '').trim();

      const payload = {
        ...(editingActivity || {}),
        ...newActivityForm,
        id: actId,
        previousTitle: editingActivity?.namaKegiatan || editingActivity?.title || '',
        oldTitle: editingActivity?.namaKegiatan || editingActivity?.title || '',
        namaKegiatan: newActivityForm.namaKegiatan,
        title: newActivityForm.namaKegiatan,
        tanggal: newActivityForm.tanggal,
        tanggalPelatihan: newActivityForm.tanggal,
        startDate: newActivityForm.tanggal,
        lokasi: newActivityForm.lokasi,
        lokasiPelatihan: newActivityForm.lokasi,
        location: newActivityForm.lokasi,
        biaya: newActivityForm.biaya,
        biayaPelatihan: newActivityForm.biaya,
        registrationType: isExt ? 'external' : 'internal',
        jenisPendaftaran: isExt ? 'eksternal' : 'internal',
        externalLinks: validLinks,
        linkEksternal: validLinks,
        externalUrl: isExt ? (validLinks[0]?.url?.trim() || '') : '',
        linkPendaftaran: isExt ? (validLinks[0]?.url?.trim() || '') : '',
        gambarUrl: imgClean,
        imageUrl: imgClean,
        gambar: imgClean,
        posterUrl: imgClean,
        coverImage: imgClean,
        youtubeUrl: newActivityForm.youtubeUrl,
        videoUrl: newActivityForm.youtubeUrl,
        proposal: newActivityForm.proposalUrl,
        proposalUrl: newActivityForm.proposalUrl,
        linkProposal: newActivityForm.proposalUrl,
        rekeningPembayaran: newActivityForm.rekeningPembayaran,
        rekeningPembiayaan: newActivityForm.rekeningPembayaran,
        konfirmasiPembayaran: newActivityForm.konfirmasiPembayaran,
        noWhatsappPanitia: newActivityForm.konfirmasiPembayaran,
        status: newActivityForm.status || 'Buka',
        kuota: newActivityForm.kuota || 'Terbuka',
        deskripsi: newActivityForm.deskripsi || '',
        description: newActivityForm.deskripsi || '',
        penyelenggara: newActivityForm.penyelenggara || 'Kwartir Wilayah HW Jawa Tengah',
        themeSongUrl: newActivityForm.themeSongUrl || '',
        themeSongTitle: newActivityForm.themeSongTitle || '',
        isPublished: true,
        isPelatihan: false,
        createdBy: editingActivity?.createdBy || creatorEmailClean || creatorIdClean || '',
        createdById: creatorIdClean,
        createdByEmail: creatorEmailClean,
        creatorName: editingActivity?.creatorName || user?.namaLengkap || (user as any)?.nama || 'Panitia HW',
        createdByOrgCode: editingActivity?.createdByOrgCode || (isKwardaPtma && !isAdmin ? (userOrgAccess?.orgCode || '') : ''),
        createdByOrgName: editingActivity?.createdByOrgName || (isKwardaPtma && !isAdmin ? (userOrgAccess?.orgName || '') : ''),
        createdAt: editingActivity?.createdAt || new Date().toISOString(),
        updatedAt: new Date().toISOString()
      };

      clearSheetsCache('activities');
      const saved = await sheetsService.saveActivity(payload);
      clearSheetsCache('activities');
      const targetSaved = saved || payload;

      setActivities(prev => {
        const filtered = (prev || []).filter(a => a.id !== actId);
        return sortActivitiesNewestFirst([targetSaved, ...filtered]);
      });
      if (selectedActivity && selectedActivity.id === actId) {
        setSelectedActivity(targetSaved);
      }
      if (selectedActivityForParticipants && selectedActivityForParticipants.id === actId) {
        setSelectedActivityForParticipants(targetSaved);
      }

      // Fresh realtime sync from Google Spreadsheet
      try {
        const freshActs = await sheetsService.getActivities(true);
        if (Array.isArray(freshActs)) {
          setActivities(sortActivitiesNewestFirst(freshActs));
        }
      } catch {}

      showToast(
        'success',
        editingActivity
          ? 'Kegiatan berhasil diperbarui dan tersinkron ke Google Spreadsheet!'
          : 'Kegiatan baru berhasil ditambahkan dan tersinkron ke Google Spreadsheet!'
      );
      setIsAddActivityModalOpen(false);
      setEditingActivity(null);
      setNewActivityForm({
        namaKegiatan: '',
        kategori: 'Rapat HW',
        tanggal: '',
        lokasi: '',
        biaya: 'Gratis',
        kuota: 'Terbuka',
        penyelenggara: 'Kwartir Wilayah HW Jawa Tengah',
        gambarUrl: '',
        youtubeUrl: '',
        deskripsi: '',
        status: 'Buka',
        registrationType: 'internal',
        externalLinks: [
          { id: '1', label: 'Formulir Pendaftaran (Google Form)', url: '' }
        ],
        themeSongUrl: '',
        themeSongTitle: '',
        proposalUrl: '',
        rekeningPembayaran: 'Bank Syariah Indonesia (BSI) 7307427448 a.n. Kwarwil HW Jateng',
        konfirmasiPembayaran: '089688754000'
      });
    } catch (err: any) {
      showToast('error', 'Gagal menyimpan kegiatan: ' + (err.message || 'Error koneksi'));
    } finally {
      setIsSavingActivity(false);
    }
  };

  const handleEditActivity = (act: any) => {
    if (!canManageActivity(user, act)) {
      showToast('error', 'Anda hanya dapat mengedit kegiatan yang Anda buat sendiri.');
      return;
    }
    setEditingActivity(act);
    const isExt = isExternalRegistration(act);
    const rawLinks = getExternalLinks(act);
    const parsedLinks = rawLinks.length > 0 ? rawLinks : [
      { id: '1', label: 'Formulir Pendaftaran (Google Form)', url: '' }
    ];

    setNewActivityForm({
      namaKegiatan: act.namaKegiatan || act.title || act.jenisPelatihan || '',
      kategori: act.kategori || act.category || 'Rapat HW',
      tanggal: act.tanggal || act.tanggalPelatihan || act.startDate || '',
      lokasi: act.lokasi || act.lokasiPelatihan || act.location || '',
      biaya: act.biaya || act.biayaPelatihan || 'Gratis',
      kuota: act.kuota || 'Terbuka',
      penyelenggara: act.penyelenggara || 'Kwartir Wilayah HW Jawa Tengah',
      gambarUrl: act.gambarUrl || act.imageUrl || act.gambar || act.posterUrl || act.coverImage || '',
      youtubeUrl: act.youtubeUrl || act.videoUrl || act.youtube || act.linkYoutube || '',
      deskripsi: act.deskripsi || act.description || '',
      status: act.status || 'Buka',
      registrationType: isExt ? 'external' : 'internal',
      externalLinks: parsedLinks,
      themeSongUrl: act.themeSongUrl || act.themeSong || '',
      themeSongTitle: act.themeSongTitle || act.themeSongName || '',
      proposalUrl: act.proposalUrl || act.proposal || act.linkProposal || '',
      rekeningPembayaran: act.rekeningPembayaran || act.rekeningPembiayaan || 'Bank Syariah Indonesia (BSI) 7307427448 a.n. Kwarwil HW Jateng',
      konfirmasiPembayaran: act.konfirmasiPembayaran || act.noWhatsappPanitia || act.kontakKonfirmasi || '089688754000'
    });
    setIsAddActivityModalOpen(true);
  };

  const handleDeleteActivity = async (act: any) => {
    const actId = String(act?.id || '');
    const actTitle = act?.namaKegiatan || act?.title || '';
    if (!canDeleteSpecificActivity(user, act)) {
      showToast(
        'error',
        isPanduAdminUser(user)
          ? 'Admin Pandu tidak memiliki hak akses untuk menghapus kegiatan yang sudah ada.'
          : 'Anda hanya dapat menghapus kegiatan yang Anda buat sendiri.'
      );
      return;
    }
    if (!confirm(`Apakah Anda yakin ingin menghapus kegiatan "${actTitle}"?`)) return;
    try {
      setActivities(prev => (prev || []).filter(a => String(a.id) !== actId));
      if (selectedActivity && String(selectedActivity.id) === actId) {
        setSelectedActivity(null);
        setIsDetailModalOpen(false);
      }
      if (selectedActivityForParticipants && String(selectedActivityForParticipants.id) === actId) {
        setSelectedActivityForParticipants(null);
        setIsParticipantsModalOpen(false);
      }
      await sheetsService.deleteActivity(actId, actTitle);
      try {
        const freshActs = await sheetsService.getActivities(true);
        if (Array.isArray(freshActs)) {
          setActivities(sortActivitiesNewestFirst(freshActs));
        }
      } catch {}
      showToast('success', 'Kegiatan berhasil dihapus dan tersinkron ke Google Spreadsheet.');
    } catch (err: any) {
      showToast('error', 'Gagal menghapus kegiatan: ' + (err.message || 'Error koneksi'));
    }
  };

  const handleOpenPresensi = (act: any) => {
    if (!canManageActivity(user, act)) {
      showToast('error', 'Anda hanya dapat mengelola presensi pada kegiatan yang Anda buat sendiri.');
      return;
    }
    setPresensiActivity(act);
  };

  const handleOpenScanner = (act: any) => {
    if (!canManageActivity(user, act)) {
      showToast('error', 'Anda hanya dapat memindai presensi QR pada kegiatan yang Anda buat sendiri.');
      return;
    }
    setScannerActivity(act);
  };

  const handleOpenRekapWa = (act: any) => {
    if (!canManageActivity(user, act)) {
      showToast('error', 'Anda hanya dapat membagikan rekap peserta pada kegiatan yang Anda buat sendiri.');
      return;
    }
    setCopiedRekapWa(false);
    setRekapWaActivity(act);
  };

  return (
    <div className="space-y-6 pb-12">
      {toastMsg && (
        <div
          className={`fixed top-5 right-5 z-[120] max-w-md px-4 py-3 rounded-2xl shadow-xl border flex items-center gap-2.5 text-xs font-bold transition-all ${
            toastMsg.type === 'success'
              ? 'bg-emerald-950/95 text-emerald-50 border-emerald-700/60'
              : 'bg-rose-950/95 text-rose-50 border-rose-700/60'
          }`}
        >
          {toastMsg.type === 'success' ? (
            <CheckCircle2 size={16} className="text-emerald-400 shrink-0" />
          ) : (
            <Info size={16} className="text-rose-400 shrink-0" />
          )}
          <span className="leading-snug">{toastMsg.text}</span>
          <button
            type="button"
            onClick={() => setToastMsg(null)}
            className="ml-1 p-0.5 rounded-lg hover:bg-white/10 transition-colors cursor-pointer shrink-0"
            aria-label="Tutup notifikasi"
          >
            <X size={14} />
          </button>
        </div>
      )}
      {/* Top Bar */}
      <div className="flex items-center justify-between gap-3">
        <button 
          onClick={() => navigate('/')} 
          className="flex items-center gap-2 text-xs font-bold text-slate-600 hover:text-teal-700 transition-colors bg-white px-3.5 py-2 rounded-xl border border-slate-200 shadow-2xs cursor-pointer"
        >
          <ArrowLeft size={16} /> Beranda
        </button>
        {canCreate && (
          <button
            onClick={() => {
              setEditingActivity(null);
              const defaultOrgName =
                isKwardaPtma && !isAdmin && userOrgAccess?.orgName
                  ? userOrgAccess.orgName
                  : 'Kwartir Wilayah HW Jawa Tengah';
              const defaultWa =
                isKwardaPtma && !isAdmin && user?.noHp
                  ? String(user.noHp).trim()
                  : '089688754000';
              setNewActivityForm({
                namaKegiatan: '',
                kategori: activityCategoriesList.filter(c => c.toLowerCase() !== 'pelatihan')[0] || 'Rapat HW',
                tanggal: '',
                lokasi: '',
                biaya: 'Gratis',
                kuota: 'Terbuka',
                penyelenggara: defaultOrgName,
                gambarUrl: '',
                youtubeUrl: '',
                deskripsi: '',
                status: 'Buka',
                registrationType: 'internal',
                externalLinks: [{ id: '1', label: 'Formulir Pendaftaran (Google Form)', url: '' }],
                themeSongUrl: '',
                themeSongTitle: '',
                proposalUrl: '',
                rekeningPembayaran: 'Bank Syariah Indonesia (BSI) 7307427448 a.n. Kwarwil HW Jateng',
                konfirmasiPembayaran: defaultWa
              });
              setIsAddActivityModalOpen(true);
            }}
            className="px-4 py-2.5 bg-gradient-to-r from-emerald-600 via-teal-600 to-sky-600 hover:from-emerald-700 hover:to-sky-700 text-white rounded-xl text-xs font-black uppercase tracking-wider transition-all shadow-md flex items-center gap-1.5 cursor-pointer active:scale-95"
          >
            <Plus size={16} /> Tambah Kegiatan Baru
          </button>
        )}
      </div>

      {/* Horizontal Hero Banner */}
      <div className="relative rounded-3xl overflow-hidden bg-gradient-to-br from-emerald-700 via-teal-700 to-sky-700 p-6 sm:p-7 text-white shadow-lg border border-emerald-600/30">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
          <div className="lg:col-span-7 space-y-2">
            <div className="inline-flex items-center gap-2 px-3 py-1 bg-white/15 backdrop-blur-md rounded-full border border-white/20 text-[11px] font-bold uppercase tracking-wider text-emerald-100">
              <Sparkles size={12} /> Kwartir Wilayah HW Jawa Tengah
            </div>
            <h1 className="text-xl sm:text-2xl font-black font-display leading-tight text-white">
              Agenda &amp; Kegiatan Pandu Hizbul Wathan
            </h1>
            <p className="text-xs sm:text-sm text-sky-100/90 leading-relaxed max-w-2xl">
              Rapat kerja, silaturahmi, perkemahan, dan musyawarah resmi HW Jateng. Daftar kegiatan atau pantau peserta secara langsung.
            </p>
          </div>
          <div className="lg:col-span-5">
            <div className="relative">
              <Search size={18} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input 
                type="text" 
                placeholder="Cari kegiatan atau lokasi..."
                value={searchQuery || ''}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-11 pr-10 py-3.5 bg-white/95 border border-white/40 rounded-xl text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:bg-white focus:ring-2 focus:ring-sky-300/60 outline-none shadow-sm"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-teal-700 transition-colors cursor-pointer"
                >
                  <X size={16} />
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Responsive Boxy Category Menu & Counter Toolbar */}
      <div className="bg-white p-3.5 sm:p-4 rounded-2xl sm:rounded-3xl border border-slate-200/80 shadow-xs space-y-3">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
            Kategori Kegiatan
          </span>
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-50 border border-slate-200/80 text-xs font-bold text-slate-700 shrink-0 tabular-nums">
            <Calendar className="text-teal-600 shrink-0" size={14} />
            <span>{filteredActivities.length} Agenda Tersedia</span>
          </div>
        </div>

        <div
          className={cn(
            "grid gap-2 sm:gap-2.5",
            categories.length <= 4
              ? "grid-cols-2 sm:grid-cols-4"
              : categories.length === 5
              ? "grid-cols-2 sm:grid-cols-3 lg:grid-cols-5"
              : "grid-cols-2 sm:grid-cols-3 lg:grid-cols-6"
          )}
        >
          {categories.map((cat, idx) => {
            const active = selectedCategory === cat;
            const lower = cat.toLowerCase();
            const CatIcon =
              lower === 'semua'
                ? LayoutGrid
                : lower === 'kegiatan saya'
                ? UserCheck
                : lower.includes('rapat')
                ? Users
                : lower.includes('musyawarah')
                ? Landmark
                : lower.includes('kemah') || lower.includes('perkemahan')
                ? Tent
                : Calendar;
            const spanFullOnMobile = categories.length % 2 === 1 && idx === 0;

            return (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={cn(
                  "min-h-[68px] sm:min-h-[74px] flex flex-col items-center justify-center gap-1.5 px-2.5 py-3 rounded-2xl border text-center transition-all cursor-pointer touch-manipulation active:scale-[0.98]",
                  spanFullOnMobile && "col-span-2 sm:col-span-1",
                  active
                    ? "bg-gradient-to-br from-emerald-600 via-teal-600 to-sky-600 text-white border-transparent shadow-sm"
                    : "bg-slate-50/90 hover:bg-emerald-50/60 text-slate-700 hover:text-emerald-900 border-slate-200/80 hover:border-teal-300"
                )}
              >
                <span
                  className={cn(
                    "w-8 h-8 rounded-xl flex items-center justify-center shrink-0 transition-colors",
                    active
                      ? "bg-white/20 text-white"
                      : "bg-white text-teal-700 border border-slate-200/80 shadow-2xs"
                  )}
                >
                  <CatIcon size={16} />
                </span>
                <span className="text-xs font-bold leading-tight line-clamp-2">
                  {cat}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Rekap Kehadiran Ringkas saat membuka tab Kegiatan Saya (khusus saat login) */}
      {selectedCategory === 'Kegiatan Saya' && isAuthenticated && user && (
        <div className="bg-gradient-to-r from-emerald-50 via-teal-50/70 to-sky-50/70 rounded-2xl border border-emerald-200/80 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-0.5">
            <h2 className="text-sm font-display font-black text-emerald-950">
              Rekap Kegiatan &amp; Presensi Saya
            </h2>
            <p className="text-xs text-emerald-800/90">
              {isKwardaPtma && !isAdmin
                ? 'Menampilkan kegiatan yang Anda buat/kelola sendiri, Anda daftar, atau sudah terekap hadir melalui pemindaian QR Code HW Jawa Tengah.'
                : 'Menampilkan kegiatan yang Anda daftar atau sudah terekap hadir melalui pemindaian QR Code HW Jawa Tengah.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {isKwardaPtma && !isAdmin && (
              <span className="px-3 py-1.5 rounded-xl bg-teal-600 text-white text-xs font-black">
                Dikelola Anda: {filteredActivities.filter((a) => isActivityCreator(user, a)).length}
              </span>
            )}
            <span className="px-3 py-1.5 rounded-xl bg-white border border-emerald-200 text-emerald-800 text-xs font-black">
              Hadir QR: {filteredActivities.filter((a) => getMyAttendanceForActivity(a)?.attendanceStatus === 'HADIR').length}
            </span>
            <span className="px-3 py-1.5 rounded-xl bg-white border border-slate-200 text-slate-700 text-xs font-bold">
              Total Kegiatan Saya: {filteredActivities.length}
            </span>
          </div>
        </div>
      )}

      {/* Activity Horizontal Grid */}
      {isLoading ? (
        <div className="py-12 text-center text-gray-400 space-y-2">
          <Loader2 size={32} className="animate-spin mx-auto text-hw-green" />
          <p className="text-xs font-bold">Memuat daftar kegiatan HW Jateng...</p>
        </div>
      ) : filteredActivities.length === 0 ? (
        <div className="py-12 bg-white rounded-3xl border border-gray-100 text-center p-6 space-y-3">
          <Info size={40} className="mx-auto text-gray-300" />
          <p className="text-xs font-bold text-gray-500">
            {selectedCategory === 'Kegiatan Saya'
              ? 'Belum ada kegiatan yang Anda ikuti atau terekap hadir. Daftar kegiatan atau lakukan presensi QR pada agenda aktif.'
              : 'Belum ada kegiatan untuk kategori ini.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredActivities.map((activity) => {
            const isExt = isExternalRegistration(activity);
            const extLinks = getExternalLinks(activity);
            const coverSrc = resolveImageUrl(activity.gambarUrl);
            const myAtt = isAuthenticated && user ? getMyAttendanceForActivity(activity) : undefined;
            const myRegistered = isAuthenticated && user ? isUserRegisteredForActivity(activity) : false;
            const isOwnerManaged = canManageActivity(user, activity);
            const canDeleteThis = canDeleteSpecificActivity(user, activity);
            const isCreatedByMe = isActivityCreator(user, activity);
            const isClosedStatus =
              String(activity.status || '').trim().toLowerCase() === 'tutup' ||
              String(activity.status || '').trim().toLowerCase() === 'selesai';

            return (
              <div
                key={activity.id}
                className="bg-white rounded-3xl border border-slate-200/80 shadow-2xs overflow-hidden hover:shadow-md hover:border-teal-300 transition-all flex flex-col justify-between"
              >
                <div className="w-full h-48 relative bg-gradient-to-br from-emerald-700 via-teal-700 to-sky-800 shrink-0 overflow-hidden flex items-center justify-center">
                  {coverSrc ? (
                    <img 
                      src={coverSrc} 
                      alt={activity.namaKegiatan} 
                      loading="lazy"
                      decoding="async"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                      onError={(e) => {
                        (e.target as HTMLImageElement).style.display = 'none';
                      }}
                    />
                  ) : (
                    <div className="flex flex-col items-center gap-2 text-white/85">
                      <Calendar size={34} />
                      <span className="text-[11px] font-bold uppercase tracking-wider">{activity.kategori || 'Agenda HW'}</span>
                    </div>
                  )}
                  <div className="absolute top-3 left-3 flex items-center gap-1.5 flex-wrap max-w-[70%]">
                    {isExt ? (
                      <span className="bg-blue-600/90 backdrop-blur-xs text-white text-[10px] font-black uppercase tracking-wider px-2.5 py-1 rounded-full shadow-md flex items-center gap-1">
                        <Globe size={11} /> Link Eksternal
                      </span>
                    ) : (
                      <span className="bg-emerald-700/90 backdrop-blur-xs text-white text-[10px] font-black uppercase tracking-wider px-2.5 py-1 rounded-full shadow-md flex items-center gap-1">
                        <CheckCircle2 size={11} /> Internal App
                      </span>
                    )}
                    {isCreatedByMe && !isAdmin && (
                      <span className="bg-amber-500/95 backdrop-blur-xs text-slate-950 text-[10px] font-black uppercase tracking-wider px-2.5 py-1 rounded-full shadow-md">
                        Kegiatan Anda
                      </span>
                    )}
                  </div>
                  <div className={`absolute top-3 right-3 text-[10px] font-black uppercase tracking-wider px-3 py-1 rounded-full shadow-md flex items-center gap-1 ${
                    isClosedStatus ? 'bg-rose-600 text-white' : 'bg-emerald-600 text-white'
                  }`}>
                    {isClosedStatus ? (
                      <>
                        <ShieldCheck size={12} />
                        {isAdmin ? 'Selesai (Admin)' : 'Selesai'}
                      </>
                    ) : (
                      (activity.status || 'Buka')
                    )}
                  </div>
                </div>

                <div className="p-5 flex-1 flex flex-col justify-between space-y-3.5">
                  <div className="space-y-2">
                    <h3 className="text-sm md:text-base font-black text-hw-dark font-display leading-snug line-clamp-2">
                      {activity.namaKegiatan}
                    </h3>
                    <p className="text-xs text-gray-500 line-clamp-2 leading-relaxed">
                      {activity.deskripsi}
                    </p>
                    
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px] font-bold text-gray-600 pt-1">
                      <div className="flex items-start gap-1.5 text-emerald-700">
                        <Calendar size={14} className="shrink-0 mt-0.5" />
                        <span className="leading-snug break-words">{activity.tanggal}</span>
                      </div>
                      <div className="flex items-start gap-1.5 text-hw-dark">
                        <MapPin size={14} className="shrink-0 text-amber-600 mt-0.5" />
                        <span className="leading-snug break-words font-extrabold">{activity.lokasi}</span>
                      </div>
                      {hasActivityFee(activity) && (
                        <div className="flex items-start gap-1.5 text-purple-700">
                          <Tag size={14} className="shrink-0 mt-0.5" />
                          <span className="leading-snug">Infaq: {activity.biaya}</span>
                        </div>
                      )}
                      <div className="flex items-start gap-1.5 text-blue-700">
                        <Users size={14} className="shrink-0 mt-0.5" />
                        <span className="leading-snug">{activity.kuota || 'Terbuka'}</span>
                      </div>
                    </div>

                    {isAuthenticated && user && (myAtt?.attendanceStatus === 'HADIR' || myAtt?.attendanceStatus === 'IZIN' || myRegistered) && (
                      <div className="pt-1.5">
                        {myAtt?.attendanceStatus === 'HADIR' ? (
                          <div className="space-y-1.5">
                            <div className="px-3 py-2 rounded-2xl bg-emerald-50 border border-emerald-200 flex items-center justify-between gap-2 text-[11px]">
                              <span className="font-black text-emerald-800 inline-flex items-center gap-1.5">
                                <CheckCircle2 size={14} className="text-emerald-600 shrink-0" />
                                TEREKAP HADIR (QR)
                              </span>
                              {myAtt.checkInTime && (
                                <span className="font-semibold text-emerald-700 truncate">
                                  {new Intl.DateTimeFormat('id-ID', {
                                    day: '2-digit',
                                    month: 'short',
                                    hour: '2-digit',
                                    minute: '2-digit',
                                    timeZone: 'Asia/Jakarta'
                                  }).format(new Date(myAtt.checkInTime))} WIB
                                </span>
                              )}
                            </div>
                            {(() => {
                              const resolvedKta = [
                                (user as any)?.noKta,
                                (user as any)?.nomorKta,
                                (user as any)?.ktaNumber,
                                user?.nbm,
                                myAtt.ktaNumber
                              ].find((v) => hasValidKtaNumber(v));
                              const canDownload = Boolean(resolvedKta);
                              return (
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (canDownload) {
                                      setMyPiagamTarget({
                                        activity,
                                        ktaNumber: String(resolvedKta || ''),
                                        myAtt
                                      });
                                    } else {
                                      setMissingKtaPiagamOpen(true);
                                    }
                                  }}
                                  className={`w-full py-2 px-3 rounded-xl text-[11px] font-black inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                                    canDownload
                                      ? 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-2xs'
                                      : 'bg-slate-200 hover:bg-amber-100 text-slate-600 hover:text-amber-900 border border-slate-300'
                                  }`}
                                  title={canDownload ? 'Download piagam kegiatan (PDF / PNG)' : MISSING_KTA_PIAGAM_MESSAGE}
                                >
                                  <Award size={13} />
                                  Download Piagam
                                </button>
                              );
                            })()}
                          </div>
                        ) : myAtt?.attendanceStatus === 'IZIN' ? (
                          <div className="px-3 py-2 rounded-2xl bg-amber-50 border border-amber-200 text-[11px] font-black text-amber-800">
                            STATUS PRESENSI: IZIN
                          </div>
                        ) : (
                          <div className="px-3 py-2 rounded-2xl bg-sky-50 border border-sky-200 text-[11px] font-bold text-sky-800 flex items-center gap-1.5">
                            <Clock size={13} className="text-sky-600 shrink-0" />
                            <span>Terdaftar · Belum Presensi QR</span>
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {isOwnerManaged ? (
                    <div className="space-y-2 pt-2.5 border-t border-gray-100">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {!isExt ? (
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedActivityForParticipants(activity);
                              setIsParticipantsModalOpen(true);
                            }}
                            className="flex-1 min-w-[120px] py-2 px-3 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-[11px] font-black flex items-center justify-center gap-1.5 transition-all cursor-pointer shadow-2xs active:scale-95"
                          >
                            <Users size={13} />
                            <span>Cek Peserta ({participantCountMap[activity.id] || 0})</span>
                          </button>
                        ) : (
                          extLinks.length > 0 && extLinks[0].url && (
                            <a
                              href={extLinks[0].url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="flex-1 min-w-[110px] py-2 px-3 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-[11px] font-black flex items-center justify-center gap-1.5 transition-all cursor-pointer shadow-2xs"
                            >
                              <ExternalLink size={13} />
                              <span>Link ({extLinks.length})</span>
                            </a>
                          )
                        )}
                        <a
                          href={buildActivityShareWhatsAppUrl(activity)}
                          target="_blank"
                          rel="noopener noreferrer"
                          title="Bagikan link pendaftaran kegiatan ke WhatsApp"
                          className="py-2 px-2.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 rounded-xl text-[11px] font-bold inline-flex items-center justify-center gap-1 transition-all cursor-pointer whitespace-nowrap"
                        >
                          <Share2 size={12} />
                          <span>Share WA</span>
                        </a>
                        {!isExt && (
                          <button
                            type="button"
                            onClick={() => handleOpenRekapWa(activity)}
                            title="Rekap daftar peserta ke WhatsApp"
                            className="py-2 px-2.5 bg-teal-50 hover:bg-teal-100 text-teal-800 border border-teal-200 rounded-xl text-[11px] font-bold inline-flex items-center justify-center gap-1 transition-all cursor-pointer whitespace-nowrap"
                          >
                            <MessageCircle size={12} />
                            <span>Rekap WA</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleEditActivity(activity)}
                          title="Edit Kegiatan"
                          className="py-2 px-2.5 bg-white hover:bg-amber-50 text-slate-700 hover:text-amber-800 border border-slate-200 hover:border-amber-200 rounded-xl text-[11px] font-bold inline-flex items-center justify-center gap-1 transition-all cursor-pointer"
                        >
                          <Edit3 size={12} />
                          <span>Edit</span>
                        </button>
                        {canDeleteThis && (
                          <button
                            type="button"
                            onClick={() => handleDeleteActivity(activity)}
                            title="Hapus Kegiatan"
                            className="py-2 px-2.5 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-xl text-[11px] font-bold inline-flex items-center justify-center gap-1 transition-all cursor-pointer"
                          >
                            <Trash2 size={12} />
                            <span>Hapus</span>
                          </button>
                        )}
                      </div>

                      <div className="grid grid-cols-3 gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedActivity(activity);
                            setIsDetailModalOpen(true);
                          }}
                          className="py-2 px-2.5 bg-emerald-50/80 hover:bg-emerald-100 text-emerald-800 border border-emerald-200/80 rounded-xl text-[11px] font-bold inline-flex items-center justify-center gap-1 transition-all cursor-pointer"
                        >
                          <Eye size={13} />
                          <span>Preview</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleOpenPresensi(activity)}
                          className="py-2 px-2.5 bg-sky-50 hover:bg-sky-100 text-sky-800 border border-sky-200 rounded-xl text-[11px] font-bold inline-flex items-center justify-center gap-1 transition-all cursor-pointer"
                        >
                          <CheckCircle2 size={13} />
                          <span>Presensi</span>
                        </button>
                        {!isClosedStatus ? (
                          <button
                            type="button"
                            onClick={() => handleOpenScanner(activity)}
                            className="py-2 px-2.5 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white rounded-xl text-[11px] font-black inline-flex items-center justify-center gap-1 transition-all cursor-pointer shadow-2xs active:scale-95"
                          >
                            <QrCode size={13} />
                            <span className="truncate">Scan</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled
                            className="py-2 px-2.5 bg-slate-100 text-slate-400 border border-slate-200 rounded-xl text-[11px] font-bold inline-flex items-center justify-center gap-1 cursor-not-allowed"
                            title="Kegiatan sudah ditutup"
                          >
                            <QrCode size={13} />
                            <span>Ditutup</span>
                          </button>
                        )}
                      </div>
                    </div>
                  ) : (
                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 pt-2 border-t border-gray-100">
                      <button
                        onClick={() => {
                          setSelectedActivity(activity);
                          setIsDetailModalOpen(true);
                        }}
                        className="flex-1 py-2.5 bg-gradient-to-r from-emerald-600 via-teal-600 to-sky-600 hover:from-emerald-700 hover:to-sky-700 text-white rounded-2xl text-xs font-black uppercase tracking-wider transition-all shadow-sm flex items-center justify-center gap-1.5 cursor-pointer active:scale-95"
                      >
                        Detail &amp; Daftar <ChevronRight size={14} />
                      </button>
                      {!isExt ? (
                        <button
                          onClick={() => {
                            setSelectedActivityForParticipants(activity);
                            setIsParticipantsModalOpen(true);
                          }}
                          className="py-2.5 px-3.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200/80 rounded-2xl text-xs font-black uppercase tracking-wider flex items-center justify-center gap-1.5 transition-all cursor-pointer shadow-2xs"
                        >
                          <Users size={14} className="text-emerald-600" />
                          <span>({participantCountMap[activity.id] || 0})</span>
                        </button>
                      ) : (
                        extLinks.length > 0 && extLinks[0].url && (
                          <a
                            href={extLinks[0].url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="py-2.5 px-3.5 bg-blue-50 hover:bg-blue-100 text-blue-800 border border-blue-200/80 rounded-2xl text-xs font-black uppercase tracking-wider flex items-center justify-center gap-1.5 transition-all cursor-pointer shadow-2xs"
                            title="Buka Formulir Pendaftaran Eksternal"
                          >
                            <ExternalLink size={14} className="text-blue-600" />
                            <span>Link ({extLinks.length})</span>
                          </a>
                        )
                      )}
                      <a
                        href={buildActivityShareWhatsAppUrl(activity)}
                        target="_blank"
                        rel="noopener noreferrer"
                        title="Bagikan link pendaftaran kegiatan ini ke WhatsApp"
                        className="py-2.5 px-3 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200/80 rounded-2xl text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer shadow-2xs whitespace-nowrap shrink-0"
                      >
                        <Share2 size={14} className="text-emerald-600" />
                        <span>Share WA</span>
                      </a>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* DETAIL MODAL */}
      <AnimatePresence>
        {isDetailModalOpen && selectedActivity && (
          <div 
            className="fixed inset-0 z-[70] flex items-center justify-center p-3 sm:p-5 pt-3 pb-20 sm:pt-6 sm:pb-6 bg-slate-950/75 backdrop-blur-xs overflow-y-auto"
            onClick={(e) => {
              if (e.target === e.currentTarget) setIsDetailModalOpen(false);
            }}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 12 }}
              transition={{ duration: 0.15, ease: 'easeOut' }}
              className="bg-white rounded-3xl sm:rounded-[2rem] border border-gray-100 shadow-2xl max-w-2xl w-full overflow-hidden max-h-[calc(100dvh-5.5rem)] sm:max-h-[calc(100dvh-4rem)] flex flex-col my-auto"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="relative h-44 sm:h-56 bg-gradient-to-br from-emerald-800 via-teal-800 to-sky-900 shrink-0">
                {resolveImageUrl(selectedActivity.gambarUrl) && (
                  <img 
                    src={resolveImageUrl(selectedActivity.gambarUrl)} 
                    alt={selectedActivity.namaKegiatan} 
                    loading="lazy"
                    decoding="async"
                    className="w-full h-full object-cover opacity-80"
                    onError={(e) => {
                      (e.target as HTMLImageElement).style.display = 'none';
                    }}
                  />
                )}
                <div className="absolute inset-0 bg-gradient-to-t from-slate-950/80 via-slate-950/20 to-transparent" />
                <button
                  type="button"
                  onClick={() => setIsDetailModalOpen(false)}
                  className="absolute top-3 right-3 sm:top-4 sm:right-4 z-30 p-2 sm:p-2.5 bg-black/60 hover:bg-black/80 text-white rounded-full shadow-lg transition-transform active:scale-90 cursor-pointer touch-manipulation flex items-center justify-center border border-white/20"
                  title="Tutup Modal"
                >
                  <X size={18} />
                </button>
                <div className="absolute bottom-3 left-3.5 right-3.5 sm:bottom-4 sm:left-4 sm:right-4 text-white space-y-1">
                  <span className="bg-hw-green text-[10px] font-black uppercase tracking-wider px-2.5 py-0.5 rounded-full shadow-xs">
                    {selectedActivity.kategori}
                  </span>
                  <h3 className="text-sm sm:text-base font-black font-display leading-tight line-clamp-2">{selectedActivity.namaKegiatan}</h3>
                </div>
              </div>

              <div className="p-4 sm:p-6 overflow-y-auto space-y-4 sm:space-y-5 flex-1 overscroll-contain">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-gray-50 p-4 rounded-2xl border border-gray-100 text-xs">
                  <div>
                    <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block">Pelaksanaan</span>
                    <span className="font-black text-gray-800 flex items-start gap-1.5 mt-1 leading-snug break-words">
                      <Calendar size={14} className="text-hw-green shrink-0 mt-0.5" />
                      <span>{selectedActivity.tanggal}</span>
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block">Lokasi & Tempat</span>
                    <span className="font-black text-gray-900 flex items-start gap-1.5 mt-1 leading-snug break-words">
                      <MapPin size={14} className="text-amber-600 shrink-0 mt-0.5" />
                      <span>{selectedActivity.lokasi}</span>
                    </span>
                  </div>
                  {hasActivityFee(selectedActivity) && (
                    <div>
                      <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block">Infaq / Biaya</span>
                      <span className="font-black text-purple-700 flex items-start gap-1.5 mt-1 leading-snug break-words">
                        <Tag size={14} className="shrink-0 mt-0.5" />
                        <span>{selectedActivity.biaya}</span>
                      </span>
                    </div>
                  )}
                  <div className={!hasActivityFee(selectedActivity) ? 'sm:col-span-2' : ''}>
                    <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block">Penyelenggara</span>
                    <span className="font-black text-blue-800 flex items-start gap-1.5 mt-1 leading-snug break-words">
                      <Award size={14} className="shrink-0 mt-0.5" />
                      <span>{selectedActivity.penyelenggara || 'Kwarwil HW Jateng'}</span>
                    </span>
                  </div>
                </div>

                <div className="space-y-2">
                  <h4 className="text-xs font-black uppercase tracking-wider text-gray-400">Deskripsi Kegiatan</h4>
                  <p className="text-xs text-gray-600 leading-relaxed font-medium bg-white p-4 rounded-2xl border border-gray-100">
                    {selectedActivity.deskripsi}
                  </p>
                </div>

                {/* Themesong Section */}
                {(selectedActivity.themeSongUrl || selectedActivity.themeSong) ? (
                  <ThemeSongPlayer
                    audioUrl={selectedActivity.themeSongUrl || selectedActivity.themeSong}
                    title={selectedActivity.themeSongTitle || selectedActivity.themeSongName || 'Mars / Themesong Kegiatan'}
                  />
                ) : null}

                {/* VIDEO YOUTUBE KEGIATAN (Hanya ditampilkan jika diisi) */}
                {(() => {
                  const rawVideo = (selectedActivity.youtubeUrl || selectedActivity.videoUrl || selectedActivity.youtube || selectedActivity.linkYoutube || '').trim();
                  if (!rawVideo) return null;

                  let videoId = '';
                  try {
                    if (rawVideo.includes('v=')) {
                      videoId = rawVideo.split('v=')[1]?.split('&')[0] || '';
                    } else if (rawVideo.includes('youtu.be/')) {
                      videoId = rawVideo.split('youtu.be/')[1]?.split('?')[0] || '';
                    } else if (rawVideo.includes('embed/')) {
                      videoId = rawVideo.split('embed/')[1]?.split('?')[0] || '';
                    } else if (rawVideo.length === 11 && !rawVideo.includes('/')) {
                      videoId = rawVideo;
                    }
                  } catch (e) {
                    videoId = '';
                  }

                  if (!videoId) return null;

                  return (
                    <div className="bg-gradient-to-br from-rose-50 via-slate-50 to-amber-50 border border-rose-200/80 p-4 rounded-2xl space-y-3 shadow-xs">
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <div className="flex items-center gap-2">
                          <div className="p-2 bg-rose-600 text-white rounded-xl shadow-xs">
                            <Youtube size={18} />
                          </div>
                          <div>
                            <h5 className="text-xs font-black text-gray-900 font-display">Video Dokumentasi & Siaran Kegiatan</h5>
                            <p className="text-[10px] text-gray-500 font-medium">Tonton video resmi seputar kegiatan ini di bawah ini</p>
                          </div>
                        </div>
                        <a
                          href={`https://www.youtube.com/watch?v=${videoId}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="px-3 py-1.5 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-[11px] font-black flex items-center gap-1 shadow-xs transition-all cursor-pointer"
                        >
                          <ExternalLink size={12} /> Buka YouTube
                        </a>
                      </div>

                      <div className="relative w-full aspect-video rounded-xl overflow-hidden bg-black shadow-md border border-rose-200/60">
                        <iframe
                          src={`https://www.youtube.com/embed/${videoId}?rel=0&modestbranding=1`}
                          title={`Video ${selectedActivity.namaKegiatan}`}
                          className="w-full h-full border-0"
                          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                          allowFullScreen
                        />
                      </div>
                    </div>
                  );
                })()}

                {/* Proposal Kegiatan Download */}
                {(() => {
                  const proposalLink = selectedActivity.proposalUrl || selectedActivity.proposal || selectedActivity.linkProposal || 'https://drive.google.com/file/d/1glD4rL-ZxA_g1Kpe9hQKFDS';
                  return (
                    <div className="bg-gradient-to-r from-emerald-50 to-teal-50 border border-emerald-200/80 p-4 rounded-2xl space-y-2.5">
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <div className="flex items-center gap-2">
                          <div className="p-2 bg-emerald-600 text-white rounded-xl">
                            <FileText size={18} />
                          </div>
                          <div>
                            <h5 className="text-xs font-black text-gray-800">Surat/ Proposal Kegiatan</h5>
                            <p className="text-[10px] text-emerald-800 font-semibold">Berkas resmi surat / proposal pelaksanaan kegiatan HW Jateng</p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleDownloadDocument(
                            proposalLink,
                            selectedActivity.namaKegiatan
                          )}
                          className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-black flex items-center gap-1.5 shadow-sm transition-all hover:scale-[1.02] active:scale-95 cursor-pointer whitespace-nowrap shrink-0"
                        >
                          <Download size={14} /> Download
                        </button>
                      </div>
                    </div>
                  );
                })()}

                {/* Rekening Pembayaran & Konfirmasi WA (Hanya ditampilkan jika kegiatan memiliki infaq/biaya) */}
                {hasActivityFee(selectedActivity) && (
                <div className="bg-slate-900 text-white p-4.5 rounded-2xl space-y-3.5 border border-slate-800 shadow-md">
                  <div className="flex items-center justify-between border-b border-slate-800 pb-2.5">
                    <div className="flex items-center gap-2">
                      <CreditCard size={18} className="text-emerald-400" />
                      <span className="text-xs font-black uppercase tracking-wider text-emerald-400">Info Rekening & Konfirmasi</span>
                    </div>
                    <span className="text-[9px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 px-2 py-0.5 rounded-full">
                      Resmi HW Jateng
                    </span>
                  </div>

                  <div className="space-y-1.5">
                    <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block">Rekening Pembayaran Kegiatan</span>
                    <div className="bg-slate-800/90 border border-slate-700/80 p-3 rounded-xl flex items-center justify-between gap-2">
                      <span className="text-xs font-extrabold text-amber-300 font-mono leading-tight break-words">
                        {selectedActivity.rekeningPembayaran || selectedActivity.rekeningPembiayaan || 'Bank Syariah Indonesia (BSI) 7307427448 a.n. Kwarwil HW Jateng'}
                      </span>
                      <CopyAccountButton 
                        accountNumber={String(selectedActivity.rekeningPembayaran || selectedActivity.rekeningPembiayaan || 'Bank Syariah Indonesia (BSI) 7307427448 a.n. Kwarwil HW Jateng').replace(/[^0-9]/g, '') || '7307427448'} 
                        className="shrink-0"
                      />
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-3 pt-1">
                    <div>
                      <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block">Konfirmasi Pembayaran</span>
                      <span className="text-xs font-bold text-gray-200">
                        {selectedActivity.konfirmasiPembayaran || selectedActivity.noWhatsappPanitia || '089688754000'} (Medkom)
                      </span>
                    </div>
                    {(() => {
                      const rawContact = String(selectedActivity.konfirmasiPembayaran || selectedActivity.noWhatsappPanitia || '089688754000').replace(/[^0-9]/g, '');
                      const formattedContact = rawContact.startsWith('0') ? '62' + rawContact.slice(1) : (rawContact.startsWith('62') ? rawContact : '6289688754000');
                      const waText = encodeURIComponent(`Assalamu'alaikum Medkom/Panitia HW Jateng, saya mau konfirmasi pembayaran kegiatan: ${selectedActivity.namaKegiatan}`);
                      return (
                        <a
                          href={`https://wa.me/${formattedContact}?text=${waText}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="px-3 py-2 bg-emerald-500 hover:bg-emerald-600 text-slate-950 font-black rounded-xl text-xs flex items-center gap-1.5 transition-all shadow-sm shrink-0"
                        >
                          <MessageCircle size={14} /> Konfirmasi WA
                        </a>
                      );
                    })()}
                  </div>
                </div>
                )}

                {/* DAFTAR PESERTA ATAU LINK EKSTERNAL (BAGIAN BAWAH POP UP KEGIATAN) */}
                {isExternalRegistration(selectedActivity) ? (
                  <div id="activity-external-registration-card" className="bg-blue-50/80 border-2 border-blue-200 rounded-3xl p-4 sm:p-5 space-y-4 shadow-xs">
                    <div className="flex items-center justify-between gap-2 flex-wrap pb-2 border-b border-blue-200">
                      <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 bg-blue-600 text-white rounded-xl flex items-center justify-center shadow-xs">
                          <Globe size={16} />
                        </div>
                        <div>
                          <h4 className="text-xs sm:text-sm font-black text-gray-900 font-display">Pendaftaran Online (Link Eksternal)</h4>
                          <p className="text-[10px] text-gray-500 font-medium">Pendaftaran melalui formulir eksternal / Google Form</p>
                        </div>
                      </div>
                      <span className="text-xs font-black text-blue-800 bg-blue-100 border border-blue-300 px-3 py-1 rounded-full shadow-2xs">
                        {getExternalLinks(selectedActivity).length} Link Pendaftaran
                      </span>
                    </div>

                    <div className="space-y-3">
                      {getExternalLinks(selectedActivity).map((link, idx) => (
                        <div 
                          key={link.id || idx}
                          className="bg-white p-4 rounded-2xl border border-blue-150 hover:border-blue-400 shadow-2xs hover:shadow-xs transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                        >
                          <div className="space-y-1 flex-1 min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="w-5 h-5 rounded-lg bg-blue-100 text-blue-800 text-[10px] font-black flex items-center justify-center shrink-0">
                                {idx + 1}
                              </span>
                              <h5 className="text-xs sm:text-sm font-black text-gray-900 leading-snug">
                                {link.label || `Link Pendaftaran #${idx + 1}`}
                              </h5>
                            </div>
                            <p className="text-[11px] text-blue-700 font-mono truncate pl-7">
                              {link.url}
                            </p>
                          </div>

                          <div className="flex items-center gap-2 shrink-0 pl-7 sm:pl-0">
                            <button
                              type="button"
                              onClick={() => {
                                navigator.clipboard.writeText(link.url);
                                alert('Link pendaftaran berhasil disalin ke clipboard!');
                              }}
                              className="px-3 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
                              title="Salin Link"
                            >
                              <Copy size={13} />
                              <span>Salin</span>
                            </button>
                            <a
                              href={link.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-black flex items-center gap-1.5 shadow-sm transition-all cursor-pointer active:scale-95"
                            >
                              <span>Buka Formulir</span>
                              <ExternalLink size={13} />
                            </a>
                          </div>
                        </div>
                      ))}
                    </div>

                    <div className="p-3 bg-white/80 rounded-2xl border border-blue-150 text-[11px] text-blue-900 font-medium space-y-1">
                      <p className="font-bold flex items-center gap-1.5 text-blue-800">
                        <Info size={14} className="shrink-0" />
                        <span>Petunjuk Pendaftaran Eksternal:</span>
                      </p>
                      <p className="pl-5 text-gray-600 leading-relaxed">
                        Klik tombol <strong>Buka Formulir</strong> di atas untuk mengisi data pendaftaran di Google Form / sistem panitia. Pastikan Anda telah membaca syarat dan ketentuan kegiatan.
                      </p>
                    </div>
                  </div>
                ) : (
                  <div id="activity-participants-card" className="bg-slate-50 border-2 border-emerald-100/90 rounded-3xl p-4 sm:p-5 space-y-4 shadow-xs">
                    <div className="flex items-center justify-between gap-2 flex-wrap pb-1 border-b border-emerald-100/80">
                      <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 bg-emerald-600 text-white rounded-xl flex items-center justify-center shadow-xs">
                          <Users size={16} />
                        </div>
                        <div>
                          <h4 className="text-xs sm:text-sm font-black text-gray-900 font-display">Daftar Peserta Terdaftar</h4>
                          <p className="text-[10px] text-gray-500 font-medium">Daftar anggota resmi yang telah terdaftar di aplikasi</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-black text-emerald-800 bg-emerald-100/90 border border-emerald-300/80 px-3 py-1 rounded-full shadow-2xs">
                          {detailParticipantsList.length} Peserta
                        </span>
                        {selectedActivity.status !== 'Tutup' && (
                          <button
                            type="button"
                            onClick={() => {
                              setIsDetailModalOpen(false);
                              setIsRegisterModalOpen(true);
                            }}
                            className="px-3 py-1.5 bg-hw-green hover:bg-emerald-700 text-white rounded-xl text-[11px] font-black flex items-center gap-1 shadow-xs transition-all cursor-pointer active:scale-95"
                          >
                            <UserPlus size={13} /> + Daftar
                          </button>
                        )}
                      </div>
                    </div>

                    {detailParticipantsList.length === 0 ? (
                      <div className="py-8 px-4 bg-white rounded-2xl border border-dashed border-gray-300 text-center space-y-2.5 shadow-2xs">
                        <div className="w-12 h-12 bg-emerald-50 text-emerald-600 rounded-full flex items-center justify-center mx-auto border border-emerald-100">
                          <Users size={22} />
                        </div>
                        <div className="space-y-0.5">
                          <p className="text-xs font-black text-gray-800">Belum ada peserta yang terdaftar</p>
                          <p className="text-[10px] text-gray-400">Jadilah peserta pertama yang mendaftarkan diri pada kegiatan ini!</p>
                        </div>
                        {selectedActivity.status !== 'Tutup' && (
                          <button
                            type="button"
                            onClick={() => {
                              setIsDetailModalOpen(false);
                              setIsRegisterModalOpen(true);
                            }}
                            className="inline-flex items-center gap-1.5 px-4 py-2 bg-hw-green hover:bg-emerald-700 text-white rounded-xl text-xs font-black uppercase tracking-wider shadow-sm transition-all cursor-pointer active:scale-95 mt-1"
                          >
                            <UserPlus size={14} /> Daftar Sekarang
                          </button>
                        )}
                      </div>
                    ) : (
                      <div className="space-y-3">
                        <div className="space-y-1.5">
                          <div className="relative">
                            <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                            <input
                              type="text"
                              value={detailParticipantsSearch}
                              onChange={(e) => setDetailParticipantsSearch(e.target.value)}
                              placeholder="Cari nama peserta, No. KTA, utusan, jabatan, atau kategori..."
                              className="w-full pl-9 pr-9 py-2.5 bg-white border border-slate-200 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 rounded-xl text-xs font-medium text-slate-800 placeholder:text-slate-400 outline-none transition-all"
                              aria-label="Cari data peserta terdaftar"
                            />
                            {detailParticipantsSearch && (
                              <button
                                type="button"
                                onClick={() => setDetailParticipantsSearch('')}
                                className="absolute right-2.5 top-1/2 -translate-y-1/2 w-6 h-6 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-500 hover:text-slate-800 flex items-center justify-center transition-colors cursor-pointer"
                                title="Hapus pencarian"
                                aria-label="Hapus pencarian"
                              >
                                <X size={13} />
                              </button>
                            )}
                          </div>
                          {detailParticipantsSearch.trim() && (
                            <p className="text-[11px] font-semibold text-slate-500 px-1">
                              Menampilkan <span className="font-black text-emerald-700">{filteredDetailParticipantsList.length}</span> dari {detailParticipantsList.length} peserta
                            </p>
                          )}
                        </div>

                        {filteredDetailParticipantsList.length === 0 ? (
                          <div className="py-8 px-4 bg-white rounded-2xl border border-dashed border-slate-300 text-center space-y-2">
                            <Search size={24} className="mx-auto text-slate-300" />
                            <p className="text-xs font-bold text-slate-700">Data peserta tidak ditemukan</p>
                            <p className="text-[11px] text-slate-500">
                              Tidak ada peserta yang cocok dengan kata kunci &ldquo;{detailParticipantsSearch.trim()}&rdquo;.
                            </p>
                            <button
                              type="button"
                              onClick={() => setDetailParticipantsSearch('')}
                              className="mt-1 inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-bold transition-colors cursor-pointer"
                            >
                              <X size={12} /> Bersihkan Pencarian
                            </button>
                          </div>
                        ) : (
                          <div className={cn(
                            "space-y-2.5",
                            filteredDetailParticipantsList.length > 10 ? "max-h-[620px] overflow-y-auto pr-1.5" : ""
                          )}>
                            {filteredDetailParticipantsList.map(({ app, orderNo }, idx) => {
                              const rawWa = String(app.noHp || app.noWa || '').trim();
                              const formattedWa = buildWaDigits(rawWa);
                              const waChatHref = formattedWa
                                ? `https://wa.me/${formattedWa}?text=${encodeURIComponent(`Assalamu'alaikum Sdr/i ${app.namaLengkap}, terkait kegiatan ${selectedActivity.namaKegiatan}...`)}`
                                : '';

                              return (
                                <div 
                                  key={app.id || idx} 
                                  id={`participant-card-${orderNo}`}
                                  className="bg-white hover:bg-emerald-50/30 p-3.5 rounded-2xl border border-slate-200 hover:border-emerald-400 flex items-start justify-between gap-3 shadow-2xs hover:shadow-xs transition-all"
                                >
                                  <div className="flex items-start gap-3 flex-1 min-w-0">
                                    <div className="w-7 h-7 rounded-xl bg-emerald-600 text-white text-[11px] font-black flex items-center justify-center shrink-0 shadow-2xs mt-0.5">
                                      {orderNo}
                                  </div>
                                  <div className="space-y-1.5 flex-1 min-w-0">
                                    <div className="flex items-center gap-2 flex-wrap">
                                      <h5 className="text-xs sm:text-[13px] font-black text-gray-900 leading-snug truncate">{app.namaLengkap}</h5>
                                      {(app.noKta || app.nomorKta) && (
                                        <span className="bg-teal-50 border border-teal-200 text-teal-800 px-2 py-0.5 rounded-md text-[10px] font-mono font-bold">
                                          KTA: {app.noKta || app.nomorKta}
                                        </span>
                                      )}
                                    </div>
                                    <div className="flex items-center gap-1.5 flex-wrap text-[10px]">
                                      <span className="bg-slate-100 border border-slate-200/90 text-slate-700 px-2 py-0.5 rounded-md font-bold truncate max-w-[200px]">
                                        {app.utusan || app.qabilahPtma || app.unsur || '-'}
                                      </span>
                                      <span className="bg-emerald-50 border border-emerald-200/90 text-emerald-800 px-2 py-0.5 rounded-md font-bold">
                                        {app.jabatan || 'Peserta'}
                                      </span>
                                      {app.kategoriUndangan && (
                                        <span className="bg-amber-50 border border-amber-200 text-amber-900 px-2 py-0.5 rounded-md font-extrabold">
                                          {app.kategoriUndangan}
                                        </span>
                                      )}
                                    </div>
                                    {canViewWaContact && waChatHref && (
                                      <div className="pt-0.5">
                                        <a
                                          href={waChatHref}
                                          target="_blank"
                                          rel="noopener noreferrer"
                                          className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 text-[10px] font-mono font-bold transition-colors"
                                          title={`Chat WhatsApp ${app.namaLengkap}`}
                                        >
                                          <MessageCircle size={11} className="text-emerald-600 shrink-0" />
                                          <span>{rawWa}</span>
                                        </a>
                                      </div>
                                    )}
                                    {app.tanggalDaftar && (
                                      <p className="text-[9px] text-gray-400 font-medium">
                                        Terdaftar: {new Date(app.tanggalDaftar).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' })}
                                      </p>
                                    )}
                                  </div>
                                </div>

                                <div className="flex items-center gap-1.5 shrink-0">
                                  {canManageActivity(user, selectedActivity) && (
                                    <>
                                      <button
                                        type="button"
                                        onClick={() => handleStartEditParticipant(app, selectedActivity)}
                                        className="p-1.5 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 rounded-lg text-xs font-bold transition-colors cursor-pointer"
                                        title="Edit Data Peserta"
                                      >
                                        <Edit3 size={13} className="text-amber-700" />
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => handleDeleteParticipant(app, selectedActivity)}
                                        className="p-1.5 bg-rose-50 hover:bg-rose-100 text-rose-800 border border-rose-200 rounded-lg text-xs font-bold transition-colors cursor-pointer"
                                        title="Hapus Peserta"
                                      >
                                        <Trash2 size={13} className="text-rose-700" />
                                      </button>
                                    </>
                                  )}
                                  {canViewWaContact && waChatHref && (
                                    <a
                                      href={waChatHref}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="shrink-0 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-[11px] font-black flex items-center gap-1.5 shadow-2xs hover:shadow-xs transition-colors"
                                      title="Hubungi via WhatsApp"
                                    >
                                      <MessageCircle size={12} />
                                      <span>WA</span>
                                    </a>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                          </div>
                        )}

                        {filteredDetailParticipantsList.length > 10 && (
                          <p className="text-center text-[10px] text-gray-400 font-medium italic">
                            Menampilkan {filteredDetailParticipantsList.length} peserta (gulir ke bawah untuk melihat lebih banyak)
                          </p>
                        )}

                        {selectedActivity.status !== 'Tutup' && (
                          <button
                            type="button"
                            onClick={() => {
                              setIsDetailModalOpen(false);
                              setIsRegisterModalOpen(true);
                            }}
                            className="w-full py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-black rounded-xl text-xs uppercase tracking-wider flex items-center justify-center gap-1.5 transition-all cursor-pointer shadow-xs active:scale-95"
                          >
                            <UserPlus size={14} />
                            <span>+ Tambah Pendaftaran Peserta Baru</span>
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                )}

              </div>

              <div className="p-3.5 sm:p-4 bg-gray-50 border-t border-gray-100 flex flex-wrap sm:flex-nowrap items-center gap-2 sm:gap-2.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setIsDetailModalOpen(false)}
                  className="px-4 sm:px-5 py-2.5 sm:py-3 bg-white border border-gray-200 text-gray-700 rounded-xl sm:rounded-2xl text-xs font-bold hover:bg-gray-100 cursor-pointer touch-manipulation active:scale-95 transition-all whitespace-nowrap shrink-0"
                >
                  Tutup
                </button>
                <a
                  href={buildActivityShareWhatsAppUrl(selectedActivity)}
                  target="_blank"
                  rel="noopener noreferrer"
                  title="Bagikan link langsung kegiatan ini ke WhatsApp agar peserta dapat mendaftar"
                  className="px-3.5 sm:px-4 py-2.5 sm:py-3 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 rounded-xl sm:rounded-2xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer touch-manipulation active:scale-95 transition-all whitespace-nowrap shrink-0"
                >
                  <MessageCircle size={15} className="text-emerald-600" />
                  <span>Share WA</span>
                </a>
                {isExternalRegistration(selectedActivity) ? (
                  (() => {
                    const extLinks = getExternalLinks(selectedActivity);
                    const primaryLink = extLinks.find(l => l.url && l.url.trim().length > 0)?.url || '#';

                    return (
                      <a
                        href={primaryLink}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex-1 py-2.5 sm:py-3 bg-blue-600 hover:bg-blue-700 text-white rounded-xl sm:rounded-2xl text-xs font-black uppercase tracking-wider shadow-lg shadow-blue-600/20 flex items-center justify-center gap-2 cursor-pointer transition-all hover:scale-[1.01] active:scale-95 touch-manipulation"
                      >
                        <Globe size={16} />
                        <span>Buka Formulir Pendaftaran</span>
                        <ExternalLink size={16} />
                      </a>
                    );
                  })()
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setIsDetailModalOpen(false);
                      setIsRegisterModalOpen(true);
                    }}
                    className="flex-1 py-2.5 sm:py-3 bg-hw-green hover:bg-emerald-700 text-white rounded-xl sm:rounded-2xl text-xs font-black uppercase tracking-wider shadow-lg shadow-hw-green/20 flex items-center justify-center gap-2 cursor-pointer transition-all hover:scale-[1.01] active:scale-95 touch-manipulation"
                  >
                    <UserPlus size={16} />
                    <span>Daftar Peserta Kegiatan</span>
                    <ChevronRight size={16} />
                  </button>
                )}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* REGISTRATION MODAL */}
      <AnimatePresence>
        {isRegisterModalOpen && selectedActivity && (
          <div 
            className="fixed inset-0 z-[70] flex items-center justify-center p-3 sm:p-5 pt-3 pb-20 sm:pt-6 sm:pb-6 bg-slate-950/75 backdrop-blur-xs overflow-y-auto"
            onClick={(e) => {
              if (e.target === e.currentTarget) {
                setIsRegisterModalOpen(false);
                setRegSuccess(null);
              }
            }}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 12 }}
              transition={{ duration: 0.15, ease: 'easeOut' }}
              className="bg-white rounded-3xl sm:rounded-[2rem] border border-gray-100 shadow-2xl max-w-lg w-full overflow-hidden max-h-[calc(100dvh-5.5rem)] sm:max-h-[calc(100dvh-4rem)] flex flex-col my-auto"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="p-4 sm:p-5 bg-hw-dark text-white flex items-center justify-between shrink-0">
                <div className="min-w-0 flex-1 pr-2">
                  <span className="text-[10px] font-black uppercase tracking-wider text-emerald-400 block">Formulir Pendaftaran</span>
                  <h3 className="text-xs sm:text-sm font-black font-display leading-tight truncate">{selectedActivity.namaKegiatan}</h3>
                </div>
                <button 
                  type="button"
                  onClick={() => { setIsRegisterModalOpen(false); setRegSuccess(null); }}
                  className="p-2 text-white/70 hover:text-white rounded-full cursor-pointer touch-manipulation active:scale-95 shrink-0"
                  title="Tutup Formulir"
                >
                  <X size={18} />
                </button>
              </div>

              {regSuccess ? (
                /* Registration Success Screen */
                <div className="p-6 text-center space-y-5 overflow-y-auto flex-1">
                  <div className="w-16 h-16 bg-emerald-100 text-emerald-600 rounded-full flex items-center justify-center mx-auto shadow-inner">
                    <CheckCircle2 size={36} />
                  </div>
                  <div className="space-y-1">
                    <h3 className="text-lg font-black text-hw-dark font-display">Pendaftaran Berhasil!</h3>
                    <p className="text-xs text-gray-500 font-medium">
                      Data pendaftaran Anda untuk kegiatan <strong className="text-gray-800">{regSuccess.activity.namaKegiatan}</strong> telah berhasil dikirim ke panitia.
                    </p>
                  </div>

                  {/* Summary Data Isian */}
                  <div className="p-4 bg-gray-50 border border-gray-200 rounded-2xl text-left space-y-1.5 text-xs text-gray-700">
                    <div className="flex justify-between border-b border-gray-200/80 pb-1">
                      <span className="text-gray-500 font-medium">Nama:</span>
                      <span className="font-black text-gray-900">{regSuccess.participant.namaLengkap}</span>
                    </div>
                    {regSuccess.participant.noKta && (
                      <div className="flex justify-between border-b border-gray-200/80 pb-1">
                        <span className="text-gray-500 font-medium">Nomor KTA HW Jateng:</span>
                        <span className="font-mono font-bold text-teal-800">{regSuccess.participant.noKta}</span>
                      </div>
                    )}
                    <div className="flex justify-between border-b border-gray-200/80 pb-1">
                      <span className="text-gray-500 font-medium">Unsur:</span>
                      <span className="font-bold text-gray-800">{regSuccess.participant.unsur}</span>
                    </div>
                    {regSuccess.participant.unsur === 'Kwarda HW' && (
                      <div className="flex justify-between border-b border-gray-200/80 pb-1">
                        <span className="text-gray-500 font-medium">Utusan Kwarda:</span>
                        <span className="font-bold text-emerald-700">{regSuccess.participant.utusan}</span>
                      </div>
                    )}
                    {regSuccess.participant.unsur === 'Qabilah PTMA' && (
                      <div className="flex justify-between border-b border-gray-200/80 pb-1">
                        <span className="text-gray-500 font-medium">Qabilah PTMA:</span>
                        <span className="font-bold text-emerald-700">{regSuccess.participant.qabilahPtma}</span>
                      </div>
                    )}
                    <div className="flex justify-between border-b border-gray-200/80 pb-1">
                      <span className="text-gray-500 font-medium">Jabatan:</span>
                      <span className="font-bold text-gray-800">{regSuccess.participant.jabatan}</span>
                    </div>
                    <div className="flex justify-between border-b border-gray-200/80 pb-1">
                      <span className="text-gray-500 font-medium">Kategori Undangan:</span>
                      <span className="font-bold text-gray-800">{regSuccess.participant.kategoriUndangan}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-gray-500 font-medium">No. WhatsApp:</span>
                      <span className="font-mono font-bold text-gray-900">{regSuccess.participant.noHp}</span>
                    </div>
                  </div>

                  {/* Rekening Kwarwil HW Jateng Payment Banner (Hanya jika ada infaq/biaya) */}
                  {hasActivityFee(regSuccess.activity) && (
                  <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-3xl text-left space-y-2.5">
                    <div className="flex items-center gap-2.5">
                      <div className="p-2 bg-emerald-600 text-white rounded-xl">
                        <CreditCard size={18} />
                      </div>
                      <div>
                        <span className="text-[10px] font-black uppercase text-emerald-800 tracking-wider">Rekening Pembayaran / Infaq</span>
                        <h4 className="text-xs font-black text-emerald-950">{regSuccess.activity.penyelenggara || 'Kwarwil HW Jawa Tengah'}</h4>
                      </div>
                    </div>
                    {(() => {
                      const actRek = String(regSuccess.activity.rekeningPembayaran || regSuccess.activity.rekeningPembiayaan || 'Bank Syariah Indonesia (BSI) 7307427448 a.n. Kwarwil HW Jateng');
                      const actNum = actRek.replace(/[^0-9]/g, '') || '7307427448';
                      const actWa = String(regSuccess.activity.konfirmasiPembayaran || regSuccess.activity.noWhatsappPanitia || '089688754000').replace(/[^0-9]/g, '');
                      const formattedWa = actWa.startsWith('0') ? '62' + actWa.slice(1) : (actWa.startsWith('62') ? actWa : '6289688754000');
                      return (
                        <>
                          <div className="bg-white p-3 rounded-2xl border border-emerald-100 space-y-1 shadow-xs">
                            <p className="text-[9px] uppercase tracking-wider text-gray-400 font-bold">Transfer Infaq Kegiatan ({regSuccess.activity.biaya})</p>
                            <p className="text-xs font-bold text-emerald-800">{actRek}</p>
                            <div>
                              <CopyAccountButton accountNumber={actNum} showNumber={true} textClassName="text-sm font-black text-gray-900 tracking-wider font-mono" />
                            </div>
                          </div>
                          <p className="text-[10px] text-emerald-800 leading-normal font-medium">
                            Silakan lakukan pembayaran / infaq kegiatan jika berlaku, kemudian kirimkan konfirmasi bukti transfer via WhatsApp.
                          </p>
                          <a 
                            href={`https://wa.me/${formattedWa}?text=${encodeURIComponent(
                              `Assalamu'alaikum Medkom/Panitia HW Jateng, saya baru saja mendaftar kegiatan *${regSuccess.activity.namaKegiatan}*.\n\nNama: ${regSuccess.participant.namaLengkap}${regSuccess.participant.noKta ? `\nNomor KTA HW Jateng: ${regSuccess.participant.noKta}` : ''}\nUnsur: ${regSuccess.participant.unsur}\nNo. WA: ${regSuccess.participant.noHp}\n\nMohon konfirmasi pendaftaran kegiatan saya. Terima kasih.`
                            )}`}
                            target="_blank"
                            rel="noreferrer"
                            className="w-full py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-center text-xs font-bold flex items-center justify-center gap-1.5 shadow-xs transition-all cursor-pointer"
                          >
                            <Send size={14} /> Konfirmasi Pendaftaran via WhatsApp
                          </a>
                        </>
                      );
                    })()}
                  </div>
                  )}

                  {/* Question & Link Account Registration */}
                  <div className="p-4 bg-amber-50 border border-amber-200 rounded-3xl text-left space-y-2">
                    <div className="flex items-center gap-2">
                      <UserCheck size={18} className="text-amber-700" />
                      <h4 className="text-xs font-black text-amber-900">Sudah punya akun SATU HW Jateng?</h4>
                    </div>
                    <p className="text-[11px] text-amber-800 font-medium leading-relaxed">
                      Belum punya akun SATU HW Jateng? Daftarkan akun Anda untuk kemudahan akses materi, pelatihan, dan histori kegiatan HW.
                    </p>
                    <button
                      onClick={() => {
                        setIsRegisterModalOpen(false);
                        setRegSuccess(null);
                        navigate('/register');
                      }}
                      className="w-full py-2.5 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 shadow-xs transition-all cursor-pointer"
                    >
                      <Sparkles size={14} /> Daftar Akun SATU HW Jateng di Sini
                    </button>
                  </div>

                  <div className="pt-2">
                    <button
                      onClick={() => { setIsRegisterModalOpen(false); setRegSuccess(null); }}
                      className="w-full py-3 bg-gray-100 text-gray-700 rounded-2xl text-xs font-bold hover:bg-gray-200 cursor-pointer"
                    >
                      Selesai
                    </button>
                  </div>
                </div>
              ) : (
                /* Registration Form */
                <form onSubmit={handleRegisterSubmit} className="p-6 overflow-y-auto space-y-4 flex-1">
                  <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-2xl">
                    <span className="text-[10px] font-bold text-emerald-800 block">Pendaftaran Langsung Peserta</span>
                    <span className="text-xs font-black text-emerald-950">Isi formulir di bawah ini untuk mendaftar kegiatan (Tanpa Perlu Login)</span>
                  </div>

                  <div className="space-y-3 pt-1">
                    {/* Nama Lengkap */}
                    <div>
                      <label className="text-[10px] font-black uppercase tracking-wider text-gray-500 block mb-1">Nama Lengkap *</label>
                      <input 
                        type="text" 
                        required
                        value={formData.namaLengkap || ''}
                        onChange={e => setFormData({ ...formData, namaLengkap: e.target.value })}
                        placeholder="Nama lengkap sesuai identitas"
                        className="w-full bg-gray-50 border border-gray-200 rounded-2xl p-3 text-xs font-bold outline-none focus:ring-2 focus:ring-hw-green/20"
                      />
                    </div>

                    {/* Nomor KTA HW Jateng */}
                    <div>
                      <label className="text-[10px] font-black uppercase tracking-wider text-gray-500 block mb-1">Nomor KTA HW Jateng *</label>
                      <input 
                        type="text" 
                        required
                        value={formData.noKta || ''}
                        onChange={e => setFormData({ ...formData, noKta: e.target.value })}
                        placeholder="Contoh: 11.33.0001"
                        className="w-full bg-gray-50 border border-gray-200 rounded-2xl p-3 text-xs font-bold font-mono outline-none focus:ring-2 focus:ring-hw-green/20"
                      />
                      <p className="mt-1.5 text-[11px] text-gray-500 leading-relaxed">
                        Jika belum punya KTA HW Jateng, silahkan mendaftar melalui link:{' '}
                        <a
                          href="https://kta.hwjateng.org"
                          target="_blank"
                          rel="noopener noreferrer"
                          className="font-bold text-hw-green hover:text-emerald-700 underline underline-offset-2"
                        >
                          https://kta.hwjateng.org
                        </a>
                      </p>
                    </div>

                    {/* Unsur */}
                    <div>
                      <label className="text-[10px] font-black uppercase tracking-wider text-gray-500 block mb-1">Unsur *</label>
                      <select
                        required
                        value={formData.unsur || 'Kwarwil HW Jateng'}
                        onChange={e => setFormData({ ...formData, unsur: e.target.value })}
                        className="w-full bg-gray-50 border border-gray-200 rounded-2xl p-3 text-xs font-bold outline-none focus:ring-2 focus:ring-hw-green/20 cursor-pointer"
                      >
                        <option value="Kwarwil HW Jateng">Kwarwil HW Jateng</option>
                        <option value="DSW HW Jateng">DSW HW Jateng</option>
                        <option value="Kwarda HW">Kwarda HW</option>
                        <option value="Qabilah PTMA">Qabilah PTMA</option>
                        <option value="Luar Jawa Tengah">Luar Jawa Tengah</option>
                      </select>
                    </div>

                    {/* Conditional: Utusan (If Unsur === Kwarda HW) */}
                    {formData.unsur === 'Kwarda HW' && (
                      <motion.div
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: 'auto' }}
                        exit={{ opacity: 0, height: 0 }}
                      >
                        <label className="text-[10px] font-black uppercase tracking-wider text-emerald-700 block mb-1">Utusan Kwarda HW (Se-Jawa Tengah) *</label>
                        <select
                          value={formData.utusan || kwardaOptions[0]}
                          onChange={e => setFormData({ ...formData, utusan: e.target.value })}
                          className="w-full bg-emerald-50/60 border border-emerald-200 rounded-2xl p-3 text-xs font-bold text-emerald-900 outline-none focus:ring-2 focus:ring-hw-green/20 cursor-pointer"
                        >
                          {kwardaOptions.map((k, idx) => (
                            <option key={idx} value={k}>{k}</option>
                          ))}
                        </select>
                      </motion.div>
                    )}

                    {/* Conditional: Qabilah PTMA (If Unsur === Qabilah PTMA) */}
                    {formData.unsur === 'Qabilah PTMA' && (
                      <motion.div
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: 'auto' }}
                        exit={{ opacity: 0, height: 0 }}
                      >
                        <label className="text-[10px] font-black uppercase tracking-wider text-emerald-700 block mb-1">Daftar Qabilah PTMA (Se-Jawa Tengah) *</label>
                        <select
                          value={formData.qabilahPtma || qabilahPtmaOptions[0]}
                          onChange={e => setFormData({ ...formData, qabilahPtma: e.target.value })}
                          className="w-full bg-emerald-50/60 border border-emerald-200 rounded-2xl p-3 text-xs font-bold text-emerald-900 outline-none focus:ring-2 focus:ring-hw-green/20 cursor-pointer"
                        >
                          {qabilahPtmaOptions.map((q, idx) => (
                            <option key={idx} value={q}>{q}</option>
                          ))}
                        </select>
                      </motion.div>
                    )}

                    {/* Jabatan & Kategori Undangan */}
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="text-[10px] font-black uppercase tracking-wider text-gray-500 block mb-1">Jabatan *</label>
                        <select
                          value={formData.jabatan || 'Anggota'}
                          onChange={e => setFormData({ ...formData, jabatan: e.target.value })}
                          className="w-full bg-gray-50 border border-gray-200 rounded-2xl p-3 text-xs font-bold outline-none cursor-pointer"
                        >
                          <option value="Ketua">Ketua</option>
                          <option value="Wakil Ketua">Wakil Ketua</option>
                          <option value="Sekretaris">Sekretaris</option>
                          <option value="Wakil Sekretaris">Wakil Sekretaris</option>
                          <option value="Bendahara">Bendahara</option>
                          <option value="Wakil Bendahara">Wakil Bendahara</option>
                          <option value="Anggota">Anggota</option>
                        </select>
                      </div>

                      <div>
                        <label className="text-[10px] font-black uppercase tracking-wider text-gray-500 block mb-1">Kategori Undangan *</label>
                        <select
                          value={formData.kategoriUndangan || 'Tidak Ada / Umum'}
                          onChange={e => setFormData({ ...formData, kategoriUndangan: e.target.value })}
                          className="w-full bg-gray-50 border border-gray-200 rounded-2xl p-3 text-xs font-bold outline-none cursor-pointer"
                        >
                          <option value="Tidak Ada / Umum">Tidak Ada / Umum</option>
                          <option value="Panitia">Panitia</option>
                          <option value="Pendamping">Pendamping</option>
                          <option value="Peserta">Peserta</option>
                          <option value="Pelatih Nasional HW Jateng">Pelatih Nasional HW Jateng</option>
                          <option value="Pandu Senior">Pandu Senior</option>
                          <option value="Alumni Jati 2 HW Jateng di Klaten">Alumni Jati 2 HW Jateng di Klaten</option>
                        </select>
                      </div>
                    </div>

                    {/* Nomor Whatsapp */}
                    <div>
                      <label className="text-[10px] font-black uppercase tracking-wider text-gray-500 block mb-1">Nomor Whatsapp *</label>
                      <input 
                        type="tel" 
                        required
                        value={formData.noHp || ''}
                        onChange={e => setFormData({ ...formData, noHp: e.target.value })}
                        placeholder="Contoh: 081234567890"
                        className="w-full bg-gray-50 border border-gray-200 rounded-2xl p-3 text-xs font-bold outline-none focus:ring-2 focus:ring-hw-green/20"
                      />
                    </div>
                  </div>

                  <div className="pt-3">
                    <button
                      type="submit"
                      disabled={isSubmitting}
                      className="w-full py-3.5 bg-hw-green hover:bg-emerald-700 text-white rounded-2xl text-xs font-black uppercase tracking-wider shadow-lg shadow-hw-green/20 flex items-center justify-center gap-2 cursor-pointer transition-all hover:scale-[1.01]"
                    >
                      {isSubmitting ? (
                        <>
                          <Loader2 size={16} className="animate-spin" /> Memproses Pendaftaran...
                        </>
                      ) : (
                        <>
                          <CheckCircle2 size={16} /> Daftar Kegiatan
                        </>
                      )}
                    </button>
                  </div>
                </form>
              )}
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* PARTICIPANTS LIST MODAL */}
      <AnimatePresence>
        {isParticipantsModalOpen && selectedActivityForParticipants && (
          <div 
            className="fixed inset-0 z-[70] flex items-center justify-center p-3 sm:p-5 pt-3 pb-20 sm:pt-6 sm:pb-6 bg-slate-950/75 backdrop-blur-xs overflow-y-auto"
            onClick={(e) => {
              if (e.target === e.currentTarget) setIsParticipantsModalOpen(false);
            }}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 12 }}
              transition={{ duration: 0.15, ease: 'easeOut' }}
              className="bg-white rounded-3xl sm:rounded-[2rem] border border-gray-100 shadow-2xl max-w-xl w-full overflow-hidden max-h-[calc(100dvh-5.5rem)] sm:max-h-[calc(100dvh-4rem)] flex flex-col my-auto"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="p-4 sm:p-5 bg-hw-dark text-white flex items-center justify-between shrink-0">
                <div className="min-w-0 flex-1 pr-2">
                  <span className="text-[10px] font-black uppercase tracking-wider text-emerald-400 block">Daftar Pendaftar Kegiatan</span>
                  <h3 className="text-xs sm:text-sm font-black font-display leading-tight truncate">{selectedActivityForParticipants.namaKegiatan}</h3>
                </div>
                <button
                  type="button"
                  onClick={() => setIsParticipantsModalOpen(false)}
                  className="p-2 text-gray-400 hover:text-white rounded-full transition-colors cursor-pointer touch-manipulation active:scale-95 shrink-0"
                  title="Tutup Modal"
                >
                  <X size={18} />
                </button>
              </div>

              <div className="p-4 sm:p-5 overflow-y-auto space-y-4 flex-1 overscroll-contain">
                {isExternalRegistration(selectedActivityForParticipants) ? (
                  <div className="py-8 text-center space-y-3 bg-blue-50/70 rounded-2xl border border-blue-200 p-6">
                    <Globe size={36} className="mx-auto text-blue-600" />
                    <h4 className="text-sm font-black text-blue-950">Pendaftaran Menggunakan Link Eksternal</h4>
                    <p className="text-xs text-blue-800/80 max-w-sm mx-auto leading-relaxed">
                      Kegiatan ini menggunakan tautan pendaftaran eksternal (Google Form / Tautan Luar). Data pendaftar internal tidak ditampilkan karena registrasi ditangani secara langsung oleh panitia melalui formulir tersebut.
                    </p>
                    <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-2">
                      {getExternalLinks(selectedActivityForParticipants).map((link, idx) => (
                        <a
                          key={link.id || idx}
                          href={link.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-black flex items-center gap-1.5 shadow-xs transition-all cursor-pointer"
                        >
                          <span>{link.label || `Link Pendaftaran #${idx + 1}`}</span>
                          <ExternalLink size={13} />
                        </a>
                      ))}
                    </div>
                  </div>
                ) : activeParticipantsList.length === 0 ? (
                  <div className="py-12 text-center text-gray-400 space-y-3 bg-gray-50 rounded-2xl border border-dashed border-gray-200 p-6">
                    <Users size={36} className="mx-auto text-gray-300" />
                    <p className="text-xs font-bold text-gray-600">Belum ada pendaftar untuk kegiatan ini.</p>
                    <p className="text-[11px] text-gray-400 max-w-xs mx-auto">
                      Jadilah peserta pertama yang mendaftar pada kegiatan {selectedActivityForParticipants.namaKegiatan}!
                    </p>
                    <button
                      onClick={() => {
                        setSelectedActivity(selectedActivityForParticipants);
                        setIsParticipantsModalOpen(false);
                        setIsRegisterModalOpen(true);
                      }}
                      className="mt-2 inline-flex items-center gap-2 px-5 py-2.5 bg-hw-green hover:bg-emerald-700 text-white rounded-xl text-xs font-black uppercase tracking-wider transition-all shadow-md shadow-hw-green/20 cursor-pointer active:scale-95"
                    >
                      <UserPlus size={16} />
                      <span>Mendaftar Kegiatan Ini</span>
                    </button>
                  </div>
                ) : (
                  <div className="space-y-3">
                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5 bg-emerald-50 p-3.5 rounded-2xl border border-emerald-100 text-xs text-emerald-800 font-bold">
                      <div className="flex items-center gap-2">
                        <span>Total Pendaftar Terkonfirmasi:</span>
                        <span className="bg-emerald-600 text-white px-2.5 py-0.5 rounded-full text-xs font-black">
                          {activeParticipantsList.length} Peserta
                        </span>
                      </div>
                      {selectedActivityForParticipants.status !== 'Tutup' && (
                        <button
                          onClick={() => {
                            setSelectedActivity(selectedActivityForParticipants);
                            setIsParticipantsModalOpen(false);
                            setIsRegisterModalOpen(true);
                          }}
                          className="px-3.5 py-2 bg-hw-green hover:bg-emerald-700 text-white rounded-xl text-xs font-black uppercase tracking-wider transition-all shadow-md shadow-hw-green/20 flex items-center justify-center gap-1.5 cursor-pointer active:scale-95 shrink-0"
                        >
                          <UserPlus size={14} />
                          <span>+ Mendaftar Kegiatan</span>
                        </button>
                      )}
                    </div>

                    <div className="space-y-1.5">
                      <div className="relative">
                        <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                        <input
                          type="text"
                          value={participantsModalSearch}
                          onChange={(e) => setParticipantsModalSearch(e.target.value)}
                          placeholder="Cari nama peserta, No. KTA, utusan, jabatan, atau kategori..."
                          className="w-full pl-9 pr-9 py-2.5 bg-white border border-slate-200 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 rounded-xl text-xs font-medium text-slate-800 placeholder:text-slate-400 outline-none transition-all shadow-2xs"
                          aria-label="Cari data peserta kegiatan"
                        />
                        {participantsModalSearch && (
                          <button
                            type="button"
                            onClick={() => setParticipantsModalSearch('')}
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 w-6 h-6 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-500 hover:text-slate-800 flex items-center justify-center transition-colors cursor-pointer"
                            title="Hapus pencarian"
                            aria-label="Hapus pencarian"
                          >
                            <X size={13} />
                          </button>
                        )}
                      </div>
                      {participantsModalSearch.trim() && (
                        <p className="text-[11px] font-semibold text-slate-500 px-1">
                          Menampilkan <span className="font-black text-emerald-700">{filteredActiveParticipantsList.length}</span> dari {activeParticipantsList.length} peserta
                        </p>
                      )}
                    </div>

                    {filteredActiveParticipantsList.length === 0 ? (
                      <div className="py-10 text-center text-gray-400 space-y-2.5 bg-gray-50 rounded-2xl border border-dashed border-gray-200 p-6">
                        <Search size={28} className="mx-auto text-gray-300" />
                        <p className="text-xs font-bold text-gray-700">Peserta tidak ditemukan</p>
                        <p className="text-[11px] text-gray-500 max-w-xs mx-auto">
                          Tidak ada data peserta yang cocok dengan &ldquo;{participantsModalSearch.trim()}&rdquo;.
                        </p>
                        <button
                          type="button"
                          onClick={() => setParticipantsModalSearch('')}
                          className="mt-1 inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-white hover:bg-gray-100 text-gray-700 border border-gray-200 rounded-xl text-xs font-bold transition-colors cursor-pointer"
                        >
                          <X size={13} />
                          <span>Bersihkan Pencarian</span>
                        </button>
                      </div>
                    ) : (
                      <div className="space-y-2.5">
                        {filteredActiveParticipantsList.map(({ app, orderNo }, idx) => {
                          const rawWa = String(app.noHp || app.noWa || '').trim();
                          const formattedWa = buildWaDigits(rawWa);
                          const waChatHref = formattedWa
                            ? `https://wa.me/${formattedWa}?text=${encodeURIComponent(`Assalamu'alaikum Sdr/i ${app.namaLengkap}, terkait kegiatan ${selectedActivityForParticipants.namaKegiatan}...`)}`
                            : '';

                          return (
                            <div key={app.id || idx} className="bg-gray-50 p-3.5 rounded-2xl border border-gray-150 flex items-start justify-between gap-3 hover:bg-gray-100/80 transition-colors">
                              <div className="space-y-1 flex-1 min-w-0">
                                <div className="flex items-center gap-2">
                                  <span className="text-[10px] font-black text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded-full">
                                    #{orderNo}
                                  </span>
                                  <h4 className="text-xs font-black text-gray-900 truncate">{app.namaLengkap}</h4>
                                </div>
                              <div className="text-[11px] text-gray-600 font-medium space-y-0.5">
                                {(app.noKta || app.nomorKta) && (
                                  <p><strong>No. KTA HW Jateng:</strong> <span className="font-mono font-bold text-teal-800">{app.noKta || app.nomorKta}</span></p>
                                )}
                                <p><strong>Unsur/Utusan:</strong> {app.utusan || app.qabilahPtma || app.unsur || '-'}</p>
                                <p><strong>Jabatan:</strong> {app.jabatan || 'Peserta'}</p>
                                <p className="flex items-center gap-1.5 pt-0.5">
                                  <strong>Kategori Undangan:</strong>
                                  <span className="inline-block px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-800 text-[10px] font-extrabold border border-emerald-200">
                                    {app.kategoriUndangan || app.kategori || 'Tidak Ada / Umum'}
                                  </span>
                                </p>
                                {canViewWaContact && waChatHref && (
                                  <p className="flex items-center gap-1.5 pt-0.5">
                                    <strong>No. WA:</strong>
                                    <a
                                      href={waChatHref}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 font-mono font-bold text-[10px] transition-colors"
                                      title={`Chat WhatsApp ${app.namaLengkap}`}
                                    >
                                      <MessageCircle size={11} className="text-emerald-600 shrink-0" />
                                      <span>{rawWa}</span>
                                    </a>
                                  </p>
                                )}
                                {app.tanggalDaftar && (
                                  <p className="text-[10px] text-gray-400">
                                    Tgl Ajuan: {new Date(app.tanggalDaftar).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' })}
                                  </p>
                                )}
                              </div>
                            </div>

                            <div className="flex flex-col sm:flex-row items-end sm:items-center gap-1.5 shrink-0">
                              {canManageActivity(user, selectedActivityForParticipants) && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => handleStartEditParticipant(app, selectedActivityForParticipants)}
                                    className="px-2.5 py-1.5 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 rounded-xl text-[11px] font-bold flex items-center gap-1 transition-colors cursor-pointer"
                                    title="Edit Data Peserta"
                                  >
                                    <Edit3 size={12} className="text-amber-700" />
                                    <span>Edit</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteParticipant(app, selectedActivityForParticipants)}
                                    className="px-2.5 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-800 border border-rose-200 rounded-xl text-[11px] font-bold flex items-center gap-1 transition-colors cursor-pointer"
                                    title="Hapus Peserta"
                                  >
                                    <Trash2 size={12} className="text-rose-700" />
                                    <span>Hapus</span>
                                  </button>
                                </>
                              )}
                              {canViewWaContact && waChatHref && (
                                <a
                                  href={waChatHref}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="px-2.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-[11px] font-bold flex items-center gap-1 shadow-xs transition-colors"
                                  title="Hubungi via WhatsApp"
                                >
                                  <MessageCircle size={12} />
                                  <span>WA</span>
                                </a>
                              )}
                            </div>
                          </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div className="p-3.5 sm:p-4 bg-gray-50 border-t border-gray-100 flex items-center justify-between gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setIsParticipantsModalOpen(false)}
                  className="px-4 sm:px-5 py-2.5 bg-white border border-gray-200 text-gray-700 rounded-xl text-xs font-bold hover:bg-gray-100 cursor-pointer touch-manipulation active:scale-95"
                >
                  Tutup
                </button>

                {selectedActivityForParticipants.status !== 'Tutup' && (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedActivity(selectedActivityForParticipants);
                      setIsParticipantsModalOpen(false);
                      setIsRegisterModalOpen(true);
                    }}
                    className="px-4 sm:px-5 py-2.5 bg-hw-green hover:bg-emerald-700 text-white rounded-xl text-xs font-black uppercase tracking-wider transition-all shadow-md shadow-hw-green/20 flex items-center gap-1.5 cursor-pointer active:scale-95 touch-manipulation"
                  >
                    <UserPlus size={15} />
                    <span>Daftar Sekarang</span>
                  </button>
                )}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* MODAL TAMBAH / EDIT KEGIATAN */}
      <AnimatePresence>
        {isAddActivityModalOpen && (
          <div 
            className="fixed inset-0 z-[70] flex items-center justify-center p-3 sm:p-5 pt-3 pb-20 sm:pt-6 sm:pb-6 bg-slate-950/75 backdrop-blur-xs overflow-y-auto"
            onClick={(e) => {
              if (e.target === e.currentTarget) {
                setIsAddActivityModalOpen(false);
                setEditingActivity(null);
              }
            }}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 12 }}
              transition={{ duration: 0.15, ease: 'easeOut' }}
              className="bg-white rounded-3xl sm:rounded-[2rem] border border-gray-100 shadow-2xl max-w-lg w-full overflow-hidden max-h-[calc(100dvh-5.5rem)] sm:max-h-[calc(100dvh-4rem)] flex flex-col my-auto"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="p-4 sm:p-5 bg-hw-dark text-white flex items-center justify-between shrink-0">
                <div>
                  <span className="text-[10px] font-black uppercase tracking-wider text-emerald-400">Pusat Data Kegiatan</span>
                  <h3 className="text-xs sm:text-sm font-black font-display leading-tight">
                    {editingActivity ? 'Edit Data Kegiatan' : 'Tambah Kegiatan Baru'}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setIsAddActivityModalOpen(false);
                    setEditingActivity(null);
                  }}
                  className="p-2 text-white/70 hover:text-white rounded-full transition-colors cursor-pointer touch-manipulation active:scale-95 shrink-0"
                  title="Tutup Modal"
                >
                  <X size={18} />
                </button>
              </div>

              <form onSubmit={handleSaveNewActivity} className="p-4 sm:p-6 overflow-y-auto space-y-4 flex-1 overscroll-contain">
                <div>
                  <label className="text-[10px] font-black uppercase tracking-wider text-gray-500 block mb-1">
                    Nama Kegiatan *
                  </label>
                  <input
                    type="text"
                    required
                    value={newActivityForm.namaKegiatan || ''}
                    onChange={e => setNewActivityForm({ ...newActivityForm, namaKegiatan: e.target.value })}
                    placeholder="Contoh: Perkemahan Sabtu Minggu (Persami) HW Jateng"
                    className="w-full bg-gray-50 border border-gray-200 rounded-2xl p-3 text-xs font-bold outline-none focus:ring-2 focus:ring-hw-green/20"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-[10px] font-black uppercase tracking-wider text-gray-500 block mb-1">
                      Kategori Kegiatan *
                    </label>
                    <select
                      value={newActivityForm.kategori || 'Kegiatan Umum'}
                      onChange={e => setNewActivityForm({ ...newActivityForm, kategori: e.target.value })}
                      className="w-full bg-gray-50 border border-gray-200 rounded-2xl p-3 text-xs font-bold outline-none cursor-pointer"
                    >
                      {activityCategoriesList.filter(c => c.toLowerCase() !== 'pelatihan' && c.toLowerCase() !== 'kegiatan pelatihan').map((cat, idx) => (
                        <option key={idx} value={cat}>{cat}</option>
                      ))}
                      <option value="Rapat HW">Rapat HW</option>
                      <option value="Silaturahmi">Silaturahmi</option>
                      <option value="Perkemahan">Perkemahan</option>
                      <option value="Musyawarah">Musyawarah</option>
                      <option value="Lainnya">Lainnya</option>
                    </select>
                  </div>

                  <div>
                    <label className="text-[10px] font-black uppercase tracking-wider text-gray-500 block mb-1">
                      Status Kegiatan *
                    </label>
                    <select
                      value={newActivityForm.status || 'Buka'}
                      onChange={e => setNewActivityForm({ ...newActivityForm, status: e.target.value })}
                      className="w-full bg-gray-50 border border-gray-200 rounded-2xl p-3 text-xs font-bold outline-none cursor-pointer"
                    >
                      <option value="Buka">Buka (Menerima Pendaftaran & Tampil Publik)</option>
                      <option value="Tutup">Tutup (Pendaftaran Ditutup - Hanya Akses Admin)</option>
                      <option value="Selesai">Selesai (Acara Selesai - Hanya Akses Admin)</option>
                    </select>
                  </div>
                </div>

                {/* PILIHAN MODE PENDAFTARAN (INTERNAL vs EKSTERNAL) */}
                <div className="bg-slate-50 border-2 border-emerald-100 rounded-2xl p-3.5 sm:p-4 space-y-3">
                  <div>
                    <label className="text-[10px] font-black uppercase tracking-wider text-emerald-900 block mb-1">
                      Mode Jenis Pendaftaran Kegiatan *
                    </label>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <label className={`flex items-start gap-2.5 p-2.5 rounded-xl border cursor-pointer transition-all ${
                        (newActivityForm.registrationType || 'internal') === 'internal'
                          ? 'bg-emerald-50/90 border-emerald-500 text-emerald-950 font-black shadow-xs ring-1 ring-emerald-400'
                          : 'bg-white border-gray-200 text-gray-700 font-bold hover:bg-gray-50'
                      }`}>
                        <input
                          type="radio"
                          name="registrationType"
                          value="internal"
                          checked={(newActivityForm.registrationType || 'internal') === 'internal'}
                          onChange={() => setNewActivityForm(prev => ({ ...prev, registrationType: 'internal' }))}
                          className="mt-0.5 text-emerald-600 focus:ring-emerald-500"
                        />
                        <div className="text-[11px] leading-tight">
                          <span className="block font-black">Link Internal (Aplikasi)</span>
                          <span className="text-[9px] font-medium text-gray-500 block mt-0.5">Form pendaftaran terintegrasi di aplikasi & tampilkan daftar peserta</span>
                        </div>
                      </label>

                      <label className={`flex items-start gap-2.5 p-2.5 rounded-xl border cursor-pointer transition-all ${
                        newActivityForm.registrationType === 'external'
                          ? 'bg-blue-50/90 border-blue-500 text-blue-950 font-black shadow-xs ring-1 ring-blue-400'
                          : 'bg-white border-gray-200 text-gray-700 font-bold hover:bg-gray-50'
                      }`}>
                        <input
                          type="radio"
                          name="registrationType"
                          value="external"
                          checked={newActivityForm.registrationType === 'external'}
                          onChange={() => setNewActivityForm(prev => ({ 
                            ...prev, 
                            registrationType: 'external',
                            externalLinks: (prev.externalLinks && prev.externalLinks.length > 0) ? prev.externalLinks : [{ id: '1', label: 'Formulir Pendaftaran', url: '' }]
                          }))}
                          className="mt-0.5 text-blue-600 focus:ring-blue-500"
                        />
                        <div className="text-[11px] leading-tight">
                          <span className="block font-black">Link Eksternal (Google Form / Pihak Ketiga)</span>
                          <span className="text-[9px] font-medium text-gray-500 block mt-0.5">Pendaftaran diarahkan ke link luar, mendukung lebih dari 1 link</span>
                        </div>
                      </label>
                    </div>
                  </div>

                  {/* ISIAN LINK EKSTERNAL JIKA MODE EKSTERNAL TERPILIH */}
                  {newActivityForm.registrationType === 'external' && (
                    <div className="space-y-2.5 pt-2 border-t border-blue-200/60">
                      <div className="flex items-center justify-between">
                        <label className="text-[10px] font-black uppercase tracking-wider text-blue-900 flex items-center gap-1.5">
                          <Globe size={12} className="text-blue-600" />
                          Daftar Link Pendaftaran Eksternal *
                        </label>
                        <button
                          type="button"
                          onClick={() => {
                            const current = newActivityForm.externalLinks || [];
                            setNewActivityForm(prev => ({
                              ...prev,
                              externalLinks: [
                                ...current,
                                { id: Date.now().toString(), label: `Link Pendaftaran #${current.length + 1}`, url: '' }
                              ]
                            }));
                          }}
                          className="px-2.5 py-1 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-[10px] font-black uppercase tracking-wider flex items-center gap-1 shadow-xs cursor-pointer active:scale-95 transition-all"
                        >
                          <Plus size={11} />
                          <span>Tambah Link</span>
                        </button>
                      </div>

                      <div className="space-y-2">
                        {(newActivityForm.externalLinks || [{ id: '1', label: 'Formulir Pendaftaran', url: '' }]).map((link, idx) => (
                          <div key={link.id || idx} className="bg-white p-2.5 rounded-xl border border-blue-200 shadow-2xs space-y-2">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[10px] font-bold text-blue-900 flex items-center gap-1">
                                <span className="w-4 h-4 rounded-full bg-blue-100 text-blue-800 text-[9px] font-black flex items-center justify-center">
                                  {idx + 1}
                                </span>
                                Link Pendaftaran #{idx + 1}
                              </span>
                              {(newActivityForm.externalLinks && newActivityForm.externalLinks.length > 1) && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setNewActivityForm(prev => ({
                                      ...prev,
                                      externalLinks: (prev.externalLinks || []).filter((_, i) => i !== idx)
                                    }));
                                  }}
                                  className="text-red-600 hover:text-red-800 text-[10px] font-bold flex items-center gap-0.5 cursor-pointer p-1"
                                  title="Hapus Link Ini"
                                >
                                  <Trash2 size={11} />
                                  <span>Hapus</span>
                                </button>
                              )}
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                              <div>
                                <label className="text-[9px] font-bold text-gray-500 block mb-0.5">Nama Pendaftaran / Label *</label>
                                <input
                                  type="text"
                                  value={link.label}
                                  onChange={e => {
                                    const val = e.target.value;
                                    setNewActivityForm(prev => {
                                      const updated = [...(prev.externalLinks || [])];
                                      if (updated[idx]) {
                                        updated[idx] = { ...updated[idx], label: val };
                                      }
                                      return { ...prev, externalLinks: updated };
                                    });
                                  }}
                                  placeholder="Contoh: Formulir Pendaftaran Google Form"
                                  className="w-full bg-slate-50 border border-gray-200 rounded-lg p-2 text-xs font-bold outline-none focus:ring-1 focus:ring-blue-500"
                                />
                              </div>
                              <div>
                                <label className="text-[9px] font-bold text-gray-500 block mb-0.5">Isian Link URL *</label>
                                <input
                                  type="text"
                                  value={link.url}
                                  onChange={e => {
                                    const val = e.target.value;
                                    setNewActivityForm(prev => {
                                      const updated = [...(prev.externalLinks || [])];
                                      if (updated[idx]) {
                                        updated[idx] = { ...updated[idx], url: val };
                                      }
                                      return { ...prev, externalLinks: updated };
                                    });
                                  }}
                                  placeholder="https://forms.gle/... atau https://..."
                                  className="w-full bg-slate-50 border border-gray-200 rounded-lg p-2 text-xs font-mono font-medium outline-none focus:ring-1 focus:ring-blue-500"
                                />
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                      <p className="text-[9px] text-gray-500 italic">
                        * Masukkan nama/label tombol dan URL tujuan formulir pendaftaran. Anda dapat menambah link pendaftaran lebih dari satu.
                      </p>
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-[10px] font-black uppercase tracking-wider text-gray-500 block mb-1">
                      Tanggal & Waktu *
                    </label>
                    <input
                      type="text"
                      required
                      value={newActivityForm.tanggal || ''}
                      onChange={e => setNewActivityForm({ ...newActivityForm, tanggal: e.target.value })}
                      placeholder="Contoh: 12 - 14 September 2026"
                      className="w-full bg-gray-50 border border-gray-200 rounded-2xl p-3 text-xs font-bold outline-none focus:ring-2 focus:ring-hw-green/20"
                    />
                  </div>

                  <div>
                    <label className="text-[10px] font-black uppercase tracking-wider text-gray-500 block mb-1">
                      Lokasi / Tempat *
                    </label>
                    <input
                      type="text"
                      required
                      value={newActivityForm.lokasi || ''}
                      onChange={e => setNewActivityForm({ ...newActivityForm, lokasi: e.target.value })}
                      placeholder="Contoh: Bumi Perkemahan Karanganyar"
                      className="w-full bg-gray-50 border border-gray-200 rounded-2xl p-3 text-xs font-bold outline-none focus:ring-2 focus:ring-hw-green/20"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-[10px] font-black uppercase tracking-wider text-gray-500 block mb-1">
                      Infaq / Biaya
                    </label>
                    <input
                      type="text"
                      value={newActivityForm.biaya || ''}
                      onChange={e => setNewActivityForm({ ...newActivityForm, biaya: e.target.value })}
                      placeholder="Gratis / Rp 50.000"
                      className="w-full bg-gray-50 border border-gray-200 rounded-2xl p-3 text-xs font-bold outline-none focus:ring-2 focus:ring-hw-green/20"
                    />
                  </div>

                  <div>
                    <label className="text-[10px] font-black uppercase tracking-wider text-gray-500 block mb-1">
                      Kuota Peserta
                    </label>
                    <input
                      type="text"
                      value={newActivityForm.kuota || ''}
                      onChange={e => setNewActivityForm({ ...newActivityForm, kuota: e.target.value })}
                      placeholder="Terbuka / 100 Orang"
                      className="w-full bg-gray-50 border border-gray-200 rounded-2xl p-3 text-xs font-bold outline-none focus:ring-2 focus:ring-hw-green/20"
                    />
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-[10px] font-black uppercase tracking-wider text-gray-500 block">
                      URL Foto Poster / Cover (Opsional)
                    </label>
                    <label className="text-[10px] font-bold text-hw-green hover:underline cursor-pointer flex items-center gap-1">
                      <Upload size={10} />
                      Unggah Poster
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={async e => {
                          const f = e.target.files?.[0];
                          if (f) {
                            try {
                              const res = await uploadImageToDrive(f, {
                                prefix: 'Poster',
                                folder: 'Kegiatan',
                                nameHint: newActivityForm.namaKegiatan || f.name,
                                maxDim: 1200
                              });
                              setNewActivityForm(prev => ({ ...prev, gambarUrl: res.previewUrl || res.url }));
                            } catch (err: any) {
                              alert(err?.message || 'Gagal mengunggah poster.');
                            }
                            e.target.value = '';
                          }
                        }}
                      />
                    </label>
                  </div>
                  <input
                    type="text"
                    value={newActivityForm.gambarUrl || ''}
                    onChange={e => setNewActivityForm({ ...newActivityForm, gambarUrl: e.target.value })}
                    placeholder="https://... atau tempel link / upload foto poster"
                    className="w-full bg-gray-50 border border-gray-200 rounded-2xl p-3 text-xs font-bold outline-none focus:ring-2 focus:ring-hw-green/20"
                  />
                  {newActivityForm.gambarUrl && (
                    <div className="mt-2 relative rounded-xl overflow-hidden border border-gray-200 max-h-36 bg-slate-900/10 flex items-center justify-center p-2">
                      <img 
                        src={getCorsSafeUrl(newActivityForm.gambarUrl)} 
                        alt="Preview Poster" 
                        className="max-h-32 object-contain rounded-lg"
                      />
                      <button
                        type="button"
                        onClick={() => setNewActivityForm(prev => ({ ...prev, gambarUrl: '' }))}
                        className="absolute top-2 right-2 bg-red-600 text-white rounded-full p-1 hover:bg-red-700 shadow-md cursor-pointer"
                        title="Hapus Poster"
                      >
                        <X size={12} />
                      </button>
                    </div>
                  )}
                </div>

                <div className="space-y-3 bg-emerald-50/70 p-3.5 rounded-2xl border border-emerald-100">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="text-[10px] font-black uppercase tracking-wider text-emerald-800">
                          Link / File Themesong MP3
                        </label>
                        <label className="text-[10px] font-bold text-emerald-700 hover:text-emerald-900 cursor-pointer underline flex items-center gap-1">
                          <Upload size={10} />
                          Unggah MP3
                          <input
                            type="file"
                            accept="audio/*,.mp3,.wav,.m4a"
                            className="hidden"
                            onChange={e => {
                              const f = e.target.files?.[0];
                              if (f) {
                                handleAudioFileUpload(
                                  f,
                                  base64 => setNewActivityForm({ ...newActivityForm, themeSongUrl: base64 }),
                                  err => alert(err)
                                );
                              }
                            }}
                          />
                        </label>
                      </div>
                      <input
                        type="text"
                        value={newActivityForm.themeSongUrl || ''}
                        onChange={e => setNewActivityForm({ ...newActivityForm, themeSongUrl: e.target.value })}
                        placeholder="https://.../lagu.mp3 atau Google Drive link"
                        className="w-full bg-white border border-emerald-200 rounded-xl p-2.5 text-xs font-bold outline-none focus:ring-2 focus:ring-emerald-500/20"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] font-black uppercase tracking-wider text-emerald-800 block mb-1">
                        Judul Themesong / Mars (Opsional)
                      </label>
                      <input
                        type="text"
                        value={newActivityForm.themeSongTitle || ''}
                        onChange={e => setNewActivityForm({ ...newActivityForm, themeSongTitle: e.target.value })}
                        placeholder="Contoh: Mars Hizbul Wathan"
                        className="w-full bg-white border border-emerald-200 rounded-xl p-2.5 text-xs font-bold outline-none focus:ring-2 focus:ring-emerald-500/20"
                      />
                    </div>
                  </div>

                  {newActivityForm.themeSongUrl && (
                    <ThemeSongPlayer
                      audioUrl={newActivityForm.themeSongUrl}
                      title={newActivityForm.themeSongTitle || 'Preview Themesong'}
                      compact={true}
                    />
                  )}
                </div>

                {/* YouTube Video Section */}
                <div className="bg-rose-50/70 p-3.5 rounded-2xl border border-rose-200/80 space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="text-[10px] font-black uppercase tracking-wider text-rose-900 flex items-center gap-1">
                      <Youtube size={14} className="text-rose-600" /> Link / URL Video YouTube Kegiatan (Opsional)
                    </label>
                    <span className="text-[9px] font-bold text-rose-600 bg-rose-150 px-2 py-0.5 rounded-full">
                      Bisa Diputar di Halaman
                    </span>
                  </div>
                  <input
                    type="text"
                    value={newActivityForm.youtubeUrl || ''}
                    onChange={e => setNewActivityForm(prev => ({ ...prev, youtubeUrl: e.target.value }))}
                    placeholder="Contoh: https://www.youtube.com/watch?v=... atau https://youtu.be/..."
                    className="w-full bg-white border border-rose-200 rounded-xl p-2.5 text-xs font-bold outline-none focus:ring-2 focus:ring-rose-500/20"
                  />
                  {(() => {
                    const raw = newActivityForm.youtubeUrl || '';
                    let vId = '';
                    try {
                      if (raw.includes('v=')) {
                        vId = raw.split('v=')[1]?.split('&')[0] || '';
                      } else if (raw.includes('youtu.be/')) {
                        vId = raw.split('youtu.be/')[1]?.split('?')[0] || '';
                      } else if (raw.includes('embed/')) {
                        vId = raw.split('embed/')[1]?.split('?')[0] || '';
                      } else if (raw.length === 11 && !raw.includes('/')) {
                        vId = raw;
                      }
                    } catch(e) {}

                    if (!vId) return null;

                    return (
                      <div className="rounded-xl overflow-hidden border border-rose-200 aspect-video bg-black/90 relative mt-1.5 shadow-xs">
                        <iframe
                          src={`https://www.youtube.com/embed/${vId}`}
                          title="Preview Video Kegiatan"
                          className="w-full h-full border-0"
                          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                          allowFullScreen
                        />
                      </div>
                    );
                  })()}
                  <p className="text-[9px] font-semibold text-rose-700">
                    * Kosongkan jika tidak ada video. Jika diisi, video dapat langsung ditonton peserta di halaman detail kegiatan.
                  </p>
                </div>

                {/* Surat/ Proposal Kegiatan Section */}
                <div className="bg-sky-50/70 p-3.5 rounded-2xl border border-sky-150 space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="text-[10px] font-black uppercase tracking-wider text-sky-900 flex items-center gap-1">
                      <FileText size={12} className="text-sky-700" /> Link / File Surat/ Proposal Kegiatan
                    </label>
                    <label className="text-[10px] font-bold text-sky-700 hover:text-sky-900 cursor-pointer underline flex items-center gap-1">
                      <Upload size={10} />
                      Unggah Surat/ Proposal
                      <input
                        type="file"
                        accept=".pdf,.doc,.docx"
                        className="hidden"
                        onChange={e => {
                          const f = e.target.files?.[0];
                          if (f) {
                            handleDocumentFileUpload(
                              f,
                              base64 => setNewActivityForm(prev => ({ ...prev, proposalUrl: base64 })),
                              err => alert(err)
                            );
                            e.target.value = '';
                          }
                        }}
                      />
                    </label>
                  </div>
                  <input
                    type="text"
                    value={newActivityForm.proposalUrl || ''}
                    onChange={e => setNewActivityForm(prev => ({ ...prev, proposalUrl: e.target.value }))}
                    placeholder="https://drive.google.com/file/d/... atau upload PDF/Word"
                    className="w-full bg-white border border-sky-200 rounded-xl p-2.5 text-xs font-bold outline-none focus:ring-2 focus:ring-sky-500/20"
                  />
                  {newActivityForm.proposalUrl && newActivityForm.proposalUrl.startsWith('data:') && (
                    <div className="flex items-center justify-between bg-emerald-100/80 text-emerald-800 text-[10px] px-2.5 py-1.5 rounded-lg border border-emerald-300 font-bold">
                      <span>✓ File surat/ proposal terunggah & siap disimpan ({Math.round(newActivityForm.proposalUrl.length / 1024)} KB)</span>
                      <button
                        type="button"
                        onClick={() => setNewActivityForm(prev => ({ ...prev, proposalUrl: '' }))}
                        className="text-red-600 hover:underline text-[9px] font-extrabold cursor-pointer"
                      >
                        Hapus File
                      </button>
                    </div>
                  )}
                  <p className="text-[9px] font-semibold text-sky-700">
                    * Kosongkan jika belum ada surat/ proposal. Disarankan memakai Link Google Drive / Dropbox jika ukuran file besar.
                  </p>
                </div>

                {/* Rekening Pembayaran & Konfirmasi WA Section */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-slate-50 p-3.5 rounded-2xl border border-gray-200">
                  <div>
                    <label className="text-[10px] font-black uppercase tracking-wider text-gray-600 block mb-1">
                      Rekening Pembayaran
                    </label>
                    <input
                      type="text"
                      value={newActivityForm.rekeningPembayaran || ''}
                      onChange={e => setNewActivityForm({ ...newActivityForm, rekeningPembayaran: e.target.value })}
                      placeholder="Bank Syariah Indonesia (BSI) 7307427448 a.n. Kwarwil HW Jateng"
                      className="w-full bg-white border border-gray-250 rounded-xl p-2.5 text-xs font-bold outline-none focus:ring-2 focus:ring-hw-green/20"
                    />
                    <p className="text-[9px] text-gray-400 font-medium mt-1">Default: BSI 7307427448 a.n. Kwarwil HW Jateng</p>
                  </div>

                  <div>
                    <label className="text-[10px] font-black uppercase tracking-wider text-gray-600 block mb-1">
                      Konfirmasi Pembayaran (WA)
                    </label>
                    <input
                      type="text"
                      value={newActivityForm.konfirmasiPembayaran || ''}
                      onChange={e => setNewActivityForm({ ...newActivityForm, konfirmasiPembayaran: e.target.value })}
                      placeholder="089688754000 (Medkom HW Jateng)"
                      className="w-full bg-white border border-gray-250 rounded-xl p-2.5 text-xs font-bold outline-none focus:ring-2 focus:ring-hw-green/20"
                    />
                    <p className="text-[9px] text-gray-400 font-medium mt-1">Default: 089688754000 (Medkom HW Jateng)</p>
                  </div>
                </div>

                <div>
                  <label className="text-[10px] font-black uppercase tracking-wider text-gray-500 block mb-1">
                    Deskripsi Lengkap Kegiatan
                  </label>
                  <textarea
                    rows={4}
                    value={newActivityForm.deskripsi || ''}
                    onChange={e => setNewActivityForm({ ...newActivityForm, deskripsi: e.target.value })}
                    placeholder="Jelaskan detail susunan acara, syarat peserta, fasilitas, serta ketentuan pendaftaran..."
                    className="w-full bg-gray-50 border border-gray-200 rounded-2xl p-3 text-xs font-bold outline-none focus:ring-2 focus:ring-hw-green/20"
                  />
                </div>

                <div className="pt-2 flex gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setIsAddActivityModalOpen(false);
                      setEditingActivity(null);
                    }}
                    className="px-5 py-3.5 bg-white border border-gray-200 text-gray-700 rounded-2xl text-xs font-bold hover:bg-gray-100 cursor-pointer"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={isSavingActivity}
                    className="flex-1 py-3.5 bg-hw-green hover:bg-emerald-700 text-white rounded-2xl text-xs font-black uppercase tracking-wider shadow-lg shadow-hw-green/20 flex items-center justify-center gap-2 cursor-pointer transition-all hover:scale-[1.01]"
                  >
                    {isSavingActivity ? (
                      <>
                        <Loader2 size={16} className="animate-spin" /> Menyimpan...
                      </>
                    ) : (
                      <>
                        <CheckCircle2 size={16} /> Simpan Kegiatan
                      </>
                    )}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* MODAL EDIT DATA PESERTA KEGIATAN (ADMIN) */}
      <AnimatePresence>
        {isEditParticipantModalOpen && editingParticipant && (
          <div 
            className="fixed inset-0 z-[80] flex items-center justify-center p-3 sm:p-5 bg-slate-950/75 backdrop-blur-xs overflow-y-auto"
            onClick={(e) => {
              if (e.target === e.currentTarget) {
                setIsEditParticipantModalOpen(false);
                setEditingParticipant(null);
              }
            }}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 12 }}
              transition={{ duration: 0.15, ease: 'easeOut' }}
              className="bg-white rounded-3xl sm:rounded-[2rem] border border-gray-150 shadow-2xl max-w-lg w-full overflow-hidden flex flex-col my-auto"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="p-4 sm:p-5 bg-hw-dark text-white flex items-center justify-between shrink-0">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-xl bg-emerald-600 text-white flex items-center justify-center shadow-xs">
                    <Edit3 size={16} />
                  </div>
                  <div>
                    <h3 className="text-xs sm:text-sm font-black font-display">Edit Data Peserta Kegiatan</h3>
                    <p className="text-[10px] text-gray-400">Perbarui rincian pendaftar internal kegiatan</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setIsEditParticipantModalOpen(false);
                    setEditingParticipant(null);
                  }}
                  className="p-1.5 text-gray-400 hover:text-white rounded-full transition-colors cursor-pointer"
                >
                  <X size={18} />
                </button>
              </div>

              <form onSubmit={handleSaveParticipant} className="p-4 sm:p-5 space-y-3.5 overflow-y-auto max-h-[75vh]">
                {participantEditError && (
                  <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-bold">
                    {participantEditError}
                  </div>
                )}

                {/* Nama Lengkap */}
                <div>
                  <label className="text-[10px] font-black uppercase tracking-wider text-gray-700 block mb-1">
                    Nama Lengkap Peserta *
                  </label>
                  <input
                    type="text"
                    required
                    value={editingParticipant.namaLengkap || ''}
                    onChange={(e) => setEditingParticipant((prev: any) => ({ ...prev, namaLengkap: e.target.value, nama: e.target.value }))}
                    placeholder="Contoh: Fulan bin Fulan"
                    className="w-full bg-gray-50 border border-gray-200 rounded-xl p-2.5 text-xs font-bold outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
                  />
                </div>

                {/* Nomor KTA HW Jateng & No WhatsApp */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="text-[10px] font-black uppercase tracking-wider text-gray-700 block mb-1">
                      Nomor KTA HW Jateng *
                    </label>
                    <input
                      type="text"
                      required
                      value={editingParticipant.noKta || editingParticipant.nomorKta || ''}
                      onChange={(e) => setEditingParticipant((prev: any) => ({ ...prev, noKta: e.target.value, nomorKta: e.target.value }))}
                      placeholder="Contoh: 11.33.0001"
                      className="w-full bg-gray-50 border border-gray-200 rounded-xl p-2.5 text-xs font-bold font-mono outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
                    />
                    <p className="mt-1 text-[10px] text-gray-500 leading-relaxed">
                      Jika belum punya KTA HW Jateng, silahkan mendaftar melalui link:{' '}
                      <a
                        href="https://kta.hwjateng.org"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-bold text-hw-green hover:text-emerald-700 underline underline-offset-2"
                      >
                        https://kta.hwjateng.org
                      </a>
                    </p>
                  </div>
                  <div>
                    <label className="text-[10px] font-black uppercase tracking-wider text-gray-700 block mb-1">
                      Nomor WhatsApp / HP *
                    </label>
                    <input
                      type="text"
                      required
                      value={editingParticipant.noHp || ''}
                      onChange={(e) => setEditingParticipant((prev: any) => ({ ...prev, noHp: e.target.value, noWa: e.target.value }))}
                      placeholder="Contoh: 081234567890"
                      className="w-full bg-gray-50 border border-gray-200 rounded-xl p-2.5 text-xs font-bold outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
                    />
                  </div>
                </div>

                {/* Unsur (Dropdown sesuai Formulir Pendaftaran Kegiatan) */}
                <div>
                  <label className="text-[10px] font-black uppercase tracking-wider text-gray-700 block mb-1">
                    Unsur *
                  </label>
                  <select
                    required
                    value={editingParticipant.unsur || 'Kwarwil HW Jateng'}
                    onChange={(e) => {
                      const nextUnsur = e.target.value;
                      setEditingParticipant((prev: any) => ({
                        ...prev,
                        unsur: nextUnsur,
                        utusan:
                          nextUnsur === 'Kwarda HW'
                            ? (ACTIVITY_KWARDA_OPTIONS.includes(prev?.utusan) ? prev.utusan : ACTIVITY_KWARDA_OPTIONS[0])
                            : nextUnsur,
                        qabilahPtma:
                          nextUnsur === 'Qabilah PTMA'
                            ? (ACTIVITY_QABILAH_PTMA_OPTIONS.includes(prev?.qabilahPtma) ? prev.qabilahPtma : (ACTIVITY_QABILAH_PTMA_OPTIONS[0] || ''))
                            : (prev?.qabilahPtma || '')
                      }));
                    }}
                    className="w-full bg-gray-50 border border-gray-200 rounded-xl p-2.5 text-xs font-bold outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 cursor-pointer"
                  >
                    {withCurrentOption(ACTIVITY_UNSUR_OPTIONS, editingParticipant.unsur).map((opt) => (
                      <option key={opt} value={opt}>{opt}</option>
                    ))}
                  </select>
                </div>

                {/* Utusan Kwarda HW (Kondisional jika Unsur = Kwarda HW) */}
                {editingParticipant.unsur === 'Kwarda HW' && (
                  <div>
                    <label className="text-[10px] font-black uppercase tracking-wider text-gray-700 block mb-1">
                      Utusan Kwarda HW *
                    </label>
                    <select
                      required
                      value={editingParticipant.utusan || ACTIVITY_KWARDA_OPTIONS[0]}
                      onChange={(e) => setEditingParticipant((prev: any) => ({ ...prev, utusan: e.target.value, asalKwarda: e.target.value }))}
                      className="w-full bg-gray-50 border border-gray-200 rounded-xl p-2.5 text-xs font-bold outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 cursor-pointer"
                    >
                      {withCurrentOption(ACTIVITY_KWARDA_OPTIONS, editingParticipant.utusan).map((kwarda) => (
                        <option key={kwarda} value={kwarda}>{kwarda}</option>
                      ))}
                    </select>
                  </div>
                )}

                {/* Daftar Qabilah PTMA (Kondisional jika Unsur = Qabilah PTMA) */}
                {editingParticipant.unsur === 'Qabilah PTMA' && (
                  <div>
                    <label className="text-[10px] font-black uppercase tracking-wider text-gray-700 block mb-1">
                      Daftar Qabilah PTMA *
                    </label>
                    <select
                      required
                      value={editingParticipant.qabilahPtma || ACTIVITY_QABILAH_PTMA_OPTIONS[0] || ''}
                      onChange={(e) => setEditingParticipant((prev: any) => ({ ...prev, qabilahPtma: e.target.value, utusan: e.target.value, asalKwarda: e.target.value }))}
                      className="w-full bg-gray-50 border border-gray-200 rounded-xl p-2.5 text-xs font-bold outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 cursor-pointer"
                    >
                      {withCurrentOption(ACTIVITY_QABILAH_PTMA_OPTIONS, editingParticipant.qabilahPtma).map((ptma) => (
                        <option key={ptma} value={ptma}>{ptma}</option>
                      ))}
                    </select>
                  </div>
                )}

                {/* Jabatan & Kategori Undangan (Dropdown sesuai Formulir Pendaftaran Kegiatan) */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="text-[10px] font-black uppercase tracking-wider text-gray-700 block mb-1">
                      Jabatan *
                    </label>
                    <select
                      required
                      value={editingParticipant.jabatan || 'Anggota'}
                      onChange={(e) => setEditingParticipant((prev: any) => ({ ...prev, jabatan: e.target.value }))}
                      className="w-full bg-gray-50 border border-gray-200 rounded-xl p-2.5 text-xs font-bold outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 cursor-pointer"
                    >
                      {withCurrentOption(ACTIVITY_JABATAN_OPTIONS, editingParticipant.jabatan).map((jab) => (
                        <option key={jab} value={jab}>{jab}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="text-[10px] font-black uppercase tracking-wider text-gray-700 block mb-1">
                      Kategori Undangan *
                    </label>
                    <select
                      required
                      value={editingParticipant.kategoriUndangan || 'Tidak Ada / Umum'}
                      onChange={(e) => setEditingParticipant((prev: any) => ({ ...prev, kategoriUndangan: e.target.value, kategori: e.target.value }))}
                      className="w-full bg-gray-50 border border-gray-200 rounded-xl p-2.5 text-xs font-bold outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 cursor-pointer"
                    >
                      {withCurrentOption(ACTIVITY_KATEGORI_UNDANGAN_OPTIONS, editingParticipant.kategoriUndangan).map((kat) => (
                        <option key={kat} value={kat}>{kat}</option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Email (Opsional) */}
                <div>
                  <label className="text-[10px] font-black uppercase tracking-wider text-gray-700 block mb-1">
                    Email Peserta (Opsional)
                  </label>
                  <input
                    type="email"
                    value={editingParticipant.email || ''}
                    onChange={(e) => setEditingParticipant((prev: any) => ({ ...prev, email: e.target.value }))}
                    placeholder="Contoh: peserta@email.com"
                    className="w-full bg-gray-50 border border-gray-200 rounded-xl p-2.5 text-xs font-bold outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
                  />
                </div>

                {/* Action Buttons */}
                <div className="pt-3 border-t border-gray-100 flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setIsEditParticipantModalOpen(false);
                      setEditingParticipant(null);
                    }}
                    className="px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-xl text-xs font-bold transition-colors cursor-pointer"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={isSavingParticipant}
                    className="px-5 py-2 bg-hw-green hover:bg-emerald-700 text-white rounded-xl text-xs font-black uppercase tracking-wider flex items-center gap-1.5 shadow-sm transition-all cursor-pointer active:scale-95 disabled:opacity-50"
                  >
                    {isSavingParticipant ? <Loader2 size={13} className="animate-spin" /> : <CheckCircle2 size={13} />}
                    <span>{isSavingParticipant ? 'Menyimpan...' : 'Simpan Perubahan'}</span>
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {myPiagamTarget && user && (
        <KegiatanPiagamModal
          participantName={user.namaLengkap || (user as any).nama || 'Peserta'}
          ktaNumber={myPiagamTarget.ktaNumber}
          initialNomorSurat={
            myPiagamTarget.activity?.nomorSuratPiagam ||
            myPiagamTarget.activity?.nomorPiagam ||
            myPiagamTarget.activity?.noSuratPiagam ||
            myPiagamTarget.myAtt.nomorSuratPiagam ||
            ''
          }
          initialJenisKegiatan={
            myPiagamTarget.activity?.namaKegiatan ||
            myPiagamTarget.activity?.title ||
            myPiagamTarget.myAtt.eventName ||
            ''
          }
          initialTanggalKegiatan={
            myPiagamTarget.activity?.tanggal || myPiagamTarget.myAtt.eventDate || ''
          }
          initialTempatKegiatan={
            myPiagamTarget.activity?.lokasi || myPiagamTarget.myAtt.eventLocation || ''
          }
          initialTemplateUrl={
            myPiagamTarget.activity?.piagamTemplateUrl ||
            myPiagamTarget.activity?.templatePiagamUrl ||
            myPiagamTarget.activity?.linkTemplatePiagam ||
            myPiagamTarget.myAtt.piagamTemplateUrl ||
            ''
          }
          readOnly
          onClose={() => setMyPiagamTarget(null)}
        />
      )}

      {missingKtaPiagamOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setMissingKtaPiagamOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-white shadow-2xl border border-slate-200 overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 bg-amber-50 border-b border-amber-200 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 text-amber-900">
                <ShieldCheck size={20} className="text-amber-600 shrink-0" />
                <h3 className="text-sm font-black">Nomor KTA HW Jateng Diperlukan</h3>
              </div>
              <button
                type="button"
                onClick={() => setMissingKtaPiagamOpen(false)}
                className="p-1.5 rounded-lg text-amber-800/70 hover:text-amber-950 hover:bg-amber-100 cursor-pointer"
                aria-label="Tutup peringatan KTA"
              >
                <X size={16} />
              </button>
            </div>
            <div className="p-5 space-y-3">
              <p className="text-sm text-slate-700 leading-relaxed">{MISSING_KTA_PIAGAM_MESSAGE}</p>
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 text-xs text-slate-600">
                Jika belum memiliki KTA HW Jateng, silakan mendaftar melalui{' '}
                <a
                  href={KTA_REGISTRATION_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-bold text-emerald-700 hover:underline break-all"
                >
                  {KTA_REGISTRATION_URL}
                </a>{' '}
                lalu perbarui nomor KTA Anda melalui halaman Profil.
              </div>
            </div>
            <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setMissingKtaPiagamOpen(false)}
                className="px-4 py-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 text-xs font-bold cursor-pointer"
              >
                Tutup
              </button>
              <a
                href={KTA_REGISTRATION_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black inline-flex items-center gap-1.5 shadow-2xs"
              >
                Buat KTA HW Jateng
                <ExternalLink size={13} />
              </a>
            </div>
          </div>
        </div>
      )}
      {/* QR SCANNER MODAL (Admin / Kwarda-PTMA Activity Creator) */}
      <AdminQrScannerModal
        isOpen={Boolean(scannerActivity)}
        onClose={() => setScannerActivity(null)}
        activity={scannerActivity}
        onAttendanceRecorded={(res) => {
          if (res?.ok && res?.member?.memberName) {
            showToast('success', `Presensi ${res.member.memberName} berhasil dicatat HADIR.`);
          }
        }}
      />

      {/* ATTENDANCE RECAP MODAL (Scoped strictly to owned activity for Kwarda/PTMA creators) */}
      {presensiActivity && canManageActivity(user, presensiActivity) && (
        <div
          className="fixed inset-0 z-[80] bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-2.5 sm:p-5 overflow-y-auto"
          onClick={() => setPresensiActivity(null)}
        >
          <div
            className="bg-white rounded-3xl sm:rounded-[2rem] border border-slate-200 shadow-2xl max-w-6xl w-full max-h-[90vh] flex flex-col overflow-hidden my-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 bg-gradient-to-r from-emerald-800 via-teal-800 to-slate-900 text-white flex items-center justify-between gap-3 shrink-0">
              <div className="min-w-0">
                <span className="text-[10px] font-black uppercase tracking-wider text-emerald-300 block">
                  Rekap &amp; Manajemen Presensi QR
                </span>
                <h3 className="text-sm sm:text-base font-display font-black truncate">
                  {presensiActivity.namaKegiatan || presensiActivity.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setPresensiActivity(null)}
                className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white transition-colors cursor-pointer shrink-0"
                aria-label="Tutup Rekap Presensi"
              >
                <X size={18} />
              </button>
            </div>
            <div className="p-4 sm:p-6 overflow-y-auto flex-1">
              <AdminAttendanceRecapPanel
                activities={[presensiActivity]}
                initialEventId={String(presensiActivity.id)}
                ownerMode={!isAdmin}
                onOpenScanner={(act) => {
                  setPresensiActivity(null);
                  handleOpenScanner(act);
                }}
                showToast={showToast}
              />
            </div>
          </div>
        </div>
      )}

      {/* REKAP WA MODAL (Admin / Kwarda-PTMA Activity Creator) */}
      {rekapWaActivity && canManageActivity(user, rekapWaActivity) && (() => {
        const recapParticipants = sortActivityAppsByDate(
          activityApps.filter((app) => isParticipantOfActivity(app, rekapWaActivity)),
          true
        );
        const recapText = buildActivityParticipantsRecapText(rekapWaActivity, recapParticipants);
        const recapWaUrl = buildActivityParticipantsWhatsAppUrl(rekapWaActivity, recapParticipants);

        return (
          <div
            className="fixed inset-0 z-[80] bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 overflow-y-auto"
            onClick={() => setRekapWaActivity(null)}
          >
            <div
              className="bg-white rounded-3xl border border-slate-200 shadow-2xl max-w-xl w-full max-h-[88vh] flex flex-col overflow-hidden my-auto"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="px-5 py-4 bg-gradient-to-r from-emerald-700 to-teal-700 text-white flex items-center justify-between gap-3 shrink-0">
                <div className="min-w-0">
                  <span className="text-[10px] font-black uppercase tracking-wider text-emerald-200 block">
                    Rekap Peserta WhatsApp
                  </span>
                  <h3 className="text-sm font-display font-black truncate">
                    {rekapWaActivity.namaKegiatan || rekapWaActivity.title}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setRekapWaActivity(null)}
                  className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white cursor-pointer shrink-0"
                  aria-label="Tutup Rekap WA"
                >
                  <X size={18} />
                </button>
              </div>
              <div className="p-4 sm:p-5 overflow-y-auto flex-1 space-y-3">
                <div className="flex items-center justify-between text-xs font-bold text-slate-600">
                  <span>Total Peserta Terdaftar:</span>
                  <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-black">
                    {recapParticipants.length} Peserta
                  </span>
                </div>
                <textarea
                  readOnly
                  value={recapText}
                  rows={12}
                  className="w-full rounded-2xl border border-slate-200 bg-slate-50 p-3.5 text-xs font-mono text-slate-800 leading-relaxed outline-none"
                />
              </div>
              <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-end gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setRekapWaActivity(null)}
                  className="px-4 py-2.5 rounded-xl bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 text-xs font-bold cursor-pointer"
                >
                  Tutup
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(recapText);
                      setCopiedRekapWa(true);
                      showToast('success', 'Teks rekap peserta berhasil disalin.');
                      setTimeout(() => setCopiedRekapWa(false), 2500);
                    } catch {
                      showToast('error', 'Gagal menyalin teks. Silakan salin manual dari kotak teks.');
                    }
                  }}
                  className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-900 text-white text-xs font-black inline-flex items-center gap-1.5 cursor-pointer"
                >
                  {copiedRekapWa ? <Check size={14} /> : <Copy size={14} />}
                  <span>{copiedRekapWa ? 'Tersalin' : 'Salin Teks'}</span>
                </button>
                <a
                  href={recapWaUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black inline-flex items-center gap-1.5 shadow-sm"
                >
                  <MessageCircle size={14} />
                  <span>Kirim ke WhatsApp</span>
                </a>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}
